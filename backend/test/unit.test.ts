import assert from 'node:assert/strict';
import { test } from 'node:test';
import { uuidv7 } from '../src/blog/comments.service.js';
import { blogSlug, containsLink, isSlug, requireCommentBody, requireCommentName, requireSitePath } from '../src/common/validate.js';
import { VisitorService } from '../src/common/visitor.service.js';
import { loadConfig } from '../src/config.js';
import { connection } from '../src/database/database.service.js';
import { ispName, readNetwork } from '../src/site/network.service.js';
import { byMostRead, type PostInsight } from '../src/site/insights.service.js';
import { testConfig } from './support.js';

test('slugs', () => {
  assert.ok(isSlug('one-line-broke-the-internet'));
  for (const bad of ['', '-x', 'Upper', 'a/b', 'a b', 'a'.repeat(101), 7, undefined]) assert.ok(!isSlug(bad), String(bad));
});

test('site paths are normalized', () => {
  assert.equal(requireSitePath('/'), '/');
  assert.equal(requireSitePath('/Blog/Post-1/?utm=x#h'), '/blog/post-1');
  for (const bad of ['', 'blog', '//evil', '/a/../b', '/a b', '/<script>', '/a/b/c/d/e/f']) assert.throws(() => requireSitePath(bad), bad);
});

test('only post pages count as reading a post', () => {
  assert.equal(blogSlug('/blog/some-post'), 'some-post');
  for (const other of ['/', '/blog', '/blog/topic/kafka']) assert.equal(blogSlug(other), '');
});

test('comment text is cleaned and measured in characters', () => {
  assert.equal(requireCommentName('  Asha\u0007 '), 'Asha');
  assert.equal(requireCommentBody('hi\r\n\r\n\r\n\r\nthere'), 'hi\n\nthere');
  assert.equal(requireCommentName('😀'.repeat(60)), '😀'.repeat(60));
  assert.throws(() => requireCommentName('n'.repeat(61)));
  assert.throws(() => requireCommentName('   '));
  assert.throws(() => requireCommentBody(' a '));
  assert.throws(() => requireCommentBody('x'.repeat(1001)));
});

test('links are detected', () => {
  assert.ok(containsLink('visit HTTPS://spam.example'));
  assert.ok(containsLink('www.example.com'));
  assert.ok(!containsLink('Great post on caching!'));
});

test('visitor ids are stored as a salted hash', () => {
  // printf '%s' 'salt:3f1c8a3e-7b2d-4c1e-9a5f-1d2e3f4a5b6c' | sha256sum, with the test salt
  const visitors = new VisitorService(testConfig());
  assert.equal(visitors.hash('3F1C8A3E-7B2D-4C1E-9A5F-1D2E3F4A5B6C'), 'df9f370edc3d890a3ad6aa2eabe340d991b5dc9b637163f5546f6f5acd773237');
});

test('comment ids sort by time', () => {
  assert.match(uuidv7(1), /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.ok(uuidv7(1_700_000_000_000) < uuidv7(1_700_000_000_001));
});

test('ranking prefers readers, then time, then views', () => {
  const p = (slug: string, readers: number, readingSeconds: number, views: number): PostInsight =>
    ({ slug, visitors: readers, readers, readingSeconds, views, likes: 0, shares: 0, comments: 0, avgReadSeconds: 0 });
  const posts = [p('a', 1, 900, 50), p('b', 3, 100, 1), p('c', 1, 900, 80), p('d', 0, 0, 500)];
  assert.deepEqual(posts.sort(byMostRead).map(x => x.slug), ['b', 'c', 'a', 'd']);
});


test('a custom database CA is always verified', () => {
  const databaseUrl = 'postgres://u:p%40ss@h:5/db?sslmode=require';
  assert.deepEqual(connection({ databaseUrl }), { connectionString: databaseUrl });
  assert.deepEqual(connection({ databaseUrl, databaseCa: 'PEM' }),
    { connectionString: 'postgres://u:p%40ss@h:5/db', ssl: { ca: 'PEM', rejectUnauthorized: true } });
  const env = { DATABASE_URL: databaseUrl, SESSION_SECRET: 'k'.repeat(32), VISITOR_HASH_SALT: 's'.repeat(16) };
  assert.equal(loadConfig({ ...env, DATABASE_CA: 'a\\nb\n' }).databaseCa, 'a\nb');
  assert.equal(loadConfig(env).databaseCa, undefined);
});

test('config refuses missing or short secrets', () => {
  const env = { DATABASE_URL: 'postgresql://u:p@h/db', SESSION_SECRET: 'k'.repeat(32), VISITOR_HASH_SALT: 's'.repeat(16) };
  assert.equal(loadConfig(env).moderation, 'links');
  assert.throws(() => loadConfig({ ...env, DATABASE_URL: 'mysql://u:p@h/db' }), /postgres/);
  assert.throws(() => loadConfig({ ...env, SESSION_SECRET: 'short' }), /at least 32/);
  assert.throws(() => loadConfig({ ...env, VISITOR_HASH_SALT: undefined }), /required/);
  assert.throws(() => loadConfig({ ...env, COMMENT_MODERATION: 'maybe' }));
});

test('visitor networks come from the request headers', () => {
  const read = (headers: Record<string, string>, remoteAddress = '') => readNetwork({ headers, socket: { remoteAddress } } as never);
  assert.deepEqual(
    read({ 'x-real-ip': '203.0.113.9', 'x-vercel-ip-country': 'BR', 'x-vercel-ip-country-region': 'SP', 'x-vercel-ip-city': 'S%C3%A3o%20Paulo', 'x-vercel-ip-as-number': '64500' }),
    { ip: '203.0.113.9', country: 'BR', region: 'SP', city: 'São Paulo', asn: 64500 }
  );
  assert.deepEqual(read({}, '::ffff:127.0.0.1'), { ip: '127.0.0.1', country: '', region: '', city: '', asn: null });
  assert.equal(read({ 'x-real-ip': '<script>' }), null);
  assert.equal(ispName('24560 | IN | apnic | 2006-02-13 | AIRTELBROADBAND-AS-AP - Bharti Airtel Ltd., Telemedia Services, IN'), 'Bharti Airtel Ltd., Telemedia Services');
  assert.equal(ispName('15169 | US | arin | 2000-03-30 | GOOGLE, US'), 'GOOGLE');
  assert.equal(ispName(''), '');
});
