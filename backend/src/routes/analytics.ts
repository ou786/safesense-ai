import type { FastifyPluginAsync } from 'fastify';

import { trendsQuery } from '../schemas/analytics';
import { getOverview, getTrends } from '../services/analyticsService';

export const analyticsRoutes: FastifyPluginAsync = async (app) => {
  app.get('/api/analytics/overview', async () => getOverview());

  app.get<{ Querystring: { minutes?: number; bucket?: number } }>(
    '/api/analytics/trends',
    { schema: { querystring: trendsQuery } },
    async (request) =>
      getTrends(request.query.minutes ?? 60, request.query.bucket ?? 5),
  );
};
