# Phase 7 — Clinical records & prescriptions

**Goal:** what the patient takes home. The prescription PDF gets shown to a pharmacist and
carries legal weight under the Telemedicine Practice Guidelines — treat it as a designed,
regulated document rather than a data dump.

## Prerequisites
Phase 6 complete and reviewed.

## Tasks

1. Collections: `prescriptions`, `medicalReports`, `consultationNotes`.
2. Report upload via the R2 signed-upload endpoint from phase 3. Max 5 files per
   consultation, PDF and images only, size-capped, MIME sniffed server-side rather than
   trusting the extension.
3. **Access control, enforced in the service layer:** a patient owns their reports; a
   doctor can read only reports attached to a consultation they are a party to. Signed URLs
   are short-TTL. Write explicit tests that a doctor cannot read another doctor's patient's
   reports.
4. In-call report viewer for the doctor.
5. `GET/PUT /v1/consultations/:id/notes` — chief complaint, findings, diagnosis, prakriti.
6. `GET /v1/patients/:id/diagnosis-history` — restricted to doctors who share a consultation
   with that patient.
7. Digital prescription builder: medicines with `productId` (nullable, for items outside the
   catalogue), form, dosage, anupana, timing, duration, instructions, plus advice, diet
   advice, and follow-up interval.
8. Scanned prescription upload for handwritten scripts.
9. **Prescriptions are immutable once issued.** Corrections create a new prescription with
   `supersedesId` pointing at the old one. No update path exists in the code.
10. Immutable `snapshot { doctorName, qualifications, registrationNumber, issuedAt }`
    written at issue time. If a doctor later changes their name, old prescriptions must not.
11. PDF generation with `@react-pdf/renderer`, using the phase 2 tokens. Per spec Section 7
    this is the signature artefact: copper rule lines, the Vaidya's registration number set
    with authority, generous margins. It must be legible printed in black and white.
12. Regulatory content on every prescription: doctor name, qualification, registration
    number, patient name and age, date, and the emergency disclaimer.
13. `POST /v1/prescriptions/:id/to-cart` — pushes catalogue medicines into the patient's
    cart. (The cart itself lands in phase 8; stub the write and wire it up there.)
14. Patient portal: consultations, prescriptions, reports, and follow-up plan status.

## Verification

```bash
pnpm test --filter=api
```

Playwright `e2e/phase-07.spec.ts`:
- patient uploads 3 reports pre-consultation; assert the doctor sees them in-call
- assert a sixth upload is rejected with a clear message
- **assert a second doctor, not party to the consultation, gets 403 on those reports**
- doctor writes notes and issues a digital prescription; assert the PDF generates
- assert the PDF contains the registration number, patient name, date, and disclaimer
- attempt to edit an issued prescription; assert there is no route that permits it
- issue a correction; assert `supersedesId` links them and both remain retrievable
- change the doctor's display name; assert the old prescription still shows the old name
- doctor uploads a scanned prescription; assert the patient can view it
- assert prescriptions and reports appear in the patient portal after the call ends

## Human checkpoint
**Print the generated prescription PDF and look at it on paper.** It is the one artefact
that leaves the platform and gets handed to a pharmacist. Screen review is not enough.

## Done when
Prescriptions are immutable and correctly attributed, cross-doctor report access is denied,
and the PDF is legible and compliant on paper.
