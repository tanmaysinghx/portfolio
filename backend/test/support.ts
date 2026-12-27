import assert from 'node:assert/strict';
import type { Config } from '../src/config.js';
import { createApp } from '../src/app.js';


export const ADMIN_TOKEN = 'test-admin-token-0123456789abcdef0123';

export function testConfig(databaseUrl = 'postgres://u:p@127.0.0.1:1/none'): Config {
  return {

    databaseUrl,
    databaseConnections: 3,
    sessionSecret: 'test-session-secret-0123456789abcdef',
    adminToken: ADMIN_TOKEN,
    visitorHashSalt: 'test-salt-0123456789',
    moderation: 'links'
  };
}

export interface Reply { status: number; headers: Headers; data: any; error?: { code: string; message: string } }

/** Starts the real app on a free port. */
export async function startApp(config: Config) {
  const app = await createApp(config, []);
  await app.listen(0, '127.0.0.1');
  const base = await app.getUrl();
  const send = async (method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<Reply> => {
    const response = await fetch(base + path, {
      method,
      headers: { ...(body === undefined ? {} : { 'content-type': 'application/json' }), ...headers },
      body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body)
    });
    const text = await response.text();
    // Every reply, in every test, must be empty or have exactly one of the two standard shapes.
    const json = text ? JSON.parse(text) : {};
    assert.deepEqual(Object.keys(json), !text ? [] : response.ok ? ['data'] : ['error'], text);
    if (json.error) {
      assert.deepEqual(Object.keys(json.error), ['code', 'message'], text);
      assert.match(json.error.code, /^[a-z_]+$/);
      assert.match(json.error.message, /\.$/);
    }
    return { status: response.status, headers: response.headers, ...json };
  };
  return {
    app,
    base,
    get: (path: string, headers?: Record<string, string>) => send('GET', path, undefined, headers),
    post: (path: string, body: unknown, headers?: Record<string, string>) => send('POST', path, body, headers),
    send
  };
}
