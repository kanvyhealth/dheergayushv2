# Dheergayush v2 — Data Model (MongoDB)

Mongoose schemas. Every collection has `createdAt` / `updatedAt` (timestamps: true).
IDs are ObjectId unless stated. `_deleted: boolean` soft-delete on user-facing records.

**Rule:** mutable state has exactly one home. Where a second collection needs to know a
status, it stores a reference and reads through it. The only denormalised fields
permitted are immutable snapshots (price at time of order, doctor name on a completed
prescription) — these are explicitly marked.

---

## Identity

### `users`
```
firebaseUid      string, unique, indexed
role             'patient' | 'doctor' | 'admin'
phone            string, unique, indexed        // E.164, +91...
name             string
email            string?, sparse index
gender           'male' | 'female' | 'other' | null
dateOfBirth      Date?
preferredLanguage string, default 'en'
addresses        [{ _id, label, line1, line2, city, state, pincode, isDefault }]
consentedAt      Date                            // DPDP consent
status           'active' | 'suspended'
```

### `deviceTokens`
```
userId      ObjectId → users, indexed
token       string, unique
platform    'ios' | 'android' | 'web'
lastSeenAt  Date
```
Compound index `{ userId: 1, platform: 1 }`. Prune tokens FCM reports as invalid.

---

## Doctors

### `doctorProfiles`
```
userId              ObjectId → users, unique, indexed
registrationNumber  string, unique               // AYUSH council reg no.
registrationCouncil string
qualifications      [string]                     // BAMS, MD (Ayu)...
specialisations     [string], indexed            // panchakarma, kayachikitsa...
languages           [string], indexed
experienceYears     number
bio                 string
photoUrl            string
city, state         string, indexed
consultationFee     number                       // paise
pendingFeeChange    { amount, requestedAt, status, reviewedBy, reviewedAt } | null
verification        { status: 'pending'|'verified'|'rejected', documents[], reviewedBy, note }
rating              { average: number, count: number }   // maintained by review service
isAcceptingPatients boolean
```

### `doctorAvailability`
```
doctorId    ObjectId → doctorProfiles, indexed
timezone    string, default 'Asia/Kolkata'
weekly      [{ dayOfWeek: 0-6, slots: [{ start: 'HH:mm', end: 'HH:mm' }] }]
overrides   [{ date: Date, isUnavailable: boolean, slots: [...] }]
```

### `doctorPresence`
```
doctorId        ObjectId, unique, indexed
status          'available' | 'busy' | 'offline'
manualOverride  'available' | 'busy' | 'offline' | null
lastHeartbeatAt Date, indexed
activeSocketIds [string]
```
Effective status = `manualOverride` ?? (within schedule && heartbeat < 45s ? available : offline).
Computed in the service, never stored. A sweeper job marks stale presence offline every 15s.

---

## Consultations

### `consultations`
The single source of truth for consultation state. There is no `appointments` collection
and no `active_calls` collection.

```
patientId       ObjectId → users, indexed
doctorId        ObjectId → doctorProfiles, indexed
type            'paid' | 'follow_up'
status          ConsultationStatus                     // see enum below
roomId          string, unique                          // room_cons_{_id}
agoraChannel    string                                   // == roomId
paymentId       ObjectId → payments | null
followUpPlanId  ObjectId → followUpPlans | null
symptoms        string
reportIds       [ObjectId → medicalReports]
scheduledAt     Date | null                              // null = on-demand
timestamps      { ringingAt, acceptedAt, joinedAt, endedAt }
participants    { patientJoinedAt, doctorJoinedAt, patientLeftAt, doctorLeftAt }
failureReason   string | null                            // token_error, no_peer, join_failed
cancelledBy     'patient' | 'doctor' | 'system' | null
refundId        ObjectId → refunds | null
snapshot        { doctorName, doctorRegNo, fee }         // IMMUTABLE, written at creation
```

**`ConsultationStatus`** — exported from `packages/contracts`, generated into both clients:
```
created → awaiting_payment → ringing → accepted → in_call → completed
                                     ↘ rejected
                                     ↘ timeout
                                     ↘ cancelled
                                     ↘ failed → refunded
```
Transitions are enforced by a state machine in `ConsultationService`. Illegal transitions
throw, they do not silently no-op.

Indexes: `{ doctorId: 1, status: 1, createdAt: -1 }`, `{ patientId: 1, createdAt: -1 }`,
`{ status: 1, 'timestamps.ringingAt': 1 }` (for the timeout sweeper).

### `consultationNotes`
```
consultationId  ObjectId, unique, indexed
doctorId        ObjectId
chiefComplaint  string
findings        string
diagnosis       [{ name, code? }]
prakriti        string?          // Ayurvedic constitution
notes           string
```

### `followUpPlans`
```
patientId           ObjectId, indexed
doctorId            ObjectId, indexed
sourceConsultationId ObjectId, unique
totalFreeCalls      number, default 3
usedFreeCalls       number, default 0
expiresAt           Date, indexed     // sourceConsultation.endedAt + 15 days
status              'active' | 'exhausted' | 'expired'
```
`usedFreeCalls` is incremented **inside the same transaction** that creates the follow-up
consultation. Never increment optimistically from the client.

---

## Clinical records

### `prescriptions`
```
consultationId  ObjectId, indexed
doctorId        ObjectId
patientId       ObjectId, indexed
kind            'digital' | 'uploaded'
medicines       [{
                   productId: ObjectId | null,   // null = not in our catalogue
                   name, form, dosage, anupana,
                   timing, durationDays, instructions
                }]
advice          string
dietAdvice      string
followUpAfterDays number | null
uploadedFileUrl string | null                    // kind === 'uploaded'
pdfUrl          string
snapshot        { doctorName, qualifications, registrationNumber, issuedAt }  // IMMUTABLE
```
A prescription is immutable once issued. Corrections create a new prescription with
`supersedesId` pointing at the old one.

### `medicalReports`
```
patientId       ObjectId, indexed
consultationId  ObjectId | null
fileUrl         string
fileName        string
mimeType        string
sizeBytes       number
uploadedBy      ObjectId → users
```
Access: patient owns it; a doctor can read only reports attached to a consultation they
are a party to. Enforced in the service, plus signed URLs with short TTL.

---

## Store

### `products`
```
slug            string, unique, indexed
name            string, text-indexed
brand           string, indexed
category        'classical' | 'patent' | 'rasaushadha' | 'organic' | 'wellness'
subcategory     string, indexed
sku             string, unique
form            'churna'|'kashaya'|'taila'|'ghrita'|'vati'|'bhasma'|'lehya'|'other'
description     string
indications     [string], text-indexed
ingredients     [string]
mrp             number    // paise
price           number    // paise
gstRate         number    // 5, 12, 18
hsnCode         string
stock           number
lowStockThreshold number
images          [string]
requiresPrescription boolean
isActive        boolean, indexed
rating          { average, count }
```
Text index on `{ name, brand, indications, ingredients }` for search.

### `carts`
```
userId  ObjectId, unique, indexed
items   [{ productId, quantity, addedAt }]
prescriptionId ObjectId | null     // set when doctor prescribes into cart
```
Server-side so the cart survives web→app switching. Prices are **never** stored here —
always read live from `products` so a stale cart cannot lock in an old price.

### `orders`
```
orderNumber     string, unique, indexed      // DG-2026-000123
userId          ObjectId, indexed
prescriptionId  ObjectId | null
items           [{ productId, name, brand, sku, unitPrice, quantity, gstRate }]  // IMMUTABLE snapshot
address         { name, phone, line1, line2, city, state, pincode }              // IMMUTABLE snapshot
amounts         { subtotal, deliveryFee, discount, gstTotal, grandTotal }
paymentId       ObjectId → payments
status          OrderStatus
timeline        [{ status, at, note, byUserId }]
delivery        { partner, awb, trackingUrl, estimatedAt, deliveredAt }
invoiceUrl      string
```

**`OrderStatus`**: `pending_payment → confirmed → packed → shipped → out_for_delivery →
delivered`, plus `cancelled`, `returned`, `refunded`.

Stock is decremented in the same transaction as `pending_payment → confirmed`. Cancelled
and returned orders restore it.

---

## Money

### `payments`
```
purpose             'consultation' | 'order'
userId              ObjectId, indexed
consultationId      ObjectId | null
orderId             ObjectId | null
amount              number     // paise
currency            'INR'
razorpayOrderId     string, unique, indexed
razorpayPaymentId   string | null, sparse unique
razorpaySignature   string | null
status              'created' | 'captured' | 'failed' | 'refunded' | 'partially_refunded'
method              string | null
webhookEvents       [{ event, receivedAt, payloadHash }]
```
Status only ever moves on a **verified Razorpay webhook**. The client's success callback
updates the UI, never the database. This is the single biggest correctness fix over v1.

### `refunds`
```
paymentId       ObjectId, indexed
consultationId  ObjectId | null, UNIQUE SPARSE   ← double-refund guard
orderId         ObjectId | null, UNIQUE SPARSE
amount          number
reason          'video_failure' | 'doctor_no_show' | 'cancelled' | 'order_returned' | 'manual'
razorpayRefundId string, unique
status          'pending' | 'processed' | 'failed'
initiatedBy     ObjectId | 'system'
```
Idempotency is a unique index, not an `if` statement. A duplicate refund attempt fails at
the database and is caught as "already refunded".

---

## Medication

Patient-authored self-care, kept apart from **Clinical records** on purpose. Those are a
practitioner's records *about* a patient and are retained for three years under the
Telemedicine Practice Guidelines; these are a patient's record about *themselves* and are
deleted outright on an erasure request. Different author, different authorisation, different
obligation.

### `medicineReminders`
```
patientId        ObjectId, indexed
prescriptionId   ObjectId | null           // null for a standalone reminder
medicineIndex    number | null             // index into prescriptions.medicines
source           'prescription' | 'standalone'
snapshot         { medicineName, dosage, anupana, form }   // IMMUTABLE SNAPSHOT
times            string[]                  // HH:mm wall-clock, sorted, 1-6 entries
timezone         string                    // IANA, defaults from users.timezone
daysOfWeek       number[]                  // 0 = Sunday; empty means every day
startsOn         string                    // YYYY-MM-DD in `timezone`
endsOn           string | null
status           'active' | 'paused' | 'completed' | 'cancelled'
nextDueAt        Date | null               // derived cache — see below
nextDueLocalDate string | null
nextDueTime      string | null
```

Indexes: `{status, nextDueAt}` (the sweeper's only query — equality then range, so it
seeks); `{patientId, status, createdAt: -1}` (the patient's list); and
`{patientId, prescriptionId, medicineIndex}` **UNIQUE, PARTIAL** on
`prescriptionId: {$type: 'objectId'}` — one reminder per prescribed medicine, because two
would double every notification. Partial rather than sparse: `prescriptionId` defaults to
null, and a sparse index would allow only *one* standalone reminder per patient in the
whole collection.

**Reminders are patient-authored.** `prescriptions.medicines[].dosage` and `.timing` are
free text a Vaidya types, so no schedule can be derived from them without parsing prose
that has a clinical consequence when it is read wrong. The patient reads their prescription
and sets the times. This is also why adding the feature required no change to
`prescriptions`, which is immutable and has no update path.

The `snapshot` is the one denormalisation permitted by the rule at the top of this file —
an immutable snapshot — and it is the strongest form of it: a prescription can never be
edited, so the copy cannot drift from its source even in principle.

`nextDueAt` is **derived state with exactly one writer** (`RemindersService.refreshNextDue`).
It is a pure function of the schedule fields, so it is a cache rather than a second home
for a fact, and it exists because the honest query — "any reminder one of whose `HH:mm`
times is now, in that reminder's own timezone" — compares against a per-document field and
cannot be indexed. It is null while paused, which is load-bearing: `{$lte: date}` does not
match null under BSON type bracketing, so a paused reminder is excluded by construction as
well as by its status.

### `doseLogs`
```
reminderId    ObjectId, indexed
patientId     ObjectId, indexed         // immutable key, denormalised for reads + erasure
dueAt         Date
localDate     string                    // YYYY-MM-DD in `timezone`
localTime     string                    // HH:mm
timezone      string                    // snapshot of the zone in force when it fired
status        'pending' | 'taken' | 'skipped' | 'missed'
actedAt       Date | null
dedupeKey     string, required          // dose:{reminderId}:{localDate}:{localTime}
medicineName  string                    // snapshot, so history survives a stopped reminder
```

Indexes: `{dedupeKey}` **UNIQUE, PARTIAL** on `$type: 'string'` — the sweeper's entire
idempotency guarantee, and an index rather than an application check because two instances
can both answer "no dose yet" in the same millisecond. Also `{patientId, dueAt: -1}` (the
adherence aggregate and "due today"), `{status, dueAt}` (the miss pass), and
`{reminderId, dueAt: -1}` (per-reminder history and the erasure delete).

The dedupe key is built from the **local** date and time, never the UTC instant: a DST
shift or a timezone edit changes when a dose falls due without changing which dose it is.

Rows are created **eagerly** by the sweeper when a dose falls due, not lazily when the
patient taps. That is what makes `missed` representable — a log that only records taps can
say how many doses were taken but never how many were owed.

Adherence is computed on read and never stored: dose rows stay individually correctable
(`missed → taken`), so a stored total would need invalidating on every write.

## Engagement

### `reviews`
```
doctorId        ObjectId, indexed
patientId       ObjectId
consultationId  ObjectId, unique          // one review per consultation
rating          number 1-5
text            string
status          'pending' | 'approved' | 'rejected'
moderatedBy     ObjectId | null
```
Only creatable when the consultation status is `completed`. `doctorProfiles.rating` is
recomputed by the review service on approval.

### `notifications`
```
userId    ObjectId, indexed
type      string          // consultation_ring, appointment_reminder, order_shipped...
title     string
body      string
data      object          // deep-link payload
channels  [{ channel: 'push'|'sms'|'email'|'inapp', sentAt, status }]
readAt    Date | null
```
Build the channel abstraction in P0. Medicine reminders and health tips in v2 become new
`type` values, not new infrastructure.

### `auditLogs`
```
actorId     ObjectId | 'system'
actorRole   string
action      string        // prescription.issued, fee.approved, refund.initiated...
entityType  string
entityId    ObjectId
before      object | null
after       object | null
ip, userAgent
```
Append-only. No update or delete path exists in the codebase.

### `settings`
Single document. Delivery fee, free-delivery threshold (₹1,000 today), support phone and
email, follow-up plan defaults, consultation timeout seconds. Admin-editable so these stop
being hardcoded across pages the way they are in v1.

---

## Redis keys (not MongoDB)

```
presence:doctor:{doctorId}       heartbeat, TTL 45s
otp:attempts:{phone}             rate limiting, TTL 15m
cart:lock:{userId}               checkout stock reservation, TTL 10m
socket.io adapter keys           managed by @socket.io/redis-adapter
```
