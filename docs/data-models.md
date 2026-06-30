# Data Models

## `Monitor` (`src/models/Monitor.js`)

| Field | Type | Notes |
|---|---|---|
| `name` | String | From CSV, or hostname if omitted |
| `url` | String | Unique. Validated at the CSV-parsing layer before insert |
| `method` | String | `GET` / `HEAD` / `POST`, default `GET` |
| `intervalSeconds` | Number | Min 15, default 60 |
| `timeoutMs` | Number | Min 1000, default 8000 |
| `expectedStatusCodes` | String | e.g. `"200-299"` or `"200,201,204"` |
| `headers` | Mixed (object) | Custom request headers, e.g. `Accept` |
| `isActive` | Boolean | Paused monitors are skipped by the worker entirely |
| `lastStatus` | String | `up` / `down` / `pending` |
| `lastStatusCode`, `lastResponseTimeMs`, `lastErrorMessage`, `lastCheckedAt` | — | Denormalized latest result |
| `checkInProgress` | Boolean | True while a ping for this monitor is in flight |
| `sourceBatchId` | String | UUID of the CSV upload batch that created this row |

### Why the `last*` fields are denormalized onto `Monitor`

The dashboard's primary query is "give me all monitors and their current
status" — that's a flat `Monitor.find()` with zero aggregation. If status had
to be derived by joining against the latest `HealthCheck` per monitor, the
list endpoint would need either an aggregation pipeline (`$lookup` + `$sort` +
`$group`) or N+1 queries — both unnecessary cost for a query that runs on
every dashboard poll. The trade-off is that `Monitor` and `HealthCheck` can in
theory drift if a write fails halfway — handled by writing both in the same
tick with `ordered: false` bulk operations so one partial failure doesn't
silently corrupt the other.

---

## `HealthCheck` (`src/models/HealthCheck.js`)

| Field | Type | Notes |
|---|---|---|
| `monitorId` | ObjectId (ref `Monitor`) | Indexed |
| `status` | String | `up` / `down` |
| `statusCode` | Number \| null | Null if the request never got a response (timeout, DNS failure, etc.) |
| `responseTimeMs` | Number | Wall-clock time for the request, including failures |
| `errorMessage` | String \| null | Human-readable reason when `status === "down"` |
| `checkedAt` | Date | Indexed together with `monitorId` for fast "recent history for monitor X" queries |

This collection is pure history/audit trail — append-only from the worker's
perspective, queried via `GET /api/monitors/:id/history`, and bulk-inserted
once per tick rather than once per URL.
