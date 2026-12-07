-- SafeSense AI schema. Idempotent so it can run at every backend startup.

CREATE TABLE IF NOT EXISTS workers (
  id          SERIAL PRIMARY KEY,
  name        TEXT NOT NULL,
  department  TEXT NOT NULL,
  location    TEXT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT workers_name_unique UNIQUE (name)
);

CREATE TABLE IF NOT EXISTS telemetry (
  id                BIGSERIAL PRIMARY KEY,
  worker_id         INTEGER NOT NULL REFERENCES workers(id) ON DELETE CASCADE,
  heart_rate        DOUBLE PRECISION NOT NULL CHECK (heart_rate > 0 AND heart_rate < 300),
  body_temperature  DOUBLE PRECISION NOT NULL CHECK (body_temperature BETWEEN 20 AND 45),
  movement          DOUBLE PRECISION NOT NULL CHECK (movement >= 0 AND movement <= 1),
  latitude          DOUBLE PRECISION,
  longitude         DOUBLE PRECISION,
  anomaly_score     DOUBLE PRECISION NOT NULL CHECK (anomaly_score >= 0 AND anomaly_score <= 1),
  is_anomaly        BOOLEAN NOT NULL,
  risk_level        TEXT NOT NULL CHECK (risk_level IN ('low', 'medium', 'high', 'critical')),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_telemetry_worker_time ON telemetry (worker_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_telemetry_time ON telemetry (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_telemetry_anomalies ON telemetry (created_at DESC) WHERE is_anomaly;

CREATE TABLE IF NOT EXISTS alerts (
  id            BIGSERIAL PRIMARY KEY,
  worker_id     INTEGER NOT NULL REFERENCES workers(id) ON DELETE CASCADE,
  telemetry_id  BIGINT REFERENCES telemetry(id) ON DELETE SET NULL,
  alert_type    TEXT NOT NULL CHECK (alert_type IN ('ml_anomaly', 'critical_vitals', 'elevated_vitals')),
  severity      TEXT NOT NULL CHECK (severity IN ('low', 'medium', 'high', 'critical')),
  description   TEXT NOT NULL,
  status        TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'acknowledged', 'resolved')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_alerts_worker_time ON alerts (worker_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_alerts_status_time ON alerts (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_alerts_severity ON alerts (severity);
