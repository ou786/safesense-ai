/**
 * Integration tests against a real PostgreSQL database and the real Python ML
 * service. Start both before running: `npm run db:start`, `npm test`.
 * Requires the ML service on ML_SERVICE_URL (default http://localhost:8000).
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';

import { buildApp } from '../src/app';
import { initDatabase } from '../src/db/init';
import { closePool, query } from '../src/db/pool';

let app: FastifyInstance;
let workerId = 0;

const TEST_WORKER = {
  name: 'Test Worker Alpha',
  department: 'Test Engineering',
  location: 'Test Bay',
};

beforeAll(async () => {
  await initDatabase();
  app = await buildApp({ logger: false });
  await app.ready();

  const created = await app.inject({
    method: 'POST',
    url: '/api/workers',
    payload: TEST_WORKER,
  });
  expect(created.statusCode).toBe(201);
  workerId = created.json().id as number;
});

afterAll(async () => {
  await query("DELETE FROM workers WHERE name LIKE 'Test %'");
  await app.close();
  await closePool();
});

describe('health', () => {
  it('reports database and ML service connectivity', async () => {
    const response = await app.inject({ method: 'GET', url: '/health' });
    expect(response.statusCode).toBe(200);
    const body = response.json();
    expect(body.status).toBe('ok');
    expect(body.database).toBe('ok');
    expect(body.ml.status).toBe('ok');
    expect(body.ml.model_loaded).toBe(true);
  });
});

describe('workers', () => {
  it('returns the seeded workforce', async () => {
    const response = await app.inject({ method: 'GET', url: '/api/workers' });
    expect(response.statusCode).toBe(200);
    const workers = response.json();
    expect(workers.length).toBeGreaterThanOrEqual(10);
    expect(workers[0]).toHaveProperty('department');
  });

  it('returns a worker with latest telemetry and open alert count', async () => {
    const response = await app.inject({ method: 'GET', url: `/api/workers/${workerId}` });
    expect(response.statusCode).toBe(200);
    const worker = response.json();
    expect(worker.id).toBe(workerId);
    expect(worker).toHaveProperty('latest_telemetry');
    expect(worker.open_alerts).toBe(0);
  });

  it('rejects duplicate and invalid workers', async () => {
    const duplicate = await app.inject({
      method: 'POST',
      url: '/api/workers',
      payload: TEST_WORKER,
    });
    expect(duplicate.statusCode).toBe(409);

    const invalid = await app.inject({
      method: 'POST',
      url: '/api/workers',
      payload: { name: 'X' },
    });
    expect(invalid.statusCode).toBe(400);
    expect(invalid.json().error.code).toBe('validation_failed');

    const missing = await app.inject({ method: 'GET', url: '/api/workers/999999' });
    expect(missing.statusCode).toBe(404);
  });
});

describe('telemetry ingestion and alerting', () => {
  it('stores a normal reading without an alert', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/api/telemetry',
      payload: {
        worker_id: workerId,
        heart_rate: 78,
        body_temperature: 36.8,
        movement: 0.45,
        latitude: 51.5074,
        longitude: -0.1278,
      },
    });

    expect(response.statusCode).toBe(201);
    const body = response.json();
    expect(body.telemetry.id).toBeGreaterThan(0);
    expect(typeof body.telemetry.id).toBe('number');
    expect(body.telemetry.worker_id).toBe(workerId);
    expect(body.telemetry.is_anomaly).toBe(false);
    expect(body.telemetry.risk_level).toBe('low');
    expect(body.prediction.anomaly_score).toBeLessThan(0.5);
    expect(body.alert).toBeNull();

    const stored = await app.inject({
      method: 'GET',
      url: `/api/telemetry/worker/${workerId}`,
    });
    const rows = stored.json();
    expect(rows[0].id).toBe(body.telemetry.id);
    expect(rows[0].worker_name).toBe(TEST_WORKER.name);

    const latest = await app.inject({ method: 'GET', url: '/api/telemetry/latest' });
    const latestForWorker = latest.json().find((row: { worker_id: number }) => row.worker_id === workerId);
    expect(latestForWorker).toBeDefined();
  });

  it('flags a critical reading and creates an alert that can be acknowledged', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/api/telemetry',
      payload: {
        worker_id: workerId,
        heart_rate: 172,
        body_temperature: 39.8,
        movement: 0.03,
      },
    });

    expect(response.statusCode).toBe(201);
    const body = response.json();
    expect(body.telemetry.is_anomaly).toBe(true);
    expect(body.telemetry.risk_level).toBe('critical');
    expect(body.prediction.explanation).toContain('Isolation Forest');
    expect(body.alert).not.toBeNull();
    expect(body.alert.severity).toBe('critical');
    expect(body.alert.alert_type).toBe('critical_vitals');

    const alerts = await app.inject({
      method: 'GET',
      url: `/api/alerts?workerId=${workerId}&limit=10`,
    });
    expect(alerts.statusCode).toBe(200);
    const created = alerts.json().find((alert: { id: number }) => alert.id === body.alert.id);
    expect(created.worker_name).toBe(TEST_WORKER.name);
    expect(created.status).toBe('open');

    const acknowledged = await app.inject({
      method: 'PATCH',
      url: `/api/alerts/${body.alert.id}/status`,
      payload: { status: 'acknowledged' },
    });
    expect(acknowledged.statusCode).toBe(200);
    expect(acknowledged.json().status).toBe('acknowledged');

    const badStatus = await app.inject({
      method: 'PATCH',
      url: `/api/alerts/${body.alert.id}/status`,
      payload: { status: 'ignored' },
    });
    expect(badStatus.statusCode).toBe(400);
  });

  it('rejects malformed telemetry and unknown workers', async () => {
    const malformed = await app.inject({
      method: 'POST',
      url: '/api/telemetry',
      payload: { worker_id: workerId, heart_rate: 80, body_temperature: 36.7 },
    });
    expect(malformed.statusCode).toBe(400);

    const unknownWorker = await app.inject({
      method: 'POST',
      url: '/api/telemetry',
      payload: {
        worker_id: 999999,
        heart_rate: 80,
        body_temperature: 36.7,
        movement: 0.4,
      },
    });
    expect(unknownWorker.statusCode).toBe(404);
    expect(unknownWorker.json().error.code).toBe('worker_not_found');
  });
});

describe('analytics', () => {
  it('returns an overview computed from stored data', async () => {
    const response = await app.inject({ method: 'GET', url: '/api/analytics/overview' });
    expect(response.statusCode).toBe(200);
    const overview = response.json();
    expect(overview.total_workers).toBeGreaterThanOrEqual(10);
    expect(overview.anomalies_detected).toBeGreaterThanOrEqual(1);
    expect(overview.total_alerts).toBeGreaterThanOrEqual(1);
    expect(typeof overview.avg_heart_rate).toBe('number');
  });

  it('returns time-bucketed trends and risk distribution', async () => {
    const response = await app.inject({
      method: 'GET',
      url: '/api/analytics/trends?minutes=60&bucket=5',
    });
    expect(response.statusCode).toBe(200);
    const trends = response.json();
    expect(trends.points.length).toBeGreaterThan(10);
    expect(trends.points[0]).toHaveProperty('avg_heart_rate');
    expect(trends.risk_distribution).toHaveProperty('critical');
  });
});
