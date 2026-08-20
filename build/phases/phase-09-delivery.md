# Phase 9 — Delivery tracking & notifications

**Goal:** the patient knows where their medicine is and gets told when things change.
Build the notification channel abstraction properly here — the deferred v2 features
(medicine reminders, health tips) become new message types rather than new infrastructure.

## Prerequisites
Phase 8 complete. **Delivery partner decision: Shiprocket, Delhivery, or manual dispatch.**
Ask before building — the tracking UI depends on the answer.

## Tasks

1. `notifications` and `deviceTokens` collections per the data model.
2. **Channel abstraction first.** A `NotificationChannel` interface with `push` (FCM),
   `sms`, `email`, and `inapp` implementations. Sending is
   `notify(userId, type, data, channels[])` — one call site, pluggable transports.
3. Notification types for phase 1: `consultation_ring`, `consultation_accepted`,
   `appointment_reminder`, `prescription_issued`, `order_confirmed`, `order_shipped`,
   `order_out_for_delivery`, `order_delivered`, `refund_processed`.
4. Per-user preferences: which types go to which channels. Transactional notifications
   (payment, refund, ring) cannot be disabled; marketing ones can.
5. In-app notification centre with unread counts and `notification:new` over Socket.io.
6. Appointment reminders for scheduled consultations: 24h and 1h before, via a scheduled
   job that is **idempotent** — a job re-run must not double-send.
7. Delivery module written **against an interface**, with the chosen partner as one
   implementation and `ManualDeliveryProvider` as another. Swapping partners later must not
   touch the order module.
8. Store `delivery { partner, awb, trackingUrl, estimatedAt, deliveredAt }` on orders.
9. Webhook or polling ingestion of courier status → mapped onto `OrderStatus`. Map
   defensively: couriers invent new status strings, so unknown values log a warning and
   leave the order unchanged rather than throwing or guessing.
10. `order:status` socket event plus push on every transition.
11. Order tracking UI with the status timeline and courier link.
12. Admin order fulfilment queue: mark packed, attach AWB, mark shipped.
13. Email templates on the phase 2 tokens: order confirmation, invoice, prescription
    issued, refund processed. Plain-text fallbacks for every one.
14. SMS for the transactional minimum only — OTP is handled by Firebase; add order
    confirmation and out-for-delivery. SMS is metered, so keep the list short.

## Verification

```bash
pnpm test --filter=api
```

Required unit tests:
- the reminder job run twice sends exactly one notification
- an unknown courier status leaves the order unchanged and logs a warning
- a disabled preference suppresses marketing but **not** transactional messages

Playwright `e2e/phase-09.spec.ts`:
- place an order; assert an in-app notification and a `order_confirmed` record
- admin marks it packed then shipped with an AWB; assert the patient's tracking page
  updates live over the socket
- assert the timeline shows every transition with timestamps in Asia/Kolkata
- simulate a courier `delivered` webhook; assert status and `deliveredAt` are set
- disable order marketing notifications; assert the refund notification still arrives
- assert notification bodies contain no full address or phone number

Manual: assert a real device receives the push for `order_shipped` while backgrounded.

## Human checkpoint
Confirm the SMS sender ID and template registrations — Indian DLT rules require templates
to be pre-registered, and unregistered messages are silently dropped by carriers.

## Done when
Order status propagates to the patient in real time, reminders are idempotent, and the
delivery provider can be swapped without touching the order module.
