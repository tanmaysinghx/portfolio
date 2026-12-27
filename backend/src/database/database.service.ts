import { Inject, Injectable, Logger, OnApplicationShutdown } from '@nestjs/common';
import { readdir, readFile } from 'node:fs/promises';
import pg from 'pg';
import { StorageUnavailableError } from '../common/api-error.js';
import { CONFIG, type Config } from '../config.js';

type Param = string | number | Date | string[] | null;

// dist/src/database -> backend/migrations
const MIGRATIONS = new URL('../../../migrations/', import.meta.url);
/** Any fixed number: instances that want to migrate queue on it. */
const MIGRATION_LOCK = 7_402_611;

/** Postgres pool. Migrations run before the first query, so a deploy needs no extra step. */
@Injectable()
export class DatabaseService implements OnApplicationShutdown {
  private readonly logger = new Logger('Database');
  private readonly pool: pg.Pool;
  private migrated?: Promise<void>;

  constructor(@Inject(CONFIG) config: Config) {
    this.pool = new pg.Pool({
      ...connection(config),
      max: config.databaseConnections,
      connectionTimeoutMillis: 4000,
      query_timeout: 4000,
      idleTimeoutMillis: 10_000
    });
    // An idle connection can drop at any time. The pool replaces it, but without a listener it would crash the process.
    this.pool.on('error', error => this.logger.warn(`idle connection lost: ${error.message}`));
  }

  async onApplicationShutdown(): Promise<void> {
    await this.pool.end();
  }

  async rows<T>(sql: string, params: Param[] = []): Promise<T[]> {
    return (await this.run(sql, params)).rows as T[];
  }

  /** Runs a write and returns how many rows it changed. */
  async execute(sql: string, params: Param[] = []): Promise<number> {
    return (await this.run(sql, params)).rowCount ?? 0;
  }

  private async run(sql: string, params: Param[]): Promise<pg.QueryResult> {
    try {
      // Concurrent requests share one attempt; after a failure, the next request tries again.
      this.migrated ??= this.migrate().catch(error => { this.migrated = undefined; throw error; });
      await this.migrated;
      return await this.pool.query(sql, params).catch(error => {
        if (!isStaleConnection(error)) throw error;
        return this.pool.query(sql, params);
      });
    } catch (error) {
      // Driver messages can contain hostnames or SQL, so they go to the log only.
      const { code, message } = error as { code?: string; message?: string };
      this.logger.error([code, message].filter(Boolean).join(' '));
      throw new StorageUnavailableError();
    }
  }

  /** Runs each migrations/*.sql file once, in name order. */
  private async migrate(): Promise<void> {
    const files = (await readdir(MIGRATIONS)).filter(name => name.endsWith('.sql')).sort();
    const client = await this.pool.connect();
    let failure: Error | undefined;
    try {
      const { rows } = await client.query("SELECT to_regclass('schema_migrations') IS NOT NULL AS exists");
      if (rows[0].exists && !(await pending(client, files)).length) return;

      // All or nothing. The lock ends with the transaction, which also works through a connection pooler.
      await client.query('BEGIN');
      await client.query('SELECT pg_advisory_xact_lock($1)', [MIGRATION_LOCK]);
      await client.query('CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
      for (const name of await pending(client, files)) {
        await client.query(await readFile(new URL(name, MIGRATIONS), 'utf8'));
        await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [name]);
        this.logger.log(`applied ${name}`);
      }
      await client.query('COMMIT');
    } catch (error) {
      failure = error as Error;
      throw error;
    } finally {
      client.release(failure); // after a failure, closes the connection, which rolls back
    }
  }
}

/** With a custom CA, the server must present a certificate signed by it, for the right hostname. */
export function connection({ databaseUrl, databaseCa }: Pick<Config, 'databaseUrl' | 'databaseCa'>): pg.PoolConfig {
  if (!databaseCa) return { connectionString: databaseUrl };
  // The driver ignores `ssl` when the URL has its own sslmode.
  const url = new URL(databaseUrl);
  url.searchParams.delete('sslmode');
  return { connectionString: url.href, ssl: { ca: databaseCa, rejectUnauthorized: true } };
}

async function pending(client: pg.PoolClient, files: string[]): Promise<string[]> {
  const { rows } = await client.query<{ name: string }>('SELECT name FROM schema_migrations');
  const done = new Set(rows.map(row => row.name));
  return files.filter(name => !done.has(name));
}

/** The pooled connection died while the function was asleep, or the server closed it. */
function isStaleConnection(error: { code?: string; message?: string }): boolean {
  return ['ECONNRESET', 'EPIPE', '57P01'].includes(error.code ?? '') || error.message === 'Connection terminated unexpectedly';
}
