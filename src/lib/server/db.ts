import { Pool } from 'pg';

declare global {
  var __nxhPgPool: Pool | undefined;
  var __nxhSchemaPromise: Promise<void> | undefined;
}

export function getDatabaseUrl(): string | null {
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL || '';
  return url.trim().length > 0 ? url.trim() : null;
}

export function isDatabaseConfigured(): boolean {
  return getDatabaseUrl() !== null;
}

export function getPool(): Pool {
  const connectionString = getDatabaseUrl();
  if (!connectionString) {
    throw new Error('DATABASE_URL is not configured.');
  }

  if (!globalThis.__nxhPgPool) {
    const isLocal =
      connectionString.includes('localhost') || connectionString.includes('127.0.0.1');
    globalThis.__nxhPgPool = new Pool({
      connectionString,
      max: 5,
      ssl: isLocal ? undefined : { rejectUnauthorized: false },
    });
  }

  return globalThis.__nxhPgPool;
}

export async function ensureSchema(): Promise<void> {
  if (!isDatabaseConfigured()) return;

  if (!globalThis.__nxhSchemaPromise) {
    globalThis.__nxhSchemaPromise = (async () => {
      const pool = getPool();
      await pool.query(`
        CREATE TABLE IF NOT EXISTS nxh_users (
          username TEXT PRIMARY KEY,
          display_name TEXT NOT NULL,
          avatar_url TEXT NOT NULL,
          password_hash TEXT NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);
      await pool.query(`
        CREATE TABLE IF NOT EXISTS nxh_attempts (
          id TEXT NOT NULL,
          username TEXT NOT NULL REFERENCES nxh_users(username) ON DELETE CASCADE,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          payload JSONB NOT NULL,
          PRIMARY KEY (username, id)
        );
      `);
      await pool.query(`
        CREATE INDEX IF NOT EXISTS idx_nxh_attempts_username_created_at
        ON nxh_attempts (username, created_at DESC);
      `);
    })().catch((err) => {
      globalThis.__nxhSchemaPromise = undefined;
      throw err;
    });
  }

  await globalThis.__nxhSchemaPromise;
}
