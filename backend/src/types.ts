export type RiskLevel = 'low' | 'medium' | 'high' | 'critical';
export type AlertSeverity = RiskLevel;
export type AlertStatus = 'open' | 'acknowledged' | 'resolved';
export type AlertType = 'ml_anomaly' | 'critical_vitals' | 'elevated_vitals';

export interface Worker {
  id: number;
  name: string;
  department: string;
  location: string;
  created_at: string;
}

export interface Telemetry {
  id: number;
  worker_id: number;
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

export interface LatestTelemetry extends Telemetry {
  worker_name: string;
  department: string;
  location: string;
}

export interface Alert {
  id: number;
  worker_id: number;
  telemetry_id: number | null;
  alert_type: AlertType;
  severity: AlertSeverity;
  description: string;
  status: AlertStatus;
  created_at: string;
  worker_name?: string;
  department?: string;
  location?: string;
}

export interface MlPrediction {
  is_anomaly: boolean;
  anomaly_score: number;
  risk_level: RiskLevel;
  explanation: string;
  triggered_rules: string[];
}

export interface CreateWorkerInput {
  name: string;
  department: string;
  location: string;
}

export interface CreateTelemetryInput {
  worker_id: number;
  heart_rate: number;
  body_temperature: number;
  movement: number;
  latitude?: number | null;
  longitude?: number | null;
}

export interface IngestResult {
  telemetry: Telemetry;
  prediction: MlPrediction;
  alert: Alert | null;
}

export interface AnalyticsOverview {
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

export interface AnalyticsTrends {
  window_minutes: number;
  bucket_minutes: number;
  points: TrendPoint[];
  risk_distribution: Record<RiskLevel, number>;
}
