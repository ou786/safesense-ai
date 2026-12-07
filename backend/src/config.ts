import 'dotenv/config';

function optionalNumber(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function optionalBoolean(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined) return fallback;
  return ['1', 'true', 'yes', 'on'].includes(value.toLowerCase());
}

function parseOrigins(value: string | undefined): string[] {
  return (value ?? '*')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
}

export const config = {
  nodeEnv: process.env.NODE_ENV ?? 'development',
  host: process.env.HOST ?? '0.0.0.0',
  port: optionalNumber(process.env.PORT, 4000),
  logLevel: process.env.LOG_LEVEL ?? 'info',
  databaseUrl:
    process.env.DATABASE_URL ?? 'postgresql://safesense:safesense@localhost:55432/safesense',
  // Managed Postgres providers (Neon, Render external, Supabase) require TLS.
  databaseSsl: optionalBoolean(process.env.DATABASE_SSL, false),
  mlServiceUrl: (process.env.ML_SERVICE_URL ?? 'http://localhost:8000').replace(/\/+$/, ''),
  mlTimeoutMs: optionalNumber(process.env.ML_TIMEOUT_MS, 5000),
  // "*" allows every origin; otherwise a comma-separated allowlist that
  // understands a single leading wildcard label, e.g. https://*.vercel.app.
  corsOrigins: parseOrigins(process.env.CORS_ORIGINS),
  // When enabled, the API process drives the simulator itself. This keeps the
  // hosted demo alive without paying for a second always-on worker.
  simulatorEnabled: optionalBoolean(process.env.SIMULATOR_ENABLED, false),
  simulatorIntervalMs: optionalNumber(process.env.SIMULATOR_INTERVAL_MS, 5000),
  simulatorAnomalyRate: optionalNumber(process.env.SIMULATOR_ANOMALY_RATE, 0.08),
} as const;
