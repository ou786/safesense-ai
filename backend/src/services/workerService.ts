import type { QueryResultRow } from 'pg';

import { query } from '../db/pool';
import { HttpError } from '../lib/errors';
import type { CreateWorkerInput, LatestTelemetry, Worker } from '../types';

type Row<T> = T & QueryResultRow;

export async function listWorkers(): Promise<Worker[]> {
  const { rows } = await query<Row<Worker>>(
    'SELECT id, name, department, location, created_at FROM workers ORDER BY name',
  );
  return rows;
}

export async function getWorkerById(id: number): Promise<Worker | null> {
  const { rows } = await query<Row<Worker>>(
    'SELECT id, name, department, location, created_at FROM workers WHERE id = $1',
    [id],
  );
  return rows[0] ?? null;
}

export interface WorkerDetails extends Worker {
  latest_telemetry: LatestTelemetry | null;
  open_alerts: number;
}

export async function getWorkerDetails(id: number): Promise<WorkerDetails | null> {
  const worker = await getWorkerById(id);
  if (!worker) return null;

  const latest = await query<Row<LatestTelemetry>>(
    `SELECT t.*, w.name AS worker_name, w.department, w.location
       FROM telemetry t
       JOIN workers w ON w.id = t.worker_id
      WHERE t.worker_id = $1
      ORDER BY t.created_at DESC
      LIMIT 1`,
    [id],
  );

  const openAlerts = await query<{ count: number }>(
    "SELECT count(*)::int AS count FROM alerts WHERE worker_id = $1 AND status <> 'resolved'",
    [id],
  );

  return {
    ...worker,
    latest_telemetry: latest.rows[0] ?? null,
    open_alerts: openAlerts.rows[0]?.count ?? 0,
  };
}

export async function createWorker(input: CreateWorkerInput): Promise<Worker> {
  try {
    const { rows } = await query<Row<Worker>>(
      `INSERT INTO workers (name, department, location)
       VALUES ($1, $2, $3)
       RETURNING id, name, department, location, created_at`,
      [input.name, input.department, input.location],
    );
    const worker = rows[0];
    if (!worker) throw new HttpError(500, 'Failed to create worker');
    return worker;
  } catch (error) {
    if ((error as { code?: string }).code === '23505') {
      throw new HttpError(409, `A worker named "${input.name}" already exists`, 'worker_exists');
    }
    throw error;
  }
}
