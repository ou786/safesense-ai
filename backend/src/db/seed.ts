import { query } from './pool';

export const SEED_WORKERS = [
  { name: 'Aisha Rahman', department: 'Assembly Line A', location: 'Plant 1 - Bay A' },
  { name: 'Marcus Chen', department: 'Assembly Line B', location: 'Plant 1 - Bay B' },
  { name: 'Elena Petrova', department: 'Furnace Operations', location: 'Plant 1 - Furnace Hall' },
  { name: 'Daniel Okafor', department: 'Maintenance', location: 'Plant 1 - Service Corridor' },
  { name: 'Sofia Alvarez', department: 'Quality Control', location: 'Plant 1 - QC Lab' },
  { name: 'Hiroshi Tanaka', department: 'Warehouse', location: 'Warehouse North' },
  { name: 'Fatima Al-Sayed', department: 'Chemical Storage', location: 'Plant 2 - Chemical Wing' },
  { name: 'Liam O’Connor', department: 'Loading Dock', location: 'Loading Dock 3' },
  { name: 'Priya Nair', department: 'Packaging', location: 'Plant 2 - Packaging Line' },
  { name: 'Carlos Mendes', department: 'Control Room', location: 'Plant 1 - Control Room' },
] as const;

export async function seedWorkers(): Promise<number> {
  const { rows } = await query<{ count: number }>('SELECT count(*)::int AS count FROM workers');
  if ((rows[0]?.count ?? 0) > 0) {
    return 0;
  }

  for (const worker of SEED_WORKERS) {
    await query(
      'INSERT INTO workers (name, department, location) VALUES ($1, $2, $3) ON CONFLICT (name) DO NOTHING',
      [worker.name, worker.department, worker.location],
    );
  }
  return SEED_WORKERS.length;
}
