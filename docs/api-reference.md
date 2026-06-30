# API Reference

Base URL (local): `http://localhost:5000/api`

All responses are JSON. Errors follow `{ "error": "message" }`.

---

## Monitors

### `GET /api/monitors/template`
Downloads `monitors_template.csv` — the column format for bulk upload.

**Response:** `text/csv` file attachment.

---

### `POST /api/monitors/upload-csv`
Bulk-registers monitors from a CSV file. This is the **only** way to add
monitors — there is no single-URL form endpoint exposed in the UI by design
(see `docs/csv-format.md` for why).

**Request:** `multipart/form-data`, field name `file`, must be `.csv`, max 2MB.

**Response `201`:**
```json
{
  "batchId": "a1b2c3d4-...",
  "summary": { "totalRows": 30, "inserted": 28, "rejected": 2 },
  "inserted": [{ "id": "...", "name": "Example", "url": "https://example.com" }],
  "rejectedRows": [
    { "row": 14, "url": "not-a-url", "errors": ["\"not-a-url\" is not a valid http/https URL"] },
    { "row": 22, "url": "https://example.com", "errors": ["URL already exists in the system"] }
  ]
}
```

**Response `400`:** missing file, wrong file type, or fatal CSV problem (e.g.
missing `url` column entirely).

> Partial success is the expected normal case — 28 inserted / 2 rejected is a
> `201`, not an error. Only structurally broken CSVs (no `url` column, unparsable
> file) return `400` for the whole request.

---

### `GET /api/monitors`
Lists all monitors with their latest known status. This is what the dashboard polls.

**Response `200`:**
```json
{
  "count": 30,
  "monitors": [
    {
      "_id": "...",
      "name": "Example Domain",
      "url": "https://example.com",
      "intervalSeconds": 60,
      "isActive": true,
      "lastStatus": "up",
      "lastStatusCode": 200,
      "lastResponseTimeMs": 142,
      "lastCheckedAt": "2026-06-30T10:15:00.000Z",
      "lastErrorMessage": null
    }
  ]
}
```

---

### `GET /api/monitors/:id`
Single monitor detail (same shape as one item in the list above).

**Response `404`** if not found.

---

### `GET /api/monitors/:id/history?limit=50`
Recent health checks for one monitor, newest first. `limit` capped at 500.

**Response `200`:**
```json
{
  "monitorId": "...",
  "count": 50,
  "history": [
    { "status": "up", "statusCode": 200, "responseTimeMs": 142, "errorMessage": null, "checkedAt": "..." }
  ]
}
```

---

### `PATCH /api/monitors/:id`
Updates an existing monitor. Used for pause/resume (`isActive`) and editing
`name`, `intervalSeconds`, `timeoutMs`, `expectedStatusCodes`, `headers`.

**Request body:** any subset of the above fields.

**Response `200`:** the updated monitor. **`404`** if not found.

---

### `DELETE /api/monitors/:id`
Deletes a monitor and cascades to delete all its `HealthCheck` history.

**Response `200`:** `{ "message": "...", "id": "..." }`. **`404`** if not found.

---

## Health (service liveness — not to be confused with monitored-URL health)

### `GET /api/health`
**Response `200`:**
```json
{ "status": "ok", "dbState": "connected", "uptimeSeconds": 1234.5 }
```
