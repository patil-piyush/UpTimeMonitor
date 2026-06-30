# Developer Docs

Start here if you're new to this codebase.

- [`architecture.md`](./architecture.md) — system overview, request flow, how the ping worker fits in
- [`api-reference.md`](./api-reference.md) — every endpoint, request/response shape, status codes
- [`data-models.md`](./data-models.md) — `Monitor` and `HealthCheck` schemas, why fields are denormalized
- [`csv-format.md`](./csv-format.md) — the CSV contract for bulk monitor upload, column-by-column
- [`backend-internals.md`](./backend-internals.md) — controllers, middlewares, services, worker — what lives where and why

For setup and local testing instructions, see the root [`README.md`](../README.md).
For how AI was used to build this, see [`AI_LOG.md`](../AI_LOG.md).
