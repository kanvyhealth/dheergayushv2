# Phase 4 — Doctors, availability & presence

**Goal:** patients can find the right Vaidya, and the platform knows in real time who is
actually available. Presence correctness matters more than it looks — a patient who pays
to ring an offline doctor is a refund and a complaint.

## Prerequisites
Phase 3 complete and reviewed.

## Tasks

1. Collections: `doctorProfiles`, `doctorAvailability`, `doctorPresence` per the data model.
2. Admin-only doctor creation. Doctors do not self-register — AYUSH registration numbers
   need verifying. Store registration number, council, qualifications, specialisations,
   languages, city, state, experience, bio, photo, fee.
3. Verification workflow: `pending → verified | rejected` with document upload and a
   reviewer note.
4. Fee changes write to `pendingFeeChange` and require admin approval. The live
   `consultationFee` never changes without it.
5. Availability: weekly slots plus date overrides, all in Asia/Kolkata.
6. **Presence, computed never stored.** Effective status =
   `manualOverride ?? (withinSchedule && heartbeat < 45s ? 'available' : 'offline')`.
   Write the resolver as one pure function with its own unit tests.
7. Socket.io `/rt` namespace with JWT handshake and the Redis adapter. Rooms:
   `user:{id}`, `doctor:{id}`, `consultation:{id}`.
8. `presence:heartbeat` client→server every 15s; `presence:update` server→subscribers.
9. Sweeper job every 15s marking stale heartbeats offline and broadcasting the change.
10. `PUT /v1/doctors/me/presence` for manual override.
11. `GET /v1/public/doctors` with filters — specialisation, language, city, fee range,
    rating, `availableNow` — sorted and paginated. **Server-rendered in Next.js**, since
    this is the page that must be indexable.
12. `GET /v1/public/doctors/:id` — profile, rating, approved reviews, next available slots.
13. Doctor portal: profile edit, availability editor, status toggle, dashboard shell.
14. Doctor search UI with filter facets and empty states that tell the user what to change.

## Verification

```bash
pnpm test --filter=api   # presence resolver truth table must be exhaustive
```

Playwright `e2e/phase-04.spec.ts`:
- doctor list renders server-side — assert doctor names are present in `view-source`, not
  injected after hydration
- filter by specialisation, then language, then city; assert result counts change correctly
- doctor signs in, sets status Available; assert the patient-facing list updates within 2s
  **without a page reload**
- doctor sets Busy manually; assert it stays Busy even inside working hours
- kill the doctor's socket; assert status flips to offline within 60s
- doctor requests a fee change; assert the public profile still shows the old fee
- admin approves it; assert the public profile now shows the new fee
- open a doctor profile with no reviews; assert a sensible empty state, not a blank panel

## Human checkpoint
None required, but confirm the 45s auto-offline grace feels right to you. Too short and
doctors flicker offline on flaky connections; too long and patients ring ghosts.

## Done when
Presence updates propagate in under 2s, the sweeper reliably catches dropped sockets, the
doctor list is server-rendered, and fee changes cannot bypass approval.
