# Architecture

## Components

```
┌─────────────┐       polls every 5-10s        ┌─────────────┐
│  Frontend    │ ───────────────────────────▶  │   Backend    │
│  (React)     │ ◀───────────────────────────  │  (Express)   │
└─────────────┘       JSON over REST            └──────┬───────┘
                                                          │
                                          ┌───────────────┼────────────────┐
                                          │               │                │
                                   ┌──────▼─────┐  ┌──────▼──────┐  ┌──────▼──────┐
                                   │  Mongoose   │  │ node-cron   │  │  CSV parser │
                                   │  models     │  │ ping worker │  │  (multer +  │
                                   │             │  │             │  │  csv-parse) │
                                   └──────┬──────┘  └──────┬──────┘  └─────────────┘
                                          │                │
                                          ▼                ▼
                                   ┌─────────────────────────────┐
                                   │          MongoDB             │
                                   │  monitors / healthchecks     │
                                   └───────────────┬───────────────┘
                                                    │
                                                    ▼ (outbound HTTP)
                                          External monitored URLs
```

## Why a single Node process (not separate worker service)

At this scale (a few dozen URLs, ~1 min interval) a separate worker process/queue
(e.g. BullMQ + Redis) would be over-engineering. The cron worker runs `node-cron`
inside the same Express process. It's simpler to containerize (one backend
container instead of two), simpler to reason about, and still comfortably fast —
see `backend-internals.md` for the concurrency model that keeps it that way.

If this needed to scale to thousands of URLs or sub-10-second intervals, the
natural next step would be splitting the worker into its own container/service
with a real job queue, since a single process's outbound connection pool and
event loop would start to become the bottleneck.

## Request flow: CSV upload

1. User downloads `monitors_template.csv` from `GET /api/monitors/template`.
2. User fills it in (up to a few dozen rows) and uploads via the frontend.
3. Frontend sends it as `multipart/form-data` to `POST /api/monitors/upload-csv`.
4. `uploadMiddleware` (multer) buffers the file in memory (no disk write needed
   at this file size) and validates it's actually a `.csv`.
5. `csvService.parseMonitorsCsv` parses + validates every row independently.
6. `monitorController.uploadCsv` inserts valid rows one-by-one (so a duplicate
   URL against existing data doesn't abort the whole batch), and returns a
   summary plus a list of any rejected rows with reasons.

## Request flow: a single ping tick

1. Every `CRON_TICK_SECONDS` (default 15s), `pingWorker.runTick()` fires.
2. It queries for monitors that are `isActive`, not `checkInProgress`, and past
   their own `intervalSeconds` since `lastCheckedAt`.
3. Due monitors are marked `checkInProgress: true` immediately (prevents a slow
   tick from double-pinging the same URL).
4. All due monitors are pinged **concurrently**, capped at `PING_CONCURRENCY`
   in-flight requests at once via `p-limit`.
5. Results are batched into one `HealthCheck.insertMany` and one
   `Monitor.bulkWrite`, not per-URL writes.
6. Dashboard's next poll picks up the new `lastStatus` / `lastResponseTimeMs`.

See `backend-internals.md` for the full reasoning behind each of these choices.
