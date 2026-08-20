# Dheergayush v2 — Build Specification

**Owner:** DHEERGAYUSH INDIA PRIVATE LIMITED
**Status:** Greenfield rebuild. No data migration from v1.
**Decision date:** August 2026

---

## 1. Why we are rebuilding

The v1 platform is a set of standalone HTML pages over Firestore. Three structural
problems make incremental fixes unproductive:

1. **Consultation status is written to three collections** (`appointments`, `payments`,
   `active_calls`). Any two can disagree. The `verify-cross-platform-contract.js` test
   exists to detect drift that the data model makes inevitable.
2. **Business logic lives partly in the browser.** Clients writing to Firestore means
   security rules are the only guard on patient health records — inadequate under the
   DPDP Act 2023.
3. **Everything renders client-side.** The store catalogue and doctor list are invisible
   to search engines and slow on Indian mobile networks.

v2 fixes all three by construction: one server-authoritative API, one source of truth per
fact, server-rendered public pages.

---

## 2. Non-negotiable principles

These are the rules Claude Code should enforce in every PR. If a change violates one,
reject it.

| # | Principle |
|---|---|
| P1 | **One fact, one home.** A consultation's status lives in `consultations.status` and nowhere else. Never denormalise mutable state. |
| P2 | **No client writes to the database.** Web and Flutter talk only to the REST API. |
| P3 | **Sockets are transport, never truth.** Every realtime event has a REST equivalent to re-fetch state. A client that missed an event must be able to recover by polling. |
| P4 | **All state transitions are idempotent.** Calling `accept` twice returns the same result. Refunds are guarded by a unique index, not by application checks. |
| P5 | **One schema, two clients.** The OpenAPI spec in `packages/contracts` generates both the TypeScript and Dart clients. Hand-written API calls are not permitted in either app. |
| P6 | **Money moves in transactions.** Payment capture, consultation creation, and follow-up plan grants are one MongoDB transaction or none. |
| P7 | **Every mutation is audited.** Prescriptions, fee changes, refunds, and order status changes write to `auditLogs`. |

---

## 3. Stack

| Layer | Choice | Notes |
|---|---|---|
| Web | Next.js 15 (App Router), TypeScript | SSR public pages; client components for dashboards |
| API | NestJS on Node 22, deployed separately | Flutter shares it; Socket.io needs long-lived connections |
| Database | MongoDB Atlas, Mumbai region (`ap-south-1`) | Health data residency |
| ODM | Mongoose | Transactions require a replica set — Atlas gives this by default |
| Cache / realtime backplane | Redis (Upstash or Render Redis) | Socket.io adapter, presence, OTP rate limits |
| Realtime | Socket.io v4 + Redis adapter | |
| Video | Agora RTC | Keep for v1 — Flutter UID algorithm already proven |
| Payments | Razorpay | Orders API + webhooks (v1 relied on client verification only) |
| Auth | Firebase Auth (phone OTP) → exchanged for own JWT | Firebase never touches the DB |
| Push | FCM (data messages) | Required for backgrounded call ringing |
| Storage | Cloudflare R2, S3-compatible, signed URLs | Reports, prescriptions, product images |
| PDF | `@react-pdf/renderer` server-side | Prescriptions, invoices |
| Mobile | Flutter, consuming generated Dart client | |
| Hosting | Web on Vercel, API on Render/Railway | |

### Why not Firestore

Admin analytics (sales by brand, doctor payouts, consultation funnel, low-stock) need
joins and aggregation. Consultation→payment→refund needs transactions. Both are native
in MongoDB and awkward-to-impossible in Firestore. Firebase keeps the two jobs it is
genuinely best at: phone OTP and push.

---

## 4. Repository layout

Monorepo, Turborepo + pnpm. Flutter stays in its own repo and consumes the published
Dart client package.

```
dheergayush/
├─ client/                 Next.js — public site, patient, doctor, admin
├─ server/                 NestJS — REST + Socket.io + workers
├─ packages/
│  ├─ contracts/           OpenAPI spec + Zod schemas (SOURCE OF TRUTH)
│  ├─ client-ts/           generated — do not edit
│  ├─ client-dart/         generated — do not edit, published to Flutter repo
│  ├─ tokens/              design tokens → CSS vars + Dart ThemeData
│  └─ ui/                  shared React components
├─ scripts/
│  ├─ seed.ts              doctors, products, admin user
│  └─ generate-clients.ts  OpenAPI → TS + Dart
└─ turbo.json
```

**API module structure** (`server/src/modules/`):

```
auth/  users/  doctors/  availability/  consultations/  video/
prescriptions/  reports/  catalog/  cart/  orders/  delivery/
payments/  reviews/  notifications/  admin/  audit/  medication/
```

`medication/` is patient-authored self-care — reminders and the dose log — kept apart
from `clinical/`, which is a practitioner's records about a patient. The split is not
cosmetic: they have different authors, different authorisation rules, and different
retention obligations under the DPDP Act.

Each module: `*.controller.ts`, `*.service.ts`, `*.schema.ts`, `dto/`, `*.spec.ts`.
Cross-module access goes through services, never through another module's schema.

---

## 5. Phase 1 scope

Confirmed in scope: consultations + video + prescriptions, store + orders + delivery
tracking, admin dashboard.

### P0 — Foundation (build first, nothing else works without it)

- Monorepo, CI, environment config, error handling, structured logging
- Firebase phone OTP → JWT exchange; refresh tokens; role guards (patient/doctor/admin)
- User model + profile management; multi-address book
- Design token package; base UI kit; app shell for all three portals
- R2 signed-upload endpoint
- Seed script + staging deploy

### P1a — Consultation core

- Doctor onboarding (admin-created), profile, AYUSH registration number, fee
- Availability schedule + realtime presence with 45s auto-offline grace
- Public doctor search: specialisation, language, city, fee range, rating, availability
- Booking flow → Razorpay order → webhook capture → consultation created
- Ring: Socket.io event **and** high-priority FCM data message, both fired by the server
- Accept / reject / timeout / cancel — all idempotent REST endpoints
- Agora token issue; room access control by consultation status
- Rejoin after disconnect (grace window), in-call heartbeat
- Digital prescription builder + scanned-prescription upload → PDF
- Consultation notes, diagnosis history, patient report viewer
- 15-day follow-up plan: grant on completion, decrement on use, block when exhausted
- Automatic refund on video failure — idempotent, skips free follow-ups

### P1b — Store

- Product catalogue: classical / patent / rasaushadha / organic, brand, subcategory
- SSR listing + PDP with filters, sort, search
- Cart (server-side, survives device switch), stock reservation at checkout
- Razorpay checkout with webhook confirmation
- GST-compliant invoice PDF
- Prescription→cart: doctor prescribes, patient pays, order links to prescription
- Prescription-required products gated on a valid prescription
- Order status timeline + delivery tracking (courier integration behind an interface)

### P1c — Admin

- Doctor CRUD, verification, fee-change approval
- Consultation monitor: live calls, stuck calls, force-end
- Product + inventory management, low-stock alerts
- Order fulfilment queue, status updates, refunds
- Review moderation
- Analytics: revenue, consultation funnel, top products, doctor performance
- Audit log viewer

### Explicitly deferred to v2

AI symptom checker, personalised wellness plans, yoga guidance, daily health tips feed,
lab test booking, referral & rewards, multilingual UI, in-app chat.

**Medicine reminders shipped in phase 11**; structured diet planning is phase 12.

> Build the `notifications` module in P0 with a channel abstraction so medicine reminders
> and health tips drop in later without rework. Same for `packages/tokens` — keep all
> user-facing strings in `next-intl` message files from day one so multilingual is a
> translation job, not a refactor.

That instruction paid off exactly as written. Medicine reminders needed **one entry in
`NOTIFICATION_CATALOGUE`, one case in `renderNotification`, and no new infrastructure** —
no new socket event, no new preference mechanism, no second delivery path. `medicine_reminder`
is also the platform's first `transactional: false` type, so the preference-suppression
path built in P0 does real work for the first time.

The one thing the abstraction could not supply is a **web** push transport: FCM reaches
the Flutter app, and on the web a reminder increments the notification bell and nothing
more. A service worker is the named follow-up; see `build/PROGRESS.md`.

---

## 6. The two hard problems

### 6.1 Reliable call ringing

This is the most likely source of v1's "doctor never got the call" complaints. A
backgrounded Flutter app holds no socket.

**Design:**

1. Patient completes payment → server sets `consultations.status = ringing`, stamps
   `ringingAt`, schedules a 45s timeout job.
2. Server fans out **in parallel**: `consultation:ring` over Socket.io to all of the
   doctor's connected sockets, **and** a high-priority FCM data message to all of the
   doctor's registered device tokens.
3. Flutter shows a full-screen incoming call via CallKit (iOS) / ConnectionService
   (Android) from the data message — not a notification banner.
4. Doctor accepts via `POST /consultations/:id/accept`. The DB transition is the accept.
   The socket event is only a hint that the ring happened.
5. On accept, server emits `consultation:accepted` to the patient **and** cancels the
   timeout job. If the timeout job fires first, the accept returns `409 already_timed_out`.
6. Patient screen also polls `GET /consultations/:id` every 3s as a socket-loss fallback.

### 6.2 Cross-platform contract

v1 solved this with a test script that detects drift after the fact. v2 prevents drift:

- `packages/contracts/openapi.yaml` is hand-authored and reviewed like code.
- CI regenerates `client-ts` and `client-dart` and **fails if the diff is non-empty**
  without a spec change.
- Room ID format `room_cons_{consultationId}` and the Agora UID derivation live in
  `packages/contracts` as shared constants, exported to both languages.
- Status enums are generated, never typed by hand in either client.

---

## 7. Design direction

The brand is fixed by the existing logo and `theme-color: #F26727`. Keep it. What v2
adds is a system rather than ad-hoc hexes per page.

### Palette

Grounded in the materials of the practice — turmeric, copper vessels, tulsi, palm-leaf
manuscript — rather than the default clinic blue.

| Token | Hex | Use |
|---|---|---|
| `--dg-saffron` | `#F26727` | Primary actions, brand |
| `--dg-saffron-deep` | `#C4491A` | Hover, pressed |
| `--dg-tulsi` | `#1F6B45` | Secondary, availability, success |
| `--dg-copper` | `#8C4A26` | Accents, prescription seals |
| `--dg-manuscript` | `#FBF6EC` | Page surface |
| `--dg-ink` | `#1F1A16` | Body text |
| `--dg-clay` | `#E5D9C7` | Borders, dividers |
| `--dg-alert` | `#B3261E` | Destructive, refunds, emergency notice |

Full 50–900 scales generated from these in `packages/tokens`, exported as CSS custom
properties for web and a `ThemeData` extension for Flutter from the same JSON source.

### Type

- **Display:** a warm humanist serif with real character for headings and the doctor
  cards — not a neutral geometric sans. Candidate: *Fraunces* (variable optical size).
- **Body/UI:** *Inter* — correct choice for dense clinical UI and dashboards.
- **Devanagari/Malayalam:** *Noto Serif Devanagari* / *Noto Sans Malayalam*, wired in P0
  even though multilingual ships in v2.

Never set the display face below 20px. UI chrome is always Inter.

### Rules

- Clinical surfaces (video call, prescription builder, admin tables) stay quiet: high
  contrast, minimal colour, no decoration. Save warmth for the public site.
- The prescription PDF is the signature artefact — it goes home with the patient and
  gets shown to a pharmacist. Treat it as a designed document: copper rule lines, the
  Vaidya's registration number set with authority, generous margins.
- Accessibility floor, non-negotiable: WCAG AA contrast, visible keyboard focus,
  44px minimum touch targets, `prefers-reduced-motion` respected.

---

## 8. Compliance and safety

- **DPDP Act 2023:** consent capture at signup, purpose limitation, data-residency in
  `ap-south-1`, deletion request handling, breach notification runbook.
- **Telemedicine Practice Guidelines 2020:** doctor identity and registration number
  visible to the patient before the call; prescriptions carry the Vaidya's name,
  qualification, and registration number; no controlled-substance prescribing.
- **Emergency disclaimer** must appear in the booking flow, not only the footer.
- **Consultation recordings:** not in scope. Do not record video. If ever added, it needs
  explicit consent from both parties and a separate retention policy.
- **PII in logs:** phone numbers, addresses, and symptoms are never logged. Redact at the
  logger, not at call sites.

---

## 9. Environments

| | Web | API | DB |
|---|---|---|---|
| Local | `localhost:3000` | `localhost:4000` | Docker Mongo replica set |
| Staging | `staging.dheergayush.net` | `api-staging.dheergayush.net` | Atlas M0 |
| Production | `dheergayush.net` | `api.dheergayush.net` | Atlas M10+ |

Razorpay test keys and a mock Agora token issuer in local and staging. Seed script
creates three doctors, one admin, 30 products, and one patient with a completed
consultation so every screen has data on first run.

---

## 10. Open questions

1. **Flutter app** — reuse the existing codebase against the new API, or rewrite? If the
   v1 app has the same client-writes-to-Firestore pattern, rewriting is likely cheaper
   than untangling.
2. **Timeline and team size** — determines whether P1a/P1b/P1c run in parallel.
3. **Delivery partner** — Shiprocket, Delhivery, or manual dispatch for now? The `delivery`
   module is written against an interface either way, but the tracking UI depends on it.
4. **Doctor payouts** — does Dheergayush take a commission and settle to doctors, or do
   doctors invoice separately? Affects the payments schema materially.
5. **Contact form** — v1 has none, phone and email only. Keep that, or add one?
6. **Store scope** — own inventory, or marketplace with third-party sellers?
7. **Agora costs** — current monthly spend, to decide whether LiveKit self-hosting is
   worth evaluating before v1 rather than after.
