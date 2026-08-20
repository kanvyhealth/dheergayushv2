# @dheergayush/api

NestJS backend — REST API, Socket.io realtime, payment webhooks, PDF generation, and
MongoDB persistence.

## Run locally

```bash
docker compose up -d   # MongoDB replica set + Redis required
cd server
pnpm dev
```

→ http://localhost:4000 (`GET /v1/health`)

From the repo root: `pnpm dev` starts both client and server.

## Module map

Business logic is split under `src/modules/` — one folder per domain:

```
auth/  users/  doctors/  consultations/  video/  clinical/
store/  payments/  delivery/  notifications/  reviews/
admin/  audit/  dpdp/  settings/  uploads/  realtime/
```

Each module typically contains:

- `*.controller.ts` — HTTP routes
- `*.service.ts` — business logic and state transitions
- `*.schema.ts` — Mongoose models (owned by this module only)
- `*.spec.ts` — unit tests

Cross-module reads go through the owning service, never by importing another module's schema.

Environment variables are read from the **repo root** `.env` (see `src/config/config.module.ts`).
