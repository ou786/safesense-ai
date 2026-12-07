export const trendsQuery = {
  type: 'object',
  properties: {
    minutes: { type: 'integer', minimum: 10, maximum: 1440 },
    bucket: { type: 'integer', minimum: 1, maximum: 60 },
  },
  additionalProperties: false,
} as const;
