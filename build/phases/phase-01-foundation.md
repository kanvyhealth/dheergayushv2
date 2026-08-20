# Phase 1 — Foundation

**Goal:** an empty monorepo that runs locally, deploys to staging, and has green CI.
No features. If deployment is broken, discover it now and not in week four.

## Prerequisites
- `docs/dheergayush-v2-spec.md`, `docs/data-model.md`, `docs/api-contract.md`, `CLAUDE.md` present
- Node 22, pnpm 9, Docker installed

## Tasks

1. Turborepo + pnpm workspace, exactly the layout in spec Section 4.
2. `client` — Next.js 15, App Router, TypeScript strict, Tailwind.
3. `server` — NestJS, Node 22, TypeScript strict.
4. Empty packages: `packages/contracts`, `packages/tokens`, `packages/ui`.
5. `docker-compose.yml` — MongoDB **as a single-node replica set** (`--replSet rs0` plus an
   init container running `rs.initiate()`) and Redis. Transactions fail on a standalone
   instance, so verify the replica set actually initiates.
6. API: `GET /v1/health` returning `{ status, mongo, redis, version }` with real
   connectivity checks, not hardcoded strings.
7. Web: a page that server-side fetches `/v1/health` and renders the result.
8. Config: `@nestjs/config` with Zod-validated env. The API refuses to boot on a missing
   or malformed variable rather than failing later at the call site.
9. Structured logging (pino) with a redaction list covering `phone`, `address`, `symptoms`,
   `diagnosis`, `authorization`. Wire the redactor now — retrofitting it means auditing
   every log call.
10. Global exception filter emitting `{ error: { code, message, details? } }`.
11. Scripts in root `package.json`: `dev`, `build`, `lint`, `typecheck`, `test`, `test:e2e`,
    `seed`, `generate:clients`, `verify:phase`.
12. Playwright installed and configured against the web app.
13. GitHub Actions: install → lint → typecheck → test → build. Must be green.
14. `.env.example` listing every variable with a comment. No real secrets committed.
15. Deploy: web to Vercel, API to Render. Both on staging subdomains, both reachable.

## Verification

```bash
docker compose up -d
pnpm install && pnpm typecheck && pnpm lint && pnpm build
pnpm dev
```

Then a Playwright spec `e2e/phase-01.spec.ts`:
- loads the web app and asserts the health page shows mongo `connected` and redis `connected`
- asserts `GET /v1/health` returns 200 with both dependencies healthy
- asserts a request with a deliberately broken env var produces a `{ error: { code } }` shape

Also confirm by hand: staging web URL loads, staging API health endpoint returns 200,
CI is green on main.

## Human checkpoint
None. This phase runs end to end unattended.

## Done when
Local `docker compose up` + `pnpm dev` gives a working app, Playwright phase-01 passes,
CI is green, and both staging URLs respond.
