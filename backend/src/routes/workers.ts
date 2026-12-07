import type { FastifyPluginAsync } from 'fastify';

import { HttpError } from '../lib/errors';
import { createWorkerBody, workerIdParams } from '../schemas/workers';
import { createWorker, getWorkerDetails, listWorkers } from '../services/workerService';
import type { CreateWorkerInput } from '../types';

export const workerRoutes: FastifyPluginAsync = async (app) => {
  app.get('/api/workers', async () => listWorkers());

  app.get<{ Params: { id: number } }>(
    '/api/workers/:id',
    { schema: { params: workerIdParams } },
    async (request) => {
      const worker = await getWorkerDetails(request.params.id);
      if (!worker) {
        throw new HttpError(404, `Worker ${request.params.id} not found`, 'worker_not_found');
      }
      return worker;
    },
  );

  app.post<{ Body: CreateWorkerInput }>(
    '/api/workers',
    { schema: { body: createWorkerBody } },
    async (request, reply) => {
      const worker = await createWorker(request.body);
      request.log.info({ worker_id: worker.id }, 'worker_created');
      reply.code(201);
      return worker;
    },
  );
};
