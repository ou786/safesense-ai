import type { PoolClient, QueryResultRow } from 'pg';

import { pool, query } from '../db/pool';
import { HttpError } from '../lib/errors';
import type {
  Alert,
  AlertType,
  CreateTelemetryInput,
  IngestResult,
  LatestTelemetry,
  MlPrediction,
  Telemetry,
} from '../types';
import { predictAnomaly } from './mlClient';
import { getWorkerById } from './workerService';

type Row<T> = T & QueryResultRow;

export interface TelemetryFilters {
  workerId?: number;
  limit?: number;
}

export async function listTelemetry(filters: TelemetryFilters): Promise<LatestTelemetry[]> {
  const { rows } = await query<Row<LatestTelemetry>>(
    `SELECT t.*, w.name AS worker_name, w.department, w.location
       FROM telemetry t
       JOIN workers w ON w.id = t.worker_id
      WHERE ($1::int IS NULL OR t.worker_id = $1)
      ORDER BY t.created_at DESC
      LIMIT $2`,
    [filters.workerId ?? null, filters.limit ?? 100],
  );
  return rows;
}

export async function listLatestTelemetry(): Promise<LatestTelemetry[]> {
  const { rows } = await query<Row<LatestTelemetry>>(
    `SELECT * FROM (
       SELECT DISTINCT ON (t.worker_id) t.*, w.name AS worker_name, w.department, w.location
         FROM telemetry t
         JOIN workers w ON w.id = t.worker_id
        ORDER BY t.worker_id, t.created_at DESC
     ) latest
     ORDER BY
       CASE risk_level WHEN 'critical' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END,
       worker_name`,
  );
  return rows;
}

export async function listWorkerTelemetry(
  workerId: number,
  limit: number,
): Promise<LatestTelemetry[]> {
  const worker = await getWorkerById(workerId);
  if (!worker) {
    throw new HttpError(404, `Worker ${workerId} not found`, 'worker_not_found');
  }
  return listTelemetry({ workerId, limit });
}

function pickAlertType(prediction: MlPrediction): AlertType {
  if (prediction.risk_level === 'critical') return 'critical_vitals';
  if (prediction.is_anomaly) return 'ml_anomaly';
  return 'elevated_vitals';
}

async function createAlertIfNotRecent(
  client: PoolClient,
  workerId: number,
  telemetry: Telemetry,
  alertType: AlertType,
  prediction: MlPrediction,
): Promise<Alert | null> {
  // Suppress duplicate alerts of the same kind for the same worker within two
  // minutes so one heat-stress episode does not create an alert every reading.
  const existing = await client.query<{ id: number }>(
    `SELECT id FROM alerts
      WHERE worker_id = $1 AND alert_type = $2 AND status <> 'resolved'
        AND created_at > now() - interval '2 minutes'
      LIMIT 1`,
    [workerId, alertType],
  );
  if (existing.rows.length > 0) {
    return null;
  }

  const { rows } = await client.query<Row<Alert>>(
    `INSERT INTO alerts (worker_id, telemetry_id, alert_type, severity, description)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING *`,
    [workerId, telemetry.id, alertType, prediction.risk_level, prediction.explanation],
  );
  return rows[0] ?? null;
}

/**
 * Core workflow: validate worker -> ML prediction -> persist telemetry and alert
 * atomically. Telemetry and its alert must never disagree about what happened.
 */
export async function ingestTelemetry(input: CreateTelemetryInput): Promise<IngestResult> {
  const worker = await getWorkerById(input.worker_id);
  if (!worker) {
    throw new HttpError(404, `Worker ${input.worker_id} not found`, 'worker_not_found');
  }

  const prediction = await predictAnomaly({
    worker_id: input.worker_id,
    heart_rate: input.heart_rate,
    body_temperature: input.body_temperature,
    movement: input.movement,
  });

  const shouldAlert =
    prediction.is_anomaly ||
    prediction.risk_level === 'high' ||
    prediction.risk_level === 'critical';

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const { rows } = await client.query<Row<Telemetry>>(
      `INSERT INTO telemetry
         (worker_id, heart_rate, body_temperature, movement, latitude, longitude,
          anomaly_score, is_anomaly, risk_level)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING *`,
      [
        input.worker_id,
        input.heart_rate,
        input.body_temperature,
        input.movement,
        input.latitude ?? null,
        input.longitude ?? null,
        prediction.anomaly_score,
        prediction.is_anomaly,
        prediction.risk_level,
      ],
    );

    const telemetry = rows[0];
    if (!telemetry) {
      throw new HttpError(500, 'Failed to persist telemetry');
    }

    const alert = shouldAlert
      ? await createAlertIfNotRecent(client, worker.id, telemetry, pickAlertType(prediction), prediction)
      : null;

    await client.query('COMMIT');
    return { telemetry, prediction, alert };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
