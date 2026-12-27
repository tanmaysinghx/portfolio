
/** When a new comment is held for review: never, when it contains a link, or always. */
export type Moderation = 'off' | 'links' | 'all';

export interface Config {
  databaseUrl: string;
  /** The provider's own CA certificate (PEM), for databases not signed by a public one, such as Aiven. */
  databaseCa?: string;
  databaseConnections: number;
  /** Signs admin dashboard sessions. */
  sessionSecret: string;
  /** Bearer token for /api/v1/admin/*. Those routes answer 404 when it is unset. */
  adminToken?: string;
  /** Mixed into visitor ids before hashing, so the database alone can't link rows to cookies. */
  visitorHashSalt: string;
  moderation: Moderation;
}

/** Injection token for Config. */
export const CONFIG = Symbol('CONFIG');


export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {

  const moderation = (env['COMMENT_MODERATION'] || 'links').toLowerCase();
  if (moderation !== 'off' && moderation !== 'links' && moderation !== 'all') {
    throw new Error('COMMENT_MODERATION must be off, links or all');
  }
  const databaseUrl = secret(env, 'DATABASE_URL', 1);
  if (!/^postgres(ql)?:\/\//.test(databaseUrl)) throw new Error('DATABASE_URL must start with postgres:// or postgresql://');
  // Per function instance. Small, because Vercel can run many at once.
  const databaseConnections = Number(env['DB_MAX_CONNECTIONS'] || 3);
  if (!Number.isInteger(databaseConnections) || databaseConnections < 1) throw new Error('DB_MAX_CONNECTIONS must be a positive number');

  return {
    databaseUrl,
    databaseCa: env['DATABASE_CA']?.replace(/\\n/g, '\n').trim() || undefined, // accepts one-line PEMs with \n
    databaseConnections,
    sessionSecret: secret(env, 'SESSION_SECRET', 32),
    adminToken: env['ADMIN_TOKEN'] ? secret(env, 'ADMIN_TOKEN', 32) : undefined,
    visitorHashSalt: secret(env, 'VISITOR_HASH_SALT', 16),
    moderation
  };
}

function secret(env: NodeJS.ProcessEnv, name: string, minLength: number): string {
  const value = env[name];
  if (!value) throw new Error(`${name} is required`);
  if (value.length < minLength) throw new Error(`${name} must be at least ${minLength} characters`);
  return value;
}
