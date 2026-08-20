# Phase 5 — Consultation state machine & payments

**Goal:** the heart of the rebuild. One `consultations` collection, one status field, a
state machine that throws on illegal transitions, and payments captured by webhook.

This phase is where v1 failed. Build the state machine and its tests **before** any UI.

## Prerequisites
Phase 4 complete. **Razorpay test key, secret, and webhook secret in hand.** Stop and ask
if you don't have them.

## Tasks

1. `consultations` collection per the data model. There is no `appointments` collection and
   no `active_calls` collection — do not create them.
2. `ConsultationService` state machine. Legal transitions only:
   ```
   created → awaiting_payment → ringing → accepted → in_call → completed
                                        ↘ rejected  ↘ timeout
                                        ↘ cancelled ↘ failed → refunded
   ```
   An illegal transition **throws**. It does not silently no-op or log a warning.
3. `payments` and `refunds` collections. `refunds.consultationId` gets a **unique sparse
   index** — that index is the double-refund guard, not an `if` statement.
4. `POST /v1/consultations/eligibility` — returns `canBookFree`, `planId`,
   `remainingCalls`, `fee`. The booking UI calls this before showing payment.
5. `POST /v1/consultations` — creates in `created` or `awaiting_payment`. Writes the
   immutable `snapshot { doctorName, doctorRegNo, fee }` at creation time.
6. `POST /v1/payments/order` → Razorpay order for the client SDK.
7. `POST /v1/webhooks/razorpay` — HMAC-verified, unauthenticated. **The only code path that
   captures a payment.** Handles `payment.captured`, `payment.failed`, `refund.processed`.
   Idempotent on `razorpayPaymentId`, which is uniquely indexed.
8. `POST /v1/payments/verify` updates UI state only. It must not mark anything paid.
9. On capture, in **one transaction**: mark payment captured, move consultation to
   `ringing`, stamp `ringingAt`, schedule the 45s timeout job.
10. `followUpPlans`: granted on `completed`, 3 free calls, 15-day expiry. `usedFreeCalls`
    increments **inside the same transaction** that creates the follow-up consultation.
11. Idempotent transition endpoints: `accept`, `reject`, `cancel`, `complete`,
    `report-failure`. Repeat calls return the same result, not an error.
12. `GET /v1/consultations/:id` — the polling fallback every client uses on socket loss.
13. `GET /v1/doctors/me/consultations/ringing` — recovery for a doctor who missed the event.
14. Timeout sweeper on `{ status: 'ringing', ringingAt < now-45s }` → `timeout` + refund.
15. Refund service: `video_failure`, `doctor_no_show`, `cancelled` reasons. Free follow-ups
    skip refund logic entirely.
16. Booking UI: doctor → symptoms → report upload (max 5) → eligibility → payment → waiting.
17. `auditLogs` on every transition, refund, and fee change.

## Verification

```bash
pnpm test --filter=api   # this suite should be the largest in the repo
```

Required unit tests — these encode the v1 bug classes:
- every legal transition succeeds; **every illegal one throws**
- duplicate `payment.captured` webhook creates exactly one consultation
- two concurrent refund attempts: one succeeds, one fails at the unique index
- two simultaneous free bookings with one call remaining: one succeeds, one is rejected
- webhook with a bad HMAC is rejected and logged
- a `complete` on an already-completed consultation returns the same result, not an error

Playwright `e2e/phase-05.spec.ts`:
- patient books, pays with a Razorpay test card, assert consultation reaches `ringing`
- **close the browser between payment and callback, replay the webhook, assert the
  consultation still reaches `ringing`** — this is the v1 "I paid but nothing happened" bug
- doctor accepts; assert status `accepted` and the patient screen updates
- doctor rejects a paid consultation; assert a refund record is created exactly once
- let a ring expire; assert `timeout` after 45s and a refund
- complete a consultation; assert a follow-up plan with 3 calls and a 15-day expiry
- book a free follow-up; assert `usedFreeCalls` is 1 and no payment was taken
- exhaust the plan; assert the fourth free booking is blocked with a clear message

## Human checkpoint
**Stop and review the diff.** This is the money path and the core model. Read the state
machine transition table line by line and confirm it matches the diagram above.

## Done when
All state machine tests pass, the webhook-replay scenario works, refunds cannot double-fire,
and the follow-up counter holds under concurrency.
