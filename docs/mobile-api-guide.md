# Dheergayush — Mobile API Guide (Flutter)

**Audience:** Mobile app developers building patient and doctor apps against the same NestJS backend as the Next.js web app.  
**Last aligned with:** OpenAPI in `packages/contracts/openapi.yaml` (Aug 2026).  
**Admin CMS** (banners, landing, franchises, fulfilment queue) is web-only — skip it for mobile.

---

## 0. How to use this document

| Layer | What you use |
|---|---|
| **Machine contract** | `packages/contracts/openapi.yaml` — **source of truth** |
| **Generated Dart client** | `packages/client-dart` (`dheergayush_client`) — **do not hand-write HTTP** |
| **This guide** | Flows, hard rules, feature parity, and which screens map to which APIs |
| **Human summary** | `docs/api-contract.md` (may lag; YAML wins on conflict) |

```dart
final api = DheergayushClient.forBaseUrl(
  'https://api.dheergayush.net/v1', // or staging / localhost
  accessTokenProvider: () async => session.accessToken,
);
```

Regenerate after every contract change (backend team runs this; you pull the package):

```bash
pnpm generate:clients
```

---

## 1. Environments

| Env | API base (include `/v1`) | Socket |
|---|---|---|
| Local | `http://localhost:4000/v1` | `http://localhost:4000` namespace `/rt` |
| Staging | `https://api-staging.dheergayush.net/v1` | same host, `/rt` |
| Production | `https://api.dheergayush.net/v1` | same host, `/rt` |

- Native Flutter does **not** need CORS. Browser Origin checks do not apply.
- Health check: `GET /v1/health` (no auth).

---

## 2. Hard rules (same as web — do not reinvent)

1. **Clients never write MongoDB.** Only REST (and Socket.io for hints).
2. **Sockets never mutate state.** Accept / reject / complete / pay / book are always REST.
3. **Payments are captured by webhook only.** Razorpay client success + `POST /payments/verify` update UI. They do **not** mark paid.
4. **Money is integer paise.** Never floats, never rupees on the wire.
5. **One consultation status** lives on `GET /consultations/:id` → `status`. Poll this if sockets drop.
6. **Switch on `error.code`**, never on `error.message`.
7. **Agora UID** must use generated `agoraUid(userId)` from `client-dart` (pinned by `uid-vectors.json`). Hand-rolling this silently puts peers in different rooms.
8. **No video recording.**
9. **No PII in client analytics logs** if you mirror server policy (phone, symptoms, diagnosis).

Error envelope:

```json
{
  "error": {
    "code": "INVALID_TRANSITION",
    "message": "human readable — do not branch on this",
    "details": {}
  }
}
```

Common codes: `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `VALIDATION_FAILED`, `CONFLICT`, `RATE_LIMITED`, `INVALID_TRANSITION`, `PLAN_EXHAUSTED`, `OUT_OF_STOCK`, `PRESCRIPTION_REQUIRED`, `REMINDER_LIMIT_REACHED`, `ALREADY_REFUNDED`, `INTERNAL_ERROR`.

---

## 3. Auth & session

### 3.1 Methods

| Method | Endpoint | When |
|---|---|---|
| Email + password login | `POST /auth/login` | Primary web path; use on mobile too |
| Patient register | `POST /auth/register` | `{ email, password, consent: true }` → session |
| Doctor apply | `POST /auth/register-doctor` | **201**, **no session** — waits admin verification |
| Phone OTP start | `POST /auth/otp/start` | `{ phone: "+91…" }` then Firebase OTP |
| Exchange Firebase token | `POST /auth/session` | `{ firebaseIdToken, consent? }` → session |
| Refresh | `POST /auth/refresh` | `{ refreshToken }` — **rotating** |
| Logout | `POST /auth/logout` | `{ refreshToken?, deviceToken? }` |
| Who am I | `GET /auth/me` | Bearer — `{ user, doctorProfile? }` |

### 3.2 Session response

```json
{
  "accessToken": "<jwt>",
  "refreshToken": "<opaque>",
  "expiresIn": 900,
  "user": { "id": "...", "role": "patient|doctor|admin", "...": "..." }
}
```

- Send `Authorization: Bearer <accessToken>` on all protected routes.
- Access ~15 min; refresh ~30 days; refresh is **rotated** (reuse of an old refresh can revoke the family).
- Doctors/admins must be verified and not suspended; otherwise guarded routes return `FORBIDDEN` / `UNAUTHORIZED`.

### 3.3 Push (required for background ringing & reminders)

```
POST /me/device-tokens
{ "token": "<fcm>", "platform": "android" | "ios" | "web" }
```

Register after login and whenever FCM token rotates. Backgrounded Flutter often has **no socket** — FCM is how doctors get rings and patients get dose alerts.

---

## 4. Feature parity: web → mobile

Build these so the app matches what patients and doctors can do on web.

### Patient app

| Web capability | APIs / notes |
|---|---|
| Sign in / register | §3 |
| Complete profile / onboarding | `GET|PATCH /me/profile`, `POST /me/profile/complete-onboarding` |
| Delivery addresses | `GET|POST /me/addresses`, `PATCH|DELETE /me/addresses/:id` |
| Browse doctors | `GET /public/doctors`, `GET /public/doctors/:id` |
| Book consultation | eligibility → create → pay → wait → join (§5) |
| Follow-up free calls | `GET /me/follow-up-plans`; pass `useFollowUpPlan` on create |
| Upload medical reports | sign upload → `POST /me/reports`; attach `reportIds` on book |
| Video call | Agora via `POST /consultations/:id/join` + heartbeats (§6) |
| View prescriptions + PDF | `GET /me/prescriptions`, `GET /prescriptions/:id`, `…/pdf` |
| Pharmacy catalogue | `GET /public/products`, brands, categories, PDP by slug |
| Cart + checkout | cart + quote + order + pay (§7) |
| Orders / invoice / cancel | `GET /me/orders`, `GET /orders/:id`, cancel, invoice |
| Medicine reminders + doses | `/me/medicine-reminders`, `/me/doses`, adherence (§8) |
| Notifications + prefs | `/me/notifications`, read, preferences |
| Reviews | `POST /consultations/:id/review` after complete |
| DPDP export / delete account | `/me/data-export`, `/me/deletion-request` |
| Support / legal copy | `GET /public/settings` (+ static legal URLs on web) |

### Doctor (Vaidya) app

| Web capability | APIs / notes |
|---|---|
| Sign in (verified only) | §3 |
| Profile / pending changes | `GET|PATCH /doctors/me/profile`, profile-changes |
| Availability + breaks | `GET|PUT /doctors/me/availability` |
| Presence (online) | `PUT|GET /doctors/me/presence` + socket `presence:heartbeat` every 15s |
| Dashboard / earnings / payouts | `/doctors/me/dashboard`, `earnings`, `payouts`, `payout-details` |
| Ringing queue recovery | `GET /doctors/me/consultations/ringing` on cold start |
| Accept / reject / complete | REST only (§5) |
| Join video | same join as patient (§6) |
| Clinical notes | `GET|PUT /consultations/:id/notes` |
| Patient context / history | `patient-context`, `diagnosis-history`, `/doctors/me/patients` |
| Digital / scanned Rx | `POST …/prescriptions`, `…/prescriptions/upload` |
| Push Rx meds to patient cart | `POST /prescriptions/:id/to-cart` |
| End stuck calls when going offline | `POST /doctors/me/end-active-calls` |
| Apply to join platform | `POST /uploads/sign-application` + `POST /auth/register-doctor` |

### Out of scope for mobile (web admin / deferred product)

- All `/admin/*` (doctors verify, stock, banners, landing CMS, franchises, payouts ops).
- AI symptom checker, wellness plans, yoga, tips feed, labs, referrals, multilingual UI, in-app chat (spec deferred).

---

## 5. Consultation lifecycle (must match web)

### 5.1 State machine

```
created → awaiting_payment → ringing → accepted → in_call → completed
                           ↘ rejected | timeout | cancelled | failed → refunded
```

Illegal transitions return **`409 INVALID_TRANSITION`** (they do not silently no-op).

### 5.2 Patient book + pay

1. **Eligibility (before payment UI)**  
   `POST /consultations/eligibility` `{ "doctorId" }`  
   → `{ canBookFree, planId?, remainingCalls?, fee }` (fee in **paise**).

2. **Create**  
   `POST /consultations`  
   `{ doctorId, symptoms, reportIds?, useFollowUpPlan? }`  
   - Free follow-up → often `ringing` immediately.  
   - Paid → `awaiting_payment`.

3. **Create Razorpay order**  
   `POST /payments/order` `{ "purpose": "consultation", "refId": "<consultationId>" }`  
   → `PaymentOrderResponse`:

```json
{
  "razorpayOrderId": "...",
  "amount": 49900,
  "currency": "INR",
  "keyId": "rzp_...",
  "sandbox": false
}
```

4. **If `sandbox: true`**  
   Do **not** open live Razorpay Checkout. Call  
   `POST /payments/sandbox/capture` `{ "razorpayOrderId" }` (local/dev only).

5. **If live**  
   Open Razorpay SDK → then optionally  
   `POST /payments/verify` with order/payment/signature.  
   Response may include `awaitingWebhook: true` — show “confirming…” and **poll**  
   `GET /consultations/:id` until `status === "ringing"` (or failed/cancelled).

6. **Waiting room**  
   - Socket: watch consultation; listen for `consultation:accepted|rejected|timeout|cancelled`.  
   - Fallback: poll every `kConsultationPollIntervalMs` (3000).

7. **Join when `accepted` or `in_call`** — §6.

8. After complete: review, prescriptions, follow-up plan grant (server-side on doctor complete).

### 5.3 Doctor ring + call

1. On login / resume: `GET /doctors/me/consultations/ringing`.
2. Keep presence: socket connect + `presence:heartbeat` every `kHeartbeatIntervalMs` (15s).
3. On `consultation:ring` (or FCM): show accept UI with `expiresAt` (~45s timeout).
4. `POST /consultations/:id/accept` or `…/reject` `{ reason? }`.
5. Join video; heartbeat while in call; `POST …/complete` when done (grants follow-up plan in same server transaction).
6. Optional: `POST …/report-failure` `{ reason }` if Agora fails.

Patient cancel: `POST …/cancel` only **before** `in_call`.

---

## 6. Video (Agora)

`POST /consultations/:consultationId/join` (party only; status ∈ `{ accepted, in_call }`)

```json
{
  "channel": "room_cons_<id>",
  "token": "...",
  "uid": 123456789,
  "expiresAt": "…",
  "appId": "…"
}
```

| Constant | Value | Use |
|---|---|---|
| `kConsultationTimeoutMs` | 45000 | Ring timeout UI |
| `kHeartbeatIntervalMs` | 15000 | Doctor presence |
| `CALL_HEARTBEAT_INTERVAL_MS` | 10000 | `POST …/heartbeat` during call |
| `CALL_GRACE_MS` | 90000 | Server stuck-call grace |
| `agoraChannel` / `roomId` | `room_cons_$id` | Must match join `channel` |
| `agoraUid(userId)` | generated | Pass to Agora engine as UID |

Also: `POST …/leave` records leave but **does not** end the consultation. Doctor `complete` does.

**No recording.** Mic-first UX on web; camera optional — match product UX.

---

## 7. Store & pharmacy orders

### Browse (public)

- `GET /public/products` — filters: category, subcategory, brand, q, minPrice, maxPrice, sort  
- `GET /public/products/:slug` — includes `requiresPrescription`  
- `GET /public/brands`, `/public/categories`  
- `GET /public/settings` — support phone/email, delivery threshold  

Prices are **paise**.

### Cart (auth)

- `GET /cart` — live-priced; flags OOS and Rx-gated lines  
- `POST /cart/items` · `PATCH|DELETE /cart/items/:productId`  
- From Rx: `GET /prescriptions/:id/purchasable`, `POST /prescriptions/:id/to-cart`  

### Checkout

1. `POST /checkout/quote` `{ addressId }` → subtotal, deliveryFee, gstTotal, grandTotal (no side effects).  
2. `POST /checkout/order` `{ addressId }` → `{ order, payment: PaymentOrderResponse }`  
   Razorpay order is created **inside checkout** (not via `/payments/order`).  
3. Same pay rules as consultations (sandbox vs live + webhook).  
4. Track: `GET /orders/:id`, socket `order:status`, cancel until packed, invoice PDF URL.

Stock / Rx failures: `OUT_OF_STOCK` / `PRESCRIPTION_REQUIRED` with `details.products`.

---

## 8. Medicine reminders

Patient-owned; max **20 active** → `422 REMINDER_LIMIT_REACHED`.

| Action | Endpoint |
|---|---|
| List / create | `GET|POST /me/medicine-reminders` |
| Get / patch schedule | `GET|PATCH /me/medicine-reminders/:id` |
| Pause / resume / stop | `POST …/pause|resume|stop` (no DELETE — preserves adherence history) |
| Doses | `GET /me/doses?from&to&status&reminderId` |
| Log dose | `POST /me/doses/:id/log` `{ action: "taken" \| "skipped" }` — only server marks `missed` |
| Adherence | `GET /me/adherence` — `adherencePercent` is **null** when nothing due |

Foreign reminder ids → **404**, not 403.

Push / socket: treat `notification:new` (and FCM) like web’s reminder alert listener — sound + modal when a dose is due.

---

## 9. Uploads (reports, Rx scans, doctor docs)

Clinical uploads use **presigned PUT** to object storage (R2 / MinIO), not multipart to the API.

1. `POST /uploads/sign`  
   `{ purpose, fileName, contentType, sizeBytes }`  
2. `PUT uploadUrl` with the **same** `Content-Type`  
3. Persist returned `objectKey` on the domain API (`/me/reports`, prescription upload, profile, etc.)

| Purpose | Typical role | Notes |
|---|---|---|
| `medical_report` | patient | before booking |
| `prescription_scan` | doctor | scanned Rx |
| `doctor_photo` / `doctor_document` | doctor | profile |
| `doctor_application_*` | public | `POST /uploads/sign-application` only |

Admin-only purposes (`product_image`, `banner_image`, `landing_media`) — skip on mobile.

---

## 10. Socket.io (`/rt`)

- Connect to API origin, namespace **`/rt`**.  
- Auth: `handshake.auth.token = accessToken` (preferred) or `Authorization: Bearer …`.  
- On connect, server joins `user:{userId}` and (for doctors) `doctor:{doctorProfileId}`.

### Client → server (hints only)

| Event | Payload | Who |
|---|---|---|
| `presence:heartbeat` | `{}` | doctor, every 15s |
| `consultation:watch` | `{ consultationId }` | party |
| `consultation:unwatch` | `{ consultationId }` | |

### Server → client (always have REST fallback)

| Event | REST recovery |
|---|---|
| `consultation:ring` | `GET /doctors/me/consultations/ringing` |
| `consultation:accepted` / `rejected` / `timeout` / `cancelled` / `completed` / participant_* | `GET /consultations/:id` |
| `presence:update` | `GET /public/doctors/:id` |
| `order:status` | `GET /orders/:id` |
| `notification:new` | `GET /me/notifications` |

**Design rule:** every waiting / ringing / call screen must work correctly with sockets disabled.

---

## 11. Endpoint catalogue (mobile-relevant)

All paths are under `/v1`. `🔒` = Bearer required.

### Auth
| Method | Path |
|---|---|
| POST | `/auth/login`, `/auth/register`, `/auth/register-doctor`, `/auth/otp/start`, `/auth/session`, `/auth/refresh`, `/auth/logout` |
| GET 🔒 | `/auth/me` |

### Public
| Method | Path |
|---|---|
| GET | `/health`, `/public/doctors`, `/public/doctors/:id`, `/public/products`, `/public/products/:slug`, `/public/brands`, `/public/categories`, `/public/settings`, `/public/landing-content`, `/doctors/:id/reviews` |

### Patient `/me`
| Method | Path |
|---|---|
| GET/PATCH 🔒 | `/me/profile` |
| POST 🔒 | `/me/profile/complete-onboarding`, `/me/device-tokens` |
| CRUD 🔒 | `/me/addresses` |
| GET 🔒 | `/me/consultations`, `/me/prescriptions`, `/me/orders`, `/me/reports`, `/me/follow-up-plans`, `/me/notifications`, `/me/notification-preferences`, `/me/medicine-reminders`, `/me/doses`, `/me/adherence`, `/me/data-export`, `/me/deletion-request` |
| POST 🔒 | `/me/reports`, `/me/medicine-reminders`, `/me/notifications/read`, `/me/deletion-request`, reminder pause/resume/stop, dose log |
| PUT 🔒 | `/me/notification-preferences` |
| DELETE 🔒 | `/me/deletion-request` (cancel request) |

### Consultations
| Method | Path | Role |
|---|---|---|
| POST 🔒 | `/consultations/eligibility`, `/consultations` | patient |
| GET 🔒 | `/consultations/:id` | party |
| POST 🔒 | `/consultations/:id/cancel` | patient |
| POST 🔒 | `/consultations/:id/accept\|reject\|complete` | doctor |
| POST 🔒 | `/consultations/:id/join\|heartbeat\|leave\|report-failure` | party |
| POST 🔒 | `/consultations/:id/review` | patient |
| GET 🔒 | `/doctors/me/consultations`, `/doctors/me/consultations/ringing` | doctor |
| POST 🔒 | `/doctors/me/end-active-calls` | doctor |

### Clinical
| Method | Path | Role |
|---|---|---|
| GET/PUT 🔒 | `/consultations/:id/notes` | doctor |
| GET 🔒 | `/consultations/:id/reports`, `/consultations/:id/patient-context`, `/consultations/:id/prescriptions` | party/doctor as documented |
| POST 🔒 | `/consultations/:id/prescriptions`, `…/prescriptions/upload` | doctor |
| GET 🔒 | `/prescriptions/:id`, `/prescriptions/:id/pdf`, `/prescriptions/:id/purchasable` | party |
| POST 🔒 | `/prescriptions/:id/to-cart` | doctor → patient’s cart |
| GET 🔒 | `/patients/:id/diagnosis-history`, `/doctors/me/patients[/:id]` | doctor |

### Doctor practice
| Method | Path |
|---|---|
| GET/PATCH 🔒 | `/doctors/me/profile` |
| GET/POST 🔒 | `/doctors/me/profile-changes` |
| GET/PUT 🔒 | `/doctors/me/availability`, `/doctors/me/presence` |
| GET 🔒 | `/doctors/me/dashboard`, `/doctors/me/earnings`, `/doctors/me/payouts` |
| GET/PUT 🔒 | `/doctors/me/payout-details` |

### Store / payments
| Method | Path |
|---|---|
| GET/POST/PATCH/DELETE 🔒 | `/cart`, `/cart/items…` |
| POST 🔒 | `/checkout/quote`, `/checkout/order` |
| GET 🔒 | `/orders/:id`, `/orders/:id/invoice`, `/me/orders` |
| POST 🔒 | `/orders/:id/cancel` |
| POST 🔒 | `/payments/order`, `/payments/verify`, `/payments/sandbox/capture` |
| POST | `/webhooks/razorpay` — **server/Razorpay only; never call from the app** |

### Uploads
| Method | Path |
|---|---|
| POST 🔒 | `/uploads/sign` |
| POST | `/uploads/sign-application` |

For full request/response schemas, open the YAML or use the generated Dart models — do not duplicate field lists in app code.

---

## 12. Suggested screen → API map

### Patient

1. Splash → refresh token → `GET /auth/me`  
2. Login / Register → session → register FCM  
3. Home → recent `GET /me/consultations`, notifications badge, optional landing content  
4. Find doctors → public list + filters → doctor detail + slots/reviews  
5. Book → eligibility → reports picker → create → payment → waiting (poll+socket) → call  
6. Records → prescriptions, reports, past consults  
7. Store → catalogue → PDP → cart → addresses → quote → pay → order detail  
8. Reminders → list / editor / today’s doses / adherence  
9. Profile → profile, addresses, notification prefs, DPDP, logout  

### Doctor

1. Login → must be verified  
2. Home dashboard + ringing recovery + presence toggle  
3. Incoming call → accept/reject within timeout  
4. In-call workspace → notes, patient context, Rx, complete  
5. Patients list / detail  
6. Availability editor  
7. Earnings / payout details  
8. Profile / pending changes  

---

## 13. Local demo accounts (seed)

After `docker compose up -d` and `pnpm seed`, typical demos (password **`Demo1234!`** — confirm in seed script if changed):

- Patient / doctor / admin emails from `scripts/seed.ts`  
- Local API often runs Razorpay **sandbox** (`sandbox: true` on payment orders)

---

## 14. Integration checklist (parity with web)

- [ ] Use **only** `dheergayush_client` (or regenerate from same OpenAPI)  
- [ ] Token refresh + logout; FCM device tokens  
- [ ] Money displayed from paise (`amount / 100`) only in UI  
- [ ] Consultation screens poll on socket loss  
- [ ] Payment UI never marks consultation/order paid  
- [ ] Sandbox vs live Razorpay branch on `payment.sandbox`  
- [ ] Agora UID from generated `agoraUid` + `uid-vectors` tests in CI  
- [ ] Doctor presence heartbeat while “available”  
- [ ] Ringing list fetched on app resume  
- [ ] Call heartbeat while in Agora channel  
- [ ] Reminders: pause/resume/stop + dose log; FCM for due doses  
- [ ] Uploads: sign → PUT → objectKey on create  
- [ ] Errors: switch on `ApiException.code`  
- [ ] Emergency disclaimer before booking (Telemedicine Guidelines)  
- [ ] Doctor registration number shown before consult / on Rx (regulatory)  

---

## 15. What to ask the backend team for

- Staging base URL + Firebase / Agora / Razorpay **test** keys for mobile  
- Published or path-linked `packages/client-dart` version aligned with deployed API  
- FCM server config already on API (you only send device tokens)  
- Any breaking OpenAPI change → regenerate clients before app release  

Contact: `support@dheergayush.net` (product support); engineering owns the OpenAPI file.

---

## Appendix A — Related docs in this repo

| Doc | Purpose |
|---|---|
| `packages/contracts/openapi.yaml` | Full paths + schemas + socket extensions |
| `docs/api-contract.md` | Short human contract |
| `docs/data-model.md` | Entities and status diagrams |
| `docs/dheergayush-v2-spec.md` | Product principles and stack |
| `packages/client-dart/README.md` | Flutter client usage |
| `CLAUDE.md` | Engineering hard rules |

## Appendix B — Pagination

List endpoints generally accept `?page=1&limit=20` and return:

```json
{ "data": [ … ], "meta": { "page": 1, "limit": 20, "total": 123 } }
```

Timestamps are ISO 8601 UTC; localise to `Asia/Kolkata` in the UI.
