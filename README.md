# SafeSense AI — Industrial IoT Safety Monitoring & Anomaly Detection

A working MVP of an industrial worker-safety platform. Simulated wearable devices stream
heart rate, body temperature and movement; a Python **Isolation Forest** service scores each
reading; the Node.js API stores telemetry, raises alerts and powers a real-time React dashboard.

> Built and verified end-to-end: telemetry → ML inference → PostgreSQL → alerts → dashboard.

### Live demo

| | URL |
|---|---|
| Dashboard | **https://safesense-ai-two.vercel.app** |
| API | https://safesense-api-bozv.onrender.com (`/health`, `/api/*`) |
| ML service | https://safesense-ml.onrender.com/health |

Everything runs on free tiers (Render web services + Render Postgres + Vercel). Free Render web
services sleep after ~15 minutes without traffic, so the first load can take ~40 seconds; after that
the embedded simulator keeps producing live telemetry.

---

## 1. What it does

- Simulates **10 industrial workers** wearing biometric IoT devices, sending data every 3–5 seconds.
- Detects **unusual combinations of vitals** with an Isolation Forest trained on synthetic baseline data —
  not fixed thresholds.
- Adds a **transparent, rule-based safety layer** (heart rate / temperature limits, immobility with
  elevated heart rate) and clearly separates it from the ML verdict.
- Persists every reading, ML score, prediction and alert in PostgreSQL.
- Raises alerts automatically, suppresses duplicate alerts during the same episode, and supports
  `open → acknowledged → resolved` workflows.
- Serves a responsive, dark/light industrial dashboard with live monitoring, analytics charts and
  alert triage, polling the API every 5 seconds.

---

## 2. Architecture

```
┌──────────────────┐   HTTP POST /api/telemetry   ┌────────────────────────┐
│  IoT Simulator   │ ───────────────────────────► │  Node.js / Fastify API │
│  (TypeScript)    │                              │  validation, alerts,   │
│  10 wearables    │                              │  analytics, REST       │
└──────────────────┘                              └───────┬────────┬───────┘
                                                          │        │
                                          HTTP POST       │        │  pg (SQL)
                                          /predict        │        │
                                                 ┌────────▼──┐  ┌──▼──────────┐
                                                 │  Python    │  │ PostgreSQL  │
                                                 │  FastAPI   │  │ workers     │
                                                 │  Isolation │  │ telemetry   │
                                                 │  Forest    │  │ alerts      │
                                                 └────────────┘  └─────────────┘
                                                          ▲
                                                          │ GET /api/... every 5s
                                                 ┌────────┴────────┐
                                                 │ React dashboard │
                                                 └─────────────────┘
```

**Why HTTP between Node and Python for the MVP?** It is the smallest reliable boundary between two
runtimes and keeps the ML service independently deployable/testable. The ingestion path is isolated
in `services/telemetryService.ts`, so swapping HTTP for MQTT/Kafka later only changes that boundary,
not the database, alert logic or dashboard.

---

## 3. Tech stack

| Layer | Tools |
|---|---|
| Frontend | React 18, Vite 6, TypeScript, Tailwind CSS v4, Recharts, Axios, Lucide icons |
| Backend | Node.js, Fastify 5, TypeScript, PostgreSQL, `pg`, Axios |
| ML service | Python 3.11, FastAPI, Scikit-learn, NumPy, Pandas, Joblib, Pydantic |
| Infrastructure | Docker Compose (PostgreSQL), environment variables, Git-ready monorepo |

---

## 4. Project structure

```
safesense-ai/
├── backend/
│   ├── src/
│   │   ├── app.ts                  # Fastify app, CORS, error handler, /health
│   │   ├── server.ts               # entrypoint: init DB, listen, graceful shutdown
│   │   ├── config.ts               # env configuration
│   │   ├── types.ts                # shared domain types
│   │   ├── db/
│   │   │   ├── pool.ts             # pg Pool + typed query helper
│   │   │   ├── schema.sql          # tables, constraints, indexes
│   │   │   ├── init.ts             # idempotent schema + seed on startup
│   │   │   ├── seed.ts             # 10-worker roster
│   │   │   └── localPostgres.ts    # embedded PostgreSQL for Docker-less machines
│   │   ├── routes/                 # workers, telemetry, alerts, analytics
│   │   ├── schemas/                # Fastify JSON-schema request validation
│   │   ├── services/               # mlClient, telemetry, alert, worker, analytics
│   │   └── simulator/simulator.ts  # IoT wearable simulator
│   └── test/api.test.ts            # integration tests (real DB + real ML service)
├── frontend/
│   └── src/
│       ├── api.ts                  # typed Axios client
│       ├── types.ts                # API contracts
│       ├── theme.tsx               # dark/light theme + chart palette
│       ├── hooks/usePolling.ts     # 5-second polling with stale-data retention
│       ├── components/             # sidebar, stat cards, badges, panels
│       └── pages/                  # Overview, Live, Analytics, Alerts
├── ml-service/
│   ├── app/
│   │   ├── model.py                # training, scoring, persistence, safety rules
│   │   ├── main.py                 # FastAPI endpoints + lifespan model load
│   │   ├── schemas.py              # Pydantic validation
│   │   └── train.py                # `python -m app.train`
│   └── tests/test_api.py           # model + rule + validation tests
├── docker-compose.yml              # PostgreSQL 16
├── package.json                    # convenience scripts
└── README.md
```

---

## 5. Prerequisites

- **Node.js 20+** and npm
- **Python 3.10+**
- **PostgreSQL** — via Docker (recommended) **or** the bundled embedded-Postgres fallback
- No Docker? No problem, see section 6B.

---

## 6. Getting started

### 6A. With Docker (recommended)

```bash
git clone <your-repo-url> safesense-ai
cd safesense-ai

# 1. PostgreSQL
docker compose up -d

# 2. Backend
cd backend
npm install
cp .env.example .env
# For Docker, change the port in DATABASE_URL to 5433:
#   postgresql://safesense:safesense@localhost:5433/safesense
npm run dev

# 3. ML service (new terminal)
cd ml-service
python -m venv .venv
source .venv/bin/activate            # Windows: .venv\Scripts\activate
pip install -r requirements.txt
python -m app.train                  # creates model/isolation_forest.joblib
uvicorn app.main:app --reload --port 8000

# 4. Dashboard (new terminal)
cd frontend
npm install
npm run dev

# 5. IoT simulator (new terminal)
cd backend
npm run sim                          # Ctrl+C to stop
```

### 6B. Without Docker (this machine's verified path)

The backend can launch **real PostgreSQL 19 binaries** locally via `embedded-postgres`,
persisted in `backend/.pgdata` on port `55432`:

```bash
cd backend
npm install
cp .env.example .env                 # defaults to port 55432
npm run db:start                     # terminal 1 — leave running

npm start                            # terminal 2 — applies schema and seeds 10 workers
```

Everything else (ML service, frontend, simulator) is identical.

If you already run PostgreSQL locally, skip `npm run db:start` and point `DATABASE_URL`
in `backend/.env` at your instance, for example:

```env
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/safesense
```

Create the database first (`createdb safesense`); the backend creates its own tables and seed data.

### 6C. One-line summary of required processes

| Process | Command | URL |
|---|---|---|
| PostgreSQL (no Docker) | `cd backend && npm run db:start` | `localhost:55432` |
| ML service | `cd ml-service && .venv/Scripts/python -m uvicorn app.main:app --port 8000` | http://localhost:8000/docs |
| Backend API | `cd backend && npm start` | http://localhost:4000 |
| Frontend | `cd frontend && npm run dev` | http://localhost:5173 |
| Simulator | `cd backend && npm run sim` | — |

> On macOS/Linux use `.venv/bin/python`; on Windows `.venv/Scripts/python.exe`.

---

## 7. Environment variables

### Backend (`backend/.env`)

| Variable | Default | Purpose |
|---|---|---|
| `PORT` | `4000` | API port |
| `HOST` | `0.0.0.0` | Bind address |
| `LOG_LEVEL` | `info` | Pino/Fastify log level |
| `DATABASE_URL` | `postgresql://safesense:safesense@localhost:55432/safesense` | PostgreSQL connection |
| `ML_SERVICE_URL` | `http://localhost:8000` | Python service base URL |
| `ML_TIMEOUT_MS` | `5000` | ML request timeout |
| `SIM_API_URL` | `http://localhost:4000/api` | Simulator target |
| `SIM_ANOMALY_RATE` | `0.08` | Chance per reading of injecting an anomaly |

### ML service

| Variable | Default | Purpose |
|---|---|---|
| `MODEL_PATH` | `ml-service/model/isolation_forest.joblib` | Persisted artifact |
| `MODEL_CONTAMINATION` | `0.02` | Isolation Forest expected-outlier rate |

### Frontend

| Variable | Default | Purpose |
|---|---|---|
| `VITE_API_URL` | `/api` | API base URL. Leave unset in dev (Vite proxies to :4000). |

No secrets are hardcoded; `.env` files are git-ignored and `.env.example` files are committed.

---

## 8. Database design

```sql
workers(id PK, name UNIQUE, department, location, created_at)
telemetry(id PK, worker_id FK→workers, heart_rate, body_temperature, movement,
          latitude, longitude, anomaly_score, is_anomaly, risk_level, created_at)
alerts(id PK, worker_id FK→workers, telemetry_id FK→telemetry,
       alert_type, severity, description, status, created_at)
```

- Foreign keys with `ON DELETE CASCADE` (worker) / `ON DELETE SET NULL` (telemetry).
- `CHECK` constraints validate vitals, score range, risk level, alert type and status.
- Indexes: `(worker_id, created_at DESC)`, `created_at DESC`, partial index on anomalies,
  alert status/severity indexes.
- Schema creation is idempotent (`CREATE TABLE IF NOT EXISTS`) and runs at every backend start;
  the 10-worker roster is seeded only when the table is empty.

`GET /api/telemetry/latest` uses PostgreSQL `DISTINCT ON (worker_id)` for one indexed query
instead of N+1 calls per worker.

---

## 9. ML model

### Training

`ml-service/app/model.py` generates 8,000 **synthetic normal** readings. Activity is sampled from
a Beta distribution and drives both heart rate and temperature, creating a correlated baseline:

```
heart_rate       ≈ 66 + 30 × activity + N(0, 5.5)     bpm, clip 50–135
body_temperature ≈ 36.55 + 0.55 × activity + N(0, 0.14) °C, clip 35.8–37.8
movement         ≈ activity + N(0, 0.05),             clip 0–1
```

An `IsolationForest(n_estimators=200, contamination=0.02, random_state=42)` is fit on the three
features. There is no scaler: isolation trees split on value ranges and are scale-invariant.

### Scoring

`decision_function` is positive for normal readings and negative for outliers. It is mapped to a
0–1 score with a logistic curve so **0.5 is exactly the model's decision boundary**:

```
anomaly_score = 1 / (1 + exp(12 × decision_function))
is_anomaly    = decision_function < 0
```

The artifact (`model/isolation_forest.joblib`) stores the fitted forest, feature statistics,
training metadata and sklearn version. It is loaded **once at startup** (FastAPI `lifespan`);
`/predict` only performs inference. If the artifact is missing or incompatible it is retrained
and saved automatically. `python -m app.train` retrains explicitly.

### Transparent risk rules (separate from ML)

| Rule | Threshold | Risk contribution |
|---|---|---|
| Heart rate critical | ≥ 150 or ≤ 42 bpm | `critical` |
| Body temperature critical | ≥ 39.5 or ≤ 35.2 °C | `critical` |
| Heart rate high | ≥ 130 bpm | `high` |
| Body temperature high | ≥ 38.6 °C | `high` |
| Immobility + elevated HR | movement ≤ 0.02 and HR ≥ 115 | `high` |
| Heart rate elevated | ≥ 115 bpm | `medium` |
| Temperature elevated | ≥ 38.0 °C | `medium` |
| ML anomaly | score > 0.5 | `high` if ≥ 0.75, else `medium` |

Final risk is the maximum of ML and rules. This deliberately allows two cases a pure ML system
gets wrong: statistically unusual but harmless patterns (low movement during a break) stay low-risk,
and dangerous-but-common values (high heart rate) are still escalated by auditable rules.

### Explanation

Each response includes a human-readable `explanation` and `triggered_rules`. Explanations combine:

1. The ML verdict and normalized score.
2. Every triggered safety rule, with the actual value and threshold.
3. The largest standardized deviations from the training distribution
   (e.g. “Heart rate 172 bpm is 11.4 sigma above the baseline mean.”).

The sigma-based deviations are model-agnostic and intentionally simple — no SHAP dependency for
the MVP, while still telling a safety officer *why* the reading is unusual.

### Why Isolation Forest?

- Unsupervised: no labelled incidents required (industrial safety data is scarce and imbalanced).
- Handles multivariate interactions, which is the core requirement (unusual *combinations*).
- Cheap inference and training; works well with small feature sets and tabular data.
- Natural fit for per-reading scoring without sequence modelling.

It is not perfect for temporal patterns (e.g. gradual deterioration); see limitations.

---

## 10. API reference

Base URL: `http://localhost:4000`. All responses are JSON. Errors use:

```json
{ "error": { "message": "Worker 999999 not found", "code": "worker_not_found" } }
```

### Health

```bash
curl http://localhost:4000/health
```

```json
{"status":"ok","service":"safesense-backend","version":"1.0.0","uptime_seconds":42,
 "database":"ok","ml":{"status":"ok","model_loaded":true,"training_samples":8000,
 "features":["heart_rate","body_temperature","movement"]}}
```

### Workers

```bash
curl http://localhost:4000/api/workers
curl http://localhost:4000/api/workers/1
curl -X POST http://localhost:4000/api/workers \
  -H "content-type: application/json" \
  -d '{"name":"Nadia Haddad","department":"Welding","location":"Plant 2 - Bay C"}'
```

`GET /api/workers/:id` adds `latest_telemetry` and `open_alerts`.
`POST` returns `201`; duplicate names return `409`.

### Telemetry

```bash
# Ingest one reading (ML is called synchronously)
curl -X POST http://localhost:4000/api/telemetry \
  -H "content-type: application/json" \
  -d '{"worker_id":1,"heart_rate":78,"body_temperature":36.8,"movement":0.45,
       "latitude":51.5074,"longitude":-0.1278}'
```

Normal reading response (`201`): `is_anomaly=false`, `anomaly_score≈0.07`, `risk_level="low"`, `alert=null`.

Critical reading:

```bash
curl -X POST http://localhost:4000/api/telemetry \
  -H "content-type: application/json" \
  -d '{"worker_id":2,"heart_rate":172,"body_temperature":39.8,"movement":0.03}'
```

```json
{
  "telemetry": {"id": 2, "risk_level": "critical", "anomaly_score": 0.8026, "is_anomaly": true},
  "prediction": {
    "is_anomaly": true,
    "anomaly_score": 0.8026,
    "risk_level": "critical",
    "explanation": "Isolation Forest found an unusual combination of vitals (anomaly score 0.80; 0.50 is the model boundary). Heart rate 172 bpm is above the critical limit of 150 bpm. ...",
    "triggered_rules": ["heart_rate_critical","body_temperature_critical","ml_anomaly"]
  },
  "alert": {"id": 1, "severity": "critical", "status": "open", "alert_type": "critical_vitals"}
}
```

```bash
curl "http://localhost:4000/api/telemetry?limit=50&workerId=1"
curl http://localhost:4000/api/telemetry/latest
curl http://localhost:4000/api/telemetry/worker/1?limit=20
```

### Alerts

```bash
curl "http://localhost:4000/api/alerts?status=open&severity=critical&limit=20"
curl -X PATCH http://localhost:4000/api/alerts/1/status \
  -H "content-type: application/json" \
  -d '{"status":"acknowledged"}'      # open | acknowledged | resolved
```

### Analytics

```bash
curl http://localhost:4000/api/analytics/overview
curl "http://localhost:4000/api/analytics/trends?minutes=60&bucket=5"
```

`overview` returns totals, active workers (telemetry in the last 2 minutes), alert counts, 24h
anomalies and 15-minute averages. `trends` returns time buckets with average vitals, anomaly and
alert counts, plus a 24-hour risk distribution.

### ML service directly

```bash
curl http://localhost:8000/health
curl -X POST http://localhost:8000/predict \
  -H "content-type: application/json" \
  -d '{"heart_rate":128,"body_temperature":37.1,"movement":0.0}'
# optional interactive docs: http://localhost:8000/docs
```

The second example is the interesting one: every value is individually plausible, but a racing
heart at complete rest is rare in the correlated baseline, so the Isolation Forest flags it.

---

## 11. Telemetry → ML → alert workflow

1. **Simulator** builds a per-worker profile (baseline HR/temperature/activity drift) and POSTs a
   batch of readings for all 10 workers every 3–5 seconds, injecting anomalies ~8% of the time.
2. **Fastify validation** rejects malformed bodies before any I/O. `worker_id` is resolved against
   PostgreSQL; unknown workers return `404`.
3. **Backend → ML** sends `{worker_id, heart_rate, body_temperature, movement}` to FastAPI. A 5s
   timeout maps failures to a structured `503` (`ml_service_unavailable`) — telemetry is not stored
   with a fabricated score.
4. **ML inference**: the preloaded Isolation Forest computes `decision_function` for the three
   features, maps it to `anomaly_score`, derives `is_anomaly`, then the rule layer computes
   `risk_level` and builds the explanation.
5. **Persistence**: inside one transaction, the backend inserts the telemetry row (with score,
   prediction and risk) and, if `is_anomaly` or risk is high/critical, an alert. The alert type is
   `critical_vitals` for critical risk, `ml_anomaly` for other ML anomalies, otherwise
   `elevated_vitals`. Duplicate alerts of the same type for the same worker within 2 minutes are
   suppressed. Both writes commit together or not at all.
6. **Dashboard**: every 5 seconds it fetches overview, latest telemetry, alerts and trend buckets.
   The UI renders live vitals, risk badges, alert queue and charts from real API data. Operators
   can acknowledge/resolve alerts via `PATCH`, which is reflected on the next poll.

---

## 12. Testing

```bash
# ML service (from ml-service/, with the venv active)
python -m pytest -q

# Backend (PostgreSQL + ML service must be running)
cd backend && npm test

# Frontend type check + production build
cd frontend && npm run build
```

**Verified results on this machine (Windows, Node 24.11.1, npm 10.8.1, Python 3.11.3,
PostgreSQL 19.0):**

| Check | Result |
|---|---|
| `python -m pytest -q` (ml-service) | **5 passed** (model, rules, unusual-combination detection, validation) |
| `npm test` (backend, real DB + real ML) | **9 passed** (health, workers, ingestion, persistence, alerting, status updates, analytics, validation) |
| `npm run build` (frontend) | **TypeScript clean + Vite build succeeded** |
| Manual `POST /api/telemetry` normal | `201`, risk `low`, alert `null`, score `0.0735` |
| Manual `POST /api/telemetry` critical | `201`, risk `critical`, alert persisted, score `0.8026` |
| Simulator | 10 readings every 3–5 s, 0 errors observed |

The backend tests use a real Postgres database and the real ML service (no mocks) and clean up
their `Test %` workers at the end.

---

## 13. Screenshots

No static screenshots are committed because they should show live data. To capture them:

1. Start PostgreSQL, backend, ML service, frontend and the simulator.
2. Wait ~60 seconds so charts and the alert queue have data.
3. Open http://localhost:5173 and take screenshots at ~1440×900:
   - `docs/screenshots/01-overview.png` — stat cards + live workforce + recent alerts
   - `docs/screenshots/02-live-monitoring.png` — worker vitals table with risk badges
   - `docs/screenshots/03-analytics.png` — heart rate, temperature, anomaly and alert charts
   - `docs/screenshots/04-alerts.png` — critical incident with explanation
   - `docs/screenshots/05-light-mode.png` — toggle in the header
4. Save them under `docs/screenshots/` (create the folder) and reference them here.

Windows: `Win + Shift + S`; macOS: `Cmd + Shift + 4`; Linux: your desktop screenshot tool.

---

## 14. Technical decisions worth knowing (interview notes)

- **Two separate layers: ML + rules.** The Isolation Forest answers “is this combination
  statistically rare?”; rules answer “is it dangerous?”. Neither alone is sufficient, and mixing
  them silently would make the system hard to audit.
- **0.5 is meaningful.** The score is a logistic transform of the decision function, so the
  threshold aligns with the model's own anomaly boundary rather than an arbitrary constant.
- **Correlated synthetic baseline.** Activity drives HR and temperature, so the model learns
  realistic joint behavior and can catch a high HR at zero movement — the key demo case.
- **Model loaded once, not per request.** Training happens in a CLI and in `lifespan` fallback;
  `/predict` is inference only.
- **Single transaction for telemetry + alert.** Prevents an alert pointing at missing telemetry and
  keeps the audit trail consistent.
- **Alert de-duplication.** A 2-minute per-worker/per-type suppression window reflects incident
  semantics: one heat-stress episode, one alert.
- **`DISTINCT ON` for latest readings.** One indexed query instead of per-worker N+1 requests.
- **Polling, not WebSockets.** 5-second polling is simpler, survives reconnects, and is adequate
  for human-safety dashboards; the architecture leaves room for SSE/WebSockets later.
- **Fastify JSON-schema validation at the edge.** Bodies are rejected before touching Postgres or
  Python; Pydantic validates again at the ML boundary.
- **No ORM.** Handwritten SQL keeps queries, indexes and transactions visible — useful at this size.
- **INT8 parsed as Number.** `BIGSERIAL` ids would otherwise arrive as strings in JSON and leak into
  the frontend types.
- **Scale-invariance.** No `StandardScaler` around Isolation Forest because tree splits are
  scale-invariant; standardized deviations are computed separately only for explanations.
- **Fallback DB runner.** `embedded-postgres` runs genuine PostgreSQL without Docker, so the project
  is verifiable on constrained machines while `docker-compose.yml` remains the standard path.

---

## 15. Useful scripts

| Location | Command | Description |
|---|---|---|
| root | `npm run db` | Embedded PostgreSQL |
| root | `npm run backend` | Backend with watch mode |
| root | `npm run frontend` | Vite dev server |
| root | `npm run simulator` | Continuous simulator |
| root | `npm run simulator:once` | One batch and exit |
| root | `npm run test:backend` | Backend integration tests |
| root | `npm run typecheck` | Typecheck backend + frontend |
| backend | `npm run db:start` | Embedded PostgreSQL |
| backend | `npm start` / `npm run dev` | API (no watch / watch) |
| backend | `npm test` | Vitest integration suite |
| backend | `npm run sim -- --once --anomaly-rate=0.5` | Simulator with CLI flags |
| ml-service | `python -m app.train` | Retrain and save the model |
| ml-service | `python -m pytest -q` | ML tests |
| frontend | `npm run build` | Typecheck + production build |

Simulator flags: `--once`, `--interval=4000`, `--anomaly-rate=0.08`, `--api=http://host/api`.
Stop a continuous simulator with **Ctrl+C** (SIGINT); it shuts down cleanly.

---

## 16. Limitations

- **Synthetic training data.** The model has learned a plausible baseline, not real worker data;
  production would retrain per site/role with real telemetry and periodic evaluation.
- **No per-worker personalisation.** A single global baseline is used; athletes or workers with
  medical conditions may need calibrated baselines.
- **Point-in-time detection only.** No sequence model, so gradual deterioration and trends are not
  captured; rules compensate only for known critical patterns.
- **No authentication/authorisation.** Suitable for a local MVP only; production needs SSO,
  role-based access and audit logging.
- **CORS is an allowlist**, but there is no rate limiting or authentication; an API gateway should
  handle those for production.
- **In-memory alert deduplication window** is implemented per request against Postgres; a real
  incident system may want explicit episode state.
- **Polling** refresh is 5 seconds, so alerts are not instantaneous.
- **No migrations framework.** `CREATE TABLE IF NOT EXISTS` is fine for an MVP; schema changes
  should move to numbered migrations.
- **Embedded PostgreSQL** is a development convenience only (port 55432, single machine).
- **ML service is synchronous** inside the ingest request; at high ingest rates this should become
  an async queue/worker rather than a blocking call.
- **Frontend bundle** is ~692 KB (200 KB gzipped) because Recharts is bundled eagerly; code-splitting
  by route would reduce initial load.
- **Render's free Postgres is deleted 30 days after creation** (`expiresAt` 2027-01-06 for the current
  instance); swap `DATABASE_URL` for a Neon/Supabase URL to keep the demo alive indefinitely.

---

## 17. Deployment (Render + Vercel)

The repository is a single monorepo; Render builds only the `ml-service/` and `backend/` directories
and Vercel builds only `frontend/`.

**Backend + ML (Render)**

1. Create a free PostgreSQL instance (`safesense-db`) in the Oregon region.
2. Create two web services from this repo, both with auto-deploy on `main`:
   - `safesense-ml` — root directory `ml-service`, runtime Python 3.11, build
     `pip install -r requirements.txt`, start `uvicorn app.main:app --host 0.0.0.0 --port $PORT`.
   - `safesense-api` — root directory `backend`, Node 22, build `npm ci`, start `npm start`.
3. Set the API environment variables:

   | Variable | Value |
   |---|---|
   | `DATABASE_URL` | Render's **internal** connection string |
   | `ML_SERVICE_URL` | `https://safesense-ml.onrender.com` |
   | `CORS_ORIGINS` | `https://*.vercel.app` (comma-separated allowlist; `*` matches a subdomain) |
   | `SIMULATOR_ENABLED` | `true` — runs the IoT simulator inside the API process |
   | `SIMULATOR_INTERVAL_MS` | `5000` |
   | `SIMULATOR_ANOMALY_RATE` | `0.08` |

   Tables and the 10 demo workers are created automatically on first boot.

**Dashboard (Vercel)**

1. Import the repo, set **Root Directory** to `frontend` (Vite is auto-detected).
2. Add `VITE_API_URL=https://safesense-api-bozv.onrender.com/api` for Production, then deploy.
3. The deployed origin only needs to match the API's `CORS_ORIGINS` allowlist.

`render.yaml` in the repo root is an equivalent blueprint if you prefer infrastructure-as-code over
the dashboard.
