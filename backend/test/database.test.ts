// End-to-end against Postgres. Runs only when TEST_DATABASE_URL is set; rows use zz-test-* slugs and are deleted.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, describe, test } from 'node:test';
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
    await react(a, { action: 'like' });
    await react(a, { action: 'like' });
    await react(a, { action: 'share', channel: 'x' });
    const last = await react(a, { action: 'share', channel: 'copy' });
    assert.equal(last.status, 200);
    const expected = { views: 2, likes: 1, shares: 2, comments: 0, configured: true };
    assert.deepEqual(last.body, expected);
    assert.deepEqual((await api.get(`/api/stats?slug=${slug}`)).body, expected);
  });

  test('comments publish, dedupe, hold links, rate limit and can be moderated', async () => {
    const slug = slugFor('comments');
    const visitor = randomUUID();
    const comment = (name: string, body: string) => api.post('/api/comments', { slug, name, body, website: '' }, as(visitor));

    const first = await comment(' Asha ', 'Great post! 👏');
    assert.equal(first.status, 201);
    assert.equal(first.body.status, 'published');
    assert.equal(first.body.comment.name, 'Asha');
    assert.ok(Math.abs(Date.parse(first.body.comment.createdAt) - Date.now()) < 60_000);

    assert.equal((await comment('Asha', 'Great post! 👏')).body.comment.id, first.body.comment.id);
    const held = await comment('Bot', 'cheap https://spam.example');
    assert.equal(held.body.status, 'pending');
    await comment('Asha', 'One more thought');
    const limited = await comment('Asha', 'And another');
    assert.equal(limited.status, 429);
    assert.equal(limited.headers.get('retry-after'), '600');

    const listed = (await api.get(`/api/comments?slug=${slug}`)).body.comments;
    assert.deepEqual(listed.map((c: any) => c.body), ['Great post! 👏', 'One more thought']);
    assert.deepEqual(listed[0], first.body.comment);

    const auth = { authorization: `Bearer ${ADMIN_TOKEN}` };
    const queue = await api.get(`/api/v1/admin/comments?slug=${slug}`, auth);
    assert.deepEqual(queue.body.comments.map((c: any) => c.id), [held.body.comment.id]);
    assert.equal(queue.body.nextCursor, null);
    const page = await api.get(`/api/v1/admin/comments?slug=${slug}&status=published&limit=1`, auth);
    assert.equal(page.body.nextCursor, first.body.comment.id);
    const next = await api.get(`/api/v1/admin/comments?slug=${slug}&status=published&limit=1&after=${page.body.nextCursor}`, auth);
    assert.equal(next.body.comments[0].body, 'One more thought');

    const path = `/api/v1/admin/comments/${held.body.comment.id}`;
    for (let i = 0; i < 2; i++) assert.equal((await api.send('PATCH', path, { status: 'published' }, auth)).status, 200);
    assert.equal((await api.get(`/api/stats?slug=${slug}`)).body.comments, 3);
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

    const { status, body } = await api.get('/api/insights');
    assert.equal(status, 200);
    assert.equal(body.configured, true);
    assert.ok(body.site.pageViews >= 1 && body.site.readingSeconds >= 50);
    for (const value of Object.values(body.site)) assert.ok(Number.isSafeInteger(value));
    assert.deepEqual(body.posts.find((p: any) => p.slug === slug),
      { slug, views: 0, likes: 1, shares: 0, comments: 0, readers: 1, readingSeconds: 50, avgReadSeconds: 50 });
    const [{ n }] = await db.rows<{ n: number }>('SELECT COUNT(*)::int AS n FROM site_page_views WHERE path = $1', [path]);
    assert.equal(n, 1);
  });
});
