export const workerIdParams = {
  type: 'object',
  required: ['id'],
  properties: {
    id: { type: 'integer', minimum: 1 },
  },
  additionalProperties: false,
} as const;

export const createWorkerBody = {
  type: 'object',
  required: ['name', 'department', 'location'],
  properties: {
    name: { type: 'string', minLength: 2, maxLength: 120 },
    department: { type: 'string', minLength: 2, maxLength: 120 },
    location: { type: 'string', minLength: 2, maxLength: 160 },
  },
  additionalProperties: false,
} as const;
