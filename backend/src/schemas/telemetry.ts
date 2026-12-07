export const createTelemetryBody = {
  type: 'object',
  required: ['worker_id', 'heart_rate', 'body_temperature', 'movement'],
  properties: {
    worker_id: { type: 'integer', minimum: 1 },
    heart_rate: { type: 'number', minimum: 20, maximum: 300 },
    body_temperature: { type: 'number', minimum: 20, maximum: 45 },
    movement: { type: 'number', minimum: 0, maximum: 1 },
    latitude: { type: 'number', minimum: -90, maximum: 90 },
    longitude: { type: 'number', minimum: -180, maximum: 180 },
  },
  additionalProperties: false,
} as const;

export const workerIdParams = {
  type: 'object',
  required: ['workerId'],
  properties: {
    workerId: { type: 'integer', minimum: 1 },
  },
  additionalProperties: false,
} as const;

export const telemetryQuery = {
  type: 'object',
  properties: {
    workerId: { type: 'integer', minimum: 1 },
    limit: { type: 'integer', minimum: 1, maximum: 500 },
  },
  additionalProperties: false,
} as const;

export const workerTelemetryQuery = {
  type: 'object',
  properties: {
    limit: { type: 'integer', minimum: 1, maximum: 500 },
  },
  additionalProperties: false,
} as const;
