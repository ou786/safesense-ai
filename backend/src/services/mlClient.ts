import axios from 'axios';

import { config } from '../config';
import { HttpError } from '../lib/errors';
import type { MlPrediction } from '../types';

const http = axios.create({
  baseURL: config.mlServiceUrl,
  timeout: config.mlTimeoutMs,
  headers: { 'content-type': 'application/json' },
});

export interface MlHealth {
  status: string;
  model_loaded?: boolean;
  model_trained_at?: string | null;
}

/** Ask the Python service to score one reading. */
export async function predictAnomaly(input: {
  worker_id: number;
  heart_rate: number;
  body_temperature: number;
  movement: number;
}): Promise<MlPrediction> {
  try {
    const { data } = await http.post<MlPrediction>('/predict', input);
    return data;
  } catch (error) {
    const detail = axios.isAxiosError(error) ? error.message : String(error);
    throw new HttpError(
      503,
      `Anomaly detection service is unavailable (${detail})`,
      'ml_service_unavailable',
    );
  }
}

export async function mlHealth(): Promise<MlHealth> {
  try {
    const { data } = await http.get<MlHealth>('/health', { timeout: 1_500 });
    return data;
  } catch {
    return { status: 'unreachable' };
  }
}
