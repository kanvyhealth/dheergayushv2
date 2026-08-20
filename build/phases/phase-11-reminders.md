# Phase 11 — Medicine reminders & adherence

**Goal:** a patient who has been prescribed something is reminded to take it, can tick each
dose off, and can see how much of the course they actually took.

This is the first of the two v2 features pulled forward (the other is structured diet
planning, phase 12). It is also the first real exercise of the notification channel
abstraction phase 9 built for exactly this purpose — see "What it cost", below.

## Prerequisites

Phases 9 and 10 complete. **A product decision, taken before building:** reminders are
**patient-authored**. `prescriptions.medicines[].dosage` and `.timing` are free text a
Vaidya types ("twice daily after food"), and `durationDays` is the only machine-readable
field on a prescription. Deriving a schedule means parsing prose with a clinical
consequence when it is read wrong, so the patient reads their prescription and sets the
times. This is what keeps the prescription contract — and its immutability — untouched.

## Tasks

1. **Contract first.** `packages/contracts/openapi.yaml`: tag `reminders`, parameters
   `ReminderId`/`DoseId`, ten operations, and the `medication` schema block. Enums
   `ReminderStatus`, `DoseStatus`, `DoseLogAction`, `MedicineReminderSource`. Then
   `pnpm generate:clients`. Never hand-edit anything under `src/generated`,
   `packages/client-ts` or `packages/client-dart`.
   - `DoseLogAction` is **narrower than `DoseStatus`** on purpose: a client can never
     assert `missed` or reset a dose to `pending`.
2. `User.timezone` (IANA, default `Asia/Kolkata`) on the schema, the mapper, the profile
   patch and the contract. `isValidTimezone` goes in `doctors/availability.ts` beside the
   rest of the platform's timezone knowledge — asked of `Intl`, not a hardcoded list.
3. New module `server/src/modules/medication/`. **Not** inside `clinical/`: that is a
   practitioner's records about a patient, this is a patient's record about themselves,
   and they differ in author, authorisation and DPDP obligation.
4. `medicineReminders` and `doseLogs` per `docs/data-model.md`, including both unique
   **partial** indexes. Partial on `$type`, never `sparse` — see the note in
   `prescription.schema.ts`; sparse skips a *missing* field, not a null one.
5. Two state machines in `reminder.state-machine.ts`, same shape as the consultation and
   order machines: one table each, and an illegal transition **throws**.
6. `medicine-reminder.schedule.ts` — pure, no clock, no database. `nextOccurrence` is
   **strictly after** the given instant. With `>=` the sweeper re-fires the same dose every
   tick for ever and the dedupe index hides it; this is the single most dangerous bug in
   the feature and it has its own test.
7. `nextDueAt` has **exactly one writer**, `RemindersService.refreshNextDue`. Create, a
   schedule patch, a resume and the sweeper's advance all go through it.
8. `dose.sweeper.ts`, copied structurally from `consultations/reminder.sweeper.ts`:
   `setInterval`, `timer.unref()`, a `catch` inside so a failure cannot kill the interval,
   and `sweep(now = new Date())` so a test can supply its own clock. Order per reminder is
   **write the dose, advance the cursor, then notify** — dying between the first two is
   recoverable; dying before the notify leaves a visible dose with no ping, which is the
   better failure.
9. `DOSE_SWEEP_INTERVAL_MS` in `env.schema.ts`, default 60000. The e2e run sets 2000.
10. `medicine_reminder` in `NOTIFICATION_TYPES` and the catalogue as
    **`transactional: false`** — the platform's first, so a patient can silence their own
    alarm clock. This breaks the canary test in `notifications.int-spec.ts` **by design**;
    replace it with the suppression path doing real work.
11. Adherence computed on read by aggregation, never stored. `adherencePercent` is **null**
    at a zero denominator, and `pending` is excluded from it.
12. DPDP: `MedicationService.eraseFor` called **inside** `DpdpService.erase`'s transaction,
    and two new sections on the data export. Update `RETENTION_NOTICE`.
13. Audit `reminder.created`, `reminder.stopped` and `reminder.completed` (system actor) —
    **counts and flags, never the medicine name**. Do not audit pause, resume, or each dose
    tap: that is 1,460 rows a year per reminder for a fact already in `doseLogs`.
14. Web: `client/src/app/(app)/reminders/`, `/reminders` added to `PROTECTED_PREFIXES`, one
    nav link, one `/home` tile. New shared `client/src/lib/format.ts`, replacing the four
    hand-rolled `Intl.DateTimeFormat` copies.

## Verification

```bash
docker compose up -d
pnpm generate && git status --porcelain    # must be empty — CI fails on a dirty tree
pnpm lint && pnpm typecheck
pnpm test                                   # unit + int-specs, incl. the rewritten canary
DOSE_SWEEP_INTERVAL_MS=2000 pnpm dev
pnpm test:e2e --grep "phase-11"
```

Required unit tests:
- **every legal and illegal transition**, both machines, against an expectation table
  written out by hand in the spec rather than derived from the source
- `MISSABLE_DOSE_STATUSES` is exactly `['pending']` — the sweeper's bulk miss pass uses
  the filter *as* the transition guard, and this is what stops the two drifting
- `nextOccurrence` is strictly after; a DST crossing moves forward; a timezone change does
  not re-fire a dose whose wall-clock time has already passed today
- adherence is null at a zero denominator, excludes `pending`, and counts the streak back
  from yesterday

Required integration tests (real replica set, `syncIndexes()` in `beforeAll`):
- **four inserts of one `dedupeKey` in the same millisecond produce one dose.** The case an
  application-level check cannot cover, and the reason the guard is an index
- a dose cannot exist without a `dedupeKey` — asserted from the other side of the partial
  index, so nobody drops `required` and quietly disarms it
- many standalone reminders per patient are allowed (the sparse-vs-partial trap)
- a paused reminder with a null `nextDueAt` does not match `{$lte: date}` — the pause
  mechanism rests on BSON type bracketing, which is a property of the database

Playwright `e2e/phase-11.spec.ts`:
- a reminder fires exactly one dose, and `nextDueAt` **advances** past it
- several sweeps later there is still one dose
- the notification names the medicine and carries no address
- a dose logs; logging it twice is not an error; `taken → skipped` is 409
  `INVALID_TRANSITION` with `details.allowed`
- pause stops it and resume does not back-fill
- a stopped reminder is terminal; somebody else's is 404, not 403
- **`PATCH`/`PUT /prescriptions/{id}` still 404** — the regression guard on the product
  decision that kept prescriptions immutable
- a patient may silence `medicine_reminder` but not `refund_processed`
- the screen shows a due dose and ticks it off; the adherence card renders

## Human checkpoint

**The medicine name appears in the notification body** — "Time for your Ashwagandha
Churna" — which is a health inference available to anybody who sees a lock screen. This was
chosen over a generic "time for your 09:00 dose" because the generic form is useless to the
patient on four medicines. Confirm it on a real device before launch. It is bounded to the
in-app and push channels and is the only silenceable notification type; `docs/data-retention.md`
records what it means for retention.

## Known gap

**Web push is not built, so reminders are incomplete on the web.** FCM reaches the Flutter
app and a real lock-screen alert arrives there. On the web a reminder produces a
notification row and a socket event, which means a patient with the tab open sees the bell
increment and a patient with it closed sees it next time they open the app. For a "take
this at 09:00" feature that is a real gap, not a rounding error. The follow-up is scoped in
`build/PROGRESS.md`; the server half (`POST /me/device-tokens`) already exists.

## Done when

A patient can set their own times from a prescription, is reminded, can tick each dose off,
and sees an adherence figure that refuses to invent itself — and the sweeper sends exactly
once no matter how many instances run it.
