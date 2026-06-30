# AI Collaboration Log

## AI tech stack

- **Claude** (Sonnet, in claude.ai) — used for the entire build: planning,
  architecture decisions, backend code (Express, Mongoose, the cron worker,
  CSV parsing service), frontend code (React + Vite, components, styling),
  Docker/Compose setup, and all documentation in this repo.
- No other AI tools were used for this assignment — the full build, including
  this log, came out of one continuous Claude session.

## Chat Reference

**Claude Chat:**  
https://claude.ai/share/094c8cd9-2fcc-4fa4-b1bb-cb0ee116fc45

---

## The prompts that shipped it

These are the actual prompts used, in order, lightly trimmed for length where
noted:

**1. Initial planning prompt** (after pasting the assignment brief):
> "lets start by planning firstly, first of all create a summary of our task
> in bullets points - requirements, my tech stack you know and tell me what
> other tech stack do i need for this task"

This produced the requirements checklist and confirmed the existing
React/Node/Express/MongoDB stack covered the assignment with only Docker,
`node-cron`, and a bit of Terraform as genuinely new pieces.

**2. Full system design prompt:**
> "design full application structure for this task, define the project
> boundaries, what apis will be there in the backend, what pages should be
> there in the frontend, how we can make it faster and get the result to the
> user in lesser time, what and how we are presenting the data that we get
> after the hitting various urls, how we can maximize the number of urls hit
> at a time from our end, how your taking the list of urls to hit from user
> etc, plan everything by thinking of every edge case and every possible
> failure and success case"

This is where the data model, API surface, concurrency strategy (concurrent
pinging with `p-limit`, not sequential), and the up/down/error classification
logic were locked in, before any code was written.

**3. Course-correcting the intake design** (this is also the documented course
correction below):
> "dont keep a form for user to add the urls, for this project we are atleast
> hitting 20 to 30 urls at a time so user has to enter all those 30 urls in a
> form, its so bad and bad ux, instead form a ideal format and fields that we
> are expecting from user and give him the template csv so that user can fill
> the data in csv and he will provide you the csv full of urls and other data
> like parameters and etc."

**4. Backend build prompt:**
> "first of all start with backend, complete backend from start to end and
> also while building or planning maintain a md file about how we are
> progressing and save the details as per the requirements of the project,
> also maintain a docs for project in .md files for other developers to
> understand, they can refer to the docs to get started with the application
> and everything keep everything in docs like apis, routes, controllers,
> middlewares, models etc"

This drove the full `/backend` build plus `PROGRESS.md` and the `/docs`
folder (architecture, API reference, data models, CSV format, backend
internals), all written alongside the code rather than after it.

**5. Continuation prompt:** "continue" — used to move from a fully-built and
smoke-tested backend straight into `docker-compose.yml`, the frontend, and the
remaining deliverables (README, this log) without re-litigating earlier
decisions.

---

## The course correction

**What happened:** The first pass of the system design (prompt #2 above)
defaulted to a conventional "Add URL" form on the dashboard — a single-row
input the user would submit once per monitor. This is the standard pattern
for most CRUD admin UIs, and it's what got proposed without being explicitly
asked to reconsider it.

**Why it was wrong:** The assignment's own scale spec says "a few dozen
monitored URLs." A one-row-at-a-time form means a user manually filling out
and submitting the same form 20-30 times to get the system into a usable
state — slow, repetitive, and a genuinely bad first-run experience for
exactly the use case the assignment describes.

**The fix:** Explicitly prompted (prompt #3) to drop the form entirely in
favor of a CSV-based bulk intake: a downloadable template with a defined
column contract (`name, url, interval_seconds, method,
expected_status_codes, timeout_ms, headers, is_active`), uploaded once,
parsed and validated row-by-row on the backend, with partial success treated
as the normal case (some rows valid, some rejected with specific per-row
reasons) rather than an all-or-nothing operation. This reshaped the API
surface too — `POST /api/monitors/upload-csv` replaced what would have been a
single-URL `POST /api/monitors` as the primary (and only UI-exposed) intake
path.

**Secondary, smaller correction (caught without explicit prompting):** the
initial `package.json` pulled in `multer@1.4.5`, which `npm install` flagged
as deprecated with known vulnerabilities patched in the 2.x line. Caught
during the install step, before any code was written against it, and swapped
to `multer@^2.0.1` — the API surface used (`memoryStorage`, `single()`,
`fileFilter`) is unchanged between versions, so this was a clean swap with no
follow-on code changes needed.
