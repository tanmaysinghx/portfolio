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

export interface Reply { status: number; headers: Headers; body: any }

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
    return { status: response.status, headers: response.headers, body: text ? JSON.parse(text) : null };
  };
  return {
    app,
    base,
    get: (path: string, headers?: Record<string, string>) => send('GET', path, undefined, headers),
    post: (path: string, body: unknown, headers?: Record<string, string>) => send('POST', path, body, headers),
    send
  };
}
