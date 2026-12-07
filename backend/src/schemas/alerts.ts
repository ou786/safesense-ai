const SEVERITIES = ['low', 'medium', 'high', 'critical'] as const;
const STATUSES = ['open', 'acknowledged', 'resolved'] as const;

export const alertQuery = {
  type: 'object',
  properties: {
    status: { type: 'string', enum: STATUSES },
    severity: { type: 'string', enum: SEVERITIES },
    workerId: { type: 'integer', minimum: 1 },
    limit: { type: 'integer', minimum: 1, maximum: 500 },
  },
  additionalProperties: false,
} as const;

export const alertIdParams = {
  type: 'object',
  required: ['id'],
  properties: {
    id: { type: 'integer', minimum: 1 },
  },
  additionalProperties: false,
} as const;

export const updateAlertStatusBody = {
  type: 'object',
  required: ['status'],
  properties: {
    status: { type: 'string', enum: STATUSES },
  },
  additionalProperties: false,
} as const;
