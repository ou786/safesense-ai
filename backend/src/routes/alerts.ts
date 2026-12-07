import type { FastifyPluginAsync } from 'fastify';

import { alertIdParams, alertQuery, updateAlertStatusBody } from '../schemas/alerts';
import { listAlerts, updateAlertStatus } from '../services/alertService';
import type { AlertSeverity, AlertStatus } from '../types';

export const alertRoutes: FastifyPluginAsync = async (app) => {
  app.get<{
    Querystring: { status?: AlertStatus; severity?: AlertSeverity; workerId?: number; limit?: number };
  }>('/api/alerts', { schema: { querystring: alertQuery } }, async (request) =>
    listAlerts({ ...request.query, limit: request.query.limit ?? 100 }),
  );

  app.patch<{ Params: { id: number }; Body: { status: AlertStatus } }>(
    '/api/alerts/:id/status',
    { schema: { params: alertIdParams, body: updateAlertStatusBody } },
    async (request) => {
      const alert = await updateAlertStatus(request.params.id, request.body.status);
      request.log.info({ alert_id: alert.id, status: alert.status }, 'alert_status_updated');
      return alert;
    },
  );
};
