import type { AlertStatus, AlertType, RiskLevel } from '../types';

export const RISK_ORDER: Record<RiskLevel, number> = {
  low: 0,
  medium: 1,
  high: 2,
  critical: 3,
};

export const RISK_STYLES: Record<RiskLevel, string> = {
  low: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
  medium: 'border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400',
  high: 'border-orange-500/30 bg-orange-500/10 text-orange-600 dark:text-orange-400',
  critical: 'border-rose-500/40 bg-rose-500/10 text-rose-600 dark:text-rose-400',
};

export const RISK_COLORS: Record<RiskLevel, string> = {
  low: '#10b981',
  medium: '#f59e0b',
  high: '#f97316',
  critical: '#f43f5e',
};

export const STATUS_STYLES: Record<AlertStatus, string> = {
  open: 'border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400',
  acknowledged: 'border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400',
  resolved: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
};

export const ALERT_TYPE_LABELS: Record<AlertType, string> = {
  critical_vitals: 'Critical vitals',
  ml_anomaly: 'ML anomaly',
  elevated_vitals: 'Elevated vitals',
};

export function formatRelativeTime(iso: string | null | undefined): string {
  if (!iso) return 'No data';
  const timestamp = new Date(iso).getTime();
  if (Number.isNaN(timestamp)) return 'Unknown';
  const diff = Math.max(0, Date.now() - timestamp);
  if (diff < 5_000) return 'just now';
  if (diff < 60_000) return `${Math.floor(diff / 1_000)}s ago`;
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`;
  return new Date(iso).toLocaleDateString();
}

export function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function formatNumber(value: number | null | undefined, digits = 1): string {
  return value === null || value === undefined || Number.isNaN(value) ? '—' : value.toFixed(digits);
}

export function isRecent(iso: string | null | undefined, withinMs = 120_000): boolean {
  if (!iso) return false;
  return Date.now() - new Date(iso).getTime() <= withinMs;
}
