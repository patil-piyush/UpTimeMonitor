# PROGRESS.md — Build Log

Tracks what's been built, what's left, and key decisions, in chronological order.
This is a working log for me (and for resuming if the session breaks) — not the
polished docs for other developers (see `/docs`) or the AI collaboration log
(see `AI_LOG.md`).

---

## Status: Backend, frontend, Docker Compose, and all docs complete.

## Decisions locked in during planning

- **No manual "add one URL" form.** User uploads a CSV of up to a few dozen
  monitors in one shot via `POST /api/monitors/upload-csv`. This was an explicit
  pivot away from the original per-URL form design after reviewing the UX cost
  of manually entering 20-30 rows in a browser form.
- **CSV columns:** `name, url, interval_seconds, method, expected_status_codes,
  timeout_ms, headers, is_active`. Only `url` is required; everything else
  falls back to sane defaults. Template lives at
  `backend/templates/monitors_template.csv` and is also served at
  `GET /api/monitors/template` so the frontend can offer a one-click download.
- **Partial success on CSV upload is normal, not an error.** Each row is
  validated and inserted independently. A CSV with 28 good rows and 2 bad ones
  returns 201 with a summary (`inserted`, `rejected`) plus a `rejectedRows`
  array naming the exact row number and reason. Nothing about one bad row
  blocks the other 28.
- **Denormalized `Monitor.last*` fields** (`lastStatus`, `lastStatusCode`,
  `lastResponseTimeMs`, `lastCheckedAt`, `lastErrorMessage`) so the dashboard's
  main list query is a flat `find()` with no aggregation against `HealthCheck`,
  even as history grows into the thousands of rows.
- **Concurrent pinging, not sequential.** The cron worker uses `p-limit` (cap
  configurable via `PING_CONCURRENCY`, default 15) with `Promise.allSettled`
  across all monitors due in a given tick. Sequential `await`-in-a-loop pinging
  was explicitly rejected during planning — it would make a 30-URL batch take
  as long as the slowest 30 requests added together instead of running in
  parallel.
- **Cron ticks every 15s** (`CRON_TICK_SECONDS`), independent of each
  monitor's own `intervalSeconds` (default 60s, user-configurable per row in
  the CSV). Each tick asks "who's actually due?" rather than locksteppping
  every monitor to the same fixed interval — this spreads load and respects
  per-row interval overrides.
- **`checkInProgress` flag** on `Monitor` prevents overlapping pings against
  the same slow/hanging URL across ticks.
- **Status classification:** 2xx/3xx within `expected_status_codes` → up;
  anything else (wrong status, timeout, DNS failure, connection refused, TLS
  error, redirect loop) → down, with a human-readable `errorMessage` captured
  per failure mode (see `pingService.js::classifyError`).
- **Bulk writes per tick**, not per-URL: `HealthCheck.insertMany` +
  `Monitor.bulkWrite`, so a 30-monitor tick is 2 DB round trips, not 60.
- **Keep-alive HTTP agents** reused across pings to the same hosts.

## Built so far (backend)

- `src/models/Monitor.js`, `src/models/HealthCheck.js`
- `src/services/csvService.js` — CSV parse + per-row validation
- `src/utils/statusMatcher.js` — handles `"200-299"` / `"200,201,204"` style specs
- `src/services/pingService.js` — single-URL ping with error classification
- `src/workers/pingWorker.js` — cron orchestrator, concurrency, bulk writes
- `src/controllers/monitorController.js` — upload-csv, CRUD, history, template download
- `src/routes/monitorRoutes.js`, `src/routes/healthRoutes.js`
- `src/middlewares/uploadMiddleware.js` (multer, memory storage, 2MB cap, .csv only)
- `src/middlewares/errorHandler.js`
- `src/app.js`, `src/server.js`, `src/config/`
- `Dockerfile`, `.dockerignore`, `.env.example`
- `templates/monitors_template.csv`

## Tested manually (no Mongo needed for these)

- ✅ `csvService.parseMonitorsCsv` against the actual template file — 4/4 rows
  valid, headers JSON parsed correctly, defaults applied where columns omitted.
- ✅ `pingService.pingMonitor` against an unresolvable host → `status: "down"`,
  `errorMessage: "DNS lookup failed (host not found)"`.
- ✅ `pingService.pingMonitor` against a real reachable host → `status: "up"`,
  `statusCode: 200`.
- ✅ All backend `.js` files pass `node --check` (syntax-clean).

## Not yet tested

- Full API against a live MongoDB container (needs `docker compose up` or a
  local Mongo instance — sandbox doesn't have one running yet).
- The worker's actual cron tick end-to-end against the DB.
- CSV upload via real `multipart/form-data` HTTP request (logic tested directly,
  not through the HTTP layer yet).

## Next steps

1. `docker-compose.yml` wiring backend + frontend + mongo.
2. Frontend: dashboard (list + status badges + CSV upload/download), monitor detail page.
3. End-to-end test: `docker compose up`, upload CSV with example.com + a broken
   URL, confirm both states render correctly.
4. README with setup, testing steps, deployment sketch.
5. AI_LOG.md with prompts and the course-correction note.

## Built (frontend)

- React + Vite, no UI framework — hand-styled with CSS variables, terminal/ops
  monitoring aesthetic (dark background, monospace data, green/red/amber
  status system) since that's grounded in what the product actually is.
- `pages/Dashboard.jsx` — monitor list, polls `GET /api/monitors` every 7s,
  pause/resume + delete actions, CSV uploader, empty state.
- `pages/MonitorDetail.jsx` — single monitor stats, response-time line chart
  (Recharts), recent check history table.
- `components/CsvUploader.jsx` — template download link + drag/drop upload +
  per-row rejection summary rendered from the upload-csv API response.
- `components/StatusBadge.jsx` — up/down/pending badge, pulsing dot on "up".
- `components/MonitorRow.jsx` — one dashboard table row.
- `api/client.js` — thin fetch wrapper, all calls to relative `/api/...` paths
  (no base URL baked in at build time — see networking note below).
- React Router for `/` and `/monitors/:id`.

## Built (Docker / orchestration)

- `docker-compose.yml` — three services: `mongo` (official image, named
  volume, healthcheck), `backend` (builds `./backend/Dockerfile`), `frontend`
  (builds `./frontend/Dockerfile`, multi-stage: Vite build → nginx serve).
- **Networking decision:** the frontend never gets an API base URL baked in
  at build time. Instead, `nginx.conf` proxies `/api/*` to
  `http://backend:5000/api/*` inside the Docker network, and the Vite dev
  server (`vite.config.js`) does the same proxy to `localhost:5000` for local
  non-Docker development. The frontend code always calls relative `/api/...`
  paths — this avoids the complexity of passing build-time env vars through
  `docker-compose.yml` into a Vite build step, which would otherwise require
  `build.args` plumbing for a value that's really a deployment-time concern.

## Tested

- ✅ Backend: see earlier section (CSV parser, ping service, syntax check) —
  all still valid, untouched since.
- ✅ Frontend: `npx vite build` succeeds cleanly against the full app
  (443 modules, no errors).
- ⚠️ **Not tested in this session:** `docker compose up --build` end-to-end.
  This sandbox has no Docker daemon available, so the full container
  orchestration (Mongo connectivity from the backend container, nginx
  proxying to the backend container, the actual up/down CSV test from the
  README) needs to be run locally to confirm. All three Dockerfiles and
  `docker-compose.yml` were written carefully against known-correct patterns
  and each piece was verified independently (backend logic tested directly,
  frontend build tested directly), but the full container-to-container
  networking has not been exercised.

## Final deliverables

- `README.md` — setup, CSV-based testing steps, config table, deployment sketch.
- `AI_LOG.md` — AI stack, the actual prompts used, and the documented course
  correction (form → CSV pivot, plus the multer v1→v2 swap).
- `docs/` — architecture, API reference, data models, CSV format, backend
  internals, deployment sketch (Terraform excerpt for ECS Fargate + Atlas).
