# Backend Internals

## Directory layout

```
backend/
├── src/
│   ├── config/          # env loading + Mongo connection
│   ├── models/           # Mongoose schemas: Monitor, HealthCheck
│   ├── routes/            # Express routers — map URLs to controller functions
│   ├── controllers/    # Request handlers — validation, calling services, shaping responses
│   ├── services/         # Pure(ish) business logic: CSV parsing, pinging
│   ├── workers/          # The cron-driven background ping orchestrator
│   ├── middlewares/  # multer upload config, centralized error handler
│   ├── utils/              # Small stateless helpers (status code matching)
│   ├── app.js             # Express app wiring (no listen() here — testable)
│   └── server.js        # Entrypoint: connect DB, start worker, app.listen()
├── templates/          # monitors_template.csv
├── Dockerfile
└── .env.example
```

The split between `controllers` and `services` is deliberate: controllers know
about HTTP (req/res, status codes), services don't. `csvService.parseMonitorsCsv`
and `pingService.pingMonitor` are both directly unit-testable with plain
function calls, no Express or Mongo mocking required — see the manual tests
documented in `PROGRESS.md`.

## Middlewares

- **`uploadMiddleware.js`** — multer configured for in-memory storage (no temp
  files on disk, fine at a 2MB cap), rejects non-`.csv` uploads at the
  multipart layer before the file ever reaches the controller.
- **`errorHandler.js`** — single `next(err)` sink for the whole app. Maps
  known error shapes (Mongoose `ValidationError`, Mongo duplicate-key `11000`,
  multer's file-size limit, csv-format rejection) to appropriate HTTP status
  codes, so controllers can just `catch(err) { next(err) }` without
  duplicating status-code logic everywhere.

## The ping worker (`workers/pingWorker.js`)

This is the most failure-sensitive part of the system, so the design choices
here are worth calling out explicitly:

- **`getDueMonitors()`** — only pulls monitors that are active, not currently
  mid-check, and past their own interval. This means a tick with nothing due
  is a cheap no-op, not a wasted ping cycle.
- **`checkInProgress` lock** — set to `true` *before* pinging starts, cleared
  after. If a URL is unusually slow and a tick fires again before the previous
  ping for that monitor finished, the second tick simply skips it rather than
  stacking concurrent requests at the same target.
- **Concurrency cap via `p-limit`** — `Promise.allSettled` over all due
  monitors, with at most `PING_CONCURRENCY` (default 15) actually in flight at
  once. This is what lets 30 URLs get checked in roughly the time of the
  *slowest single request* rather than the *sum* of all 30 — the difference
  between a multi-minute tick and a few-second one.
- **`Promise.allSettled` not `Promise.all`** — a single ping throwing an
  unexpected error (shouldn't happen since `pingService` catches everything
  internally, but defensively) won't abort the whole batch.
- **Bulk writes** — `HealthCheck.insertMany` once, `Monitor.bulkWrite` once,
  per tick — not per monitor. A 30-URL tick is 2 DB round trips, not 60.
- **Safety-net unlock** — after the bulk write, any monitor still flagged
  `checkInProgress: true` (which shouldn't happen given `pingService` never
  throws, but guards against an unexpected crash) gets force-cleared so it
  doesn't get stuck "in progress" forever.

## Error classification (`services/pingService.js::classifyError`)

Maps low-level Node/axios error codes to readable messages so the frontend
can show *why* something is down, not just a red dot:

| Error code | Meaning |
|---|---|
| `ECONNABORTED` / timeout message | Request exceeded `timeoutMs` |
| `ENOTFOUND` | DNS lookup failed |
| `ECONNREFUSED` | Target refused the connection |
| `ECONNRESET` | Connection reset mid-request |
| Certificate-related message | TLS/cert error |
| "Max redirects" | Redirect loop, capped at 5 hops |

## Status matching (`utils/statusMatcher.js`)

Parses the `expected_status_codes` CSV column (`"200-299"`, `"200,201,204"`,
or a mix like `"200-204,301"`) and checks a response's actual status code
against it. Falls back to "any 2xx/3xx counts as up" if the spec is missing or
malformed, so a typo in this optional column degrades gracefully instead of
breaking the monitor.
