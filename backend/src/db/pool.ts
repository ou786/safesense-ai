import pg from 'pg';

import { config } from '../config';

const { Pool, types } = pg;

// BIGINT (OID 20) values such as telemetry.id arrive as strings by default.
// Our ids stay far below 2^53, so parsing them as numbers is safe and keeps
// the API JSON consistent.
types.setTypeParser(types.builtins.INT8, (value: string) => Number(value));

// A connection string that asks for TLS (Neon, Render external URLs, Supabase)
// is honoured even when DATABASE_SSL is not set explicitly.
const urlRequestsSsl = /[?&]sslmode=(require|verify-ca|verify-full)/i.test(config.databaseUrl);

export const pool = new Pool({
  connectionString: config.databaseUrl,
  ssl: config.databaseSsl || urlRequestsSsl ? { rejectUnauthorized: false } : undefined,
  // Free managed PostgreSQL plans allow very few connections; stay modest.
  max: config.nodeEnv === 'production' ? 5 : 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 10_000,
});

pool.on('error', (error) => {
  // An idle client failed; the pool will replace it. Never crash the process.
  console.error(JSON.stringify({ level: 'error', msg: 'postgres_idle_client_error', error: error.message }));
});

export async function query<T extends pg.QueryResultRow>(
  text: string,
  params: unknown[] = [],
): Promise<pg.QueryResult<T>> {
  return pool.query<T>(text, params as never[]);
}

export async function closePool(): Promise<void> {
  await pool.end();
}
