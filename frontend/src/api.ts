import axios from 'axios';

import type {
  Alert,
  AlertStatus,
  HealthStatus,
  LatestTelemetry,
  Overview,
  RiskLevel,
  Trends,
  Worker,
} from './types';

// In development this stays relative so the Vite proxy handles /api and
// /health. In production VITE_API_URL points at the deployed API root, e.g.
// https://safesense-api.onrender.com/api.
const API_BASE = (import.meta.env.VITE_API_URL ?? '/api').replace(/\/+$/, '');
const SERVICE_BASE = API_BASE.endsWith('/api') ? API_BASE.slice(0, -4) : API_BASE;

const client = axios.create({
  baseURL: API_BASE,
  timeout: 8_000,
});

export function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const payload = error.response?.data as { error?: { message?: string } } | undefined;
    if (payload?.error?.message) return payload.error.message;
    if (error.code === 'ECONNABORTED') return 'The request timed out.';
    if (!error.response) return 'Cannot reach the SafeSense backend.';
    return error.message;
  }
  return error instanceof Error ? error.message : 'Unknown error';
}

export async function fetchHealth(): Promise<HealthStatus> {
  const { data } = await axios.get<HealthStatus>(`${SERVICE_BASE}/health`, { timeout: 6_000 });
  return data;
}

export async function fetchWorkers(): Promise<Worker[]> {
  const { data } = await client.get<Worker[]>('/workers');
  return data;
}

export async function fetchLatestTelemetry(): Promise<LatestTelemetry[]> {
  const { data } = await client.get<LatestTelemetry[]>('/telemetry/latest');
  return data;
}

export async function fetchAlerts(filters: {
  status?: AlertStatus;
  severity?: RiskLevel;
  workerId?: number;
  limit?: number;
} = {}): Promise<Alert[]> {
  const { data } = await client.get<Alert[]>('/alerts', { params: filters });
  return data;
}

export async function updateAlertStatus(id: number, status: AlertStatus): Promise<Alert> {
  const { data } = await client.patch<Alert>(`/alerts/${id}/status`, { status });
  return data;
}

export async function fetchOverview(): Promise<Overview> {
  const { data } = await client.get<Overview>('/analytics/overview');
  return data;
}

export async function fetchTrends(minutes = 60, bucket = 5): Promise<Trends> {
  const { data } = await client.get<Trends>('/analytics/trends', {
    params: { minutes, bucket },
  });
  return data;
}
