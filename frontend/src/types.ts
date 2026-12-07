export type PageKey = 'overview' | 'live' | 'analytics' | 'alerts';

export type RiskLevel = 'low' | 'medium' | 'high' | 'critical';
export type AlertStatus = 'open' | 'acknowledged' | 'resolved';
export type AlertType = 'ml_anomaly' | 'critical_vitals' | 'elevated_vitals';

export interface Worker {
  id: number;
  name: string;
  department: string;
  location: string;
  created_at: string;
}

export interface LatestTelemetry {
  id: number;
  worker_id: number;
  worker_name: string;
  department: string;
  location: string;
  heart_rate: number;
  body_temperature: number;
  movement: number;
  latitude: number | null;
  longitude: number | null;
  anomaly_score: number;
  is_anomaly: boolean;
  risk_level: RiskLevel;
  created_at: string;
}

export interface Alert {
  id: number;
  worker_id: number;
  telemetry_id: number | null;
  alert_type: AlertType;
  severity: RiskLevel;
  description: string;
  status: AlertStatus;
  created_at: string;
  worker_name?: string;
  department?: string;
  location?: string;
}

export interface Overview {
  total_workers: number;
  active_workers: number;
  total_alerts: number;
  open_alerts: number;
  critical_alerts: number;
  anomalies_detected: number;
  readings_24h: number;
  avg_heart_rate: number | null;
  avg_body_temperature: number | null;
}

export interface TrendPoint {
  bucket: string;
  label: string;
  readings: number;
  avg_heart_rate: number | null;
  avg_body_temperature: number | null;
  anomalies: number;
  alerts: number;
}

export interface Trends {
  window_minutes: number;
  bucket_minutes: number;
  points: TrendPoint[];
  risk_distribution: Record<RiskLevel, number>;
}

export interface HealthStatus {
  status: string;
  service: string;
  database: string;
  ml: {
    status: string;
    model_loaded?: boolean;
    model_trained_at?: string | null;
    training_samples?: number;
  };
}
