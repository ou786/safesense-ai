/**
 * Local development PostgreSQL without Docker.
 *
 * Runs real PostgreSQL binaries (via the embedded-postgres package) on
 * 127.0.0.1:55432 with a persistent data directory at backend/.pgdata.
 * Prefer docker-compose when available; this exists so the project can run on
 * machines without Docker, and the backend still talks to a genuine Postgres.
 */
import { existsSync } from 'node:fs';
import path from 'node:path';

import EmbeddedPostgres from 'embedded-postgres';

const port = Number(process.env.PG_PORT ?? 55432);
const user = process.env.PG_USER ?? 'safesense';
const password = process.env.PG_PASSWORD ?? 'safesense';
const database = process.env.PG_DATABASE ?? 'safesense';
const dataDir = path.resolve(process.env.PG_DATA_DIR ?? './.pgdata');

const postgres = new EmbeddedPostgres({
  databaseDir: dataDir,
  user,
  password,
  port,
  persistent: true,
  autoRehydrateSymlinks: true,
});

async function main(): Promise<void> {
  if (!existsSync(path.join(dataDir, 'PG_VERSION'))) {
    console.log(`Initialising PostgreSQL cluster in ${dataDir}`);
    await postgres.initialise();
  }

  await postgres.start();
  try {
    await postgres.createDatabase(database);
    console.log(`Created database "${database}"`);
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (code !== '42P04') {
      throw error; // 42P04 = duplicate_database
    }
  }

  console.log(
    `PostgreSQL is ready at postgresql://${user}@localhost:${port}/${database}\n` +
      'Press Ctrl+C to stop.',
  );

  let stopping = false;
  const shutdown = async (signal: string) => {
    if (stopping) return;
    stopping = true;
    console.log(`\n${signal} received - stopping PostgreSQL`);
    try {
      await postgres.stop();
    } finally {
      process.exit(0);
    }
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  setInterval(() => undefined, 60_000);
}

main().catch((error) => {
  console.error('Failed to start local PostgreSQL:', error);
  process.exit(1);
});
