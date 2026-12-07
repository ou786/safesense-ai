/**
 * IoT wearable simulator CLI.
 *
 * Start:  npm run sim
 * Stop:   Ctrl+C (or SIGTERM)
 * Single: npm run sim:once
 *
 * The generation logic lives in `engine.ts`; this file only parses flags and
 * wires the process lifecycle so the API can reuse the same engine in-process.
 */
import { runSimulatorOnce, startSimulator } from './engine';

const flags = new Map<string, string>();
for (const arg of process.argv.slice(2)) {
  const [key = '', value = 'true'] = arg.replace(/^--/, '').split('=');
  flags.set(key, value);
}

const API_URL = (flags.get('api') ?? process.env.SIM_API_URL ?? 'http://localhost:4000/api').replace(
  /\/+$/,
  '',
);
const ANOMALY_RATE = clamp(
  Number(flags.get('anomaly-rate') ?? process.env.SIM_ANOMALY_RATE ?? 0.08),
  0,
  1,
);
const ONCE = flags.has('once');
const parsedInterval = Number(flags.get('interval'));
const FIXED_INTERVAL =
  flags.has('interval') && Number.isFinite(parsedInterval) && parsedInterval > 0
    ? parsedInterval
    : null;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

async function main(): Promise<void> {
  const options = {
    apiUrl: API_URL,
    anomalyRate: ANOMALY_RATE,
    intervalMs: FIXED_INTERVAL,
  };

  if (ONCE) {
    const stats = await runSimulatorOnce(options);
    process.exit(stats.errors > 0 ? 1 : 0);
  }

  const handle = await startSimulator(options);

  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.on(signal, () => {
      void handle.stop().then(() => process.exit(0));
    });
  }
}

main().catch((error) => {
  console.error(
    JSON.stringify({
      level: 'error',
      msg: 'simulator_failed',
      error: error instanceof Error ? error.message : String(error),
    }),
  );
  process.exit(1);
});
