import type { QueryResultRow } from 'pg';

import { query } from '../db/pool';
import { HttpError } from '../lib/errors';
import type { Alert, AlertSeverity, AlertStatus } from '../types';

type Row<T> = T & QueryResultRow;

export interface AlertFilters {
  status?: AlertStatus;
  severity?: AlertSeverity;
  workerId?: number;
  limit?: number;
}

export async function listAlerts(filters: AlertFilters): Promise<Alert[]> {
  const { rows } = await query<Row<Alert>>(
    `SELECT a.*, w.name AS worker_name, w.department, w.location
       FROM alerts a
       JOIN workers w ON w.id = a.worker_id
      WHERE ($1::text IS NULL OR a.status = $1)
        AND ($2::text IS NULL OR a.severity = $2)
        AND ($3::int IS NULL OR a.worker_id = $3)
      ORDER BY
        CASE a.severity WHEN 'critical' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END,
        a.created_at DESC
      LIMIT $4`,
    [filters.status ?? null, filters.severity ?? null, filters.workerId ?? null, filters.limit ?? 100],
  );
  return rows;
}

export async function updateAlertStatus(id: number, status: AlertStatus): Promise<Alert> {
  const { rows } = await query<Row<Alert>>(
    `WITH updated AS (
       UPDATE alerts SET status = $2 WHERE id = $1 RETURNING *
     )
     SELECT u.*, w.name AS worker_name, w.department, w.location
       FROM updated u
       JOIN workers w ON w.id = u.worker_id`,
    [id, status],
  );

  const alert = rows[0];
  if (!alert) {
    throw new HttpError(404, `Alert ${id} not found`, 'alert_not_found');
  }
  return alert;
}
