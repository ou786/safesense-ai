import type { FastifyPluginAsync } from 'fastify';

import {
  createTelemetryBody,
  telemetryQuery,
  workerIdParams,
  workerTelemetryQuery,
} from '../schemas/telemetry';
import {
  ingestTelemetry,
  listLatestTelemetry,
  listTelemetry,
  listWorkerTelemetry,
} from '../services/telemetryService';
import type { CreateTelemetryInput } from '../types';

export const telemetryRoutes: FastifyPluginAsync = async (app) => {
  app.post<{ Body: CreateTelemetryInput }>(
    '/api/telemetry',
    { schema: { body: createTelemetryBody } },
    async (request, reply) => {
      const startedAt = Date.now();
      const result = await ingestTelemetry(request.body);

      request.log.info(
        {
          worker_id: result.telemetry.worker_id,
          telemetry_id: result.telemetry.id,
          heart_rate: result.telemetry.heart_rate,
          body_temperature: result.telemetry.body_temperature,
          movement: result.telemetry.movement,
          anomaly_score: result.telemetry.anomaly_score,
          is_anomaly: result.telemetry.is_anomaly,
          risk_level: result.telemetry.risk_level,
          alert_id: result.alert?.id ?? null,
          alert_suppressed:
            result.alert === null &&
            (result.prediction.is_anomaly ||
              result.prediction.risk_level === 'high' ||
              result.prediction.risk_level === 'critical'),
          duration_ms: Date.now() - startedAt,
        },
        'telemetry_ingested',
      );

      reply.code(201);
      return result;
    },
  );

  app.get<{ Querystring: { workerId?: number; limit?: number } }>(
    '/api/telemetry',
    { schema: { querystring: telemetryQuery } },
    async (request) =>
      listTelemetry({
        workerId: request.query.workerId,
        limit: request.query.limit ?? 100,
      }),
  );

  app.get('/api/telemetry/latest', async () => listLatestTelemetry());

  app.get<{ Params: { workerId: number }; Querystring: { limit?: number } }>(
    '/api/telemetry/worker/:workerId',
    { schema: { params: workerIdParams, querystring: workerTelemetryQuery } },
    async (request) =>
      listWorkerTelemetry(request.params.workerId, request.query.limit ?? 50),
  );
};
