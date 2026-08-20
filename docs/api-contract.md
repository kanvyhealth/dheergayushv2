# Dheergayush v2 — API Contract

Base: `https://api.dheergayush.net/v1`
Auth: `Authorization: Bearer <jwt>` on everything except the public block.

This document is the human-readable form. The machine-readable source of truth is
`packages/contracts/openapi.yaml`, from which the TypeScript and Dart clients are
generated. **If these two disagree, the YAML wins and this file is wrong — fix it.**

For Flutter / mobile engineers (flows, feature parity with web, Agora, payments,
sockets): see **`docs/mobile-api-guide.md`**.

## Conventions

- Money is always **paise**, integer. Never floats, never rupees in the API.
- Timestamps are ISO 8601 UTC. Clients localise to Asia/Kolkata.
- Lists: `?page=1&limit=20`, response `{ data: [], meta: { page, limit, total } }`.
- Errors: `{ error: { code: 'SNAKE_CASE_CODE', message: string, details?: object } }`.
  Clients switch on `code`, never on `message`.
- Mutations that can be retried accept `Idempotency-Key` and return the original result.

---

## Auth

| Method | Path | Notes |
|---|---|---|
| POST | `/auth/session` | Body `{ firebaseIdToken }`. Verifies with Firebase, upserts user, returns `{ accessToken, refreshToken, user }` |
| POST | `/auth/refresh` | `{ refreshToken }` → new pair |
| POST | `/auth/logout` | Revokes refresh token, clears device token |
| GET | `/auth/me` | Current user + role-specific profile |

Access token 15m, refresh token 30d, rotating. Doctor and admin sessions additionally
require the account's `verification.status === 'verified'`.

---

## Public (no auth)

| Method | Path | Notes |
|---|---|---|
| GET | `/public/doctors` | Filters: `specialisation, language, city, minFee, maxFee, availableNow, sort`. Returns effective presence status |
| GET | `/public/doctors/:id` | Profile + rating + approved reviews + next available slots |
| GET | `/public/products` | Filters: `category, subcategory, brand, q, minPrice, maxPrice, sort` |
| GET | `/public/products/:slug` | PDP. `requiresPrescription` flag surfaced |
| GET | `/public/brands` · `/public/categories` | Facet data for filter UI |
| GET | `/public/settings` | Support phone/email, delivery threshold |

These are the endpoints Next.js calls during SSR. Cache with `revalidate: 300`.

---

## Patient

| Method | Path | Notes |
|---|---|---|
| GET/PATCH | `/me/profile` | |
| GET/POST/PATCH/DELETE | `/me/addresses[/:id]` | |
| GET | `/me/consultations` | `?status=` filter |
| GET | `/me/prescriptions` | |
| GET | `/me/orders` | |
| GET | `/me/reports` | |
| GET | `/me/follow-up-plans` | Active plans, remaining free calls, expiry |
| POST | `/me/device-tokens` | Register FCM token |

---

## Reminders

Patient-authored medicine reminders and the dose log they produce.

| Method | Path | Notes |
|---|---|---|
| GET | `/me/medicine-reminders` | `?status=` filter |
| POST | `/me/medicine-reminders` | **201** for a new one, **200** with the existing reminder when this prescribed medicine already has one. 422 `REMINDER_LIMIT_REACHED` past 20 active |
| GET/PATCH | `/me/medicine-reminders/:id` | The PATCH body is the schedule only — `source`, `snapshot` and `prescriptionId` are not patchable |
| POST | `/me/medicine-reminders/:id/pause` | Nulls `nextDueAt`. 409 `INVALID_TRANSITION` from a terminal status |
| POST | `/me/medicine-reminders/:id/resume` | Recomputes from now; does **not** back-fill doses that fell due while paused |
| POST | `/me/medicine-reminders/:id/stop` | Terminal. There is deliberately no `DELETE` — removing one would rewrite past adherence |
| GET | `/me/doses` | `?from=&to=&status=&reminderId=` |
| POST | `/me/doses/:id/log` | Body takes `DoseLogAction` (`taken \| skipped`), **narrower than `DoseStatus`** — only the server marks a dose `missed`, and nothing returns one to `pending`. Logging the same value twice returns the row unchanged rather than 409 |
| GET | `/me/adherence` | `?from=&to=&reminderId=`. Window defaults to 30 days, capped at 90. `adherencePercent` is **null**, not 0, when nothing has come due |

Reminders belonging to somebody else answer **404, never 403** — an id the caller may not
see must be indistinguishable from one that does not exist.

---

## Consultations

| Method | Path | Who | Notes |
|---|---|---|---|
| POST | `/consultations/eligibility` | patient | `{ doctorId }` → `{ canBookFree, planId, remainingCalls, fee }`. Call **before** showing the payment screen |
| POST | `/consultations` | patient | Creates in `created` or `awaiting_payment`. Body: `doctorId, symptoms, reportIds[], useFollowUpPlan` |
| GET | `/consultations/:id` | party | Full state. **This is the polling fallback for socket loss** |
| POST | `/consultations/:id/ring` | system | Fired after payment capture, not by the client |
| POST | `/consultations/:id/accept` | doctor | Idempotent. `409 ALREADY_TIMED_OUT` / `409 ALREADY_ACCEPTED` |
| POST | `/consultations/:id/reject` | doctor | Body `{ reason? }`. Triggers refund for paid |
| POST | `/consultations/:id/cancel` | patient | Only before `in_call` |
| POST | `/consultations/:id/join` | party | Returns Agora token + channel + uid. Rejects unless status ∈ {accepted, in_call} |
| POST | `/consultations/:id/heartbeat` | party | Keeps the call alive, updates participants |
| POST | `/consultations/:id/leave` | party | Records leave; does not end the consultation |
| POST | `/consultations/:id/complete` | doctor | Ends it. Grants the follow-up plan in the same transaction |
| POST | `/consultations/:id/report-failure` | party | `{ reason }`. Moves to `failed`, queues refund evaluation |
| GET | `/doctors/me/consultations/ringing` | doctor | Recovery on dashboard load — a doctor who missed the socket sees pending rings here |
| POST | `/doctors/me/end-active-calls` | doctor | Force-ends stuck calls when going offline |

### Clinical

| Method | Path | Who |
|---|---|---|
| GET/PUT | `/consultations/:id/notes` | doctor |
| GET | `/consultations/:id/reports` | doctor (party only) |
| GET | `/patients/:id/diagnosis-history` | doctor (must share a consultation) |
| POST | `/consultations/:id/prescriptions` | doctor — digital |
| POST | `/consultations/:id/prescriptions/upload` | doctor — scanned |
| GET | `/prescriptions/:id` | party |
| GET | `/prescriptions/:id/pdf` | party — signed URL |
| POST | `/prescriptions/:id/to-cart` | doctor — pushes catalogue medicines into the patient's cart |

---

## Doctor

| Method | Path | Notes |
|---|---|---|
| GET/PATCH | `/doctors/me/profile` | Fee change creates `pendingFeeChange`, does not apply immediately |
| GET/PUT | `/doctors/me/availability` | Weekly schedule + date overrides |
| PUT | `/doctors/me/presence` | Manual status override |
| GET | `/doctors/me/dashboard` | Today's counts, earnings, ringing queue |
| GET | `/doctors/me/consultations` | History with filters |
| GET | `/doctors/me/earnings` | Per-consultation breakdown |

---

## Store

| Method | Path | Notes |
|---|---|---|
| GET | `/cart` | Live-priced. Flags out-of-stock and prescription-gated items |
| POST | `/cart/items` · PATCH/DELETE `/cart/items/:productId` | |
| POST | `/checkout/quote` | Address → `{ subtotal, deliveryFee, gstTotal, grandTotal }`. No side effects |
| POST | `/checkout/order` | Reserves stock (10m Redis lock), creates order `pending_payment` + Razorpay order |
| GET | `/orders/:id` | Includes timeline and tracking |
| POST | `/orders/:id/cancel` | Allowed until `packed` |
| GET | `/orders/:id/invoice` | Signed PDF URL |

---

## Payments

| Method | Path | Notes |
|---|---|---|
| POST | `/payments/order` | `{ purpose, refId }` → Razorpay order for the client SDK |
| POST | `/payments/verify` | Signature check. **Updates UI state only** |
| POST | `/webhooks/razorpay` | Unauthenticated, HMAC-verified. **The only thing that captures a payment.** Handles `payment.captured`, `payment.failed`, `refund.processed` |

The v1 bug class this closes: a patient whose browser crashed after paying but before the
success callback still gets their consultation, because the webhook drives the state.

---

## Reviews

| Method | Path |
|---|---|
| POST | `/consultations/:id/review` |
| GET | `/doctors/:id/reviews` |

---

## Admin

All under `/admin`, role-guarded, every mutation audited.

```
GET    /admin/dashboard                    KPIs
CRUD   /admin/doctors                      create, verify, suspend
POST   /admin/doctors/:id/fee/approve      · /reject
GET    /admin/consultations                live monitor, stuck-call detection
POST   /admin/consultations/:id/force-end
CRUD   /admin/products                     · POST /admin/products/:id/stock
GET    /admin/orders                       fulfilment queue
PATCH  /admin/orders/:id/status            + tracking details
POST   /admin/refunds                      manual refund
GET    /admin/reviews?status=pending       · PATCH /admin/reviews/:id
GET    /admin/analytics/{revenue|consultations|products|doctors}
GET    /admin/audit-logs
GET    /admin/settings  · PUT /admin/settings
```

---

## Socket.io

Namespace `/rt`. Handshake carries the same JWT. Rooms: `user:{userId}`,
`doctor:{doctorId}`, `consultation:{consultationId}`.

### Client → server

| Event | Payload | Notes |
|---|---|---|
| `presence:heartbeat` | `{}` | Doctor only, every 15s |
| `consultation:watch` | `{ consultationId }` | Joins the room. Server validates the caller is a party |
| `consultation:unwatch` | `{ consultationId }` | |

Note what is **not** here: there is no `consultation:accept` socket event. Accepting is a
REST call. Sockets never mutate state.

### Server → client

| Event | Payload | To |
|---|---|---|
| `consultation:ring` | `{ consultationId, patientName, symptoms, fee, expiresAt }` | doctor |
| `consultation:accepted` | `{ consultationId, roomId }` | patient |
| `consultation:rejected` | `{ consultationId, reason }` | patient |
| `consultation:timeout` | `{ consultationId }` | both |
| `consultation:cancelled` | `{ consultationId, by }` | both |
| `consultation:participant_joined` | `{ consultationId, role }` | both |
| `consultation:participant_left` | `{ consultationId, role }` | both |
| `consultation:completed` | `{ consultationId }` | both |
| `presence:update` | `{ doctorId, status }` | subscribers |
| `order:status` | `{ orderId, status }` | user |
| `notification:new` | `{ notification }` | user |

**Every one of these has a REST equivalent.** A client that reconnects after a dropped
socket calls `GET /consultations/:id` and is fully caught up. Design every screen so it
works correctly if all sockets are silently dropped — sockets make it fast, not correct.

---

## Shared constants

Exported from `packages/contracts` to both TypeScript and Dart. Never re-implemented.

```
roomId(consultationId)      → `room_cons_${consultationId}`
agoraChannel(consultationId) → same as roomId
agoraUid(userId)            → SHA-256(userId) → first 4 bytes → uint32 → clamp to 1..2^31-1
CONSULTATION_TIMEOUT_MS     = 45_000
PRESENCE_GRACE_MS           = 45_000
HEARTBEAT_INTERVAL_MS       = 15_000
FOLLOW_UP_PLAN_DAYS         = 15
```

Port the v1 UID algorithm exactly — the Flutter app's existing implementation is the
reference, and a mismatch means the two participants silently land in different rooms.
Write a shared test vector fixture (`uid-vectors.json`) that both the TS and Dart test
suites read, so a regression in either language fails CI.
