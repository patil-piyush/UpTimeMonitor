# Uptime Monitor

A lightweight, full-stack uptime monitor. Upload a CSV of URLs, and it pings
each one on its own interval, tracking HTTP status, response time, and
up/down state over time.

Built for the Tetriz.ai assignment. See [`AI_LOG.md`](./AI_LOG.md) for the AI
collaboration log, and [`/docs`](./docs/README.md) for full developer
documentation (API reference, data models, architecture, CSV format).

---

## 1-line setup

```bash
docker compose up --build
```

This starts three containers: MongoDB, the backend API + ping worker, and the
frontend (nginx serving the built React app, proxying `/api/*` to the
backend). Once it's up:

- **Frontend dashboard:** http://localhost:3000
- **Backend API:** http://localhost:5000/api
- **MongoDB:** exposed on `localhost:27017` if you want to inspect it directly

First boot takes a little longer (building both images); subsequent
`docker compose up` runs are fast.

---

## How monitors get added

There's no "add one URL" form by design — at the scale this is meant for (a
few dozen URLs), filling out a form one row at a time is bad UX. Instead:

1. Open http://localhost:3000 and click **"+ Add monitors from CSV"**.
2. Click **"Download template (.csv)"** to get the expected column format.
3. Fill in your rows (only `url` is required — see [`docs/csv-format.md`](./docs/csv-format.md) for all columns).
4. Upload the filled-in CSV. You'll get a summary of how many rows were added
   vs. rejected, with the specific reason for any rejected row.

The dashboard polls every ~7 seconds, so newly added monitors will show
`pending` until the next ping cycle (every 15s the worker checks who's due),
then flip to `up`/`down`.

---

## Testing up vs. down detection

To verify both states render correctly:

1. Make sure the stack is running: `docker compose up --build`.
2. Open http://localhost:3000.
3. Download the CSV template and add two rows:
   ```csv
   name,url,interval_seconds,method,expected_status_codes,timeout_ms,headers,is_active
   Healthy Test,https://example.com,30,GET,200-299,8000,,true
   Broken Test,https://thisurlwillnotresolve.invalid,30,GET,200-299,8000,,true
   ```

- **Sample CSV File:**  
  https://drive.google.com/file/d/1fRdB4PSFurACGAEdrUHa_o-h4ij36gtA/view?usp=sharing

   (The template file already ships with both of these rows pre-filled — you
   can just upload `backend/templates/monitors_template.csv` as-is for the
   fastest path to verifying this.)
4. Upload the CSV.
5. Within ~15-30 seconds (one cron tick), refresh the dashboard:
   - **Healthy Test** should show a green **Up** badge, status code `200`,
     and a response time.
   - **Broken Test** should show a red **Down** badge, no status code, and an
     error message ("DNS lookup failed (host not found)").
6. Click into either monitor's detail page to see its check history and
   response-time chart.

This was also verified directly against the backend logic (outside Docker,
against real DNS) during development — see `PROGRESS.md` for those manual test
results.

---

## Project structure

```
/backend            Express API + Mongoose models + cron ping worker
/frontend           React (Vite) dashboard, served by nginx in prod
docker-compose.yml   Orchestrates mongo + backend + frontend
/docs                Full developer documentation
AI_LOG.md            AI collaboration log
PROGRESS.md          Build log and key decisions, chronological
```

---

## Configuration

Backend environment variables (set in `docker-compose.yml`, overridable via
`backend/.env` for local non-Docker runs — see `backend/.env.example`):

| Variable | Default | Meaning |
|---|---|---|
| `MONGO_URI` | `mongodb://mongo:27017/uptime_monitor` | Mongo connection string |
| `CRON_TICK_SECONDS` | `15` | How often the worker checks for due monitors |
| `PING_CONCURRENCY` | `15` | Max concurrent in-flight pings per tick |
| `DEFAULT_PING_TIMEOUT_MS` | `8000` | Fallback timeout if a CSV row omits `timeout_ms` |
| `DEFAULT_INTERVAL_SECONDS` | `60` | Fallback ping interval if a CSV row omits `interval_seconds` |

---

## Running without Docker (local dev)

```bash
# Terminal 1 - Mongo (or use a local install / Atlas)
docker run -p 27017:27017 mongo:7

# Terminal 2 - backend
cd backend
cp .env.example .env
npm install
npm run dev

# Terminal 3 - frontend
cd frontend
npm install
npm run dev
```

The Vite dev server proxies `/api` to `http://localhost:5000` automatically
(see `frontend/vite.config.js`), so no extra config is needed.

---

## Deployment sketch

See [`docs/deployment-sketch.md`](./docs/deployment-sketch.md) for the full
write-up. Short version: two ECS Fargate services (frontend, backend) behind
an ALB with path-based routing for `/api/*`, and a managed MongoDB Atlas
cluster instead of self-hosting the database.
