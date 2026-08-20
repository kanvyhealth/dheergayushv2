# Runbook

What to do when something is wrong, written for whoever is on call rather than for
whoever built it. Every procedure here has been exercised against the local stack except
the two marked **UNPROVEN**, which need production infrastructure that does not exist yet.

Support contacts, the delivery threshold and the ring timeout all live in
`/admin/settings` — none of them needs a deploy.

---

## 1. Force-end a stuck call

**Symptom.** A patient says the doctor never appeared, or the doctor says the patient
vanished mid-call and the screen will not let them leave.

**What "stuck" means here.** A consultation in `in_call` where neither side has sent a
heartbeat inside the grace window. Both clients heartbeat every few seconds; silence from
both means nobody is there.

**First, check whether it is already handled.** A sweeper ends and refunds these
automatically. Open `/admin` — the **Calls with no heartbeat** tile should be zero. A
number that stays above zero for more than a minute or two means the sweeper is not
running, which is a bigger problem than the individual call (see §7).

**To end one by hand:**

1. `/admin/consultations?stuck=true`.
2. Find the consultation. Type why in the note box — it is required, and in six months it
   is the only thing that distinguishes this from a genuine network failure.
3. Press **Force end**.

**What that does.** The consultation moves to `failed`, not `completed`, and **the patient
is refunded automatically**. That is deliberate: a force-ended call did not happen as
sold, and `completed` would both falsify a clinical record and silently deny the refund.

**It will refuse** if the consultation is already `completed`. A completed consultation is
a clinical record and nothing rewrites it. If somebody needs money returned on a completed
consultation, that is a manual refund (§2), not a force-end.

**Verify:** the row shows `failed`; `/admin/audit?entityType=consultation` shows
`consultation.force_ended` against your account; a `refund.initiated` entry follows.

---

## 2. Issue a manual refund

**When.** A completed consultation that should not have been charged, an order cancelled
after payment, a duplicate charge.

1. Find the payment id. `/admin/orders` for an order, or the audit log filtered by the
   consultation for a consultation.
2. `POST /v1/admin/refunds` with `{ paymentId, amount, reason }`. Amount is **in paise** —
   ₹499 is `49900`. There is no screen for this yet; it is deliberate that a manual refund
   takes a considered API call rather than a button.

**It is safe to retry.** Refund idempotency is a unique index, not an application check
(CLAUDE.md rule 6), so a second attempt for the same payment and reason returns the
original refund rather than sending money twice. If you are unsure whether the first
attempt landed, run it again — that is the safe direction.

**Partial refunds** are allowed: pass a smaller `amount`. The guard is per payment and
reason, so a second partial refund with the same reason will be refused as a duplicate.
Use a different reason, or refund the remainder in one call.

**Verify:** `/admin/audit?action=refund.initiated`. Razorpay's own dashboard is the
authority on whether the money moved; ours records that we asked.

---

## 3. Restore a backup

> **UNPROVEN.** This has never been run — there is no production cluster yet. Phase 10
> task 16 requires a real restore into a scratch cluster before launch, and until that has
> been done these steps are a plan, not a procedure. **Do not treat the backups as usable
> until somebody has restored one.**

The intended shape:

1. Atlas → Backup → choose the snapshot. Note its timestamp in IST.
2. Restore into a **new, empty cluster**, never over the live one. A restore that
   overwrites production turns a data problem into an outage.
3. Point a scratch API at it: `MONGODB_URI` to the scratch cluster, `NODE_ENV=staging`.
4. Check integrity before trusting it:
   - `db.consultations.countDocuments()` against what the dashboard showed at that time.
   - `db.payments.countDocuments({ status: 'captured' })` against Razorpay's settlement
     report for the same window. These two disagreeing is the signal that matters.
   - Every collection has its indexes: `db.getCollectionNames().forEach(...)` and check
     `refunds` and `deletionRequests` in particular — both carry unique **partial** indexes
     that a naive restore can silently skip, and both are money- or law-adjacent.
5. Only once it verifies, plan the cutover.

**The index check is not optional.** A restored database that is missing the refund
uniqueness index looks completely healthy and will let you refund the same payment twice.

---

## 4. Roll back a deploy

**API (Render).** Dashboard → the service → Events → **Rollback** to the previous deploy.
Roughly a minute. Sockets drop and reconnect; the Redis adapter means in-flight rings are
not lost as long as one instance stays up, so roll back one instance at a time if there is
more than one.

**Web (Vercel).** Deployments → the previous one → **Promote to Production**. Instant.

**Before rolling back, ask whether the database moved.** A rollback reverts code, not data.
If the deploy added a field the old code does not write, rolling back is safe. If it
*changed the meaning* of an existing field, rolling back leaves rows the old code will
misread — in that case fix forward.

**Never roll back past a contract change** without rolling both apps back together. The
web app and the Flutter app are generated from `openapi.yaml`; an API on an older contract
serving a newer client answers 404 to routes the client believes in.

---

## 5. Handle a DPDP erasure request

Read `docs/data-retention.md` first. The short version: **erasure does not mean deletion**,
and the difference has to be explained to the patient if they ask.

1. `/admin/privacy` — the queue, oldest first.
2. Read the request. The consequence is written on that page; read it before acting.
3. **Complete** erases name, phone, email, date of birth, addresses and devices, and makes
   the account unusable. Consultations, prescriptions, orders and invoices are kept —
   required by the Telemedicine Practice Guidelines and tax law — but detached from the
   person. The consent record is kept as evidence we were entitled to hold what we erased.
4. **Reject** needs a reason and the patient sees it.

**It cannot be undone.** There is no un-erase. If in doubt, reject with a reason and ask.

The API refuses a request while a consultation or order is in flight; if a patient reports
being unable to submit one, that is why, and it resolves itself within days.

---

## 6. A payment was taken but nothing happened

The classic report: "money left my account and the doctor never rang."

**Payments are captured by webhook only** (CLAUDE.md rule 4). The client callback updates
the screen and marks nothing paid. So this symptom means the webhook did not arrive, did
not verify, or failed.

1. Razorpay dashboard → the payment → **Webhooks** tab. Did it deliver? What did we answer?
2. If Razorpay shows no delivery, or a non-2xx: the payment is real and our side never saw
   it. Razorpay retries; wait for the next one before intervening.
3. Check our side: `/admin/audit?action=payment.captured` around that time.
4. If the webhook succeeded but the consultation never rang, the ring fan-out failed after
   the payment committed. The consultation is in `ringing` and will time out and refund on
   its own. Confirm at `/admin/consultations?status=ringing`.

**Do not mark anything paid by hand.** There is deliberately no way to, and adding one
would defeat the rule that makes the money path trustworthy.

---

## 7. The sweepers are not running

Two background jobs matter: the **stuck-call sweeper** (ends and refunds calls with no
heartbeat) and the **timeout sweeper** (times out and refunds unanswered rings).

**Symptom.** `/admin` shows a non-zero "Calls with no heartbeat" that does not fall, or
consultations sitting in `ringing` well past the timeout.

**Cause, almost always.** The API process restarted and the schedulers did not re-register,
or every instance is unhealthy. Both sweepers run in-process.

**What to do.** Restart the API. Then force-end anything stranded (§1) — the sweeper does
not backfill, so calls stuck during the outage stay stuck.

**Why this matters more than it looks.** An unanswered consultation that never times out is
a patient charged for nothing, with no refund and no message. It is the failure that sank
v1, and ring→accept is the metric to alert on.

---

## 8. Redis is down

The API keeps serving. This is deliberate and worth knowing so nobody escalates it as a
total outage:

- **Rate limiting fails open.** Requests are not counted; nothing is refused.
- **Socket.io loses its backplane.** With one instance, nothing changes. With more than
  one, a broadcast reaches only the sockets on the instance that sent it — so a ring may
  not reach a doctor connected elsewhere. **Scale to one instance until Redis is back.**
- **The checkout lock stops working.** Stock is still safe: the guard that matters is a
  conditional `$inc` in the order transaction, not the lock.

---

## 9. MongoDB is not a replica set

**Symptom.** Every write that spans collections fails; consultations cannot be created;
checkout 500s.

Transactions are required (spec P6). A standalone instance cannot start one. Locally,
`docker compose up` handles it. In production Atlas is always a replica set, so this is a
local or staging problem.

---

## 10. Post-launch monitoring

> **UNPROVEN.** Nothing is wired up yet — Sentry is deliberately not enabled until its PII
> scrubbing is configured, because an unscrubbed reporter sends symptoms and phone numbers
> to a third party on the first unhandled exception. See `.env.example`.

What to alert on, in order of what actually hurts:

| Signal | Threshold | Why |
| --- | --- | --- |
| **Ring → accept rate** | below 70% over an hour | The metric for the thing that broke in v1. A patient who paid and never got a call is the worst failure this platform has. |
| Payment success rate | below 95% over an hour | Money not arriving, or webhooks not being delivered. |
| Stuck-call count | above 0 for 5 minutes | The sweeper is not running (§7). |
| API error rate | above 1% over 5 minutes | Everything else. |
| Uptime | any miss | — |

Ring→accept is first on purpose. Every other number here can look healthy while it is
failing.
