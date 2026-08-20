# Data retention and erasure

DHEERGAYUSH INDIA PRIVATE LIMITED. Applies to the v2 platform.

This document exists because "delete my account" and "delete everything about me" are not
the same request on a health platform, and the difference has to be written down before
somebody has to explain it to a patient.

## The governing rules

| Rule | What it requires of us |
| --- | --- |
| **DPDP Act 2023** | A data principal may ask for their personal data to be erased. We must comply *unless* retention is required for a legal purpose. Consent must be demonstrable. |
| **Telemedicine Practice Guidelines 2020** | A registered medical practitioner must maintain records of the consultation and of any prescription issued. The obligation is the doctor's, and it survives the patient's request. |
| **Drugs and Cosmetics Rules, 1945** | A pharmacy retains the record of a sale made against a prescription. Schedule H and H1 entries are kept for the periods set out there. |
| **Income Tax Act / GST** | Tax invoices are retained for the statutory accounting period — currently six years from the end of the relevant financial year. |

The first grants the right. The other three are the "legal purpose" exception to it. An
erasure that destroyed a prescription record would put the prescribing Vaidya in breach of
their own registration.

## What an erasure actually does

When an erasure request is completed:

**Erased.** Name, phone number, email, date of birth, gender, every saved address, every
registered device token, the profile photo, and the Firebase auth identity. The account
can no longer be signed into and the person can no longer be contacted or identified from
these records.

**Retained, detached.** Consultations, prescriptions, medical reports, orders, invoices
and payment records. They keep their `patientId`, which after erasure points at a user
document with no identifying content in it — the clinical and financial history remains
intact and auditable, and there is no longer a person on the end of it.

**Retained as-is.** Audit log entries. They are append-only by design (spec Section 8),
and an audit trail that can be edited by the subject of the audit is not an audit trail.
They record actor ids and actions, not patient contact details.

**Consent.** The consent record — when it was given, and under which version of the
privacy notice — is retained. It is the evidence that we were entitled to hold the data we
are now erasing, and destroying it would leave us unable to demonstrate compliance with
the very Act that prompted the erasure.

## Retention periods

| Data | Kept for | Why |
| --- | --- | --- |
| Consultation records and clinical notes | 3 years from the consultation | Telemedicine Practice Guidelines 2020 |
| Prescriptions | 3 years from issue | As above; also the basis for any dispensing against them |
| Medical reports uploaded by the patient | Erased on request | Ours to hold only by consent — no statutory basis to keep them |
| Orders, invoices, payment and refund records | 6 years from the end of the financial year | Income Tax Act, GST |
| Pharmacy sale records against a prescription | Per the Drugs and Cosmetics Rules | Schedule H / H1 |
| Audit log | 6 years | Matches the longest financial retention above |
| Notification records | 90 days | Operational only; no obligation to keep them |
| Medicine reminders and dose history | Erased on request | The patient's own record about themselves; no statutory basis to keep it |
| Consent records | Life of the account plus 6 years | Demonstrating lawful basis under DPDP |

### Medicine reminders, and why they are deleted rather than detached

The asymmetry with a prescription is deliberate and worth stating plainly. A prescription
is a **practitioner's** record about a patient, and the Telemedicine Practice Guidelines
put the obligation to keep it on the doctor — it survives the patient's request, detached
from their identity. A medicine reminder is the **patient's** record about themselves.
Nobody is obliged to keep it, so an erasure deletes it outright, along with every dose
logged against it. Both collections are removed inside the same transaction that tombstones
the account, because a partial erasure that left a year of dose history behind is exactly
what the transaction exists to prevent.

### A medicine name reaches the notification record

A reminder's body reads "Time for your Ashwagandha Churna", so a medicine name is stored
in `notifications.body` and `notifications.data` and is retained for the ninety days above,
where support staff can read it. A medicine name is not a diagnosis, but it can imply one.

This was a deliberate product decision, taken because the generic alternative — "time for
your 09:00 dose" — is not usable by the patient on four medicines who is the person the
feature exists for. The exposure is bounded by the delivery channels rather than by the
text: `medicine_reminder` is configured for in-app and push only, so the name never reaches
an SMS gateway or an email relay. It is also the platform's only notification type a
patient can silence outright.

## Refusals

An erasure request is refused, with a reason the patient sees, when:

- a consultation is currently live, or one is booked and not yet held;
- an order is placed and not yet delivered or cancelled;
- a refund is in flight.

These are practical, not legal. Erasing a patient mid-consultation strands the doctor;
erasing one mid-delivery means a parcel nobody can be told about. In each case the patient
is asked to make the request again once the thing in flight has finished.

## How a request moves

1. The patient submits it from their account. It is recorded, not executed —
   `POST /me/deletion-request`.
2. They may withdraw it at any time before it is actioned.
3. An administrator reviews the queue and either completes or rejects it, with a reason —
   `POST /admin/deletion-requests/{id}/action`.
4. Completion runs in a single transaction. Either the whole erasure lands or none of it
   does; a half-erased account is worse than either outcome.
5. The action is written to the audit log with before and after state, like every other
   administrative action.

## The export

`GET /me/data-export` returns everything held about the caller, assembled live. Files —
prescription PDFs, uploaded reports — are listed with a short-lived download URL each
rather than inlined.

The export is built from the same shapes the app itself renders. This is deliberate: an
export assembled by reading collections directly would drift out of date the first time a
field was added, and would publish internal fields that were never meant to leave the
server.
