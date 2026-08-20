# CLAUDE.md

Guidance for Claude Code working in the Dheergayush v2 monorepo.

## What this is

An Ayurvedic telemedicine and pharmacy platform for DHEERGAYUSH INDIA PRIVATE LIMITED.
Patients book video consultations with certified Vaidyas, receive digital prescriptions,
and order medicines for home delivery. One Node API serves both the Next.js web app and a
Flutter mobile app.

This is a rebuild. The v1 system failed because state was denormalised across three
Firestore collections and business logic ran in the browser. Do not reintroduce either.

Read `docs/dheergayush-v2-spec.md`, `docs/data-model.md`, and `docs/api-contract.md`
before starting work. The spec's Section 2 principles override anything convenient.

## Hard rules

1. **One fact, one home.** Consultation status lives in `consultations.status`. Do not
   copy mutable state into a second collection "for convenience."
2. **Clients never write to MongoDB.** Web and Flutter call the REST API only.
3. **Sockets never mutate state.** Every socket event has a REST equivalent. If you find
   yourself adding a client→server socket event that changes data, make it a REST endpoint.
4. **Payments are captured by webhook only.** The Razorpay client callback updates UI. It
   does not mark anything paid.
5. **Money is paise, integer.** No floats anywhere in the money path.
6. **Refund idempotency is a unique index**, not an application-level check.
7. **Do not hand-write API clients.** Edit `packages/contracts/openapi.yaml` and run
   `pnpm generate:clients`. `client-ts` and `client-dart` are build artifacts.
8. **No PII in logs.** Phone, address, symptoms, and diagnosis are redacted at the logger.
9. **No video recording.** Not in scope, and it carries consent obligations we have not
   designed for.

## Commands

```
pnpm dev                 all apps
pnpm dev --filter=api    API only
pnpm generate:clients    OpenAPI → TS + Dart. Run after every contract change
pnpm seed                reset local DB with demo data
pnpm test                unit
pnpm test:e2e            Playwright
pnpm lint && pnpm typecheck
```

Local MongoDB must run as a replica set — transactions are required and will fail on a
standalone instance. `docker compose up` handles this.

## Conventions

- Modules own their schemas. Cross-module reads go through the owning service, never by
  importing another module's Mongoose model.
- State transitions go through the state machine in `ConsultationService` /
  `OrderService`. An illegal transition throws; it does not silently no-op.
- Every DTO is validated with Zod, derived from `packages/contracts`.
- Colours, spacing, and type come from `packages/tokens`. No raw hex in components.
- User-facing strings live in `next-intl` message files even though the UI is
  English-only in v1 — multilingual is a planned v2 feature.
- Errors carry a stable `code`. Clients switch on the code, never the message.

## When writing tests

Prioritise these, in order — they cover the failure modes that sank v1:

1. Consultation state machine: every legal and illegal transition.
2. Payment webhook idempotency: duplicate `payment.captured` events.
3. Refund double-guard: two concurrent refund attempts, one wins.
4. Follow-up plan decrement under concurrency: two simultaneous free bookings with one
   call remaining.
5. Agora UID derivation against the shared `uid-vectors.json` fixture, in both TS and Dart.
6. Stock decrement under concurrent checkout of the last unit.
7. Medicine reminder and dose state machines: every legal and illegal transition.
8. Dose dedupe under concurrency: four sweeps in the same millisecond produce one dose
   and one notification.

## What not to build yet

AI symptom checker, wellness plans, yoga guidance, health tips feed, lab test booking,
referral and rewards, multilingual UI, in-app chat. All v2. If a task seems to need one
of these, ask before building it.

**Medicine reminders shipped in phase 11** and are no longer deferred — see
`build/phases/phase-11-reminders.md`. Structured diet planning is phase 12 and is next;
until it lands, dietary guidance is the free-text `Prescription.dietAdvice` a Vaidya
writes, and that field is not to be parsed or restructured.

## Regulatory context

Indian health platform. DPDP Act 2023 and the Telemedicine Practice Guidelines 2020
apply. Doctor registration numbers must appear on prescriptions and before consultations.
The emergency disclaimer appears in the booking flow. Data stays in `ap-south-1`.
