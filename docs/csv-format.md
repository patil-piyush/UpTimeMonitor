# CSV Upload Format

## Why CSV instead of a manual add-URL form

This system is designed for a few dozen monitored URLs at once. Asking a user
to fill out a browser form 20-30 times, one URL at a time, is bad UX and slow.
Instead, the user downloads a template (`GET /api/monitors/template`), fills
it in with a spreadsheet tool, and uploads the whole batch in one request.

## Template

Located at `backend/templates/monitors_template.csv`:

```csv
name,url,interval_seconds,method,expected_status_codes,timeout_ms,headers,is_active
Example Domain,https://example.com,60,GET,200-299,8000,,true
Broken Test URL,https://thisurlwillnotresolve.invalid,60,GET,200-299,8000,,true
```

## Column reference

| Column | Required | Default | Notes |
|---|---|---|---|
| `name` | No | hostname of `url` | Display name |
| `url` | **Yes** | — | Must be a valid `http://` or `https://` URL. Duplicate URLs (within the file or against existing data) are rejected per-row, not for the whole file |
| `interval_seconds` | No | `60` | How often this URL gets pinged. Minimum `15` |
| `method` | No | `GET` | `GET`, `HEAD`, or `POST` |
| `expected_status_codes` | No | `200-299` | A range (`200-299`), a list (`200,201,204`), or mixed (`200-204,301`). Anything outside this range is classified as `down` even if the server responded |
| `timeout_ms` | No | `8000` | Minimum `1000`. Requests exceeding this are classified as `down` with a timeout error message |
| `headers` | No | `{}` | Must be valid JSON if provided, e.g. `"{""Accept"":""application/json""}"` — note the doubled quotes, which is standard CSV escaping for a quoted field containing quotes |
| `is_active` | No | `true` | Accepts `true/false`, `yes/no`, `1/0` |

## Validation behavior

Each row is validated **independently**. A CSV with 28 valid rows and 2 broken
ones results in 28 monitors created and a `rejectedRows` array in the response
naming exactly which row failed and why (see `api-reference.md`). The whole
upload only fails outright if the file itself is unparsable or missing the
required `url` column entirely.

Common rejection reasons:
- Malformed URL (not `http(s)://`)
- Duplicate URL, either within the same CSV or against an already-registered monitor
- `interval_seconds` or `timeout_ms` below their minimums or non-numeric
- `headers` present but not valid JSON (this is a soft warning on the row, not a rejection — invalid headers are just dropped and the row still gets inserted)
