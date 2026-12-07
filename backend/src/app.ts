import cors from '@fastify/cors';
import Fastify, { type FastifyError, type FastifyInstance } from 'fastify';

import { config } from './config';
import { query } from './db/pool';
import { HttpError } from './lib/errors';
import { alertRoutes } from './routes/alerts';
import { analyticsRoutes } from './routes/analytics';
import { telemetryRoutes } from './routes/telemetry';
import { workerRoutes } from './routes/workers';
import { mlHealth } from './services/mlClient';

export interface BuildAppOptions {
  logger?: boolean | { level: string };
}

export async function buildApp(options: BuildAppOptions = {}): Promise<FastifyInstance> {
  const app = Fastify({
    logger: options.logger ?? { level: config.logLevel },
  });

  // The dashboard is served from a different origin in production (Vercel),
  // so CORS is an allowlist rather than a single hardcoded URL.
  await app.register(cors, {
    origin: (origin, callback) => {
      if (!origin || config.corsOrigins.includes('*')) {
        callback(null, true);
        return;
      }
      const allowed = config.corsOrigins.some((entry) => {
        if (entry === origin) return true;
        if (!entry.includes('*')) return false;
        const pattern = `^${entry.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')}$`;
        return new RegExp(pattern, 'i').test(origin);
      });
      callback(null, allowed);
    },
    methods: ['GET', 'POST', 'PATCH', 'OPTIONS'],
    allowedHeaders: ['Content-Type'],
  });

  app.setErrorHandler<FastifyError>((error, request, reply) => {
    if (error instanceof HttpError) {
      request.log.warn(
        { status_code: error.statusCode, code: error.code, path: request.url },
        'request_rejected',
      );
      reply.code(error.statusCode).send({
        error: { message: error.message, code: error.code },
      });
      return;
    }

    if (error.validation) {
      reply.code(400).send({
        error: { message: `Validation failed: ${error.message}`, code: 'validation_failed' },
      });
      return;
    }

    request.log.error({ err: error }, 'unhandled_error');
    reply.code(error.statusCode && error.statusCode < 500 ? error.statusCode : 500).send({
      error: { message: 'Internal server error', code: 'internal_error' },
    });
  });

  app.setNotFoundHandler((request, reply) => {
    reply.code(404).send({
      error: { message: `Route ${request.method} ${request.url} not found`, code: 'route_not_found' },
    });
  });

  app.get('/health', async (request) => {
    let database = 'ok';
    try {
      await query('SELECT 1');
    } catch (error) {
      database = 'error';
      request.log.error({ err: error }, 'health_check_database_failed');
    }

    const ml = await mlHealth();
    return {
      status: database === 'ok' ? 'ok' : 'degraded',
      service: 'safesense-backend',
      version: '1.0.0',
      uptime_seconds: Math.round(process.uptime()),
      database,
      ml,
    };
  });

  await app.register(workerRoutes);
  await app.register(telemetryRoutes);
  await app.register(alertRoutes);
  await app.register(analyticsRoutes);

  return app;
}
