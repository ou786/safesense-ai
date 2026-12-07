import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import { query } from './pool';
import { seedWorkers } from './seed';

const schemaPath = fileURLToPath(new URL('./schema.sql', import.meta.url));

export interface InitResult {
  seededWorkers: number;
}

/** Apply the idempotent schema and seed the worker roster on a fresh database. */
export async function initDatabase(): Promise<InitResult> {
  const schema = await readFile(schemaPath, 'utf8');
  await query(schema);
  const seededWorkers = await seedWorkers();
  return { seededWorkers };
}
