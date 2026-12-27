// What the API does with no database: nothing here needs Postgres.
import assert from 'node:assert/strict';
import { scryptSync } from 'node:crypto';
import { after, before, test } from 'node:test';
import { AdminSessionService } from '../src/admin/admin-session.service.js';
import { ADMIN_TOKEN, startApp, testConfig } from './support.js';

let api: Awaited<ReturnType<typeof startApp>>;
before(async () => { api = await startApp(testConfig()); });
after(() => api.app.close());

test('answers 503 to every read, and never lets it be cached', async () => {
  for (const path of ['/api/health', '/api/insights', '/api/stats?slug=post', '/api/comments?slug=post']) {
    const reply = await api.get(path);
    assert.equal(reply.status, 503, path);
    assert.equal(reply.headers.get('cache-control'), 'no-store', path);
    assert.equal(reply.headers.get('cdn-cache-control'), null, path);
    assert.equal(reply.headers.get('x-powered-by'), null);
    assert.equal(reply.headers.get('retry-after'), '5');
    assert.equal(reply.error?.code, 'unavailable');
  }
});

test('rejects other sites, non-JSON and malformed bodies', async () => {
  const like = { slug: 'post', action: 'like' };
  assert.equal((await api.post('/api/stats', like, { origin: 'https://evil.test' })).status, 403);
  assert.equal((await api.post('/api/stats', like, { origin: api.base })).status, 503); // allowed as far as the database
  assert.equal((await api.post('/api/stats', 'x', { 'content-type': 'text/plain' })).status, 415);
  assert.deepEqual((await api.post('/api/stats', '{nope')).error, { code: 'invalid_request', message: 'The request body is not valid JSON.' });
  assert.equal((await api.post('/api/stats', [])).status, 400);
  assert.equal((await api.post('/api/stats', { slug: 'x'.repeat(20_000) })).status, 413);
  assert.deepEqual((await api.get('/nope')).error, { code: 'not_found', message: 'Not found.' });
});

test('validates input before touching the database', async () => {
  assert.equal((await api.get('/api/stats?slug=bad_slug')).status, 400);
  assert.equal((await api.get('/api/stats?slug=a&slug=b')).status, 400);
  const bad: [string, object][] = [
    ['/api/stats', { slug: 'post', action: 'share', channel: 'fax' }],
    ['/api/stats', { slug: 'post', action: 'explode' }],
    ['/api/comments', { slug: 'post', name: '', body: 'hello' }],
    ['/api/comments', { slug: 'post', name: 'A', body: 'x'.repeat(1001) }],
    ['/api/comments', { slug: 'post', name: 'A' }],
    ['/api/track', { type: 'pageview', path: 'nope' }],
    ['/api/track', { type: 'engagement', path: '/', seconds: 999 }],
    ['/api/track', { type: 'click', path: '/' }],
    ['/api/resume/download', { source: 'email' }],
    ['/api/resume/contact', { name: ' ', email: '' }],
    ['/api/resume/contact', { email: 'not-an-email' }],
    ['/api/resume/contact', { name: 'x'.repeat(61) }]
  ];
  for (const [path, body] of bad) assert.equal((await api.post(path, body)).status, 400, JSON.stringify(body));
});

test('new visitors get a cookie even when the database is down', async () => {
  const body = { slug: 'post', action: 'view' };
  const fresh = await api.post('/api/stats', body);
  assert.match(fresh.headers.get('set-cookie')!, /^visitor_id=[0-9a-f-]{36}; SameSite=Lax; Path=\/api; Max-Age=31536000; HttpOnly; Secure$/);
  const id = '3f1c8a3e-7b2d-4c1e-9a5f-1d2e3f4a5b6c';
  assert.equal((await api.post('/api/stats', body, { cookie: `visitor_id=${id}` })).headers.get('set-cookie'), null);

});

test('honours Do Not Track, and the honeypot never reaches the database', async () => {
  assert.equal((await api.post('/api/track', { type: 'pageview', path: '/' }, { dnt: '1' })).status, 204);
  assert.equal((await api.post('/api/resume/download', { source: 'hero' }, { dnt: '1' })).status, 204);
  assert.equal((await api.post('/api/resume/contact', { name: 'Bot', website: 'http://spam' })).status, 201);
  const bot = await api.post('/api/comments', { slug: 'post', name: 'Bot', body: 'buy now', website: 'http://spam' });
  assert.equal(bot.status, 201);
  assert.equal(bot.data.status, 'pending');
});

test('every dashboard route needs a session', async () => {
  const id = '01890000-0000-7000-8000-000000000000';
  for (const path of ['', '/visitors', '/resume', '/database']) assert.equal((await api.get(`/api/admin${path}`)).status, 401, path);
  assert.equal((await api.post('/api/admin/cleanup', { target: 'ips', olderThanDays: 0, confirm: true })).status, 401);
  assert.equal((await api.send('DELETE', `/api/admin/resume/contacts/${id}`)).status, 401);
});

test('ADMIN_PASSWORD_HASH replaces the built-in password', async () => {
  const salt = '0123456789abcdef0123456789abcdef';
  const other = await startApp({ ...testConfig(), adminPasswordHash: `${salt}:${scryptSync('a new password', salt, 64).toString('hex')}` });
  const login = (password: string) => other.post('/api/admin', { email: 'tanmaysinghx@gmail.com', password });
  assert.equal((await login('a new password')).status, 200);
  assert.equal((await login('wrong')).status, 401);
  await other.app.close();
});

test('dashboard sessions are signed, expire, and can be cleared', async () => {
  const sessions = api.app.get(AdminSessionService);
  const now = Math.floor(Date.now() / 1000);
  const withToken = (token: string) => api.get('/api/admin', { cookie: `portfolio_admin=${token}` });
  const good = sessions.issue(now + 60);
  assert.equal((await withToken(good)).status, 503); // past the session check, then no database
  assert.equal((await withToken(good.slice(0, -4) + '0000')).status, 401);
  assert.equal((await withToken(sessions.issue(now - 1))).status, 401);
  assert.equal((await api.get('/api/admin')).status, 401);
  assert.match((await api.post('/api/admin', { action: 'logout' })).headers.get('set-cookie')!, /Max-Age=0/);
});

test('sign-in refuses wrong passwords and slows guessing', async () => {
  const attempt = () => api.post('/api/admin', { email: 'tanmaysinghx@gmail.com', password: 'wrong' });
  for (let i = 0; i < 10; i++) assert.equal((await attempt()).status, 401);
  const blocked = await attempt();
  assert.equal(blocked.status, 429);
  assert.equal(blocked.headers.get('retry-after'), '60');
});

test('moderation needs the bearer token', async () => {
  const path = '/api/v1/admin/comments';
  assert.equal((await api.get(path)).status, 401);
  assert.equal((await api.get(path, { authorization: 'Bearer wrong' })).status, 401);
  assert.equal((await api.get(path, { authorization: `Bearer ${ADMIN_TOKEN}` })).status, 503);
});
