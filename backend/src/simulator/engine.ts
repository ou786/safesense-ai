/**
 * IoT wearable simulator engine.
 *
 * Generates correlated vitals for every worker in the roster every 3-5 seconds
 * and POSTs them to the backend, occasionally injecting a physiological anomaly
 * so the ML -> alert path can be observed in the dashboard.
 *
 * It is deliberately separate from the CLI so the API process can also run it
 * in-process on hosts where a second always-on worker would cost money.
 */
import axios from 'axios';

import type { Worker } from '../types';

const SITE_COORDINATES: Record<string, { latitude: number; longitude: number }> = {
  'Plant 1 - Bay A': { latitude: 51.5074, longitude: -0.1278 },
  'Plant 1 - Bay B': { latitude: 51.5076, longitude: -0.1274 },
  'Plant 1 - Furnace Hall': { latitude: 51.5081, longitude: -0.1285 },
  'Plant 1 - Service Corridor': { latitude: 51.5072, longitude: -0.1265 },
  'Plant 1 - QC Lab': { latitude: 51.5068, longitude: -0.1289 },
  'Warehouse North': { latitude: 51.5095, longitude: -0.1241 },
  'Plant 2 - Chemical Wing': { latitude: 51.5102, longitude: -0.1312 },
  'Loading Dock 3': { latitude: 51.5059, longitude: -0.1233 },
  'Plant 2 - Packaging Line': { latitude: 51.5108, longitude: -0.1306 },
  'Plant 1 - Control Room': { latitude: 51.5079, longitude: -0.1221 },
};

export interface WorkerProfile {
  worker: Worker;
  baseHeartRate: number;
  baseTemperature: number;
  activityMean: number;
  coordinates: { latitude: number; longitude: number };
}

export type AnomalyKind = 'tachycardia' | 'fever' | 'immobility' | 'heat_stress';

export interface Reading {
  worker_id: number;
  heart_rate: number;
  body_temperature: number;
  movement: number;
  latitude: number;
  longitude: number;
}

export interface TickStats {
  readings: number;
  alerts: number;
  errors: number;
  anomalies: number;
}

export interface SimulatorOptions {
  apiUrl: string;
  /** Probability that a given reading is an injected anomaly (0..1). */
  anomalyRate: number;
  /** Fixed delay between ticks; omit for a random 3-5s delay. */
  intervalMs?: number | null;
  onLog?: (entry: Record<string, unknown>) => void;
}

export interface SimulatorHandle {
  stop: () => Promise<void>;
}

type LogFn = (entry: Record<string, unknown>) => void;

const defaultLog: LogFn = (entry) => {
  console.log(JSON.stringify(entry));
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function randomBetween(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

/** Box-Muller transform for normally distributed noise. */
function gaussian(mean = 0, stdDev = 1): number {
  const u = 1 - Math.random();
  const v = Math.random();
  return mean + stdDev * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

function round(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

function buildProfile(worker: Worker): WorkerProfile {
  return {
    worker,
    baseHeartRate: randomBetween(62, 78),
    baseTemperature: round(randomBetween(36.4, 36.7), 2),
    activityMean: randomBetween(0.25, 0.65),
    coordinates: SITE_COORDINATES[worker.location] ?? { latitude: 51.5074, longitude: -0.1278 },
  };
}

function withAnomaly(reading: Reading): { reading: Reading; kind: AnomalyKind } {
  const kinds: AnomalyKind[] = ['tachycardia', 'fever', 'immobility', 'heat_stress'];
  const kind = kinds[Math.floor(Math.random() * kinds.length)] ?? 'tachycardia';

  switch (kind) {
    case 'tachycardia':
      reading.heart_rate = randomBetween(155, 185);
      reading.movement = randomBetween(0, 0.05);
      break;
    case 'fever':
      reading.body_temperature = randomBetween(38.8, 40.2);
      reading.heart_rate = Math.max(reading.heart_rate, randomBetween(105, 125));
      reading.movement = round(reading.movement * 0.3, 3);
      break;
    case 'immobility':
      reading.movement = randomBetween(0, 0.02);
      reading.heart_rate = randomBetween(118, 145);
      break;
    case 'heat_stress':
      reading.body_temperature = randomBetween(38.4, 39.3);
      reading.heart_rate = randomBetween(140, 165);
      reading.movement = randomBetween(0, 0.08);
      break;
  }

  return { reading, kind };
}

function simulateReading(profile: WorkerProfile): { reading: Reading; injected: AnomalyKind | null } {
  const activity = clamp(profile.activityMean + gaussian(0, 0.12), 0, 1);
  const reading: Reading = {
    worker_id: profile.worker.id,
    heart_rate: round(profile.baseHeartRate + 28 * activity + gaussian(0, 4), 1),
    body_temperature: round(profile.baseTemperature + 0.45 * activity + gaussian(0, 0.12), 2),
    movement: round(clamp(activity + gaussian(0, 0.04), 0, 1), 3),
    latitude: round(profile.coordinates.latitude + gaussian(0, 0.0004), 6),
    longitude: round(profile.coordinates.longitude + gaussian(0, 0.0004), 6),
  };

  return { reading, injected: null };
}

/**
 * Applies the configured anomaly injection. Split out of `simulateReading` so
 * the rate can come from either CLI flags or environment configuration.
 */
function maybeAnomaly(
  reading: Reading,
  anomalyRate: number,
): { reading: Reading; injected: AnomalyKind | null } {
  if (Math.random() >= anomalyRate) return { reading, injected: null };

  const { reading: anomalous, kind } = withAnomaly(reading);
  return {
    reading: {
      ...anomalous,
      heart_rate: round(clamp(anomalous.heart_rate, 20, 299), 1),
      body_temperature: round(clamp(anomalous.body_temperature, 20, 44.9), 2),
      movement: round(clamp(anomalous.movement, 0, 1), 3),
    },
    injected: kind,
  };
}

async function loadProfiles(apiUrl: string): Promise<WorkerProfile[]> {
  const { data } = await axios.get<Worker[]>(`${apiUrl}/workers`, { timeout: 10_000 });
  if (data.length === 0) {
    throw new Error('No workers found. Start the backend so it can seed the worker roster.');
  }
  return data.map(buildProfile);
}

async function sendReading(
  apiUrl: string,
  reading: Reading,
): Promise<{ alert: unknown; isAnomaly: boolean }> {
  const { data } = await axios.post<{
    telemetry: { is_anomaly: boolean };
    alert: unknown;
  }>(`${apiUrl}/telemetry`, reading, { timeout: 15_000 });
  return { alert: data.alert, isAnomaly: data.telemetry.is_anomaly };
}

async function runTick(
  profiles: WorkerProfile[],
  options: SimulatorOptions,
  log: LogFn,
): Promise<TickStats> {
  const stats: TickStats = { readings: 0, alerts: 0, errors: 0, anomalies: 0 };
  const injectedKinds: AnomalyKind[] = [];

  const results = await Promise.allSettled(
    profiles.map(async (profile) => {
      const generated = maybeAnomaly(simulateReading(profile).reading, options.anomalyRate);
      if (generated.injected) injectedKinds.push(generated.injected);
      const result = await sendReading(options.apiUrl, generated.reading);
      if (result.isAnomaly) stats.anomalies += 1;
      if (result.alert) stats.alerts += 1;
    }),
  );

  for (const result of results) {
    if (result.status === 'fulfilled') stats.readings += 1;
    else stats.errors += 1;
  }

  log({
    level: stats.errors > 0 ? 'warn' : 'info',
    msg: 'simulator_tick',
    workers: profiles.length,
    readings: stats.readings,
    ml_anomalies: stats.anomalies,
    alerts_created: stats.alerts,
    injected: injectedKinds,
    errors: stats.errors,
  });

  return stats;
}

/** Send exactly one round of readings (used by tests and `--once`). */
export async function runSimulatorOnce(options: SimulatorOptions): Promise<TickStats> {
  const log = options.onLog ?? defaultLog;
  const profiles = await loadProfiles(options.apiUrl);
  return runTick(profiles, options, log);
}

/** Start the continuous simulation loop. Resolves once the first tick is set up. */
export async function startSimulator(options: SimulatorOptions): Promise<SimulatorHandle> {
  const log = options.onLog ?? defaultLog;
  const intervalMs = options.intervalMs ?? null;

  log({
    level: 'info',
    msg: 'simulator_starting',
    api: options.apiUrl,
    anomaly_rate: options.anomalyRate,
    interval_ms: intervalMs,
  });

  const profiles = await loadProfiles(options.apiUrl);
  log({ level: 'info', msg: 'simulator_profiles_loaded', workers: profiles.length });

  let stopping = false;
  let timer: NodeJS.Timeout | null = null;
  let inFlight: Promise<void> | null = null;

  const loop = async (): Promise<void> => {
    if (stopping) return;
    try {
      await runTick(profiles, options, log);
    } catch (error) {
      log({
        level: 'error',
        msg: 'simulator_tick_failed',
        error: error instanceof Error ? error.message : String(error),
      });
    }
    if (stopping) return;
    const delay = intervalMs ?? randomBetween(3_000, 5_000);
    timer = setTimeout(() => {
      inFlight = loop();
    }, delay);
  };

  inFlight = loop();

  return {
    async stop() {
      if (stopping) return;
      stopping = true;
      if (timer) clearTimeout(timer);
      log({ level: 'info', msg: 'simulator_stopping' });
      if (inFlight) await inFlight;
      inFlight = null;
    },
  };
}
