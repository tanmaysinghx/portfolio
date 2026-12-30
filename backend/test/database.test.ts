// End-to-end against Postgres. Runs only when TEST_DATABASE_URL is set; rows use zz-test-* slugs and are deleted.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, before, describe, test } from 'node:test';
import { AdminSessionService } from '../src/admin/admin-session.service.js';
import { PostsService } from '../src/blog/posts.service.js';
import { DatabaseService } from '../src/database/database.service.js';
import { ADMIN_TOKEN, startApp, testConfig } from './support.js';

const url = process.env['TEST_DATABASE_URL'];

describe('with a database', { skip: url ? false : 'TEST_DATABASE_URL is not set' }, () => {
  let api: Awaited<ReturnType<typeof startApp>>;
  let db: DatabaseService;
  const suffix = randomUUID().slice(0, 8);
  const slugFor = (name: string) => `zz-test-${name}-${suffix}`;
  const as = (visitor: string) => ({ cookie: `visitor_id=${visitor}` });

  before(async () => {
    api = await startApp(testConfig(url));
    db = api.app.get(DatabaseService);

  });

  after(async () => {
    const slug = `zz-test-%-${suffix}`;
    await db.execute('DELETE FROM blog_post_events WHERE slug LIKE $1', [slug]);
    await db.execute('DELETE FROM blog_comments WHERE slug LIKE $1', [slug]);
    await db.execute('DELETE FROM blog_posts WHERE slug LIKE $1', [slug]);
    await db.execute('DELETE FROM site_page_views WHERE path LIKE $1', [`/blog/${slug}`]);
    await db.execute('DELETE FROM site_engagement WHERE path LIKE $1', [`/blog/${slug}`]);
    await api.app.close();
  });

  test('several instances can start at once and agree on the migrations', async () => {
    const others = await Promise.all([1, 2, 3].map(() => startApp(testConfig(url))));
    const replies = await Promise.all([api, ...others].flatMap(a => [a.get('/api/health'), a.get('/api/health')]));
    assert.deepEqual(replies.map(r => r.status), replies.map(() => 200));
    await Promise.all(others.map(a => a.app.close()));
  });

  test('reactions count once per visitor', async () => {
    const slug = slugFor('reactions');
    const [a, b] = [randomUUID(), randomUUID()];
    const react = (visitor: string, body: object) => api.post('/api/stats', { slug, ...body }, as(visitor));
    await Promise.all([1, 2, 3].map(() => react(a, { action: 'view' })));
    await react(b, { action: 'view' });
    const optedOut = await api.post('/api/stats', { slug, action: 'view' }, { dnt: '1' });
    assert.deepEqual([optedOut.data.views, optedOut.headers.get('set-cookie')], [2, null]);
    await react(a, { action: 'like' });
    await react(a, { action: 'like' });
    await react(a, { action: 'share', channel: 'x' });
    const last = await react(a, { action: 'share', channel: 'copy' });
    assert.equal(last.status, 200);
    const expected = { views: 2, likes: 1, shares: 2, comments: 0 };
    assert.deepEqual(last.data, expected);
    assert.deepEqual((await api.get(`/api/stats?slug=${slug}`)).data, expected);
  });

  test('comments publish, dedupe, hold links, rate limit and can be moderated', async () => {
    const slug = slugFor('comments');
    const visitor = randomUUID();
    const comment = (name: string, body: string) => api.post('/api/comments', { slug, name, body, website: '' }, as(visitor));

    const first = await comment(' Asha ', 'Great post! 👏');
    assert.equal(first.status, 201);
    assert.equal(first.data.status, 'published');
    assert.equal(first.data.comment.name, 'Asha');
    assert.ok(Math.abs(Date.parse(first.data.comment.createdAt) - Date.now()) < 60_000);

    assert.equal((await comment('Asha', 'Great post! 👏')).data.comment.id, first.data.comment.id);
    const held = await comment('Bot', 'cheap https://spam.example');
    assert.equal(held.data.status, 'pending');
    await comment('Asha', 'One more thought');
    const limited = await comment('Asha', 'And another');
    assert.equal(limited.status, 429);
    assert.equal(limited.headers.get('retry-after'), '600');

    const listed = (await api.get(`/api/comments?slug=${slug}`)).data.comments;
    assert.deepEqual(listed.map((c: any) => c.body), ['Great post! 👏', 'One more thought']);
    assert.deepEqual(listed[0], first.data.comment);

    const auth = { authorization: `Bearer ${ADMIN_TOKEN}` };
    const queue = await api.get(`/api/v1/admin/comments?slug=${slug}`, auth);
    assert.deepEqual(queue.data.comments.map((c: any) => c.id), [held.data.comment.id]);
    assert.equal(queue.data.nextCursor, null);
    const page = await api.get(`/api/v1/admin/comments?slug=${slug}&status=published&limit=1`, auth);
    assert.equal(page.data.nextCursor, first.data.comment.id);
    const next = await api.get(`/api/v1/admin/comments?slug=${slug}&status=published&limit=1&after=${page.data.nextCursor}`, auth);
    assert.equal(next.data.comments[0].body, 'One more thought');

    const path = `/api/v1/admin/comments/${held.data.comment.id}`;
    for (let i = 0; i < 2; i++) assert.equal((await api.send('PATCH', path, { status: 'published' }, auth)).status, 200);
    assert.equal((await api.get(`/api/stats?slug=${slug}`)).data.comments, 3);
    assert.equal((await api.send('DELETE', path, undefined, auth)).status, 200);
    assert.equal((await api.send('DELETE', path, undefined, auth)).status, 404);
  });

  test('page views, reading time and insights', async () => {
    const slug = slugFor('insights');
    const path = `/blog/${slug}`;
    const [a, b] = [randomUUID(), randomUUID()];
    const track = (visitor: string, body: object) => api.post('/api/track', body, as(visitor));
    for (const p of [path, `${path}?utm=x`, path.toUpperCase()]) assert.equal((await track(a, { type: 'pageview', path: p })).status, 202);
    // a reads for 40 s and counts as a reader; b reads for 10 s and doesn't yet.
    for (const seconds of [25, 15]) await track(a, { type: 'engagement', path, seconds });
    await track(b, { type: 'engagement', path, seconds: 10 });
    await api.post('/api/stats', { slug, action: 'like' }, as(a));

    const { status, data } = await api.get('/api/insights');
    assert.equal(status, 200);
    assert.ok(data.site.pageViews >= 1 && data.site.readingSeconds >= 50);
    for (const value of Object.values(data.site)) assert.ok(Number.isSafeInteger(value));
    assert.deepEqual(data.posts.find((p: any) => p.slug === slug),
      { slug, views: 0, likes: 1, shares: 0, comments: 0, visitors: 2, readers: 1, readingSeconds: 50, avgReadSeconds: 50 });
    const [{ n }] = await db.rows<{ n: number }>('SELECT COUNT(*)::int AS n FROM site_page_views WHERE path = $1', [path]);
    assert.equal(n, 1);
  });

  test('posts wait for the dashboard, keep their publish date, and start a deploy', async () => {
    let deploys = 0, hookStatus = 201;
    const hook = createServer((request, response) => { if (request.method === 'POST') deploys++; response.writeHead(hookStatus).end(); });
    await new Promise<void>(resolve => hook.listen(0, '127.0.0.1', resolve));
    const app = await startApp({ ...testConfig(url), deployHookUrl: `http://127.0.0.1:${(hook.address() as AddressInfo).port}` });
    try {
      const posts = app.app.get(PostsService);
      const [dated, held] = [slugFor('dated'), slugFor('held')];
      const repo = [dated, held].map(slug => ({ slug, title: slug, description: 'About', readingMinutes: 4 }));
      const sync = async (items: object[]) => (await posts.sync(items as any)).filter(p => p.slug.endsWith(suffix)).map(p => [p.slug, p.publishedAt.toISOString()]);
      const old = [dated, '2026-09-12T00:00:00.000Z'];
      assert.deepEqual(await sync([{ ...repo[0], date: '2026-09-12' }, repo[1]]), [old]);

      const admin = { cookie: `portfolio_admin=${app.app.get(AdminSessionService).issue(Math.floor(Date.now() / 1000) + 60)}` };
      const change = (slug: string, body: object) => app.post(`/api/admin/posts/${slug}`, body, admin);
      const find = async (slug: string) => (await app.get('/api/admin/posts', admin)).data.posts.find((p: any) => p.slug === slug);
      assert.deepEqual(await find(held), { ...repo[1], live: false, publishedAt: null });

      const { data } = await change(held, { action: 'publish' });
      assert.equal(data.deploy, 'started');
      assert.ok(Math.abs(Date.parse(data.post.publishedAt) - Date.now()) < 60_000);
      // Publishing twice, and later builds with edited text or a different date, leave the publish date alone.
      assert.equal((await change(held, { action: 'publish' })).data.post.publishedAt, data.post.publishedAt);
      assert.equal((await sync([{ ...repo[0], date: '2020-01-01' }, { ...repo[1], title: 'Edited', date: '2020-01-01' }])).length, 2);
      assert.deepEqual([(await find(held)).title, (await find(held)).publishedAt], ['Edited', data.post.publishedAt]);

      await change(dated, { action: 'unpublish' });
      assert.deepEqual((await sync(repo)).map(([slug]) => slug), [held]);
      assert.equal((await change(dated, { action: 'publish', keepDate: true })).data.post.publishedAt, old[1]);
      await change(dated, { action: 'unpublish' });
      assert.notEqual((await change(dated, { action: 'publish' })).data.post.publishedAt, old[1]);
      assert.equal(deploys, 6);

      hookStatus = 500;
      assert.deepEqual((await app.post('/api/admin/deploy', {}, admin)).data, { deploy: 'failed' });
      assert.equal((await api.post('/api/admin/deploy', {}, admin)).data.deploy, 'off');
      assert.equal((await change(held, { action: 'delete' })).status, 400);
      assert.equal((await change(slugFor('missing'), { action: 'publish' })).status, 404);
      assert.equal((await app.get('/api/admin/posts')).status, 401);
      assert.equal((await app.post(`/api/admin/posts/${held}`, { action: 'unpublish' })).status, 401);
      // A post whose folder is gone can't be live.
      assert.deepEqual((await sync([repo[0]])).map(([slug]) => slug), [dated]);
      assert.equal(await find(held), undefined);
    } finally { await app.app.close(); hook.close(); }
  });

  test('the dashboard shows who read what, from where, and can clean up', async () => {
    const slug = slugFor('visitors');
    const path = `/blog/${slug}`;
    const visitor = randomUUID();
    const from = (ip: string, city: string) => ({
      ...as(visitor), 'x-real-ip': ip, 'x-vercel-ip-country': 'IN', 'x-vercel-ip-country-region': 'MH', 'x-vercel-ip-city': city, 'x-vercel-ip-as-number': '64500'
    });
    await db.execute('INSERT INTO isps (asn, name, created_at) VALUES (64500, $1, $2) ON CONFLICT DO NOTHING', ['Test ISP', new Date()]);
    await api.post('/api/track', { type: 'pageview', path }, from('203.0.113.7', 'Mumbai'));
    await api.post('/api/track', { type: 'engagement', path, seconds: 42 }, from('203.0.113.8', 'Navi%20Mumbai'));
    await api.post('/api/resume/download', { source: 'hero' }, as(visitor));
    const contact = { name: 'Asha', email: 'asha@example.com', company: 'Acme', message: 'Hello\nthere' };
    assert.equal((await api.post('/api/resume/contact', contact, as(visitor))).status, 201);

    const admin = { cookie: `portfolio_admin=${api.app.get(AdminSessionService).issue(Math.floor(Date.now() / 1000) + 60)}` };
    const overview = (await api.get('/api/admin', admin)).data;
    assert.equal(overview.daily.length, 30);
    assert.ok(overview.daily.at(-1).pageViews >= 1);

    const list = async () => (await api.get(`/api/admin/visitors?slug=${slug}`, admin)).data;
    const { visitors, total } = await list();
    assert.equal(total, 1);
    const [{ networks, pages, seconds, resumeDownloads }] = visitors;
    assert.deepEqual([seconds, resumeDownloads, pages], [42, 1, [{ path, days: 1, seconds: 42 }]]);
    assert.deepEqual(networks.map(({ lastSeen: _, ...n }: any) => n), [
      { ip: '203.0.113.8', country: 'IN', region: 'MH', city: 'Navi Mumbai', isp: 'Test ISP' },
      { ip: '203.0.113.7', country: 'IN', region: 'MH', city: 'Mumbai', isp: 'Test ISP' }
    ]);
    assert.ok(!JSON.stringify((await api.get('/api/insights')).data).includes('203.0.113'));

    const resume = (await api.get('/api/admin/resume', admin)).data;
    assert.ok(resume.downloads >= 1 && resume.people >= 1);
    const saved = resume.contacts.find((c: any) => c.email === contact.email);
    assert.equal(saved.message, contact.message);
    assert.equal((await api.send('DELETE', `/api/admin/resume/contacts/${saved.id}`, undefined, admin)).status, 200);
    assert.equal((await api.send('DELETE', `/api/admin/resume/contacts/${saved.id}`, undefined, admin)).status, 404);

    const database = (await api.get('/api/admin/database', admin)).data;
    assert.ok(database.bytes > 0 && database.tables.length === 9);

    // Age this test's rows, so the cleanups below can't touch anything recent.
    const old = new Date(Date.now() - 4000 * 86_400_000);
    await db.execute('UPDATE visitor_networks SET last_seen = $1 WHERE ip IN ($2, $3)', [old, '203.0.113.7', '203.0.113.8']);
    await db.execute('UPDATE site_page_views SET created_at = $1 WHERE path = $2', [old, path]);
    await db.execute('UPDATE site_engagement SET updated_at = $1 WHERE path = $2', [old, path]);
    const cleanup = async (target: string, confirm?: boolean) => (await api.post('/api/admin/cleanup', { target, olderThanDays: 3650, confirm }, admin)).data;
    assert.deepEqual(await cleanup('ips'), { target: 'ips', olderThanDays: 3650, rows: 2, deleted: false });
    assert.equal((await list()).visitors[0].networks.length, 2);
    assert.deepEqual(await cleanup('ips', true), { target: 'ips', olderThanDays: 3650, rows: 2, deleted: true });
    assert.equal((await list()).visitors[0].networks.length, 0);
    assert.equal((await cleanup('activity', true)).rows, 2);
    assert.equal((await list()).total, 0);
    assert.equal((await cleanup('rejected-comments')).rows, 0);
    for (const body of [{ target: 'blog_comments', olderThanDays: 1 }, { target: 'ips', olderThanDays: -1 }, { target: 'ips' }]) {
      assert.equal((await api.post('/api/admin/cleanup', body, admin)).status, 400);
    }
    await db.execute("DELETE FROM resume_downloads WHERE created_at > $1", [new Date(Date.now() - 60_000)]);
  });
});
