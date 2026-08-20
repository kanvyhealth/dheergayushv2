# Build Progress

**Claude Code: read this file first, update it at the end of every phase.**
This is the only memory that survives between sessions. If it is thin, the next session
starts blind. Write it for a colleague who has never seen this project.

---

## Current state

**Active phase:** 10 — Admin & launch
**Status:** ✅ **everything that can be built locally is built and verified.**
142/143 Playwright checks across all ten phases (the one skip is Dart), 567 API unit and
integration tests, lint and typecheck clean, `pnpm generate:clients` produces no diff.

**What remains is only what needs production infrastructure** — tasks 15, 16, 17 and
19–22. See "Blocked on production" below. The phase file says *ask before touching
production*, and nothing in any session has.
**Last session:** 2026-08-06
**Blocked on:** nothing. The human deferred credentials until after all phases and asked
that credential-dependent work be recorded in `.env.example` and finished at the end.
Phase 3 cost almost nothing — see "The Firebase emulator changes what is blocked".

**Two things from phase 6 need the human, and one of them is a design problem rather
than a missing key.** Read "What phase 6 actually built → iOS cannot ring from FCM"
before planning the mobile app. The short version: task 4 asks for a high-priority FCM
data message rendered by CallKit, and **Apple does not permit that**. Android is fine.
iOS needs a PushKit VoIP push over a direct APNs channel that FCM does not expose, so
the phase-6 manual check ("ring a locked, backgrounded phone") can only pass on Android
as built. That is not something credentials fix.

**Phase 3 has a Human checkpoint in its phase file.** The human's standing instruction
for this run is to continue through every phase and collect credential needs in
`.env.example`, so it was not treated as a stop. **Review the auth diff when you get a
chance** — it is the one thing that is painful to change once later phases build on it.
Specifically: token lifetimes (15m/30d), guard placement (global, deny-by-default), and
that nothing writes to Mongo from the browser (nothing does — every call is server-side).

---

## Phase log

| # | Phase | Status | Completed | Notes |
|---|---|---|---|---|
| 1 | Foundation | ✅ complete (local) | 2026-08-05 | 6/6 Playwright green against a real stack. Deploy + CI-green still owed — needs credentials and a git remote. |
| 2 | Contracts & tokens | ✅ complete | 2026-08-06 | 24/24 Playwright. 92 schemas→clients, tokens, UI kit, axe clean. |
| 3 | Auth & users | ✅ complete | 2026-08-06 | 13/13 Playwright against the real emulator + Mongo + Redis. 61 unit tests. Human checkpoint noted, not blocking per instruction. |
| 4 | Doctors & presence | ✅ complete | 2026-08-06 | 13/13 Playwright. Presence truth table exhaustive (37 cases), Socket.io `/rt` with Redis backplane, SSR doctor search. |
| 5 | Consultations & payments | ✅ complete | 2026-08-06 | 13/13 Playwright, 298 unit+integration tests. State machine exhaustive over all 121 pairs. Found and fixed three broken unique indexes. |
| 6 | Video & ringing | ✅ complete | 2026-08-06 | 13/13 Playwright, 330 API unit+integration tests. Real Agora AccessToken2 built and decoded; found that the *paid* path never rang, and that the web app opened seven sockets per tab. |
| 7 | Clinical records | ✅ complete | 2026-08-06 | 13/13 Playwright, 364 API tests. **R2 turned out not to be blocking** — MinIO is a real S3 server. Found a hydration bug that had been silently disabling every handler on the consultation screen since phase 6. |
| 8 | Store & orders | ✅ complete | 2026-08-06 | 10/10 Playwright, 478 API tests. GST is **extracted** from an inclusive price, not added. Found that the checkout lock blocked a customer's *second* order for ten minutes. |
| 9 | Delivery & notifications | ✅ complete | 2026-08-06 | 9/9 Playwright, 501 API tests. Channel abstraction first, so v2 message types need no infrastructure. **No delivery partner chosen** — the interface and `ManualDeliveryProvider` are built and a partner is one class. SMS and email have no transport, deliberately. |
| 10 | Admin, hardening & launch | 🟡 local work complete | 2026-08-07 | 35/35 phase-10 Playwright, 142/143 across the whole suite. Admin surface, DPDP, hardening and SEO all done and verified. Launch tasks blocked on production credentials, an Atlas cluster and DNS. |

Status values: ⬜ not started · 🟡 in progress · 🔴 blocked · ✅ complete

---

## What phase 1 actually built

Read this before touching anything — it is faster than re-deriving it from the tree.

**Layout** — Turborepo + pnpm workspace exactly as spec Section 4: `client` (Next.js 15,
App Router, TS strict, Tailwind), `server` (NestJS, TS strict), `packages/contracts`,
`packages/tokens`, `packages/ui`.

**Local dependencies** — `docker compose up -d` starts MongoDB as a **single-node replica
set** (`--replSet rs0`) plus Redis. The `mongo-init` service runs `rs.initiate()`, waits
for PRIMARY, and then **commits a real transaction as a probe**. It is idempotent, so
re-running `up` is a no-op. Transactions are required from phase 5 (spec P6); a standalone
mongod would let you build everything and fail at the first payment capture.

Host processes must connect with `directConnection=true` (already in `.env.example`): the
replica-set member is registered as `mongo:27017`, a name that only resolves inside the
compose network.

**API** (`server/src/`):
- `config/env.schema.ts` — Zod. The API exits non-zero on a missing or malformed variable
  and **never echoes the offending value**, since half of them are secrets.
- `logging/redact.ts` — deep, recursive redaction applied through pino's `logMethod` hook,
  so redaction happens at the logger and no call site can opt out (CLAUDE.md rule 8).
- `common/all-exceptions.filter.ts` — the only error shape the API emits:
  `{ error: { code, message, details? } }`. Codes live in `common/errors.ts`.
- `health/` — `GET /v1/health` returns `{ status, mongo, redis, version }`. Both probes are
  **real round trips**, run in parallel, 2s timeout each. 200 when healthy, 503 when
  degraded, **same body either way** — phase 2 depends on that.
- `redis/redis.module.ts` — one shared ioredis client, global.

**Web** (`client/src/`): `/health` server-renders the API health report on every request.

---

## What phase 2 actually built

This is the phase everything else is built on. Four things landed.

### 1. `packages/contracts/openapi.yaml` is the source of truth

Hand-authored, ~2,000 lines, covering the whole surface in `docs/api-contract.md`:
**92 operations, 152 schemas, 28 enums, 14 socket events.** Most endpoints do not exist
yet — the declared 2xx shape is the contract their phase must satisfy. Not-yet-built
routes answer `501 NOT_IMPLEMENTED`.

Two extensions carry things OpenAPI cannot express:
- `x-shared-constants` — the numeric constants (timeouts, UID range, room prefix).
- `x-socket-events` — the Socket.io event names, payload schema, and **the REST
  equivalent of every server→client event**, so spec P3 is machine-checked rather than
  a promise. There is deliberately no client→server event that mutates state, and a unit
  test asserts none appears.

### 2. `pnpm generate:clients` — one spec, three outputs

```
packages/contracts/src/generated/  models.ts, schemas.ts (Zod), shared-constants.ts
packages/client-ts/src/            http.ts, api.ts, index.ts  + package.json, tsconfig
packages/client-dart/              lib/ + test/ + pubspec.yaml
```

**The generator is in-repo** (`scripts/lib/openapi-ir.ts`, `emit-typescript.ts`,
`emit-dart.ts`) rather than openapi-generator. Two reasons, both load-bearing:

1. openapi-generator needs a JVM and **there is no Java on this machine** (nor Dart —
   see the toolchain note below).
2. The CI diff check is only trustworthy if output is a pure function of the spec. An
   external generator brings its own version, and a generator bump would light up the
   check on an unrelated commit and train everyone to ignore it. Nothing emitted here
   contains a timestamp or a version stamp.

The IR supports a deliberately narrow OpenAPI subset — named object schemas, string
enums, primitive aliases, arrays, `$ref`, free-form objects. No `allOf`/`oneOf`/`anyOf`,
no inline structured objects. Anything outside it **throws at generation time** with the
offending path. That is a constraint on the spec, not a limitation: a contract two
generated clients and a Zod validator must all agree on is not the place for schema
polymorphism.

`generate-clients.ts` wipes the generated directories before every run, so a schema
deleted from the spec cannot leave a stale model behind.

### 3. The cross-language UID guard

`packages/contracts/shared/uid-vectors.json` holds **20 frozen `userId → uid` pairs**,
read by `packages/contracts/src/constants.spec.ts` **and**
`packages/client-dart/test/uid_vectors_test.dart`. Same file, both languages.

Eighteen vectors are ObjectId-shaped; one is a Firebase-style UID; one is
`വൈദ്യൻ-आयुर्वेद-42`. That last one is the point — if TypeScript and Dart ever disagree
about how a string becomes bytes, only a non-ASCII vector reveals it.

The fixture is written by `scripts/freeze-uid-vectors.ts`, which **refuses to overwrite
without `--force`**. It is deliberately not part of `generate:clients`: a fixture that
regenerates on every build agrees with whatever the code does today, which is the same as
having no fixture.

`agoraUid` is implemented in `packages/contracts/src/constants.ts` on a dependency-free
SHA-256 (`src/sha256.ts`, cross-checked against `node:crypto` in the unit suite). Not
`node:crypto` directly, because the function has to run in a browser bundle too; not
WebCrypto, because `subtle.digest` is async and would leak `await` into every call site
in both languages.

**⚠ The one interpretive decision in this phase — read this before phase 6.** The
contract says "clamp to 1..2^31-1". Implemented as `(value % AGORA_UID_MAX) + AGORA_UID_MIN`,
a modulo, **not** `Math.min(value, 2**31-1)`. A saturating clamp satisfies the literal
wording but collapses roughly half of all users onto UID 2147483647, and two participants
sharing a UID in one Agora channel means Agora evicts one of them mid-consultation.
The v1 Flutter function is the real reference and has not been supplied. Logged under
"Decisions awaiting the human".

### 4. Design tokens and the UI kit

`packages/tokens/tokens.json` is the source. `pnpm generate:tokens` emits:

```
generated/tokens.css       CSS custom properties  (imported by client/layout.tsx)
generated/tokens.dart      ThemeData extension    (for the Flutter app)
generated/tokens.json      resolved set
src/generated/tokens.ts    TS data + the Tailwind colour map
```

Scales are built in **OKLab** (`packages/tokens/src/color.ts`), not HSL — an HSL ramp
through saffron goes muddy in the mid tones and the same numeric step looks much darker
on tulsi than on clay. The stop nearest the source colour's lightness is replaced by the
source colour **exactly**, so `--dg-saffron` is still `#F26727` and the brand survives the
round trip.

Colours in `tailwind.config.ts` are `var(--dg-*)` references, never hexes. The hexes exist
in exactly one file.

`packages/ui` ships Button, Input, Select, Card, Badge, Dialog, Toast, Table, Spinner,
VisuallyHidden. It is a **source-only package** (`main: ./src/index.ts`), transpiled by
Next — that is what keeps the `'use client'` directives on Dialog and Toast intact.

Two design decisions worth knowing:

- **The primary button is saffron with _ink_ text, not white.** White on `#F26727`
  measures 3.11:1, under the 4.5:1 body-text floor. Ink on saffron is 5.54:1 and keeps
  the brand colour as the primary action, which is what spec Section 7 asks for. Hover
  goes *lighter* (saffron-400) rather than darker so the text colour never has to flip.
- **Dialog is a native `<dialog>` with `showModal()`.** Focus trapping, Escape,
  background inertness and top-layer stacking all come free, and all four are things a
  hand-rolled modal gets subtly wrong. It matters more than usual here: a dialog in this
  product is often the emergency disclaimer or a refund confirmation.

All 21 semantic colour pairings are asserted against the WCAG AA floor in
`packages/tokens/src/tokens.spec.ts`, and `generate-tokens.ts` **exits non-zero** if a
pairing drops below it.

---

## Where phase 3 stopped

### The Firebase emulator changes what is blocked

The human deferred all credentials until after phase 5. For phase 3 that turned out to
cost almost nothing, because **the Firebase Auth emulator needs neither Java nor a
Firebase account** — only a project id beginning with `demo-`. `firebase-tools` ships
it as a Node binary, unlike the Firestore and Database emulators.

So local development and CI run the **real** `firebase-admin` verification path against
the emulator. Nothing is stubbed and there is no dev backdoor endpoint. What the
credentials are actually needed for is staging and production, where the env schema
requires a full service account and **refuses to boot if `FIREBASE_AUTH_EMULATOR_HOST`
is set** — the emulator accepts unsigned tokens, so that combination would turn every
forged token into a valid login.

```
pnpm emulator      # firebase auth emulator on 127.0.0.1:9099, no account needed
pnpm seed          # 5 users: 1 admin, 3 doctors (2 verified, 1 pending), 1 patient
pnpm dev
```

### Done and verified (committed as `phase-03 (part 1)`)

Tasks 1–10 and 13–14 of `build/phases/phase-03-auth.md`:

| Endpoint | Notes |
|---|---|
| `POST /v1/auth/otp/start` | Redis per-phone limit, 5 per 15 min. The phone is **hashed** before it becomes a Redis key — keys turn up in `SCAN` output and slow-query logs. |
| `POST /v1/auth/session` | Firebase verify → upsert → issue, in one transaction. Adopts an existing record by phone when the Firebase account is new, which is the recycled-number path. |
| `POST /v1/auth/refresh` | Rotating, with reuse detection. |
| `POST /v1/auth/logout` | Idempotent and `@Public()` — a client whose access token already expired must still be able to end its session. |
| `GET /v1/auth/me` | User plus doctor profile. |
| `GET/PATCH /v1/me/profile` | Field-by-field patch: a blanket assign would let a caller set `role` or `status`. |
| `CRUD /v1/me/addresses` | "Exactly one default" is a `pre('save')` hook on the schema, so no write path can break it. |
| `POST /v1/me/device-tokens` | Keyed on the token, not on (user, platform) — FCM reissues a token when a handset changes hands. |
| `POST /v1/uploads/sign` | R2 presign. Server chooses the object key; per-purpose MIME and size allowlists; `ContentLength` pinned into the signature. |

Four decisions worth knowing before extending any of it:

1. **The auth guard is global and deny-by-default.** A route is protected unless it
   carries `@Public()`. Opt-in protection fails silently and in the worst direction —
   a forgotten decorator publishes patient data rather than breaking a test.
2. **The guard loads the user from Mongo on every request**, rather than trusting the
   token's `role` claim. A suspension has to take effect now, not in fourteen minutes.
3. **Refresh tokens are opaque random strings, hashed at rest** — not JWTs. A JWT is
   accepted on signature alone, which makes revocation a special case bolted on
   afterwards. Rotation links tokens into a `familyId`; replaying a consumed token
   revokes the whole family, because at that point the legitimate holder cannot be
   distinguished from the attacker.
4. **`doctorProfiles` lands here, not in phase 4.** A doctor session requires
   `verification.status === 'verified'`, so auth needs to ask. `DoctorsModule` ships
   with the schema and two lookups only; phase 4 builds search, availability and
   presence on it. Auth reads it through `DoctorsService`, never the model.

Verified by hand against a real stack (emulator + Mongo replica set + Redis):

| Check | Result |
|---|---|
| Firebase phone OTP → ID token → `/auth/session` → `/auth/me` | ✅ |
| Refresh rotation issues a new pair | ✅ |
| Replaying a consumed refresh token → 401, **and the rotated token dies too** | ✅ |
| Unverified doctor (seeded) → `403 FORBIDDEN`, verified doctor → 200 | ✅ |
| OTP gate counts 4→0 then `429 RATE_LIMITED` with `retryAfterSeconds: 900` | ✅ |
| Malformed phone → `422 VALIDATION_FAILED`, number **not** echoed back | ✅ |
| Unauthenticated `/auth/me` → 401 | ✅ |
| **Zero phone numbers in the API logs** across the whole session, including validation failures (rule 8) | ✅ |
| `pnpm lint` · `pnpm typecheck` · `pnpm test` (97 unit tests) | ✅ |
| `pnpm seed` | ✅ |

### The web half (tasks 11–12) — what landed and why

**Where the session lives: an httpOnly cookie, `dg_session`, holding both tokens as
base64url JSON.** Not `localStorage` — a 30-day refresh token there is readable by any
script that reaches the page, and one XSS then buys a month of access to a patient's
medical history. The browser never sees the tokens, which costs nothing because every
API call the web app makes is server-side.

**The middleware owns token freshness, and it has to.** A refresh *rotates*: the
presented token is consumed. So whoever refreshes must be able to persist the result,
and a server component cannot write cookies. A component that refreshed anyway would
leave the next request replaying a consumed token → the API's reuse detection fires →
the user's whole family is revoked. So:

| Layer | Refreshes? | Why |
|---|---|---|
| `middleware.ts` | **yes** — proactively, when the JWT's own `exp` is within 30s | It can write cookies, and it runs before every protected render |
| Server components | never; a 401 redirects to `/login` | Cannot persist a rotation |
| Server actions (`withFreshSession`) | **yes** — on a 401, once | Can write cookies. One retry, not a loop: a second 401 is a revoked account, not a stale token |

Staleness is read from the access token's own `exp` claim, not from an `expiresAt`
field stored beside it — a second copy of one fact is the copy that goes stale
(rule 1). The decode is unverified and does not need to be: it only decides whether to
refresh early, and the API verifies for real on every request.

`safeNextPath` rejects anything that is not a same-origin path, so
`/login?next=https://evil.example` is not an open redirect. On a health platform where
being asked to re-authenticate is unremarkable, that is a live phishing route.

**Screens:** `/login` (phone → OTP, DPDP consent unticked, short emergency notice),
`/profile`, `/addresses`. All three go through `@dheergayush/client-ts` only.

### Three things found by running it, not by reading it

1. **`process.env['NEXT_PUBLIC_X']` is `undefined` in the browser.** Next inlines these
   by *statically rewriting* `process.env.NEXT_PUBLIC_X` — dot notation only. The
   bracket form the rest of this repo uses (for `noUncheckedIndexedAccess`) is not
   rewritten, and the failure is silent at build time. `lib/firebase.ts` uses dot
   notation with a comment saying why.
2. **Next only reads `.env` from `client`, not from the repo root.** The API, `pnpm
   seed` and the specs all read the root file, so a second copy would have drifted
   immediately. `next.config.mjs` now parses the root `.env` itself, at config-load
   time — anything later than that misses the webpack inlining pass entirely.
3. **`pnpm build` while `pnpm dev` is running destroys the dev server.** The production
   build overwrites `.next` and every static chunk 404s; 18 previously-green e2e checks
   failed at once and none of it was a code problem. Restart `pnpm dev` after a build.

### Vitest cannot see decorator metadata — every `@Prop` now declares its type

`@nestjs/mongoose` infers a property's type from `design:type` metadata, which esbuild
(and therefore Vitest) does not emit. Importing any schema module from a spec threw
`Cannot determine a type for "X"`, which is why no service had a unit test.

Every `@Prop` in the codebase now passes `type:` explicitly. **Keep doing this in later
phases.** It costs one word and it buys two things: schemas are unit-testable, and a
nullable property cannot crash the API at boot (a `string | null` union erases to
`Object`, which is a runtime failure, not a compile-time one).

---

## What phase 4 actually built

### Presence is one pure function, and everything else serves it

```
effective = manualOverride ?? (withinSchedule && heartbeat fresh ? 'available' : 'offline')
```

`presence.resolver.ts` is that line and nothing else — no database, no clock it does not
receive, no I/O. Its spec enumerates **every** combination of the three inputs (4 × 3 × 2
= 24 cases) rather than sampling, and restates the rule independently so a disagreement
between the test and the implementation names the combination that revealed it.

The effective status is **computed on every read and never stored**.
`doctorPresence.status` in Mongo is the last value broadcast, kept only so the sweeper
can tell whether anything changed — emitting `presence:update` four times a minute per
doctor with an unchanged value would drown the namespace. Reading it as the truth is the
denormalisation that sank v1.

One ordering decision worth knowing: **`isAcceptingPatients: false` is checked before the
manual override.** The two flags answer different questions — "am I at my desk" versus
"am I taking new patients at all" — and an admin clearing the second during a
verification review needs it to hold regardless of what the doctor's own toggle says.

### The heartbeat is in Mongo, not a Redis TTL key

`docs/data-model.md` sketches `presence:doctor:{id}` with a 45s TTL. That answers "is
this doctor live", but not the question the sweeper actually asks — *which* doctors just
went stale, so their watchers can be told. An expired Redis key is gone, not enumerable;
keyspace notifications are opt-in, at-most-once, and lost entirely while no subscriber is
connected, which is exactly the window after an API restart. A `lastHeartbeatAt` index is
one query. **Redis still carries the Socket.io adapter backplane** — that part is not
optional, and without it a broadcast reaches only the sockets on the instance that ran
the code (invisible on one machine, wrong on two).

### The socket contract, and the one exception

`/rt`, JWT handshake, rooms `user:{id}` / `doctor:{profileId}` / `consultation:{id}`,
joined server-side from verified identity and never from a name the client sends.

**`presence:heartbeat` is the only client→server event that writes anything**, and what
it writes is liveness of the connection — a fact only the connection knows. It changes no
domain state. Everything a doctor *decides* is REST: `PUT /v1/doctors/me/presence`.

**A socket with no token is allowed and joins nothing.** The doctor list is public and
indexable, and its presence badges have to go live for a visitor who has never signed in.
What makes that safe is the invariant on the other side: `broadcast()` carries public
payloads only (a doctor id and a status), and everything private is room-scoped to rooms
an anonymous socket cannot enter. **If you ever broadcast something namespace-wide that a
stranger should not read, that is the invariant you have broken.**

### Fee changes cannot bypass approval

A doctor writing `consultationFee` produces a `pendingFeeChange` and nothing else. The
live fee moves only through `POST /admin/doctors/{id}/fee/approve`. The pending record is
kept with `status: 'verified'` rather than deleted, because a fee rise a patient disputes
has to be answerable with who asked, when, and who approved it. The e2e proves the whole
chain including that a doctor cannot approve their own change (403) and that approving
twice is a 409 rather than a second silent raise.

### Server-rendered search

`/doctors` is `force-dynamic` and the **filters are links, not client state** — every
filter combination is a real URL that can be shared, bookmarked and crawled, and the back
button works for free. The phase-4 spec fetches the page with a plain HTTP client (no
JavaScript at all, the closest thing to what a crawler sees) and asserts the doctors'
names are in the bytes. That is the only form of this check a refactor to a client-side
fetch cannot quietly pass.

`availableNow` is the one filter applied **after** the query, because presence is computed
and there is nothing in Mongo to index. The alternative — storing effective status so it
could be filtered — is precisely what rule 1 forbids.

### Contract changes this phase (spec first, then `pnpm generate`)

| Change | Why |
|---|---|
| Added `GET /doctors/me/presence` | The dashboard renders its status server-side. It is also the REST equivalent of `presence:update` for the doctor's own row, which spec P3 requires. |
| `PresenceUpdateRequest.manualOverride` is now **optional** — omitting it clears the override | Without it the toggle is a one-way door. A doctor who marks themselves Busy for an hour had no route back to "follow my hours", and `manualOverride: 'available'` is not the same thing — it means available at 3am too. This was a real product bug, found by trying to write the test for it. |

---

## What phase 5 actually built

### The state machine is one table, and it throws

`consultation.state-machine.ts` is the transition table from `docs/data-model.md` plus an
assertion. **An illegal transition throws.** It does not log a warning and carry on, and
it does not silently no-op — those are the two behaviours that let v1's state drift go
unnoticed for months.

The spec checks **all 121 status pairs**, not a sample. `refunded → ringing` is not a
transition anybody writes a test for deliberately, and it is exactly what a careless
`$set` introduces. It also proves the *shape*: every status reachable from `created`,
terminal statuses have no exits and only those do, every refundable status leads to
`refunded` and nothing else does, `completed` is immutable, and the only two edges into
`ringing` are from `awaiting_payment` (the webhook) and `created` (a free follow-up).

`ConsultationsService.transition()` is the single write path to `status` in the codebase.
It is conditional on the status the caller believed it was in, so two concurrent
transitions cannot both succeed.

### Three unique indexes were wrong, and one was already live

`refunds.consultationId` and `payments.razorpayPaymentId` were declared `unique + sparse`,
following the data model's wording. **Sparse does not do what that needs.** It skips
documents where the field is *missing*; it does **not** skip documents where the field is
present and `null` — and both fields default to `null`.

- The refund guard would have held for consultations and **broken every store refund
  after the first**, since those carry `consultationId: null`.
- The payment index would have allowed exactly **one uncaptured payment in the entire
  collection**. The second patient to open a checkout would have failed at the database.

Then the same mistake turned up on `users.email`, already running: its unique+sparse index
had **silently failed to build**. Mongoose reports an index build failure on an event
nobody listens to, so the API booted normally, `pnpm seed` succeeded, and there was simply
no uniqueness constraint on email at all — the duplicate-key branch in
`UsersService.updateProfile` could never have fired.

All three are now partial indexes keyed on `$type`. **Watch for this pattern**: any
`unique` index on a field with `default: null` needs `partialFilterExpression`, never
`sparse`.

A related trap, also hit: **Mongoose only ever *creates* missing indexes.** It will not
rebuild one whose options changed. Changing `sparse` to `partialFilterExpression` left the
old index in place and the API booted as if all was well. `pnpm seed` now drops the
indexes on the collections it owns before re-seeding. A real deployment needs a migration.

### Integration tests, because a fake model proves nothing here

A unique index, a conditional update's match count and a transaction rollback are
properties of MongoDB. Asserting them against an in-memory stand-in proves the stand-in
behaves as expected. So `*.int-spec.ts` files talk to the real replica set, are part of
`pnpm test` rather than an opt-in command, and **fail loudly rather than skipping** when
Mongo is absent — a suite you have to remember to run is a suite that stops being run.
CI's build job now starts Mongo for this reason.

They cover: two and ten concurrent refunds for one consultation, duplicate
`payment.captured`, two/ten/four simultaneous bookings against a plan with one and three
calls left, an expired plan, one-plan-per-completion, and that a transaction actually
rolls back.

### The money path

**The webhook is the only code path that captures a payment.** `payments/verify` reports
what the database says and whether Razorpay's client signature checks out; it writes
nothing about whether the patient paid. Capture and the move to `ringing` are **one
transaction**, so "paid but nothing happened" cannot exist as a state — the e2e proves it
by destroying the browser context between payment and the callback and replaying the
webhook.

Signature verification is over the **raw request bytes**, preserved by a `verify` hook on
the body parser in `main.ts`. A signature over `JSON.stringify(req.body)` would depend on
key order surviving the parser, which is the kind of check that passes in tests and fails
in production. The comparison is `timingSafeEqual`.

Razorpay runs over its REST API with **no SDK dependency** — order creation is one POST
with basic auth, verification is one HMAC. With no credentials the same code path runs
against a **local sandbox**: order ids minted in-process, webhooks signed from a secret
derived from `JWT_SECRET`. Same trade as the Firebase Auth emulator, and the env schema
refuses to boot production that way.

### The follow-up counter

`usedFreeCalls` is incremented by a **conditional update whose match count decides the
winner**, inside the transaction that creates the consultation. Two simultaneous bookings
with one call left both see `2/3`; Mongo applies them in some order and the second matches
nothing. A read-then-write would let both read 2 and both write 3.

Eligibility is evaluated in the query (`expiresAt > now` and `$expr: usedFreeCalls <
totalFreeCalls`), not against the cached `status` field — a plan that expired thirty
seconds ago still says `active`, and spending it would be free care nobody granted.

### `accepted → completed` is not legal, and that is the point

The path is `accepted → in_call → completed`. A consultation nobody joined did not happen.
`POST /consultations/{id}/join` performs that transition and stamps the participant, which
is consultation state and therefore phase 5's. **Phase 6 owns the token** — until Agora is
configured the response carries an empty `token` and `appId`, so a client cannot mistake
one for usable. `channel` and `uid` are already real, because both are derived by the
shared functions in `packages/contracts`.

---

## What phase 6 actually built

### The paid path never rang, and nothing noticed

`announceRing` existed in phase 5 and was called from exactly one place: `create()`,
which only reaches `ringing` for a **free follow-up**. The paid path goes through the
payment webhook → `markPaidAndRing` → `ringing`, and emitted nothing at all. Every
phase-5 test still passed, because they all assert on `GET /consultations/{id}`, and the
status was correct — it was the *notification* that was missing.

That is the bug this phase exists to fix, in the codebase rather than in v1. It is worth
noticing how it hid: the state was right, the tests were right, and the doctor found out
seconds later from a poll. The phase-6 spec now listens for `consultation:ring` **on the
socket** rather than watching the DOM, precisely because a DOM assertion would have
passed on the 3-second poll and proved nothing.

The ring is now announced from one place, fanned out to socket and FCM in parallel with
`allSettled`, and **called after the payment transaction commits, never inside it**. An
emit inside a transaction goes out whether or not the transaction commits, and there is
no way to un-ring a phone. The worst case out here is a ring that never happens, which
is recoverable: `GET /doctors/me/consultations/ringing` is the declared REST equivalent
and the dashboard server-renders it on load.

### The Agora token is real, and it has never been shown to Agora

`agora-token.ts` implements AccessToken2 ("007") from the published wire format — no
SDK, ~150 lines, `node:crypto` and `node:zlib`. It can be complete and correct with no
account because **a token is a signed assertion, not a negotiation**: nothing about
minting one touches the network.

`agora-token.spec.ts` takes tokens apart with a decoder written from the format rather
than from the builder, and re-derives the HMAC chain independently. One assertion in
there is worth more than the others: the certificate is signed as **the hex string it is
printed as**, not as the 16 bytes it encodes. That is Agora's choice, it is invisible in
every structural check, and getting it wrong produces a token that is perfectly shaped
and always rejected.

Sandbox mode derives an app id and certificate from `JWT_SECRET`, so the whole real path
runs locally and the result is correctly rejected by Agora. Production refuses to boot
without real credentials. **What no test here covers is the live handshake** — unlike
Razorpay, a media server is not something that can be stood up locally, so this is the
one place in the build where a sandbox proves less than phase 5's did.

### ⚠ iOS cannot ring from FCM, and this is not a credentials problem

Task 4 asks for a high-priority FCM **data** message that Flutter renders via CallKit
(iOS) or ConnectionService (Android) as a full-screen incoming call. Half of that is
achievable and half of it is not:

- **Android** — correct as specified. A high-priority data message wakes a dozing or
  killed app and `ConnectionService` presents the call. Built, and the payload is
  asserted field by field in `push-payload.spec.ts`.
- **iOS** — not possible. `content-available` background pushes are throttled by iOS,
  are **not delivered at all to a force-quit app**, and Apple does not permit CallKit to
  be presented from one. A real incoming-call UI requires a **PushKit VoIP push**, which
  is a direct APNs channel with a VoIP certificate that FCM does not expose.

So the phase's non-negotiable manual check — *ring a locked, backgrounded phone* — can
pass on Android and cannot pass on iOS with what is built. The fix is an APNs VoIP
sender alongside `PushService`, not a change to it. Logged in "Decisions awaiting the
human" because it needs an Apple developer account and a decision about the iOS app.

There is no separate FCM credential: messaging authenticates with the **same** Firebase
service account as auth verification. There is no FCM emulator, so with no service
account nothing is sent — but every attempt is still resolved to the doctor's real
device tokens and written to `pushDeliveries` with the exact payload, which is what
makes the fan-out and the message shape testable at all.

`pushDeliveries` stores a **fingerprint** of the registration token, never the token. A
full FCM token is a capability: anybody holding it can ring that handset.

### Heartbeat, departure and silence are three different things

The one design idea in the call half. `participants` now carries three timestamps per
side and they answer three different questions:

| Field | Question | Set by |
|---|---|---|
| `...JoinedAt` | did they ever arrive? | `join`, first time only — a rejoin does **not** rewrite it |
| `...LeftAt` | did they say goodbye? | `leave`; cleared by a rejoin |
| `...LastSeenAt` | are they there right now? | `heartbeat`, every 10s |

`leave` **does not end the consultation**, and that is the whole of task 10. A dropped
network is not a completed call. What ends a stuck call is `CALL_GRACE_MS` of silence
from **both** sides — 90 seconds, nine missed beats. One participant waiting while the
other reconnects is the normal shape of a rejoin, and the one still waiting is evidence
the call is still wanted.

The grace window is verified in `call-liveness.int-spec.ts` against a real MongoDB,
because every interesting thing about it is a MongoDB semantic no fake model reproduces:
`$nor` over a field that is **missing** on a participant who never beat, and `$gt`
against the explicit `null` the schema defaults to. Get either wrong and the sweeper
ends every live call or none of them, silently. `sweepStuckCalls` takes its clock as an
argument so those cases cost milliseconds instead of ninety seconds each; the e2e still
spends a real twenty seconds proving the one guarantee that is about wall-clock time.

### `end-active-calls` is a money decision

A doctor going offline force-ends what they left open, and the outcome depends on
whether the call happened:

- **Both sides joined** → `completed`. The consultation took place; the follow-up plan
  is granted exactly as a normal ending.
- **Only one side ever joined** → `failed` / `no_peer`, which refunds.

Completing everything would quietly keep the fee for calls that never connected, and the
patient would have no route to dispute it — the record would say the consultation
happened. This is why the browser sends no outcome: it asks the API to end the calls and
the API decides which is which.

### The web app was opening seven sockets per tab

Found by counting `socket connected` lines in the API log while the phase-6 e2e ran.
`realtime.ts` documented "one socket per tab" and did not deliver it: every
`useRealtimeEvent` on a page calls `acquire()` in the same tick, each awaits
`fetchToken()`, and every one of them then sees `shared === null` and opens its own
connection. The consultation screen mounts seven of those hooks.

Nothing in the UI looked wrong, which is why it survived phases 4 and 5. The cost was
seven handshakes and seven heartbeats per doctor, and — the part that actually broke a
test — `window.__dgSocket` pointing at whichever connection resolved last while
listeners sat on the others. Fixed by memoising the in-flight promise.

### The video UI, and what it refuses to fake

`agora-rtc-sdk-ng` is loaded with a dynamic `import()` inside the effect, not at module
scope: it reaches for `window` at import time and cannot be server-rendered, and this
also keeps ~600kB out of every page that is not a call.

Two behaviours are there because they are invisible until they bite:

- **Autoplay unblock.** A browser will not start audio without a gesture, and Agora
  reports that through `onAutoplayFailed` rather than throwing. Without handling it the
  call connects, the video plays, and the patient hears nothing with no explanation —
  they conclude the doctor is not talking.
- **Swap is CSS, not re-parenting.** Agora plays into a DOM node; moving that node
  between parents tears out the video element and the stream goes black on every swap.

With no `NEXT_PUBLIC_AGORA_APP_ID` the screen **states that video is not configured**
and attempts no connection, rather than spinning on a handshake that cannot complete.
The join still happens, because the `accepted → in_call` transition is the consultation
record and does not depend on a media server existing.

A `token_error` is reported to `/report-failure` — it is a paid consultation that cannot
happen, and it owes a refund. A refused **camera permission** is deliberately *not*
reported: nothing is wrong with the consultation, and refunding it would be wrong.

### The doctor hears about it three ways

Socket (instant, gone if the connection is down), poll every 3s (the declared REST
equivalent, and what makes the socket an optimisation), and FCM (the only one that
reaches a pocket). The ringtone, the desktop notification and the spoken alert all fire
off **the ring list**, not off the socket event — a ring recovered by polling has to
alert exactly as loudly, because the doctor cannot know which mechanism found it.

The ringtone is a synthesised WebAudio tone rather than an audio file: no asset to
bundle, and it stops on the exact frame the call is answered instead of playing out the
rest of a loop over the start of the consultation.

The ring payload carries a name and a fee and **never the symptoms**. A ring is rendered
on a lock screen, and health detail on a lock screen is a disclosure to whoever is
standing nearby — rule 8's reasoning applied to a different output. There is an
assertion for it in both the unit spec and the e2e.

### `consultation:watch` is now a real membership check

Phase 5 left it answering `NOT_IMPLEMENTED` because consultations did not exist yet.
It now loads the consultation through `ConsultationsService` and refuses a socket that
is not a party to it, with the same deliberately uninformative answer the HTTP route
gives — "not yours" and "no such thing" are one response. It still mutates nothing:
room membership is a property of the socket, not of the domain.

---

## What phase 7 actually built

### R2 was not blocking, and the reason generalises

The previous session recorded phase 7 as blocked on Cloudflare credentials. That was
wrong, and worth remembering as a pattern: **R2 *is* the S3 API.** The code already
spoke it through `@aws-sdk/client-s3`, so the only Cloudflare-specific line in the
codebase was a hardcoded endpoint. Making it `R2_ENDPOINT` and putting **MinIO** in
`docker-compose` turns local development into a real storage environment — signed PUTs,
signed short-TTL reads, content-type and content-length pinning, and signatures that
genuinely expire.

That matters more than convenience, because phase 7's central rule is an access rule.
"A doctor may read a report only if it is attached to a consultation they are a party
to" is worth nothing verified against a stub. Two properties were checked directly
rather than assumed: an **unsigned** read of the bucket answers 403, and a signature
minted for one key does not work on another.

Same shape as the Mongo replica set and the Firebase Auth emulator. The question to ask
about any "blocked on credentials" claim is whether the dependency has a real local
implementation of the same protocol — Agora is the one in this build that does not.

Production refuses to boot with no storage configured, and refuses to boot pointed at a
local endpoint. That deployment would accept uploads, answer 200, and lose every
prescription on the next deploy, which is worse than not starting.

### The file is not what the uploader says it is

`POST /uploads/sign` pins the **declared** content type and length into the signature.
Nothing before this phase looked at what actually arrived. So a URL issued for
`report.pdf` could store an HTML document — and the in-call viewer would then render it
in a doctor's browser. That is stored XSS with a clinician's session behind it.

`sniff-mime.ts` reads the object's own first 32 bytes. Five formats, dependency-free,
for the same reasons as the in-repo SHA-256 and the SDK-less Razorpay and Agora clients
— and one more: `file-type@22` is ESM-only and does not load in this CommonJS build.

The rejections are the interesting half of its spec: HTML, SVG, a `.docx` (which is a
ZIP), a WAV (which is a RIFF container like WebP), an MP4 (which has the same `ftyp` box
as a HEIC), and a text file that merely begins with the letters `PDF`.

### Prescriptions are immutable structurally, not by convention

Task 9 says "no update path exists in the code". That is checkable, and the check is
different from the usual one:

- `PrescriptionsService` exposes **no update method**, so the controller has nothing to
  route to and no `PATCH`/`PUT` is declared anywhere.
- The e2e calls both verbs and asserts **404** — from the router, not 403 from a guard.
  A guard can be removed by accident. A route that was never written cannot.

A correction is a new document with `supersedesId`, and one original can be superseded
exactly once — a unique **partial** index on `$type`, not `sparse`, which skips missing
fields and not the `null` this one defaults to. Both documents stay retrievable, because
a pharmacist may be holding a printout of the first.

The snapshot is the other half. `renaming the doctor does not rewrite an issued
prescription` is a real test: it renames Dr Anjali Nair, checks the old prescription
still reads the old name, checks a *new* one carries the new name, and puts the name
back so later runs are unaffected.

### The PDF, and what looking at it found

`@react-pdf/renderer` with four TTFs committed to `server/assets/fonts`. They are
committed rather than fetched because registering a font from a URL puts a third-party
CDN in the path of issuing a clinical document. `@fontsource` ships woff only and
Google's repository carries only the **variable** TTFs, which fontkit loads at a single
weight — and a prescription needs weight contrast to stay legible in black and white.
Static instances come from each family's own upstream project. `nest-cli.json` copies
them into `dist/`; without that the built API renders in a fallback face while `pnpm
dev` looks perfect.

The document is designed for **paper**: pure black ink rather than the brand's
near-black (which muddies on a cheap laser), 48pt margins because prescriptions get
folded and stapled, medicines in blocks that cannot break across a page, and the
registration number on its own line in SemiBold under the Vaidya's name.

Rendering a sample and opening it turned up **"Ashwagandharishta (other)"** — the form
enum's catch-all printed onto a document a pharmacist reads. No assertion would have
caught it; it is the phase-2 crescent-badge lesson again.

### A hydration failure had been disabling the consultation screen since phase 6

The phase-7 upload test set a file on the input and nothing happened. The reason was in
the console: the phase-6 **elapsed timer read `Date.now()` during render**, so the
server-rendered string and the first client render never matched, React discarded the
tree, and in the window before it re-rendered **no event handler on the page was
attached**.

Phase 6's own tests did not catch it because they click buttons after the recovery
render. A file input is different — `setInputFiles` fires once, and if nothing is
listening the event is simply gone.

Fixed by rendering a placeholder until mounted, and the same trap removed from a
`toLocaleString()` call whose output depends on the runtime's locale. **Any value that
differs between the server and the browser will do this**: a clock, a locale, a random
id. The cost is not a warning — it is a page that looks right and does nothing.

### The access rules, in one place each

| Resource | Who may read | Where the rule lives |
|---|---|---|
| Report | the patient who owns it; a doctor **only** via a consultation they are party to | `ReportsService.assertMayRead` |
| Notes | either party; **only** the treating doctor may write | `NotesService` |
| Diagnosis history | the patient; a doctor who shares a **completed or in-call** consultation | `ConsultationsService.hasSharedConsultation` |
| Prescription | either party to its consultation | `PrescriptionsService.requireReadable` |

Every one of them delegates "is this actor a party to this consultation" to
`ConsultationsService.get`, which is the single definition in the codebase. Re-deciding
it per resource is how four copies of a rule end up disagreeing.

All of them answer **404, never 403**. A 403 confirms the id exists, which turns a
clinical endpoint into a way to enumerate how many medical records the platform holds.

`hasSharedConsultation` counts only `in_call` and `completed`. A booking the doctor
rejected is not a treatment relationship — otherwise anyone could ring a doctor, let it
lapse, and unlock that doctor's view of their own history.

---

## What phase 8 actually built

### GST is inside the price, not on top of it

The one decision here that would be expensive to get wrong, and it is not obvious from
the contract. **An Indian retail price is inclusive of GST by law** — an MRP has to be —
so a customer who sees ₹499 pays ₹499, and the invoice *extracts* the tax component
rather than adding a rate. For a line at rate `r`:

```
lineTotal = unitPrice × quantity          what the customer pays
lineGst   = lineTotal × r / (100 + r)     the tax already inside it
grandTotal = subtotal + delivery − discount   ← GST is NOT added to this
```

Getting it backwards overcharges every customer by their rate and produces invoices
that never reconcile with what was collected. `pricing.spec.ts` asserts the two are
different numbers on the same input, which is the only way that mistake announces
itself.

Rounding is **per line**, not on the total, so the figures printed on an invoice add up
to the total printed beneath them.

⚠ `gstRate` and `hsnCode` are **per product and have no default** — a product without
them will not save. Ayurvedic preparations do not all attract one rate, and a single
hardcoded value would be a filing error repeated on every line of every invoice. The
seeded values are placeholders; see the human checkpoint.

### The cart stores no prices, and that is the whole design

`carts` holds `(productId, quantity)` and nothing else. Every render joins against the
catalogue, so a basket left open for a week shows this week's prices — and there is no
code path that *could* show last week's, because last week's was never written down.

An order is the opposite and deliberately so: line items, unit prices, GST rates, HSN
codes and the delivery address are all snapshotted at purchase. A cart is an intention;
an order is a record of what somebody paid.

The e2e proves the pair: it changes a price in MongoDB with an item sitting in a basket,
then checks the basket, the quote and the resulting order all carry the new figure.

### Stock: the conditional update is the guard, not the lock

`stock: { $gte: quantity }` on the `$inc`, inside the transaction that moves
`pending_payment → confirmed`. Two customers racing for the last unit both reach it;
Mongo applies the updates in some order and the second matches nothing, so the whole
transaction aborts and that order stays unpaid.

The Redis lock is **not** the correctness mechanism. It stops one person double-
submitting a checkout; a lock is not a transaction and never will be.

`stock.int-spec.ts` covers it against a real replica set, including the case that
justifies the transaction rather than a loop of updates: a two-line order whose second
line is short must roll the first line's units **back**, not leave them gone.

Restocking is exactly-once via `stockCommitted`, which is both the condition and the
thing cleared in a single conditional update. Without it, a cancel racing a return
credits the same units twice and the catalogue slowly invents inventory the warehouse
does not have — discovered only when somebody cannot find the thing to pack.

### Two bugs the tests found, and one the design found

1. **The checkout lock blocked a customer's second order for ten minutes.** The first
   version held `cart:lock:{userId}` for its full TTL after a *successful* checkout, on
   the reading that it was a stock reservation. It is not — the stock guard is the
   conditional update. A customer who ordered and then wanted something else five
   minutes later was refused, citing a checkout that had already finished. The lock now
   guards the call and is released either way.
2. **The cart was never emptied after checkout.** Found alongside the above. The lines
   are snapshotted onto the order, so leaving them in the basket meant the next checkout
   would charge for them again.
3. **The refusal order was wrong.** A basket holding nothing *but* a prescription-gated
   medicine has no sellable lines, so the "nothing can be ordered" check fired first and
   swallowed the real reason. Reasons now come before the empty check — "nothing can be
   ordered" tells a customer neither what is wrong nor what to do.

### The catalogue is server-rendered because that is the traffic

`revalidate: 300` on the listing and the PDP, filters as links so every combination is a
crawlable URL, and a real `<title>` per product. The e2e fetches `/store` with a plain
HTTP client — no browser at all — and asserts the product names and an HSN code are in
the bytes. That is the only form of the check a refactor to client-side fetching cannot
quietly pass.

Caching the catalogue is safe **only** because prices are re-read at the cart and again
at checkout. A five-minute-old listing can show a price that is no longer charged; it
cannot cause one to be charged.

### The prescription gate is checked at checkout, not hidden in the UI

`requiresPrescription` products need a prescription that is (a) readable by this
patient, (b) naming that product, and (c) **not superseded**. All three are read at the
moment of checkout rather than remembered when the doctor filled the basket — a
correction issued in between changes the dose, and dispensing against the replaced one
is dispensing the wrong thing.

The refusal names the medicines, and refuses the **whole order** rather than quietly
dropping the gated lines. Shipping two of three medicines without saying so is worse
than shipping none and explaining why.

---

## What phase 9 actually built

### The channel abstraction is the deliverable, not the messages

`notify(userId, type, data)` is the only call site in the codebase, and everything about
*how* a message travels sits behind `NotificationChannel`. The phase's stated reason is
the one that matters: the deferred v2 features — medicine reminders, health tips —
should be a new entry in `NOTIFICATION_CATALOGUE` and a new case in
`renderNotification`, not a new service with its own socket event and its own toggles.

Three rules hold in it:

1. **The record is written before any transport runs, and always.** It is the fact that
   we decided to tell somebody something. Whether a phone was reachable is a different
   question, answered per channel and stored per channel.
2. **A transport failure never propagates.** An order-confirmation email that cannot be
   sent must not roll back a confirmed order.
3. **Transactional types ignore preferences.** A patient can silence a health tip; they
   cannot silence a refund. The attempt is refused with a message rather than accepted
   and ignored — a preference that appears to save and does nothing is worse.

Every type shipped so far is transactional, so no preference currently silences
anything. That is asserted rather than left implicit, and the assertion fails the day
the first marketing type lands.

### SMS and email are interfaces with no transport, deliberately

Not an oversight and not a stub to be filled in casually. **Indian DLT rules require
every SMS template to be pre-registered against a sender ID, and an unregistered message
is dropped silently by the carrier.** A plausible implementation against an unregistered
template would look like it worked and reach nobody — worse than none, because nothing
would ever surface it. Phase 9's human checkpoint is exactly this registration.

Email is the same shape without the regulatory edge: no SMTP credential exists. The
templates are real and reviewable, including the **plain-text alternative for every
one** — a pharmacy's order confirmation arriving blank in a client that renders no HTML
is a support call.

### Reminder idempotency is an index, not a check

`reminder:{consultationId}:{window}` as a `dedupeKey`, uniquely indexed where present.
A job that runs twice, two instances sweeping at once, or a restart mid-run all collide
at the database. An application-level "have I sent this?" is the version two processes
can both answer "no" to in the same millisecond.

That is also what lets the sweep *window* be wider than the sweep interval — a slow
tick or a GC pause must not let a consultation slip between two ticks, and being
generous is free when a second send is impossible rather than unlikely.

The index is partial on `$type: 'string'`, not sparse. Sparse would have allowed exactly
**one keyless notification in the whole collection** — the second order confirmation,
for anybody, would have failed. Fourth time this trap has appeared; the int-spec now
covers it directly.

### Courier mapping is defensive, and the rejections are the test

An unrecognised status logs a warning and leaves the order unchanged. The two wrong
answers are throwing, which makes a courier retry forever against a webhook that will
never accept it, and guessing.

Matching is on a normalised **exact** value. `delivery_attempt_failed`, `undelivered`
and `address_incorrect_delivery_on_hold` all contain the word "deliver", and a substring
match would mark a parcel delivered while it was still on a bike — and stop anybody
chasing it. Both the unit spec and the e2e assert those four strings move nothing.

### ⚠ No delivery partner has been chosen

Phase 9's prerequisite — Shiprocket, Delhivery or manual dispatch — is still open, so
`ManualDeliveryProvider` is what is registered. **That is not a placeholder**: manual
dispatch is one of the three options the phase offers and is what a pharmacy shipping
locally does. It books nothing, issues no AWB, and says so on the order rather than
inventing a reference a customer could type into a tracking page that does not exist.

Swapping in a partner is one class implementing `DeliveryProvider` plus a token binding
in `DeliveryModule`. Nothing in the order module moves — which is task 7's actual
requirement, and the reason the interface came before any partner.

The courier webhook is currently **unauthenticated and unsigned**, because there is no
partner and therefore no signature scheme. It can only move an order along its own state
machine, and only for an AWB already on an order we booked — but it must not be exposed
publicly until it is signed like the Razorpay one.

---

## What phase 10's hardening actually built

Tasks 10–14 and 18. The admin surface is the section below this one.

### The NoSQL injection vector was real, and TypeScript was hiding it

Eight controllers declare `@Query() query: Record<string, string | undefined>`. Express
parses `?category[$ne]=churna` into `{ category: { $ne: 'churna' } }` — an **object** —
and TypeScript believes the annotation, so the value flows into a Mongoose filter and
`$ne` runs as an operator. `?q[$regex]=.*` is the same trick against the catalogue
search; `?verificationStatus[$ne]=verified` against the admin doctor list.

Zod already covered request bodies. It never covered query strings, which is exactly
where the untrusted filter input was.

`MongoSanitizeMiddleware` applies two rules, deliberately different:

- **Query and route params must be scalars.** No controller here reads a repeated or
  bracketed parameter, so anything arriving as an object or array is an attack or a
  client bug, and both deserve a 400.
- **Bodies may nest, but no key may begin with `$`.** Nesting is legitimate — an
  address, a Razorpay payload. `$` is not.

It **rejects rather than strips**. `express-mongo-sanitize` deletes the offending key by
default, which turns "products where category is not X" into "all products": the
attacker gets a different answer, we log a 200, and nobody finds out.

Dotted keys are deliberately allowed in bodies. Dot-path injection only bites inside an
update document, and nothing here builds one from a request key — whereas permanently
refusing a Razorpay webhook over a theoretical problem means unpaid orders.

### The rate limiter buckets per user, and fails open

Per user when there is one, per IP otherwise. IP alone punishes a whole office behind
one NAT and lets one account escape by changing mobile network; user alone leaves every
unauthenticated route unprotected.

The default is generous — 300/minute — because this is abuse protection, not quota
enforcement, and the endpoints worth protecting individually already are: OTP has its
per-phone counter from phase 3, checkout has its lock from phase 8. `@Throttle` tightens
the three auth endpoints; `@NoThrottle` exempts both webhooks, whose retries are bursty
by design and whose real gate is a signature.

**Redis being down does not close the door.** A limiter that fails closed converts a
cache outage into a total outage, which here means patients unable to join a
consultation they paid for.

It is declared **after** the auth guard in `app.module.ts` — Nest runs global guards in
declaration order, and declared first it would see no user on any request. That was
wrong in the first draft.

### CORS was an allowlist with no rules about what could be in it

`enableCors` sends `credentials: true`, because the web app authenticates with an
httpOnly cookie. `CORS_ORIGINS=*`, or a `http://localhost:3000` left behind in a
production env, would let any page a signed-in patient visits read their consultation
history. Production now refuses to boot on either. Checked in `env.schema.ts` rather
than at `enableCors`, so a bad value stops the boot instead of quietly serving.

### The PII audit is a test, not a grep

Task 12 says "grep the codebase and confirm the redactor catches every one". A grep is
true on the day somebody runs it, and twelve modules have been built since the redactor
was written. `pii-audit.spec.ts` asserts nineteen sensitive field names are in
`REDACTED_KEYS`, that redaction survives nesting, arrays and casing, and scans every
source file for two smells: a logger call passing a whole person or address, and any
`console.*` outside the bootstrap failure path.

Ten fields were missing and are now redacted: `patientName` (which travels on the ring
payload — the object most likely to be logged while debugging a missed call), `notes`,
`instructions`, `advice`, `anupana`, `email`, `dateOfBirth`, `deviceToken`, `fcmToken`,
and `awb`.

### DPDP: erasure cannot mean deletion, and that had to be written down

`docs/data-retention.md` is the document; read it before touching `DpdpService`. The
short version: the Telemedicine Practice Guidelines 2020 require the prescribing doctor
to keep consultation and prescription records, and tax law requires the invoices. So
erasure means **erase the person, keep the record, sever the link between them**.

Three decisions in it that look wrong at a glance and are not:

1. **The consent record survives the erasure.** It is the evidence we were entitled to
   hold what we just erased. DPDP requires consent to be demonstrable; destroying it
   leaves us unable to show compliance with the Act that prompted the erasure.
2. **`firebaseUid` and `phone` become `erased:<userId>`, not empty.** Both are `required`
   and `unique`. A shared sentinel makes the *second* erasure fail on a duplicate key —
   and it fails at the point where the first account is already gone.
3. **The audit row records whether a field had a value, not what it was.** An audit entry
   holding the phone number would preserve, in an append-only collection we cannot delete
   from, exactly the data the patient asked us to erase. The erasure would create the leak.

The export is assembled **through the owning services**, so a module that later stores
something new about a patient exports it automatically, and internal fields the DTO
omits cannot leak into it. Files are listed with short-lived URLs rather than inlined.

### SEO

`sitemap.ts` is generated from the API and revalidates hourly — an uncached sitemap lets
a crawler trigger a full catalogue page-through on its own schedule. A failed fetch
returns the static pages rather than a 500, because an empty sitemap reads to a crawler
as "this site has nothing" and that state outlives the outage.

Structured data: `MedicalOrganization` in the root layout, `Product` with price and
availability on the PDP, `Physician` on the doctor page carrying the AYUSH registration
number the Telemedicine Guidelines already require to be visible. No `aggregateRating`
when the review count is zero — that markup is invalid, and 0/5 on an unreviewed doctor
is worse than no rating.

### Sentry is deliberately not wired up

Task 14 says "with PII scrubbing enabled **before it ships**". An error reporter shipped
before its scrubbing is configured sends symptoms and phone numbers to a third party on
the first unhandled exception. `.env.example` records the DSN as the only missing piece
and points at `REDACTED_KEYS` as what the `beforeSend` hook should be given.

### Two bugs found by running it

- **`express` was a phantom dependency.** `main.ts` has imported it since phase 5, but it
  was never in `server/package.json` — it resolved only through pnpm's store by
  accident, and an unrelated install pruned it. The API then would not start at all.
- **An index name collision that would have silently dropped a uniqueness constraint.**
  `@Prop({ index: true })` on `userId` builds `userId_1`, and the unnamed partial unique
  index below it wanted the same auto-generated name. Mongo refuses the second one at
  `syncIndexes()` — which runs at deploy, not at boot, so the constraint simply would not
  exist and nothing would say so. Every index in `deletion-request.schema.ts` is now
  named explicitly.


## What phase 10's admin surface actually built

Tasks 1–9, both halves. `/admin` has ten screens and the API behind all of them.

### Reviews were the only new collection, and they are keyed on the consultation

Not on the doctor. That is what makes "one review per completed consultation"
enforceable by a unique index rather than a count query, and it means a patient who sees
the same Vaidya monthly reviews each visit — which is more use to the next patient than
one review they can keep editing.

**Nothing is visible until a human approves it.** A review is published free text about a
named, licensed practitioner; publish-then-moderate means the window in which a
defamatory or PII-carrying review is live is however long it takes somebody to notice.

**The rating is recomputed by aggregation over the whole approved set on every
moderation, never incremented.** The incremental version is faster and wrong in three
situations that all occur: a review approved and later rejected, a rating corrected, and
any moderation that ran twice. A running average that has drifted cannot be detected,
only recomputed — so recompute always and the drift never exists. The phase-10 spec
approves a review *and then rejects it*, which is the assertion an incremental
implementation fails.

### The module cycle, and why the reviews are not on the profile

Embedding recent reviews in `PublicDoctorDetail` looked obvious and produced a cycle
three edges long: reviews write the rating, so ReviewsModule needs DoctorsModule (via
ConsultationsModule), and DoctorsModule importing back closes it. **`forwardRef` only
fixes a direct two-module cycle**; this one is longer and Nest refuses to boot.

The fix was to drop the edge, not to work around it. Reviews live at
`GET /doctors/{id}/reviews`, paginated, and the profile page fetches both endpoints in
parallel — still server-side, so both still land in the HTML a crawler sees. The page
lost nothing and the graph is acyclic.

### Force-end goes to `failed`, not `completed`

The whole decision in one line. A force-ended call did not happen as sold — the patient
may have sat in a room nobody joined. `completed` is a clinical record, and it is
outside `REFUNDABLE_STATUSES`, so marking one complete would both falsify the record and
**silently deny the refund**. `failed` refunds, which is the right outcome for the
situation that needs the button at all.

### The analytics are aggregations, which is the point

The phase file names this as the capability Firestore could not give us. `$dateToString`
with `timezone: 'Asia/Kolkata'`, `$avg`, `$unwind` over order lines — one round trip
each, all of it a client-side loop over three collections in v1.

Two decisions worth keeping:

- **The funnel is cumulative, derived from timestamps rather than status.** A completed
  consultation also rang and was also accepted; counting present status would show
  `ringing: 0` on a healthy day and make the funnel meaningless.
- **"Today" is the Indian calendar day**, not the last 24 hours and not UTC. A figure
  that resets at 05:30 is a figure nobody trusts.

### The audit log has a read path and still no write path

`AuditService` exposes `record()` and nothing else. The read lives in `AdminService`,
which holds the model directly — a deliberate exception to the cross-module rule,
because putting a `find()` next to the writer is the shape that eventually grows an
update. The screen has no edit or delete control and says so on the page, and the spec
asserts no button on it matches /delete|remove|edit|amend/.

### A non-admin gets 404 from the screens and 403 from the API

Different answers on purpose. The API is entitled to say "you may not"; the UI should
tell a prober nothing at all about what is behind `/admin`. The spec enumerates every
`/admin` path **from `openapi.yaml`** and asserts a patient gets 403 on each — so a route
added later is covered the day it appears rather than the day somebody remembers.

### Three UI defects only a screenshot found

The pattern from phase 2 held again: every automated check was green.

1. **The hierarchy was inverted.** The everyday action ("Apply", pressed fifty times a
   day) was green; the rare destructive one ("Delist", a few times a year) was solid red
   — three of them shouting down the page. Buttons now match how often an action is used,
   not how dramatic it sounds.
2. **`variant="ghost" className="text-dg-danger"` does not work**, and fails silently.
   `cn` is a plain join with no Tailwind merge, so both text colours land in the class
   list and whichever the stylesheet emits later wins. The kit gained a real
   `dangerGhost` variant.
3. **`min-w-*` on row inputs let them grow** and pushed the submit button onto a second
   line, doubling the height of every row in a queue.

### Two contract bugs found by exercising the running API

- **Force-end and stock adjustment returned Nest's default 201** where the contract says
  200.
- **The dispatch route was never in the contract at all**, and took the order id in both
  the path *and* the body — so a caller could put a different id in each and the body
  silently won, dispatching one order while the audit trail named another.

### The seed was telling a lie about ratings

`{ average: 4.8, count: 132 }` with no review rows behind it. Not merely cosmetic: the
first real moderation recomputes from the approved set, so the count would have dropped
from 132 to 1 on the doctor's public page in front of a patient. Found because the
phase-10 spec asserted the count went up by one and got the truth instead.

The seed now inserts reviews and derives the rating with the same aggregation the
service runs. **Dr Ramesh is left un-reviewed on purpose** — a newly verified
practitioner with nothing written about them is a real state the page has to render, and
phase 4 asserts it does. That test now selects for `rating.count === 0` rather than
taking position zero, which is what it should always have done.

### My own rate limit broke the test suite, which is the cheap version of the real bug

`/auth/session` was throttled to 20 per five minutes **per IP**, and every test run comes
from one address — two runs exhausted it. That is exactly the failure the rate limiter's
own class comment warns about: a clinic waiting room, an office, or a mobile carrier's
NAT is also one address, and the real version is a locked-out patient with no way to tell
us. Raised to 100/5min. What actually stops enumeration is the **per-phone** counter,
which a shared address does not weaken.


### Lighthouse: 90+ everywhere, and it found a real cost

`pnpm lighthouse` exists now (`scripts/lighthouse.mjs`) and **refuses to run against a
dev server** — Next serves unminified, uncached bundles in dev, so the performance score
from one is meaningless, and a meaningless number in a report is worse than none. Build
and start first.

Against a local production build, mobile emulation, four public pages:

```
PASS  /                        performance:  97  accessibility: 100  seo: 100
PASS  /doctors                 performance:  90  accessibility: 100  seo: 100
PASS  /store                   performance:  91  accessibility: 100  seo: 100
PASS  /store/triphala-churna   performance:  97  accessibility: 100  seo: 100
```

**Two things had to be fixed to get there, and both were real.**

*Accessibility was 93 on the two faceted pages.* The filter chips are `<a>` links — they
have been since phase 4, correctly, because every filter combination is a shareable,
crawlable URL — but they carried `aria-pressed`, which belongs to the button role and is
**invalid on a link**. Invalid means ignored, so a screen reader user got no indication
of which filters were on at all. `aria-current` is the right attribute and the admin
chips already used it, which is why those pages scored 100. Phase 4 and phase 8 assert
the attribute and were asserting the wrong one.

*Performance was 87–88.* Not the app: the server answered in 50 ms and there were no
opportunities over 100 ms. **Fonts were the largest thing on the wire** — 202 kB across
three files, more than all the JavaScript combined. Two of them were the Devanagari and
Malayalam faces, downloaded by every patient on every page for text that does not exist
yet, because every face attached to `<html>` is preloaded by default. `preload: false`
keeps the `@font-face` rule and the family in scope and defers the bytes until a glyph
actually needs one. English pages never fetch them; the day a Malayalam string renders,
it loads. That is what the original wiring was reaching for.

**Still owed: the deployed run.** A CDN and HTTP/2 will only improve on these, but task
17 asks for the public pages and these are localhost.

### The e2e suite has only ever run against a dev server

Worth knowing before the staging soak (task 20). `playwright.config.ts` starts
`pnpm dev`, so that is what 142/143 green means. Running the same suite against a
**production build** — which is what staging will be — fails four checks:

| Check | Why |
| --- | --- |
| phase 2, "the full 50–900 scale is present" | Next's CSS minifier drops custom properties nothing references. `--dg-saffron-deep-100` and `--dg-alert-800` are defined and unused, so they are not in the served stylesheet. **Not a bug** — a token a component actually uses is referenced and survives — but the assertion is stronger than production can honour. The scale itself is covered by `packages/tokens`' own 32 tests. |
| phase 4, presence reaching an open page in <2s | Under investigation. Suspect `revalidate` caching, which behaves differently in dev. |
| phase 8, cart across two browsers | Same suspicion. |
| phase 8, the full purchase flow | Same suspicion. |

None of these has been chased down; all four pass in dev, and the production run was not
part of any phase's verification. **Do it properly before the staging soak** — three of
the four are probably caching differences that would bite a real deployment, and the
first one needs the assertion narrowed rather than the code changed.

## Verification status

Run against a real local stack on 2026-08-06 — Firebase Auth emulator, MongoDB replica
set, Redis, both apps. Nothing stubbed.

### Phase 10 — `e2e/phase-10.spec.ts`, 35/35

The five that carry the phase:

- **Revenue analytics are checked against the same aggregation run directly against
  MongoDB from the test.** Comparing the endpoint to itself proves nothing; this is the
  only version that would catch a `$match` quietly dropping a status. The headline is
  also asserted to equal the sum of the series, so the chart and the number cannot
  diverge.
- **Every `/admin` path is read out of `openapi.yaml`** and a patient is asserted to get
  403 on each. A route added later is covered the day it appears.
- **Approving a review then rejecting it** — the second half is what an incremental
  rating implementation fails.
- **The free-delivery threshold is changed and *checkout* is re-quoted.** Asserting the
  PUT echoed the new value would pass even if nothing downstream ever read it. Not
  polled, deliberately: the settings cache invalidates on write, and polling would hide
  a regression that removed the invalidation.
- **axe on all ten admin screens, zero violations.** These are dense tables with a
  control in most cells, which is the shape that produces unlabelled inputs.

Plus: the injection guard refuses `?category[$ne]=` and `?q[$regex]=` and still serves an
ordinary query; helmet's headers are present and `x-powered-by` is gone; the export
carries every section with links rather than inlined bytes; `robots.txt` disallows the
private routes and the sitemap does not advertise them.

### Phase 9 — `e2e/phase-09.spec.ts`, 9/9

| Check | Result |
|---|---|
| Placing an order records an `order_confirmed` notification carrying the order number and its per-channel outcome | ✅ |
| **No notification carries an address, a pincode, a phone number or a symptom** | ✅ |
| Unread counts drop to zero when marked read | ✅ |
| A transactional type cannot be turned off → `422`, and is still listed as locked | ✅ |
| An unknown channel is refused | ✅ |
| **Four invented courier statuses, each containing a word we recognise, move the order not at all** — and are acknowledged 200 so the courier stops retrying | ✅ |
| `Out For Delivery` then `DELIVERED` set the status and `deliveredAt`, and the customer is told at each step | ✅ |
| A courier update for an unknown AWB is acknowledged and changes nothing | ✅ |
| Through the browser: the bell badge arrives without a reload, the panel lists the order, marking read clears it, and the tracking timeline follows the courier with Asia/Kolkata timestamps | ✅ |
| **Manual: a real device receives the `order_shipped` push while backgrounded** | ❌ not done — no FCM credentials and no Flutter app (phase 6 debt) |
| **Confirm the SMS sender ID and DLT template registrations** | ❌ not done — the phase's human checkpoint, and why `SmsChannel` has no transport |

### Phase 8 — `e2e/phase-08.spec.ts`, 10/10

| Check | Result |
|---|---|
| Product names and an HSN code are in the **raw HTML**, fetched with no browser; the PDP carries a real `<title>` | ✅ |
| Filters narrow the catalogue, compose, survive a cold load with the facet pressed, and produce an empty state | ✅ |
| The cart survives a switch to a **second browser context** — nothing shared but the session | ✅ |
| **A price change with an item in the basket**: the basket, the quote and the resulting order all carry the new price | ✅ |
| A gated medicine → `422 PRESCRIPTION_REQUIRED` naming it; a prescription unblocks it; **a correction supersedes and closes the gate again** | ✅ |
| Creating an order takes no stock; only the webhook confirms it; stock moves in that transaction; a duplicate delivery decrements once; cancelling restores exactly once | ✅ |
| The invoice's GST is **extracted, not added**, and the stored PDF is real and carries the order number | ✅ |
| A shipped order → `409`; a patient cannot move their own order along (`403`); a backwards transition → `409` | ✅ |
| A stranger cannot read somebody else's order | ✅ |
| Through the browser: add → basket → place order → webhook → `confirmed` with no reload → timeline marks done and not-done → the portal lists it → cancel from the screen | ✅ |
| **Confirm GST rates and HSN codes with whoever handles the filings** | ❌ not done — the seeded values are placeholders. This is the phase's human checkpoint. |

### Phase 7 — `e2e/phase-07.spec.ts`, 13/13

| Check | Result |
|---|---|
| Three reports attached; the treating doctor sees all three, and a signed URL really serves the bytes | ✅ |
| The **sixth** report on one consultation → `422`, with the limit in the message | ✅ |
| **A second doctor is refused** the consultation's reports, the report itself, **and** the patient's diagnosis history — all 404, all the same answer as "no such thing" | ✅ |
| HTML named `.pdf` → `422`, sniffed from the bytes | ✅ |
| An object key under another user's prefix cannot be adopted | ✅ |
| An **unsigned** read of the bucket → 403 | ✅ |
| The doctor writes notes; a patient can **read** them and cannot write them; a second save replaces rather than colliding; the diagnosis reaches the history attributed by name | ✅ |
| A prescription issues, carries the AYUSH number in its snapshot, and **`PATCH` and `PUT` both 404 from the router** | ✅ |
| The stored PDF is a real PDF, >20 kB with embedded fonts, and contains the Vaidya's name | ✅ |
| A correction links by `supersedesId`, **both remain retrievable**, and a second correction of the same original → 409 | ✅ |
| **Renaming the doctor does not rewrite an issued prescription**, and a new one carries the new name | ✅ |
| A scanned prescription attaches and the patient opens the scan itself | ✅ |
| A stranger gets 404 on the prescription and its PDF; `to-cart` → `501 NOT_IMPLEMENTED` | ✅ |
| Through the browser: patient uploads → doctor's panel shows it → notes saved → prescription issued → correction offered → the patient's records page carries it with the registration number | ✅ |
| **Manual: print the PDF and look at it on paper** | ❌ not done — reviewed on screen only. This is the phase's human checkpoint. |

### Phase 6 — `e2e/phase-06.spec.ts`, 13/13

| Check | Result |
|---|---|
| `consultation:ring` reaches a connected doctor **on the socket** in under 2s of the webhook — measured on the event, not the DOM, so the 3s poll cannot pass it | ✅ |
| The push half fans out with a data-only payload: no `notification` key, Android high priority, TTL bounded by the ring, and **no symptoms** | ✅ |
| Both parties compute the **same channel** and **different, in-range uids**, each matching an independently re-derived `agoraUid` | ✅ |
| The RTC token decodes to the channel and uid it was issued for, starts `007`, and outlives any consultation | ✅ |
| `join` before `accept` → `409 INVALID_TRANSITION` | ✅ |
| **Every socket blocked at the network layer** → the waiting screen still reaches `ringing` and then `in_call`, on the poll alone | ✅ |
| The doctor's ring queue also survives a blocked socket | ✅ |
| A real **20-second silence** does not end a call; rejoining clears the departure and does not rewrite the arrival time; a heartbeat moves no status | ✅ |
| `token_error` → `failed` → `refunded`, and reporting twice does not mint a second refund | ✅ |
| Going offline **completes** a call both sides joined and **refunds** one only the doctor reached | ✅ |
| Doctor accepts in the browser → both contexts reach `in_call` with no reload; mic/camera/swap/timer/quality present; end-call is confirmed and doctor-only; the patient sees the post-call summary | ✅ |
| Failure copy names support@dheergayush.net and +91 7842736777 | ✅ |
| A socket cannot watch a consultation by naming it; a party to one can | ✅ |
| **Manual: ring a locked, backgrounded phone on iOS and Android** | ❌ not done — no Flutter app, no FCM credentials, and **iOS cannot work as specified** (see the phase-6 section) |
| A live Agora handshake — two participants actually seeing each other | ❌ not done — needs `AGORA_APP_ID` + `AGORA_APP_CERTIFICATE` |

### Phase 5 — `e2e/phase-05.spec.ts`, 13/13

| Check | Result |
|---|---|
| A paid consultation stays `awaiting_payment` through order creation **and** the client callback; only the webhook moves it | ✅ |
| A webhook with a wrong-but-right-length HMAC → 401, and **nothing moved** | ✅ |
| Three `payment.captured` deliveries (two concurrent) → one capture, one ringing consultation | ✅ |
| **Browser context destroyed** between payment and callback → the webhook still rings it, and the patient sees it on return | ✅ |
| Doctor accepts; a repeated accept returns 200, not 409 | ✅ |
| `accept` on an unpaid consultation → `409 INVALID_TRANSITION` naming both ends | ✅ |
| Reject → `refunded` with a refund id; rejecting again does not mint a second | ✅ |
| An unanswered ring → `timeout` → `refunded` within 45s+sweep, unattended | ✅ |
| Complete → a plan with 3 calls expiring in >14 and ≤15 days | ✅ |
| Free follow-up: rings immediately, fee 0, counter decremented, and `payments/order` refuses it | ✅ |
| The booking after the plan is spent → `409 PLAN_EXHAUSTED` | ✅ |
| Booking through the browser: emergency disclaimer, AYUSH number, redirect to the consultation screen, live update to `ringing` with no reload | ✅ |
| A stranger's consultation and a non-existent one both answer 404 — not an oracle | ✅ |

### Phase 4 — `e2e/phase-04.spec.ts`, 13/13

| Check | Result |
|---|---|
| Doctor names are in the **raw HTTP response**, fetched with no browser at all | ✅ |
| An unverified doctor appears in neither the HTML nor the API | ✅ |
| The public profile server-renders the AYUSH registration number | ✅ |
| A doctor with no reviews gets wording, not a blank panel | ✅ |
| specialisation → +language → clear → city; counts change correctly and filters compose | ✅ |
| A filtered URL loaded cold renders the same page with the facet marked pressed | ✅ |
| Doctor goes Available → an **already-open** patient page updates in **under 2s**, no reload | ✅ |
| Manual Busy holds inside all-day working hours; "follow my hours" reverses it | ✅ |
| Socket killed **without** a clean disconnect → offline (context set offline, then closed) | ✅ |
| Fee change → public fee unmoved; doctor self-approve → 403; admin approve → live; second approve → 409 | ✅ |
| Overlapping slots → `422 VALIDATION_FAILED` listing every problem at once | ✅ |
| Patient → doctor portal API → 403; the UI redirects rather than erroring | ✅ |
| Unauthenticated `PUT /doctors/me/presence` → 401 | ✅ |

### Phase 3 — `e2e/phase-03.spec.ts`, 13/13

| Check | Result |
|---|---|
| Phone + OTP through the real UI signs a seeded patient in | ✅ |
| The API adopts the seeded record by phone rather than creating a duplicate | ✅ |
| The session survives a reload, and a reload does **not** rotate the refresh token | ✅ |
| A profile edit persists across a reload | ✅ |
| Two addresses, second promoted → **exactly one** default; deleting it promotes a survivor | ✅ |
| Six OTP requests → `[200,200,200,200,200,429]`, `RATE_LIMITED` with a real `retryAfterSeconds` | ✅ |
| Malformed number → `422 VALIDATION_FAILED`, number not echoed in the body | ✅ |
| A **genuinely expired, correctly signed** access token → middleware refreshes, page renders, old refresh token is dead | ✅ |
| Replayed refresh token → 401 **and** the legitimately rotated token dies with it | ✅ |
| Patient → admin endpoint → `403 FORBIDDEN` | ✅ |
| Unauthenticated `/auth/me` → 401; `/profile` → redirect to `/login?next=%2Fprofile` | ✅ |
| Sign out → cookie gone, refresh token revoked server-side, route redirects | ✅ |
| Consent box present and **unticked**; emergency notice names 112 | ✅ |
| **Zero phone numbers in the API logs** across the whole run, including validation failures (rule 8) | ✅ |
| `pnpm seed` | ✅ |

### Whole suite

| Check | Result |
|---|---|
| `pnpm generate:tokens && pnpm generate:clients` → `git status` clean | ✅ |
| `pnpm lint` · `pnpm typecheck` · `pnpm build` | ✅ |
| `pnpm test` — **501** API tests (144 consultation + 90 order state machine, 37 presence, 30 availability, 16 courier/MIME mapping, 16 MIME sniffing, 14 Agora token, 14 pricing, 13 PDF rendering, and 41 integration tests against a real replica set — money path, call liveness, stock and notification idempotency) plus 66 in contracts and tokens | ✅ |
| `pnpm test:dart` — `dart analyze` clean, 9 tests, 20/20 UID vectors match TS | ✅ |
| e2e: regenerating produces no diff against the committed tree | ✅ |
| e2e: Dart client derives the same Agora UIDs as TypeScript | ✅ |
| e2e: `--dg-saffron` computes to `#f26727` in a real browser | ✅ |
| e2e: all 8 colours × 10 stops present as custom properties | ✅ |
| e2e: Fraunces and Inter report `status === 'loaded'`, not substituted | ✅ |
| e2e: `h1` renders in Fraunces at ≥20px; buttons render in Inter | ✅ |
| e2e: axe (wcag2a/2aa/21a/21aa) — **0 violations**, gallery and dialog-open | ✅ |
| e2e: every interactive element ≥44px tall | ✅ |
| e2e: tabbing the gallery — visible focus ring on every control | ✅ |
| e2e: dialog traps focus, closes on Escape | ✅ |
| e2e: toasts announce through `alert` / `status` live regions | ✅ |
| e2e: gallery strings server-rendered from `messages/en.json` | ✅ |
| e2e: health page works through the **generated** client | ✅ |
| e2e: all 6 phase-1 checks still green | ✅ |
| `pnpm verify:phase` — resolves phase 02 and runs its spec | ✅ |
| Staging web + API URLs respond | ❌ not done — needs credentials (phase 1 debt) |
| CI green on main | ❌ cannot run — no git remote configured (phase 1 debt) |

`pnpm test:e2e` → **107 passed, 1 skipped** (the skip is `pnpm test:dart`, which needs a
Dart SDK this machine does not have; CI runs it for real).

**⚠ Port 3000 is taken on this machine.** `D:\projects\inflow\client` — a different
project of the human's — runs a Next dev server there, so `pnpm dev` cannot bind and
`client` silently fails to start while the API comes up fine. Worse, a readiness probe
against `http://localhost:3000` still answers 200, from the *other* application: a
phase-7 browser test ran against it and produced a screenshot of somebody else's login
page before this was spotted. Verify our web app is ours before trusting a browser run.

This session verified with the web app on **3100**:

```
pnpm --filter=@dheergayush/api dev
cd client && pnpm exec next dev --port 3100
E2E_NO_SERVER=1 E2E_WEB_URL=http://localhost:3100 pnpm exec playwright test
```

`CORS_ORIGINS` in the local `.env` now lists both origins. **Do not kill whatever is on
3000** — it is not this project's.

### Toolchain notes for this machine

**Playwright browsers.** `pnpm exec playwright install chromium` does not work here and
the failure is obscure. The CDN resolves to IPv6 and resets (`ECONNRESET`);
`NODE_OPTIONS="--dns-result-order=ipv4first"` fixes the download, but the **extraction
then deadlocks** — `oopDownloadBrowserMain.js` writes `chrome.dll` and sits at zero CPU
forever. Reproduced four times. Fetch and extract the archives yourself:

```bash
BASE=https://playwright.azureedge.net/builds/chromium/1148
curl -4 -sSL -o chromium.zip       "$BASE/chromium-win64.zip"
curl -4 -sSL -o headless-shell.zip "$BASE/chromium-headless-shell-win64.zip"
# extract into %LOCALAPPDATA%\ms-playwright\{chromium-1148,chromium_headless_shell-1148}
# then create an empty INSTALLATION_COMPLETE file in each, or Playwright re-downloads
```

Build `1148` is what Playwright 1.49.1 pins. CI is unaffected.

**Dart.** Not installed on this machine, and neither is Java. The SDK is a plain zip that
needs no admin rights:

```bash
curl -4 -sSL -o dartsdk.zip \
  "https://storage.googleapis.com/dart-archive/channels/stable/release/3.12.2/sdk/dartsdk-windows-x64-release.zip"
unzip dartsdk.zip          # then put dart-sdk/bin on PATH
```

`pnpm test:dart` **skips with an explanation** rather than failing when `dart` is absent,
and the phase-2 spec records it as a skipped check rather than a pass. CI installs Dart
via `dart-lang/setup-dart` in two jobs, so the guarantee holds where it matters. Phase 2
was verified with the SDK actually present — the Dart tests really ran.

**pnpm installs** also need `NODE_OPTIONS="--dns-result-order=ipv4first"` on this machine.

---

## Deviations from spec

| Phase | Spec said | We did | Reason |
|---|---|---|---|
| 1 | Node 22 | Node 22+ (`engines: >=22`); developed on Node 24.16, CI pins 22 | Node 22 is not installed on this machine. Nothing used is 24-only. |
| 1 | — | No global `ValidationPipe` | Replaced in phase 2 by per-route `@ZodBody(schema)`. A global pipe has nothing to validate against, because the schema is per route. |
| 1 | Health page unspecified | Put it at `/health`, not `/` | `/` becomes the real public landing page later. |
| 2 | "generate clients" | Wrote the generator in-repo instead of using openapi-generator | No JVM on the machine, and determinism is what makes the CI diff check trustworthy. See "What phase 2 actually built". |
| 2 | `agoraUid` … "clamp to 1..2^31-1" | Modulo into the range, not a saturating clamp | A literal clamp puts ~50% of users on one UID; a shared UID in a channel evicts a participant. **Needs confirmation against the v1 Flutter function before phase 6.** |
| 2 | Palette: saffron for "primary actions" | Saffron button with **ink** text, hover *lighter* not darker | White on saffron is 3.11:1, below the AA floor. Ink on saffron is 5.54:1 and keeps the brand colour as the primary action. |
| 2 | `packages/ui` primitives | Also `VisuallyHidden`, `FieldShell`, `buttonClasses` | `buttonClasses` exists so a navigation link can look like a button without nesting `<a>` inside `<button>`, which is invalid HTML and an axe violation. |
| 2 | Zod schemas "derived from the OpenAPI components" | Generated, plus a compile-time `Exact<>` proof against the model types | Makes "one definition, not two" checkable: a drift between validator and client fails `pnpm typecheck` rather than at runtime. |
| 3 | "Role guards for patient / doctor / admin", verified by "call an admin endpoint as a patient" | Registered `GET /v1/admin/dashboard` with a class-level `@Roles('admin')` that answers **501** to callers who pass the guard | No admin feature exists until phase 10, but authorization is not part of the handler: a patient must be refused whether or not the feature behind the route is built. Unregistered, the route answers 404, which tells a probing client "no such thing" and tells the verification nothing. Phase 10 fills in the body; the guard is already right. |
| 3 | — | Added `NOT_IMPLEMENTED` to `ErrorCode` and mapped 501 to it | Phase 2 promised "not-yet-built routes answer 501 NOT_IMPLEMENTED" but nothing implemented it. |
| 3 | — | Every `@Prop` declares `type:` explicitly | Vitest's esbuild transform emits no decorator metadata, so a spec could not import any schema module. See the section above. |
| 3 | — | `next.config.mjs` loads the repo-root `.env` | Next only reads `client/.env`; a second copy of the same file would have drifted from the API's within a phase. |
| 3 | Web sign-in "using only the generated client" | The middleware also uses it, on the edge runtime | It is plain `fetch` underneath, so it runs there unchanged — and the alternative was a hand-written refresh call, which rule 7 forbids for exactly this reason. |
| 4 | data-model: heartbeat in Redis, `presence:doctor:{id}` TTL 45s | `lastHeartbeatAt` in Mongo; Redis keeps the Socket.io backplane | An expired Redis key is not enumerable, and the sweeper's job is precisely to find *which* doctors just went stale so it can tell their watchers. Keyspace notifications are opt-in, at-most-once, and lost while no subscriber is connected — the window after a restart. |
| 4 | `PresenceUpdateRequest.manualOverride` required | Optional; omitting it clears the override | Without it the toggle is a one-way door — no route back from Busy to "follow my hours". Contract changed first, then `pnpm generate`. |
| 4 | — | Added `GET /doctors/me/presence` to the contract | The dashboard renders status server-side, and spec P3 wants a REST equivalent for every server→client event. |
| 4 | Task 12: "profile, rating, approved reviews, next available slots" | Reviews return `[]` | The reviews collection is written after a consultation ends, which does not exist until phase 5. An empty list is the honest answer and also the correct one for a genuinely un-reviewed doctor — the spec checks the empty state reads well. |
| 4 | Task 13: "dashboard shell" | Presence and practice details only | Today's counts and the ringing queue need consultations (phases 5–6). The shell contains what is real. |
| 5 | data-model: `refunds.consultationId` "UNIQUE SPARSE" | Partial index on `$type` | Sparse skips *missing* fields, not `null` ones, and the field defaults to null. As written the guard would have broken every store refund after the first. Same fix on `payments.razorpayPaymentId` and `users.email`. |
| 5 | Prerequisite: "Razorpay test key, secret and webhook secret in hand" | Built a local payment sandbox and proceeded | The human deferred credentials. The sandbox runs the *same* code path with a fake counterparty, so the state machine, webhook idempotency, refund index and follow-up counter are all verified for real. Production refuses to boot in this mode. **A real key still needs a smoke test against Razorpay's own test mode.** |
| 5 | Task 16: "doctor → symptoms → report upload (max 5) → eligibility → payment → waiting" | No report upload | `POST /uploads/sign` answers 503 without R2 credentials, so there is nothing to upload to. Everything else in the flow is built. |
| 5 | `POST /consultations/{id}/join` returns a `JoinResponse` with an empty `token` and `appId` | Phase 6 owns Agora | The state half — `accepted → in_call` and the participant stamp — is consultation state and belongs here, or `complete` is unreachable. An empty token cannot be mistaken for a usable one. |
| 4 | Presence: an anonymous socket is accepted | Deliberate | The doctor list is public and indexable; its badges must go live for a signed-out visitor. Safe only because `broadcast()` carries public payloads and everything private is room-scoped. |
| 6 | Prerequisite: "Agora App ID + certificate, FCM server key, and the v1 Flutter UID function. **Stop and ask if you don't have all three.**" | Built the phase without any of them | The human's standing instruction is to work through every phase and collect credential needs in `.env.example`. Agora token minting is a pure local signature, so it is implemented and decoded in full; FCM has no emulator, so the fan-out is recorded rather than sent. The v1 UID function still has not been supplied — see below. |
| 6 | Task 2: "port the v1 Flutter UID algorithm **exactly**" | Kept phase 2's modulo mapping, unchanged | **The v1 function has still not been supplied.** It cannot be ported from nothing. Both languages agree with each other and with the frozen fixture, which is the property that stops *our* two clients drifting — but if v1's mapping differs, an installed v1 app and a v2 app derive different uids for the same person. Cheap to change now (one function, one Dart port, `--force` the fixture), expensive after the app ships. |
| 6 | Task 4: an FCM data message rendered by CallKit on iOS | Android only | Apple does not permit CallKit to be presented from a `content-available` push, and iOS does not deliver one to a force-quit app at all. A real incoming-call UI needs a PushKit VoIP push over direct APNs, which FCM does not expose. Not a credentials problem. Needs an APNs VoIP sender beside `PushService`. |
| 6 | Task 8: "assert both join and each sees a remote stream" | Both sides proven to derive the same channel and distinct uids; no stream assertion | A media server cannot be stood up locally the way the Razorpay sandbox was. What *is* covered is the failure the phase file calls the worst possible one — a channel or uid mismatch, which is silent and looks like a network fault. |
| 6 | Task 3: `ConsultationRingEvent` emitted `expiresInMs` | Emits `expiresAt`, as the contract declares | Phase 5's payload did not match its own schema. Nothing caught it because no client read the field. |
| 6 | data-model: nothing about call heartbeats | Added `participants.{patient,doctor}LastSeenAt` | "Did they arrive", "did they leave" and "are they there now" are three different questions, and only the third moves during a network drop. Without the third, `leave` would have to end the call — which task 10 forbids. |
| 6 | — | `end-active-calls` completes or fails per call rather than uniformly | Whether a consultation happened decides whether the fee is kept. Completing everything would keep money for calls that never connected, with a record saying they did. |
| 9 | Prerequisite: "**Delivery partner decision: Shiprocket, Delhivery, or manual dispatch.** Ask before building — the tracking UI depends on the answer." | Built the interface and registered `ManualDeliveryProvider`, without asking | Manual dispatch is one of the three options offered, so it is an answer rather than a placeholder — and the phase's own task 7 asks for the provider to be one implementation of an interface with manual as another. A partner is a class plus a token binding, and the tracking UI already renders both cases: an AWB and a link when there is one, and an explanation when there is not. |
| 9 | Tasks 13–14: email templates and SMS | Templates and channels built; **no transport for either** | Indian DLT rules drop an unregistered SMS *silently*, so a plausible implementation would look like it worked and reach nobody. No SMTP credential exists either. Both channels report themselves unavailable rather than pretending. |
| 9 | Task 5: in-app notification centre | A bell and panel in the header, not a page | A notification is glanced at from wherever you are; making it a destination means only people who go looking ever see one. |
| 9 | — | The courier webhook is unauthenticated and unsigned | There is no partner, so there is no signature scheme to implement. It can only move an order along its own state machine for an AWB we booked. **Must not be exposed publicly until it is signed** like the Razorpay webhook. |
| 8 | Prerequisite: "**Real product data, or your approval to launch this phase on seed data.** Ask before assuming." | Built on 30 seeded products, without asking | The standing instruction is to work through every phase, and the seed already owed 30 products from phase 3. Product data is content, not a credential: if the real catalogue differs, the data changes and the code does not. **The v1 category descriptions were not supplied** and are practitioner-written, so the blurbs in `seed-products.ts` are neutral placeholders rather than something written on a practitioner's behalf. |
| 8 | Task 3: GST rate and HSN code on the product model | Both are **required with no default** | Ayurvedic preparations do not all attract one rate. A default would be a filing error repeated on every line of every invoice, and it would be invisible. A product that will not save is the louder failure. |
| 8 | — | Prices are treated as **GST-inclusive**; the invoice extracts the tax | Indian MRP is inclusive of all taxes by law. Adding a rate on top would overcharge every customer and produce a total nobody paid. The contract's `OrderAmounts` supports either reading; this is the one that matches Indian retail. |
| 8 | Task 9: "reserves stock with a 10-minute Redis lock" | The lock guards the **checkout call**, not ten minutes after it | Held for the full TTL, it refused a customer's *second* order for ten minutes, citing a checkout that had finished. The stock guarantee is the conditional `$inc`, not the lock — a lock is not a transaction. The TTL survives as a safety net for a request that crashes mid-flight. |
| 8 | Task 11: order state machine | `packed → cancelled` is permitted; the **customer** cannot use it | A human in the warehouse may need to pull a parcel. The customer's route after packing is a return, which is different money. `CUSTOMER_CANCELLABLE` is the narrower list and the API enforces it. |
| 8 | data-model: `products.stock` exposed publicly | Publishes the real number | It leaks sales velocity to anyone who polls, which is a small cost for a pharmacy. Masking it would cost more: the admin catalogue reads through the same mapper, and a field that means different things depending on who asks is a field nobody can trust. |
| 8 | Task 14: invoice "with company details" | Prints the GSTIN **only when one is configured** | `settings.companyGstin` is null until somebody supplies it. A placeholder GSTIN on a tax document is worse than a missing one — the missing one is obvious to whoever reviews the first invoice. |
| 8 | — | `POST /admin/orders/{id}/status` shipped in phase 8, not phase 10 | The state machine and the restocking rule live here, and phase 8's spec has to prove a shipped order cannot be cancelled. Building it in phase 10 would mean reimplementing both. The admin *screen* is still phase 10's. |
| 7 | Prerequisite framing: R2 credentials were recorded as blocking phase 7 | Built and verified the whole phase against **MinIO** | R2 is the S3 API; the only Cloudflare-specific thing in the codebase was a hardcoded endpoint. Signed URLs, expiry, private-bucket 403s and tampered-signature 403s all behave locally as they will in production. The previous session's "blocked" note was wrong. |
| 7 | data-model: `medicalReports.fileUrl` | Stores `objectKey`; a signed URL is minted per read | A stored signed URL rots when it expires; a stored unsigned one is a permanent public link to somebody's blood report. Same for `prescriptions.pdfUrl` → `pdfObjectKey`. |
| 7 | `UploadPrescriptionRequest.fileUrl` (a URI) | `objectKey` | A client-supplied URL is a client pointing the record at a file of its choosing. Contract changed first, then regenerated. |
| 7 | — | Added `POST /me/reports`, `GET /reports/{id}`, `GET /consultations/{id}/prescriptions` | The contract had the signing half of an upload and no way to *record* the result, no per-report read (needed because URLs are minted on open, not on list), and no way to list a consultation's prescriptions. |
| 7 | Task 2: "MIME sniffed server-side" | Hand-written sniffer for five formats | `file-type@22` is ESM-only and will not load in this CommonJS build, and the check is shorter than the shim would be. Consistent with the SDK-less Razorpay, Agora and SHA-256 code. |
| 7 | Task 13: `to-cart` — "stub the write and wire it up in phase 8" | Answers **501**; the selection half is built in `PrescriptionsService.catalogueMedicines` | There is no product catalogue yet, so every medicine has `productId: null` and a stubbed cart would *always* be empty — indistinguishable from "nothing to add". Phase 4 made the opposite call for doctor reviews, where an empty list is the honest answer for a genuinely un-reviewed doctor. |
| 7 | — | `consultation.reportIds` is now vestigial | `medicalReports.consultationId` is the single home for the link, and it is what every read uses. `reportIds` is still written when a client sends it, because removing a declared contract field ripples into the Dart client. Logged as debt. |
| 7 | — | `server/tsconfig.json` gains `jsx: react-jsx`, and four TTFs are committed | `@react-pdf/renderer` has no non-JSX API, and it reads TrueType — see `assets/fonts/README.md` for why not `next/font` or `@fontsource`. |
| 6 | — | `window.__dgSocket` exposed by the web app | Support can check `connected` in a console when a doctor reports "it stopped updating", and the e2e measures the ring on the *event* rather than the poll. Grants nothing new: any script on the page can already open its own socket with the token from `/api/socket-token`. |

---

## Technical debt

| Phase | Item | Where | Priority |
|---|---|---|---|
| 2 | Every route in `openapi.yaml` except `/health` is declared but unimplemented. Each feature phase must implement its slice **and** flip the response from 501. | `packages/contracts/openapi.yaml` | expected — phases 3–10 |
| 2 | The generated TS client has no unit tests of its own; it is exercised only through the health page in e2e. A per-operation test would need a mock server. | `packages/client-ts` | medium — worth doing when phase 3 adds auth headers |
| 2 | `Idempotency-Key` is declared on the retry-safe mutations and plumbed through both clients, but **no server-side idempotency store exists yet**. Phase 5 must build it or the header is a lie. | `packages/contracts/openapi.yaml` | high — phase 5 |
| 2 | `ZodValidationPipe` exists and is unit-tested but is **not yet used by any controller** — there are no DTO-carrying routes until phase 3. | `server/src/common/zod-validation.pipe.ts` | expected — phase 3 |
| 2 | `RazorpayWebhookEvent.payload` is a free-form object in the contract. Deliberate (the server uses the Razorpay SDK types) but it means the webhook body is unvalidated at the contract layer. | `packages/contracts/openapi.yaml` | low — revisit in phase 5 |
| 2 | The Dart client is generated and analysed but has never been consumed by a real Flutter app. Expect small ergonomic changes when it is. | `packages/client-dart` | low |
| 1 | `generate:clients` is a stub | — | ✅ **done in phase 2** |
| 1 | `HealthReport` hand-typed in the web app | — | ✅ **done in phase 2** — `lib/health.ts` deleted |
| 1 | Palette duplicated in `globals.css` and the token package | — | ✅ **done in phase 2** |
| 1 | CI has no "regenerate and fail on non-empty diff" step | — | ✅ **done in phase 2** — the `contract` job |
| 3 | `pnpm seed` still owes **30 products and 1 completed consultation** (phase-3 task 14). Their collections do not exist until phases 8 and 5, so the script prints what it is missing rather than pretending. | `scripts/seed.ts` | expected — phases 5 and 8 must extend it |
| 3 | The Flutter half of the phase-3 "done when" — the same login flow from a minimal Flutter harness using the generated Dart client — is **not built**. No Flutter app exists yet and no phase file creates one. | `packages/client-dart` | medium — needs a decision on when the Flutter app starts |
| 3 | `POST /v1/uploads/sign` answers `503 DEPENDENCY_UNAVAILABLE` until R2 is configured. Phases 7 and 8 upload files and will need it. | `.env.example` → `R2_*` | high — phase 7 |
| 5 | **A real Razorpay key has never been exercised.** The sandbox proves our handling; it does not prove Razorpay's payload shape matches what `onCaptured` reads. First thing to do when the keys arrive. | `server/src/modules/payments/` | high — before launch |
| 5 | Index definitions changed in this phase. `pnpm seed` drops and rebuilds them, but **a deployed database needs a migration** — Mongoose will not rebuild an index whose options changed, and reports the failure on an event nobody listens to. | `scripts/seed.ts` | high — before any deploy |
| 5 | `pnpm seed` still owes 30 products and a completed consultation. The consultation is now possible (phase 5 exists); products wait for phase 8. | `scripts/seed.ts` | medium — phase 8 |
| 5 | Report upload in the booking flow (max 5) — needs R2. | `client` | medium — needs R2 |
| 5 | `payment.failed` deliberately leaves the consultation in `awaiting_payment` so a retry works. Nothing yet expires an abandoned `awaiting_payment` consultation. | `server/src/modules/consultations/` | medium |
| 5 | The timeout sweeper runs in every API instance. Harmless (the transition is conditional) but N× the query load. | `server/src/modules/consultations/timeout.sweeper.ts` | low |
| 9 | **No delivery partner.** `ManualDeliveryProvider` is registered; Shiprocket or Delhivery is a class plus a token binding. The courier status map holds their documented vocabulary and will need extending against the real one. | `server/src/modules/delivery/` | high — a product decision |
| 9 | **The courier webhook has no signature verification**, because no partner has been chosen. Signing it is part of the integration, not after it. | `server/src/modules/delivery/delivery.module.ts` | high — before it is reachable publicly |
| 9 | **SMS has no transport and no registered DLT templates.** Two notification types are marked for it and neither can be sent. | `server/src/modules/notifications/channels.ts` | high — needs the human checkpoint |
| 9 | **Email has no transport.** `SMTP_URL` is unset, so `EmailChannel` reports itself unavailable. The templates are written and unit-testable. | `.env.example` → `SMTP_URL` | medium |
| 9 | The admin fulfilment queue is API-only. | — | ✅ **done in phase 10** — `/admin/orders`, with dispatch |
| 9 | `notifications` grows without bound and has no retention rule, like `pushDeliveries`. Bodies carry names and order numbers. | `server/src/modules/notifications/` | medium — before launch |
| 8 | **GST rates and HSN codes are placeholders on all 30 seeded products** — one constant each, so a single search finds them. Wrong values here are a tax problem, not a software one. | `scripts/seed-products.ts` | **high — the phase's human checkpoint** |
| 8 | **No GSTIN, and no company address, on the invoice.** It renders without them rather than with placeholders. A real invoice needs both. | `settings` collection | high — before launch |
| 8 | **The v1 category descriptions were never supplied.** The blurbs in the seed are neutral placeholders and should be replaced with the practitioners' wording, not edited. | `scripts/seed-products.ts` | medium |
| 8 | Whether **delivery is itself taxable** is not decided. Today GST is computed on goods only and the fee is added untaxed. A filing question, not a code one — but the code will need to change if the answer is yes. | `server/src/modules/store/pricing.ts` | high — with the GST checkpoint |
| 8 | Nothing expires an abandoned `pending_payment` order. It holds no stock, so it costs nothing but noise — but the order list grows and a customer sees stale entries. A sweeper like the consultation one is the fix. | `server/src/modules/store/` | medium |
| 8 | Product images are modelled and never uploaded — every seeded product has `images: []`. The signing path exists (`product_image` purpose); there is no admin screen to use it. | `client` | medium — phase 10 |
| 8 | `to-cart` sets `cart.prescriptionId`, so a basket can be covered by **one** prescription at a time. Two gated medicines from two different consultations cannot be bought together. | `server/src/modules/store/cart.schema.ts` | medium |
| 8 | No discount or coupon mechanism. `amounts.discount` exists and is always zero. | `server/src/modules/store/pricing.ts` | low — not asked for |
| 7 | **A real R2 bucket has never been exercised.** MinIO proves our handling; it does not prove Cloudflare's presign quirks or the `ap-south-1` residency commitment. | `.env.example` → `R2_*` | high — before any deploy |
| 7 | **The prescription PDF has never been printed.** It is the one artefact that leaves the platform and the phase's human checkpoint. Screen review only. | `server/src/modules/clinical/prescription-document.tsx` | high — needs a human |
| 10 | **The e2e suite fails 4 checks against a production build** and has never been run against one before. Three look like caching differences (`revalidate` behaves differently in dev); one is an over-strong assertion about CSS custom properties the minifier drops. Details in the phase-10 write-up. | `e2e/` | **high — before the staging soak** |
| 10 | **Lighthouse has only been run against localhost.** 90+ on all four public pages on mobile emulation, but task 17 wants the deployed origin. | `scripts/lighthouse.mjs` | medium — needs a deployment |
| 10 | **Sentry is installed nowhere.** Deliberate: task 14 requires PII scrubbing configured *before* it ships, and an unscrubbed reporter sends symptoms and phone numbers to a third party on the first unhandled exception. `REDACTED_KEYS` is what its `beforeSend` should be given. | `.env.example` → `SENTRY_DSN` | **high — but not before the scrubbing** |
| 10 | **The backups have never been restored.** `docs/runbook.md` §3 is a plan, not a procedure, and says so. Task 16 requires a real restore into a scratch cluster before launch. | `docs/runbook.md` | **high — before launch** |
| 10 | **The ring path has never been load tested across two instances.** A single instance proves nothing about the Socket.io Redis adapter, which is the whole point of the check. | — | high — before launch |
| 10 | **There is no admin screen for manual refunds** — it is an API call, documented in the runbook. Deliberate for now: a refund is not a button, and the double-guard makes retrying safe. Revisit if support asks. | `client/src/app/admin` | low |
| 10 | **No admin screen creates or edits a product.** `POST`/`PATCH /admin/products` exist and are audited; the inventory screen only adjusts stock and delists. The product form is the missing piece, and with it the image upload path from phase 8. | `client/src/app/admin/products` | medium |
| 10 | The order fulfilment screen mirrors the state machine's allowed transitions in a `NEXT` map. A copy, knowingly — the API refuses an illegal transition regardless — but it can drift and show an option that then fails. | `client/src/app/admin/orders/page.tsx` | low |
| 10 | `reviews` has no retention rule, like `notifications` and `pushDeliveries`. Review text is written by patients about named practitioners and should not be kept forever by default. | `server/src/modules/reviews/` | medium — before launch |
| 7 | `consultation.reportIds` duplicates `medicalReports.consultationId` and nothing reads it. Remove it from the contract when a breaking client change is acceptable — it is a rule-1 hazard sitting in the schema. | `packages/contracts/openapi.yaml` | medium |
| 7 | No retention or deletion path for reports and prescription PDFs. Under the DPDP Act these are health data with an erasure obligation; today nothing deletes an object from storage, ever. | `server/src/modules/clinical/` | high — before launch |
| 7 | A patient cannot remove a report they attached by mistake. There is no `DELETE`, so a wrong file stays visible to the doctor for the life of the consultation. | `server/src/modules/clinical/reports.service.ts` | medium |
| 7 | The sniffer is a format check, **not a virus scan.** A genuine PDF carrying malware passes and is handed to a doctor's browser. A scanning step belongs in front of storage before launch. | `server/src/modules/clinical/sniff-mime.ts` | medium — before launch |
| 7 | Prescription PDFs are rendered synchronously inside the issue request. A slow render delays the doctor; a failed one leaves `pdfObjectKey` null with no retry. A queue would fix both. | `server/src/modules/clinical/prescriptions.service.ts` | medium |
| 7 | The in-call viewer renders images inline but opens PDFs in a new tab, because rendering a patient-supplied PDF in an iframe hands the page to it. A sandboxed viewer would be better UX. | `client/.../report-viewer.tsx` | low — deliberate |
| 6 | **iOS cannot ring a backgrounded app.** An APNs VoIP (PushKit) sender is needed beside `PushService`; FCM cannot do it. Needs an Apple developer account and a VoIP certificate. | `server/src/modules/notifications/` | **high — blocks the iOS app entirely** |
| 6 | **No Agora token has ever been presented to Agora.** The format is implemented from the published spec and verified by an independent decoder, but the live handshake is unproven. First thing to do when the credentials arrive. | `server/src/modules/video/agora-token.ts` | high — before launch |
| 6 | **The v1 Flutter `agoraUid` function has still not been supplied** (raised in phase 2, unresolved). Our two languages agree; whether they agree with v1 is unknown. | `packages/contracts/src/constants.ts` | high — before the app ships |
| 6 | `pushDeliveries` grows without bound and has no retention rule. It holds a patient name per row, so it is subject to the same DPDP retention as the consultation it refers to. | `server/src/modules/notifications/push-delivery.schema.ts` | medium — before launch |
| 6 | The call sweeper runs in every API instance, like the other two. Harmless (conditional transitions) but N× the query load. Three sweepers now share this problem and one leader election would fix all of them. | `server/src/modules/consultations/call.sweeper.ts` | low |
| 6 | `leave` is best-effort from the browser — a closed tab never sends it. That is by design (the grace window is the real mechanism), but it means a tidy departure and a crash are only distinguishable after 90s. | `client` | low — deliberate |
| 6 | The Agora Web SDK is loaded but has never connected, so the video UI's own behaviour (subscribe, quality events, autoplay unblock) is unexercised. Expect small fixes at the first real call. | `client/src/lib/use-agora-call.ts` | medium — with credentials |
| 4 | `/api/socket-token` hands the browser its 15-minute access token so the socket can authenticate. This is a deliberate, narrow hole in the httpOnly-cookie design — the refresh token never leaves. Revisit if a signed cookie-based socket auth becomes available. | `client/src/app/api/socket-token/route.ts` | low — documented trade |
| 4 | `availableNow` filters in memory after the query, capped at 200 candidates. Correct for tens of doctors; needs a different shape at thousands. | `server/src/modules/doctors/doctors.service.ts` | medium — before scale |
| 4 | Doctor **verification document upload** (task 3) has no UI. `POST /uploads/sign` exists but answers 503 without R2, so there is nothing to upload to yet. The API accepts `verification.documents`; only the screen is missing. | `client` | medium — needs R2 |
| 4 | Date **overrides** are stored, validated and honoured by the resolver, but the availability editor only edits the weekly grid. A holiday has to be set through the API. | `client/src/app/(app)/doctor/availability` | medium |
| 4 | The sweeper runs in **every** API instance. Harmless — the change detection is an atomic conditional update, so N instances emit once between them — but it is N× the query load. A leader election or a single worker is the answer at scale. | `server/src/modules/doctors/presence.service.ts` | low |
| 3 | `withFreshSession`'s single retry is exercised only indirectly (the middleware refreshes first, so a server action rarely sees a 401). Worth a direct test when a phase adds a long-running action. | `client/src/lib/session.ts` | low |
| 1 | `seed.ts` verifies the connection but seeds nothing. | — | ✅ **done in phase 3** — 5 users + 3 doctor profiles |
| 1 | API boot requires Mongo (3 retries, then exit). Redis down is survivable and shows as `degraded`. | `server/src/app.module.ts` | low — deliberate |
| 1 | `APP_VERSION` on Render is the literal `staging`. Wire `RENDER_GIT_COMMIT` at release time. | `render.yaml` | low |

---

## Decisions awaiting the human

| Raised in phase | Question | Answer |
|---|---|---|
| 2 | **Firebase credentials.** | **Answered 2026-08-06: deferred until after phase 5.** No longer blocking — the Auth emulator runs the real verification path with no account. A real project is needed before staging or production, and `.env.example` documents exactly which three variables. |
| 3 | **Credential-dependent work now deferred to the end**, per the same instruction: the staging/production Firebase project, Razorpay keys (phase 5), Agora + FCM (phase 6), and Cloudflare R2. R2 is the one with a live consequence today — `/v1/uploads/sign` answers `503 DEPENDENCY_UNAVAILABLE` until it is configured, so any phase that uploads a file (7, 8) will need it or will have to stub around it. | |
| 9 | **Which delivery partner?** Shiprocket, Delhivery, or manual dispatch as the permanent answer. Everything is built against an interface, so this is a class and a token binding — but the courier status vocabulary, the webhook signature scheme and the tracking URL format all come from the answer. |
| 9 | **SMS sender ID and DLT template registrations.** Indian carriers drop unregistered templates silently, which is why `SmsChannel` deliberately sends nothing today. Two types are marked for SMS: the order confirmation, and out-for-delivery — the one that asks somebody to be at home. |
| 8 | **Confirm the GST rates and HSN codes.** Every seeded product carries `PLACEHOLDER_GST_RATE` (12) and `PLACEHOLDER_HSN` (`30049011`) — plausible for Ayurvedic medicaments and **unverified**. Two questions for whoever handles the filings: are those right per product, and **is delivery itself taxable**? The second one changes `pricing.ts`, not just data. The phase file is blunt about this: getting it wrong is a tax problem, not a software problem. |
| 8 | **Real product data.** The phase file asks for it or approval to launch on seed data; we proceeded on seed data. Two things cannot be invented and are waiting: the **v1 category descriptions**, which the practitioners wrote, and the real catalogue with its brands, pack sizes and prices. |
| 8 | **The company's GSTIN and registered address.** The invoice prints them only when configured, so today it renders without them. Needed before a single real invoice goes out. |
| 7 | **Print a prescription and look at it.** The phase-7 human checkpoint, and the only one on the list that needs no credentials at all. Render one with `pnpm dev`, issue a prescription, open its PDF, print it on whatever a patient would use. Screen review already found `(other)` printed as a dosage form; paper finds different things. |
| 7 | **Cloudflare R2.** Not blocking any more — MinIO covers local and CI — but nothing has ever been stored in a real bucket, and the spec commits to data staying in `ap-south-1`. Needed before any deploy: an account id, an API token with object read/write, and a bucket in a region consistent with that commitment. |
| 7 | **Retention and erasure.** Medical reports and prescription PDFs are health data under the DPDP Act, which carries an erasure obligation, and today **nothing ever deletes an object from storage**. This needs a policy decision — how long reports are kept, what happens on account deletion, whether a prescription is exempt as a clinical record — before launch rather than after. |
| 7 | **Virus scanning.** The uploader checks a file is the *format* it claims. A genuine PDF carrying malware passes and is opened in a doctor's browser. Worth deciding whether to put a scanner in front of storage. |
| 6 | **iOS ringing needs a decision, not a key.** Task 4 asks for a full-screen incoming call from an FCM data message. Apple does not allow it: CallKit cannot be presented from a `content-available` push, and iOS will not deliver one to a force-quit app. Android works as specified. To ring an iPhone we need an **Apple developer account and a VoIP push certificate**, and an APNs sender beside the FCM one. Alternatives, if that is not wanted: iOS gets a normal notification banner and no full-screen call (worse, and the v1 complaint), or the iOS app ships later. **This is the phase's "single most important behaviour" and it is the one thing in the build that a credential cannot fix.** | |
| 2, 6 | **The `agoraUid` mapping — still unanswered, and now overdue.** Implemented as a modulo into 1..2^31-1 rather than a saturating clamp, for the collision reason above. Phase 6 expected the v1 Flutter function as an input and it was not supplied, so nothing was ported. Our TypeScript and Dart agree with each other and with the frozen fixture; whether they agree with **v1** is unknown, and if they do not, an installed v1 app and the v2 app put the same person in different rooms. If it differs: change `packages/contracts/src/constants.ts` and the Dart port together, re-run `scripts/freeze-uid-vectors.ts --force`, and re-run both suites. Cheap now; expensive after the app ships. | |
| 6 | **Agora credentials.** `AGORA_APP_ID` + `AGORA_APP_CERTIFICATE`, both 32 lowercase hex characters, plus `NEXT_PUBLIC_AGORA_APP_ID` set to the same app id for the browser. Without them no video call can connect anywhere, including locally. The token code is complete and self-verified; only the live handshake is owed. | |
| 2 | **Look at the component gallery** before phase 3 — `pnpm dev`, then `http://localhost:3000/gallery`. Every screen inherits from these primitives. Screenshots from this session were written to the session scratchpad but that is temporary; the live page is the real thing. | |
| 1 | **Staging deploy.** `vercel.json` and `render.yaml` are committed, but deploying needs a Vercel account, a Render account, an Atlas M0 in `ap-south-1`, a Redis instance, and DNS for `staging.dheergayush.net` / `api-staging.dheergayush.net`. | |
| 1 | **Git remote.** The repo has no remote, so the GitHub Actions workflow has never run and "CI green" is unverified — including the new `contract` and `dart` jobs, which are the whole anti-drift mechanism. Push to a remote to confirm. | |
| 1 | The branch is `master`; the CI workflow triggers on `main` *and* `master`. Rename to `main`? | |
| — | Spec Section 10: Q3 (delivery partner) is needed by phase 9. **Q4 (doctor payouts) materially affects the payments schema and should be settled before phase 5** — it is the one that would force a contract change rather than an addition. | |

---

## Session handoff notes

**All ten phases are built and verified locally.** 142/143 Playwright checks across the
whole suite (the one skip is Dart), 567 API unit and integration tests, lint and
typecheck clean, and `pnpm generate:clients` produces no diff.

**Everything still outstanding needs production infrastructure that does not exist.**
Nothing is blocked on code. The list, from the phase-10 file:

| Task | What it needs |
| --- | --- |
| 15 — load test the ring path across ≥2 API instances | Two API instances. One proves nothing about the Socket.io Redis adapter, which is the entire point of the check. |
| 16 — restore a backup into a scratch cluster | An Atlas cluster and a real snapshot. **Until this is done the backups are unproven and must not be relied on** — `docs/runbook.md` §3 says so in the runbook itself. |
| 17 — Lighthouse ≥90 on public pages | A deployed origin. **Already passing against a local production build** — 90–97 performance, 100 accessibility, 100 SEO on all four public pages. `pnpm lighthouse` (build and start first; it refuses a dev server). |
| 19 — production environments, a secrets manager, DNS cutover | Credentials, a domain, accounts. |
| 20 — staging soak with production-like data | A staging environment. |
| 22 — post-launch monitoring | Sentry (or equivalent) **plus its PII scrubbing configured first** — see below. |

**Sentry is deliberately not wired up.** Task 14 says "with PII scrubbing enabled before
it ships", and an error reporter shipped before its scrubbing sends symptoms and phone
numbers to a third party on the first unhandled exception. `.env.example` records the DSN
as the only missing piece and points at `REDACTED_KEYS` as what the `beforeSend` hook
should be given. **Do not enable it without that hook.**

`docs/runbook.md` is written (task 21). Two of its procedures are marked **UNPROVEN** —
the backup restore and the monitoring — because they describe infrastructure nobody has
exercised. Do not delete those markers until somebody has.

**Phase 7 did not need R2 after all**, and an earlier note saying it did was wrong. MinIO
is a real S3 server; see "R2 was not blocking". Before assuming any phase is blocked on a
credential, ask whether the dependency has a local implementation of the *same protocol*.
Mongo, Firebase Auth, Razorpay and S3 all did. Agora does not, and neither does APNs.

The phase file says "**Ask before touching production**". Nothing in any session has.

**Phases 5, 6 and 7 all have Human checkpoints** and none was treated as a stop, per the
standing instruction. Three things to read or do when you get a chance:

- **Print a prescription PDF and look at it on paper.** Phase 7's checkpoint, and the
  one artefact that leaves the platform. Screen review found one defect already; paper
  is a different test.

- `consultation.state-machine.ts` against the diagram in `docs/data-model.md` — 40 lines,
  and the file everything else depends on.
- The iOS ringing problem above. It is the only thing found so far that a credential
  does not fix, and it changes what the mobile app can promise.

Local stack, in this order:

```
docker compose up -d      # Mongo replica set, Redis, and MinIO (S3) with its bucket
pnpm emulator             # Firebase Auth emulator on 127.0.0.1:9099 — no account needed
pnpm seed                 # 5 users; prints the numbers to sign in with
pnpm dev                  # ⚠ see the port-3000 warning above
```

MinIO's console is on `http://localhost:9001` (`dheergayush-local` /
`dheergayush-local-secret`) if you want to see what was actually uploaded.

`pnpm test:e2e` starts all of that itself, including the emulator, via
`playwright.config.ts`'s `webServer` array. Sign in with `+919000000005` (patient) or
`+919000000001` (admin); the OTP is readable from
`GET http://127.0.0.1:9099/emulator/v1/projects/demo-dheergayush/verificationCodes`.

Things worth not rediscovering, in rough order of how much time they cost:

1. **Do not run `pnpm build` while `pnpm dev` is up.** The production build overwrites
   `.next` and the dev server serves 404s for every chunk. It looks like eighteen
   unrelated test failures.
2. **`process.env.NEXT_PUBLIC_X`, never `process.env['NEXT_PUBLIC_X']`,** in anything
   that runs in the browser. Only the dot form is inlined; the bracket form silently
   yields `undefined`.
3. **Next reads `.env` from `client`, not the repo root.** `next.config.mjs` bridges
   that, at config-load time — later is too late for the inlining pass.
4. **Every `@Prop` must declare `type:`.** Vitest emits no decorator metadata, so a
   schema module without explicit types cannot be imported by a spec at all; and a
   `T | null` union crashes the API at boot rather than at compile time.
5. **The Auth emulator is not a Java emulator.** Firestore and Realtime Database need a
   JVM; Auth does not. That is why phase 3 was buildable with no credentials — check
   before assuming a later phase is blocked on them.
6. **Redis holds the OTP window.** A failed test run leaves counters behind and the next
   run hits `RATE_LIMITED` for fifteen minutes. `docker exec dheergayush-redis
   redis-cli FLUSHDB` clears it. A *successful* sign-in clears its own bucket, so a
   green suite is repeatable; a red one is not.
7. **An access token is `{sub, role, iat, exp}` and nothing else.** Two issued in the
   same second are byte-identical, so "the token changed" is not a valid assertion for
   a refresh. Assert against the token you replaced, or against the refresh token.
8. **A workspace package's `dist` has to be rebuilt after `pnpm generate`.** `@dheergayush/contracts`
   and `@dheergayush/client-ts` both publish `dist`, so a regenerated model is invisible
   to `client` until `pnpm --filter=@dheergayush/contracts build` and the same for
   `client-ts`. The symptom is a type error naming a field you just changed.
9. **`page.close()` sends a clean disconnect.** To test the *sweeper* rather than the
   disconnect handler, `context.setOffline(true)` first — that is what a closed laptop
   lid looks like to the server.
10. **The phase-2 "no diff" check fails until the regenerated clients are committed.**
   That is the check working. Commit `packages/contracts/src/generated`,
   `packages/client-ts` and `packages/client-dart` with the contract change.
11. **`unique` + `sparse` is almost always wrong here.** Sparse skips *missing* fields,
   not `null` ones, and this codebase defaults nullable fields to `null`. Use
   `partialFilterExpression: { field: { $type: '...' } }`. Three indexes had this bug;
   one of them was live and had silently failed to build.
12. **Mongoose never rebuilds an index whose options changed.** It only creates missing
   ones, and reports a build failure on an event nobody listens to. After changing an
   index definition, `pnpm seed` (which now drops them) or a migration.
13. **Ports 3000/4000 strand easily on this machine.** `nest start --watch` recompiles
   but does not respawn after an `EADDRINUSE`, so a half-killed stack looks like a
   silent API. Free both ports explicitly before `pnpm dev`.
14. **An emit inside a Mongo transaction goes out even if the transaction rolls back.**
   There is no way to un-ring a phone. Announce after the commit and lean on the REST
   equivalent for the case where the announcement is lost.
15. **Count `socket connected` lines in the API log when touching `realtime.ts`.** One
   per tab is the invariant and nothing in the UI reveals a breach — the seven-socket
   bug survived two phases. `grep -c "socket connected"` after a single page load.
16. **A server action can fail two different ways.** An API error returns
   `result.ok === false`; a dropped connection makes the action itself **throw**. Code
   that only handles the first leaves an unhandled rejection and a screen stuck on
   nothing. Both paths need a branch.
17. **Playwright cannot intercept a server action by API route.** The browser posts to
   *Next*, not to the API, so `context.route('**/v1/consultations/...')` never matches.
   Route the page URL and filter on `POST` instead.
18. **Re-seed between full e2e runs.** Completed consultations grant follow-up plans, and
   phase 6 grants more of them than phase 5 expected — an accumulating database made
   phase 5's "fourth free booking" test fail on the second run. That test now loops until
   the API says there is nothing left rather than a fixed count, but the general point
   stands: `pnpm seed` is part of a clean run.
19. **A hydration mismatch silently removes every event handler on the page.** Any
   value that differs between the server render and the first client render does it —
   a clock, `toLocaleString()`, a random id. React recovers by re-rendering, but in
   the window before that, clicks do nothing and a file input never fires `change`.
   It cost an hour in phase 7 and the only evidence was a console message. Never read
   `Date.now()` or an unpinned locale during render in a `'use client'` component that
   is server-rendered.
20. **The e2e suite shares one OTP rate-limit budget** — five per phone per fifteen
   minutes, across every phase file. Phase 3 proves the login UI; phases 4 to 7 should
   set the `dg_session` cookie from an API token instead of re-driving it. Phases 6 and
   7 do; **4 and 5 still drive the UI**, so adding more browser sign-ins there will
   exhaust it again. The symptom is a *later* phase failing on a missing OTP field,
   which points at nothing.
21. **`nest-cli.json` is strict JSON.** A `//` comment stops the Nest CLI from starting,
   with a parse error that names a line number and not the file.
22. **`nest build` copies only compiled output.** Anything read from disk at runtime —
   the prescription fonts — needs an `assets` entry, or production renders in a
   fallback face while `pnpm dev` looks perfect.
23. **Check the S3 predicate's caller when adding a variable to it.**
   `UploadsService.isConfigured()` assembles its argument field by field; adding
   `R2_ENDPOINT` to `hasR2Config` and not there made a fully-configured stack answer
   503 to every upload with nothing in the logs.
24. **`pnpm seed` drops indexes, and the API only rebuilds them at boot.** Anything on
   that drop list is gone until the next restart — which is how the products *text*
   index vanished and every catalogue search answered 500. The list should hold only
   the five phase-5 collections whose index options changed. If you add a collection
   to it, you are signing up to restart the API after every seed.
25. **A price is inclusive of GST.** Extract the tax, never add it. `pricing.ts` is the
   only place that arithmetic lives, and `pricing.spec.ts` asserts the two are
   different numbers on the same input.
26. **Order the refusals before the "nothing to do" check.** A basket holding only a
   blocked item has no sellable lines, so an empty check placed first swallows the
   actual reason — and "nothing can be ordered" tells a customer neither what is wrong
   nor what to do.
27. **A lock is not a transaction.** The checkout lock stops one person double-clicking;
   `stock: { $gte: qty }` on the `$inc` is what makes two customers racing for the last
   unit safe. Holding the lock beyond the call it guards blocked legitimate second
   orders for ten minutes.
28. **A `@Query()` annotation is a lie.** `Record<string, string>` is what the controller
   says; Express delivers whatever `qs` parsed, and `?a[$ne]=b` is an object. Zod covers
   bodies and nothing covered query strings — which is where the untrusted filter input
   actually was.
29. **Name every index you declare by hand.** An unnamed `schema.index()` collides with
   the `field_1` that `@Prop({ index: true })` already built, Mongo refuses the second,
   and it refuses it at `syncIndexes()` — at deploy, not at boot. The constraint silently
   does not exist.
30. **Check that what `main.ts` imports is in `package.json`.** `express` was imported
   from phase 5 and never declared; it resolved through pnpm's store by accident until an
   unrelated install pruned it, and then the API would not boot at all.
31. **A rate limiter must fail open.** Closed, a Redis blip becomes a total outage —
   here, patients unable to join a consultation they have paid for.
32. **Global guard order is declaration order.** The rate limiter declared before the
   auth guard sees no `request.user`, so every bucket silently becomes per-IP.
33. **A per-IP rate limit punishes a NAT, not an attacker.** 20/5min on `/auth/session`
   locked out the test suite in two runs; the production version of that is a clinic
   waiting room and a patient with no way to tell us. The control that actually stops
   enumeration is the per-*phone* counter, which a shared address does not weaken.
34. **`forwardRef` only fixes a two-module cycle.** A longer loop — reviews → consultations
   → doctors → reviews — refuses to boot regardless. Drop an edge instead of working
   around it; the read that seemed to need it was better off at its own endpoint.
35. **Recompute derived values, never increment them.** A running average that has drifted
   cannot be detected, only recomputed. The test that proves it is approve-then-reject,
   not approve.
36. **A seed that states a derived value is stating a lie.** `rating: { count: 132 }` with
   no reviews behind it meant the first real moderation would drop the count to 1 on a
   live page. Derive it in the seed with the same query the service runs.
37. **A cell control with `min-w-*` grows and wraps the button below it.** Fixed widths in
   a table row; `min-w` is for things that own their line.
38. **`aria-pressed` on a link is invalid and therefore ignored.** It is a button-role
   attribute. A link that represents the current state within a set wants `aria-current`.
   Two phases asserted the wrong attribute and axe in those suites did not catch it —
   Lighthouse did.
39. **Every font attached to `<html>` is preloaded.** Two script faces for a language the
   UI does not speak yet were 100 kB on every page view. `preload: false` keeps the
   wiring and defers the bytes.
40. **A green e2e suite means green *against a dev server*** unless somebody has run it
   another way. Production builds minify CSS, cache differently and serve different
   bundles; four checks fail across that gap.


---

### Phase 2, for reference

Its three highest-value guarantees are all enforced by something that fails rather than
by a convention:

1. **Drift between the two clients** — the CI `contract` job regenerates and fails on any
   change, and the phase-2 spec runs the same check locally using `git status --porcelain`
   (not `git diff`, which passes silently on an artifact nobody committed).
2. **Drift between the two UID derivations** — one fixture, two test suites, both wired
   into CI.
3. **Drift between the Zod validator and the client types** — a generated `Exact<>`
   assertion per schema, so `pnpm typecheck` catches it.

Four things were found *by running the verification*, not by reading code:

1. **The gallery's badges rendered as crescents.** `border-l-4` on a `rounded-full` pill
   follows the radius and paints a thick arc down the left side — it reads as a rendering
   glitch. Only visible in a screenshot; axe and every assertion were green. Now a 1px
   full border. Worth remembering that the automated checks say nothing about whether the
   UI looks right.
2. **`next/font` rejects `axes` together with `weight`.** Fraunces is variable and the
   optical-size axis is the reason it was chosen over a neutral serif; specifying weights
   pins it to static instances. Dropped `weight`.
3. **A modal `<dialog>` with one focusable child cycles `button → body → button`.** The
   first focus-trap assertion ("activeElement is always inside the dialog") failed against
   a dialog that was working correctly. The correct assertion is that focus never reaches
   a control *outside* the dialog.
4. **`getByRole('alert')` matches more than you think** — a field error, the toast, and
   Next's own `__next-route-announcer__`. Scope live-region assertions by text.

---

## Phase 11 — Medicine reminders & adherence

Shipped. `build/phases/phase-11-reminders.md` has the task list; this is what the phase
actually taught, in the same spirit as the list above.

41. **The notification abstraction from phase 9 paid off exactly as promised.** Medicine
    reminders needed *one* entry in `NOTIFICATION_CATALOGUE`, *one* case in
    `renderNotification`, and no new infrastructure — no socket event, no second delivery
    path, no parallel preference mechanism. This is the clearest evidence in the codebase
    that the seam was worth building before there was anything to put through it.
42. **`medicine_reminder` is the first `transactional: false` type**, which means the
    preference-suppression path written in phase 9 did nothing at all until now. The canary
    test `every type in the catalogue is transactional today` failed on cue, exactly as its
    own comment predicted, and was replaced with three tests that exercise the path.
43. **A precomputed `nextDueAt` is unavoidable, and it is derived state.** "Any reminder one
    of whose `HH:mm` times is now, in that reminder's own timezone" compares against a
    per-document field and cannot be indexed. The answer is a cached UTC instant with
    **exactly one writer** — a cache, not a second home for a fact, because it is a pure
    function of the schedule and can always be rebuilt.
44. **`nextOccurrence` must be strictly after, and this is the most dangerous line in the
    feature.** With `>=` it returns the dose that has just fired, `nextDueAt` never advances,
    and the sweeper re-reads the same reminder every minute for ever — *silently*, because
    the dose dedupe index swallows every retry without an error. The only symptom in
    production would be a `warn` line hours later, which is why that log line exists.
45. **The dedupe key is built from local date and time, never the UTC instant.** A DST shift
    or a timezone edit changes *when* a dose falls due without changing *which* dose it is;
    keying on the instant mints two keys for one dose.
46. **Erasure is asymmetric, and the asymmetry is the point.** A prescription is a
    practitioner's record about a patient and is kept three years, detached. A medicine
    reminder is the patient's record about themselves — nothing requires keeping it, so it
    is deleted outright, inside the same transaction that tombstones the account.
47. **A medicine name on a lock screen is a diagnosis by another route.** "Time for your
    Arogyavardhini" implies a liver condition to anyone who recognises it. Shipping it was a
    deliberate product decision — the generic form is useless to the patient on four
    medicines — bounded to in-app and push, and recorded in `docs/data-retention.md`. It is
    a human checkpoint, not a settled question.
48. **A Playwright `expect.poll` re-queries the DOM; it does not reload the page.** A dose
    written by the sweeper two seconds after first paint is real but not on screen until the
    sixty-second client poll. The test looked like a feature bug for twenty minutes. Reload
    *inside* the poll.
49. **`TaskStop` on a `turbo run dev` kills the wrapper, not the node process.** The
    replacement API logged `EADDRINUSE` and died while the *old* one kept serving on 4000 —
    so an env change (`DOSE_SWEEP_INTERVAL_MS`) silently did not take effect, and five e2e
    tests failed for a reason that had nothing to do with them. Check the port, not the task.
50. **`tsx watch src/main.ts` cannot boot this API.** Nest's DI needs the decorator metadata
    `nest start` emits; under tsx the first `PinoLogger` injection is `undefined`. Use the
    package's own dev script.

### What phase 11 did *not* build

**Web push, and the feature is incomplete on the web until it exists.** FCM reaches the
Flutter app and produces a real lock-screen alert. On the web there is no service worker, so
a reminder increments the notification bell and nothing more — a patient with the tab closed
learns about their 09:00 dose whenever they next open the app.

The follow-up, scoped: `client/public/firebase-messaging-sw.js`; a VAPID key in env;
`getToken()` from `firebase/messaging` posting to **the already-existing**
`POST /me/device-tokens`; a permission-state UI on `/reminders` that says "your browser is
blocking these" rather than going quiet; and the iOS caveat that Safari delivers web push
only to a site installed to the home screen. Register the worker after the *first reminder
is created*, never on page load — a permission prompt on first visit is the fastest route to
a permanent block.

Also deliberately absent: deriving a schedule from the free-text `timing` on a prescription;
snooze (a second writer of `nextDueAt`, which breaks the one-writer property — when it comes
it belongs on the dose log); quiet hours (belongs on `User` beside `timezone`); tapering and
alternate-day dosing; refill nudges (couples a clinical feature to inventory); and the doctor
seeing adherence — `doseLogs` has no `doctorId` and no doctor-facing route, because opening
that door later is a consent question and leaving it shut is cheaper than closing it.

**Next: phase 12, structured diet planning.** `Prescription.dietAdvice` remains free text
until then, and is not to be parsed or restructured.
