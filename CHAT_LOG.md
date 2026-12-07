# SafeSense AI — Build Session Log

Saved: 2026-12-07
Project: `safesense-ai/`
Agent: Buffy (Freebuff)
Model: DeepSeek V4.1 Flash Fast

This file is the record of the build session: what was asked, what was built, the decisions
taken along the way, the verification that was actually run, and the final delivered report.
Host chat transcripts are not stored on disk, so this log is reconstructed from the session
record — it captures the content of the conversation, not a byte-exact playback.

---

## 1. User request

> Build a complete, working MVP named **SafeSense AI – Industrial IoT Safety Monitoring &
> Anomaly Detection Platform** from scratch, not just a plan, with a React dashboard,
> Node.js/Fastify backend, Python Isolation Forest service, PostgreSQL, simulator, tests, and docs.
>
> "Do not just explain the implementation or generate a plan. Actually create the project,
> write the code, install dependencies, run services, test APIs, fix errors, and deliver a
> working application."

### Required stack

| Layer       | Required technology |
|-------------|---------------------|
| Frontend    | React + Vite + TypeScript + Tailwind + Recharts + Axios + Lucide |
| Backend     | Node.js + TypeScript + Fastify + PostgreSQL + `pg` |
| ML service  | Python + FastAPI + Scikit-learn + NumPy + Pandas + Isolation Forest |
| Database    | PostgreSQL, Docker Compose |
| Simulator   | ≥10 workers, readings every 3–5 s, anomaly injection, start/stop control |

### Required API endpoints

- Workers — `GET /api/workers`, `GET /api/workers/:id`, `POST /api/workers`
- Telemetry — `POST /api/telemetry`, `GET /api/telemetry`, `GET /api/telemetry/latest`, `GET /api/telemetry/worker/:id`
- Alerts — `GET /api/alerts`, `PATCH /api/alerts/:id/status`
- Analytics — `GET /api/analytics/overview`, `GET /api/analytics/trends`

### Required dashboard

- Overview stats, live monitoring, analytics, alerts.
- 5-second polling against the real API.
- Dark/light industrial UI, loading / error / empty states.
- No TODOs or placeholders for core functionality, no hardcoded secrets, no fabricated test results.

### Required deliverable

A final answer covering project structure, start commands, URLs, API examples, test results,
end-to-end workflow, interview-style design decisions, and limitations.

Priority order if constraints appeared: telemetry → ML → PostgreSQL → dashboard.

---

## 2. Environment constraints discovered

| Check | Result | Consequence |
|-------|--------|-------------|
| `docker` | Not installed | `docker-compose.yml` is shipped for users with Docker, but the session needed another way to run real PostgreSQL |
| `psql` | Not installed | No client shell; all access is through `pg` |
| Global `pip install` | Failed on Windows script rewrite (`websockets.exe` in use) | ML dependencies installed into `ml-service/.venv` instead |
| Node / npm | v24.11.1 / 10.8.1 | Fine as-is |
| Python | 3.11.3 | Fine as-is |
| Vite binding | `localhost:5173` works, `127.0.0.1:5173` returns 000 (IPv6 `::1` bind) | All documented URLs use `localhost` |

**Solution for the database:** `embedded-postgres` — real PostgreSQL 19 binaries launched
programmatically from `backend/src/db/localPostgres.ts` on port **55432**, with the data
directory under `backend/.pgdata`. Port 55432 avoids clashing with a conventional local 5432,
and the shipped Compose file uses 5433 to avoid it too.

---

## 3. Build phases and results

### 3.1 ML service (`ml-service/`) — built first, per priority order

- `app/model.py` — Isolation Forest trained on 8,000 synthetic, correlated samples
  (heart rate, body temperature, movement), artifact persisted to
  `model/isolation_forest.joblib`, loaded once on startup.
- Score = logistic transform of `decision_function`, scaled so **0.5 is exactly the decision
  boundary** and higher means more anomalous.
- Separate, transparent rule layer: heart-rate limits, temperature limits, and immobility
  combined with elevated heart rate. Final risk = max(ML verdict, rule verdict), but the two
  are reported separately so the UI never pretends a threshold breach came from the model.
- Explanations returned per reading (which features drove the score, which rule fired).
- `app/main.py` — `GET /health`, `POST /predict`, lifespan model loading.
- `app/schemas.py` — Pydantic request/response contracts.
- `app/train.py` — retraining entry point, `python -m app.train`.
- `tests/test_api.py` — 5 tests.

**Verified:** `pytest` → **5 passed in 6.31s**.

### 3.2 PostgreSQL layer + backend (`backend/`)

- `src/db/` — connection pool, `schema.sql`, `init.ts` (idempotent schema creation),
  `seed.ts` (10 workers), `localPostgres.ts` (embedded server lifecycle).
- Plain SQL over an ORM; JSON-schema validation in Fastify routes instead of adding Zod.
- Routes: workers, telemetry, alerts, analytics — exactly the endpoints required.
- Services: `mlClient.ts`, `telemetry.ts` (ingestion + alert raising), `alerts.ts`,
  `workers.ts`, `analytics.ts`.
- **Atomicity:** telemetry insert + alert creation run in one database transaction.
- **Dedupe:** at most one open alert per worker per alert type within 2 minutes; a suppressed
  insert returns `alert: null` rather than inventing a second alert.
- Structured logging, central error handler, CORS for the dashboard, `/health`.
- `src/server.ts` initialises the DB before listening and shuts down gracefully.
- `test/api.test.ts` — 9 integration tests against the **real** database and the **real** ML
  service (no mocks).

**Verified:** `tsc --noEmit` clean; vitest → **9 passed in 935 ms**.

Confirmed API values end-to-end:

| Input (HR / temp / movement) | ML score | Level | Alert |
|---|---|---|---|
| 78 / 36.8 / 0.45 | 0.0735 | low | `null` |
| 172 / 39.8 / 0.03 | 0.8026 | critical | `critical_vitals` |
| 128 / 37.1 / 0.0 | — | ML anomaly | `ml_anomaly` (caught by the model, not a rule) |

### 3.3 Simulator

- 10 workers, each with its own baseline profile, sending every 3–5 seconds.
- Anomaly injection at a configurable rate; graceful `Ctrl+C`/SIGINT shutdown.
- CLI flags: `--once`, `--interval`, `--anomaly-rate`, `--api`.

**Verified:** a run at 100 % injection produced **0 errors and 10/10 anomalies detected**.

### 3.4 React dashboard (`frontend/`)

- Four pages: Overview, Live Monitoring, Analytics, Alerts.
- Dark/light industrial theme, hand-rolled hash routing (no React Router dependency added),
  5-second polling via `hooks/usePolling.ts`, Recharts trend/sparkline charts.
- Loading, error and empty states on every data view; alerts support
  `open → acknowledged → resolved`.

**Verified:** `tsc` clean; production build succeeded — 2064 modules,
**691.91 kB JS / 199.77 kB gzip** (Recharts dominates the bundle).

### 3.5 Docs and project furniture

- `README.md` (574 lines): architecture, setup, environment variables, API examples,
  ML explanation, test results, screenshot instructions, limitations.
- `docker-compose.yml` — PostgreSQL 16 on port 5433.
- `.gitignore`, root `package.json` with convenience scripts, backend `.env` + `.env.example`,
  frontend and ML `.env.example`.
- Removed temporary artifacts: `backend/pgprobe.mjs`, `pip-install.log`.

---

## 4. Design decisions (interview-style)

1. **Isolation Forest + rule layer, not thresholds alone.** Thresholds are explainable but miss
   unusual *combinations*; the model catches those. The rule layer is kept separate so every
   alert can say whether it came from the model or a policy limit.
2. **0.5 = decision boundary.** The logistic transform makes scores comparable and gives the
   dashboard an intuitive "how anomalous is this, 0–1" number.
3. **Transaction around telemetry + alert.** A reading must never be stored without its alert,
   or vice versa; a partial write would silently lose a safety event.
4. **Alert dedupe (2 min, per worker, per type).** A worker in a sustained abnormal state would
   otherwise generate an alert every 3–5 seconds and bury the operator.
5. **Polling over WebSockets.** Requirements asked for 5-second polling; polling survives
   restarts, needs no connection state, and is trivially testable with curl.
6. **No ORM.** The schema is five tables; plain parameterised SQL keeps the data flow visible
   and removes a dependency.
7. **Local state + hash routing.** Four pages; React Router would add a dependency for no gain.
8. **Seed workers only.** Telemetry, analytics and alerts are produced by the live simulator,
   so the dashboard shows genuine data rather than fixtures.
9. **`tsx` runtime, no compile-to-dist claim.** The backend runs TypeScript directly; the docs
   say so instead of implying a build artifact exists.
10. **Graceful degradation of the ML dependency.** The API validates and persists readings even
    when the ML service is unreachable, flagging the prediction as unavailable rather than
    dropping the safety data.

---

## 5. Verification actually performed

| Check | Command | Result |
|---|---|---|
| ML tests | `cd ml-service && .venv/Scripts/python -m pytest` | 5 passed |
| Backend typecheck | `cd backend && npx tsc --noEmit` | clean |
| Backend tests (real DB + real ML) | `cd backend && npm test` | 9 passed |
| Frontend typecheck | `cd frontend && npx tsc --noEmit` | clean |
| Frontend build | `cd frontend && npm run build` | success, 2064 modules |
| Dashboard | `GET localhost:5173` | 200 |
| Dashboard → API proxy | Vite proxy request | 200 |
| Backend | `GET localhost:4000/health` | 200 |
| ML service | `GET localhost:8000/health` | 200 |
| PostgreSQL | TCP connect on 55432 | open |
| Simulator | live run | ticking, 0 errors, 10/10 anomalies |
| Database snapshot | SQL counts | 10 workers, 522 readings, 30 alerts, 62 anomalies (24 h) |

**Not verified:** the dashboard was never visually inspected in a browser — only the served
HTML, proxy, typecheck and build were checked. Static screenshots are deliberately not committed;
the README explains how to capture them.

---

## 6. Final delivered report (as sent)

### Structure

```
safesense-ai/
├── backend/          Node.js + TypeScript + Fastify API, DB layer, simulator
│   ├── src/routes/       workers, telemetry, alerts, analytics
│   ├── src/services/     mlClient, telemetry ingestion, alerts, analytics
│   ├── src/db/           pool, schema.sql, init, seed, embedded PostgreSQL
│   ├── src/simulator/    IoT device simulator
│   └── test/api.test.ts  9 integration tests
├── ml-service/       FastAPI + scikit-learn Isolation Forest
│   ├── app/              model, schemas, routes, training
│   ├── model/            generated joblib artifact
│   └── tests/test_api.py 5 tests
├── frontend/         React + Vite + TypeScript + Tailwind + Recharts
│   └── src/              pages, components, polling hook, theme, API client
├── docker-compose.yml
├── package.json
└── README.md
```

### Start commands

```bash
# 1. Database (real PostgreSQL via embedded binaries; Docker alternative in README)
cd backend && npm run db:start

# 2. ML service
cd ml-service && .venv/Scripts/python -m uvicorn app.main:app --port 8000

# 3. Backend API
cd backend && npm start

# 4. Dashboard
cd frontend && npm run dev

# 5. Simulator (separate terminal)
cd backend && npm run sim
```

### URLs

- Dashboard — http://localhost:5173
- Backend API — http://localhost:4000
- ML service — http://localhost:8000 (docs at `/docs`)
- PostgreSQL — `postgresql://safesense:safesense@localhost:55432/safesense`

### API examples

```bash
# List workers
curl http://localhost:4000/api/workers

# Ingest a normal reading
curl -X POST http://localhost:4000/api/telemetry \
  -H "Content-Type: application/json" \
  -d '{"workerId":"<uuid>","heartRate":78,"bodyTemperature":36.8,"movement":0.45}'

# Ingest a critical reading
curl -X POST http://localhost:4000/api/telemetry \
  -H "Content-Type: application/json" \
  -d '{"workerId":"<uuid>","heartRate":172,"bodyTemperature":39.8,"movement":0.03}'

# Overview analytics
curl http://localhost:4000/api/analytics/overview

# Trend points (60 minutes, 5-minute buckets)
curl "http://localhost:4000/api/analytics/trends?range=60m&bucket=5m"

# Acknowledge an alert
curl -X PATCH http://localhost:4000/api/alerts/<id>/status \
  -H "Content-Type: application/json" \
  -d '{"status":"acknowledged"}'
```

### End-to-end workflow

1. The simulator produces a reading for a worker with an individual baseline profile.
2. `POST /api/telemetry` validates the payload with a JSON schema.
3. The backend calls `POST /predict` on the ML service.
4. The ML service returns a 0–1 anomaly score, level, rule verdict and explanations.
5. In a single transaction the backend inserts the reading and, unless suppressed by the
   2-minute dedupe window, the alert.
6. The dashboard polls every 5 seconds: latest readings table, overview counters, alert queue,
   and `analytics/trends` (empty buckets are returned as `null`, not dropped, so charts keep
   honest spacing).
7. An operator acknowledges and resolves alerts; state transitions are persisted.

### Limitations

- Docker was unavailable in the session, so PostgreSQL runs from embedded binaries; the Compose
  file is provided but was not executed here.
- The ML model is trained on synthetic data — it demonstrates the pipeline, not clinical validity.
- Polling, not push; no authentication or multi-tenancy; dashboards assume a trusted network.
- Analytics is computed by SQL aggregation over the telemetry table; fine at MVP volume, would
  need rollups or a time-series store at production scale.
- The UI was verified by build, typecheck and HTTP checks, not by visual inspection.
- Not a git repository: nothing was committed or pushed.

---

## 7. Follow-ups proposed, not done

- Visual browser review of the four pages in both themes.
- Per-worker baseline models instead of one global Isolation Forest.
- Full Docker Compose path (DB + ML + API + dashboard) exercised end-to-end.
- Authentication and role-based alert triage.
