import { buildApp } from './app';
import { config } from './config';
import { initDatabase } from './db/init';
import { closePool } from './db/pool';
import { startSimulator, type SimulatorHandle } from './simulator/engine';

async function main(): Promise<void> {
  const app = await buildApp();

  try {
    const { seededWorkers } = await initDatabase();
    app.log.info({ seeded_workers: seededWorkers }, 'database_ready');
  } catch (error) {
    app.log.error({ err: error }, 'database_initialisation_failed');
    await app.close();
    process.exit(1);
  }

  await app.listen({ port: config.port, host: config.host });

  // Hosted demo mode: no separate simulator process is available on a free
  // plan, so the API drives the simulated devices itself.
  let simulator: SimulatorHandle | null = null;
  if (config.simulatorEnabled) {
    try {
      simulator = await startSimulator({
        apiUrl: `http://127.0.0.1:${config.port}/api`,
        anomalyRate: config.simulatorAnomalyRate,
        intervalMs: config.simulatorIntervalMs,
        onLog: (entry) => app.log.info(entry, 'simulator'),
      });
      app.log.info(
        { interval_ms: config.simulatorIntervalMs },
        'embedded_simulator_started',
      );
    } catch (error) {
      app.log.error({ err: error }, 'embedded_simulator_failed');
    }
  }

  let shuttingDown = false;
  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.on(signal, () => {
      if (shuttingDown) return;
      shuttingDown = true;
      app.log.info({ signal }, 'shutting_down');
      void Promise.resolve(simulator?.stop())
        .then(() => app.close())
        .then(() => closePool())
        .finally(() => process.exit(0));
    });
  }
}

main().catch((error) => {
  console.error('Failed to start backend:', error);
  process.exit(1);
});
