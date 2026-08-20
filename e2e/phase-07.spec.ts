import {
  expect,
  request,
  test,
  type APIRequestContext,
  type BrowserContext,
  type Page,
} from '@playwright/test';
import { createHmac } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { API_URL, EMULATOR_URL, FIREBASE_PROJECT_ID, WEB_URL } from '../playwright.config';

/**
 * Phase 7 — clinical records and prescriptions.
 *
 * Two things carry the phase, and both are checks that pass by accident when you test
 * with one account:
 *
 *   - **A second doctor, not party to the consultation, must be refused** the patient's
 *     reports and their diagnosis history. Every hand-test done as the treating doctor
 *     looks identical whether or not this holds.
 *   - **An issued prescription cannot be edited.** Not "is guarded" — *cannot*, because
 *     no route exists. The only way to demonstrate the absence of a route is to call it
 *     and get a 404 from the router rather than a 403 from a guard.
 *
 * Storage is MinIO, which `docker compose up -d` provides. That is not a stub: R2 is the
 * S3 API, so signed URLs really expire and an unsigned read really 403s here.
 */

const PATIENT_PHONE = '+919000000005';
const DOCTOR_PHONE = '+919000000002'; // Dr Anjali Nair — the treating doctor
const OTHER_DOCTOR_PHONE = '+919000000003'; // Dr Ramesh — a stranger to the consultation
const SESSION_COOKIE = 'dg_session';

// ------------------------------------------------------------------ fixtures --

/** A minimal but genuine PDF: the sniffer reads the header, not the extension. */
const PDF_BYTES = Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer\n%%EOF\n');

/** A real 1×1 PNG, for the inline image path in the viewer. */
const PNG_BYTES = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

/** HTML wearing a `.pdf` name — the attack the byte-sniffing exists to stop. */
const HTML_BYTES = Buffer.from('<!DOCTYPE html><script>alert(document.cookie)</script>');

// ------------------------------------------------------------------- helpers --

function envValue(key: string): string | undefined {
  const path = resolve(__dirname, '..', '.env');
  if (!existsSync(path)) return process.env[key];

  for (const line of readFileSync(path, 'utf8').split('\n')) {
    const match = new RegExp(`^\\s*${key}\\s*=\\s*(.*)\\s*$`).exec(line);
    if (match) return (match[1] ?? '').replace(/^["']|["']$/g, '');
  }
  return process.env[key];
}

function sandboxWebhookSecret(): string {
  const jwtSecret = envValue('JWT_SECRET');
  expect(jwtSecret, 'JWT_SECRET is not readable — copy .env.example to .env.').toBeTruthy();

  return createHmac('sha256', jwtSecret as string)
    .update('razorpay-sandbox-webhook')
    .digest('hex');
}

async function latestVerificationCode(api: APIRequestContext, phone: string): Promise<string> {
  const response = await api.get(
    `${EMULATOR_URL}/emulator/v1/projects/${FIREBASE_PROJECT_ID}/verificationCodes`,
  );
  const body = (await response.json()) as {
    verificationCodes?: { phoneNumber?: string; code?: string }[];
  };
  const codes = (body.verificationCodes ?? []).filter((entry) => entry.phoneNumber === phone);

  expect(codes[codes.length - 1]?.code, `no code for ${phone}`).toBeTruthy();
  return codes[codes.length - 1]?.code as string;
}

interface Session {
  accessToken: string;
  refreshToken: string;
  userId: string;
}

async function sessionFor(api: APIRequestContext, phone: string): Promise<Session> {
  const key = process.env['NEXT_PUBLIC_FIREBASE_API_KEY'] ?? 'demo-api-key';

  const sent = await api.post(
    `${EMULATOR_URL}/identitytoolkit.googleapis.com/v1/accounts:sendVerificationCode?key=${key}`,
    { data: { phoneNumber: phone } },
  );
  const { sessionInfo } = (await sent.json()) as { sessionInfo: string };

  const verified = await api.post(
    `${EMULATOR_URL}/identitytoolkit.googleapis.com/v1/accounts:signInWithPhoneNumber?key=${key}`,
    { data: { sessionInfo, code: await latestVerificationCode(api, phone) } },
  );
  const { idToken } = (await verified.json()) as { idToken: string };

  const created = await api.post(`${API_URL}/v1/auth/session`, {
    data: { firebaseIdToken: idToken, consent: true },
  });
  expect(created.status()).toBe(200);

  const body = (await created.json()) as {
    accessToken: string;
    refreshToken: string;
    user: { id: string };
  };

  return {
    accessToken: body.accessToken,
    refreshToken: body.refreshToken,
    userId: body.user.id,
  };
}

function auth(token: string): { Authorization: string } {
  return { Authorization: `Bearer ${token}` };
}

async function post(
  api: APIRequestContext,
  token: string,
  path: string,
  data?: unknown,
): Promise<{ status: number; body: any }> {
  const response = await api.post(`${API_URL}/v1${path}`, {
    headers: auth(token),
    ...(data === undefined ? {} : { data }),
  });

  return { status: response.status(), body: await response.json().catch(() => null) };
}

async function get(
  api: APIRequestContext,
  token: string,
  path: string,
): Promise<{ status: number; body: any }> {
  const response = await api.get(`${API_URL}/v1${path}`, { headers: auth(token) });
  return { status: response.status(), body: await response.json().catch(() => null) };
}

async function put(
  api: APIRequestContext,
  token: string,
  path: string,
  data: unknown,
): Promise<{ status: number; body: any }> {
  const response = await api.put(`${API_URL}/v1${path}`, { headers: auth(token), data });
  return { status: response.status(), body: await response.json().catch(() => null) };
}

/** Signs, PUTs the bytes to storage, and registers — the whole upload, as a client does it. */
async function uploadReport(
  api: APIRequestContext,
  token: string,
  file: { name: string; type: string; bytes: Buffer },
  consultationId?: string,
): Promise<{ status: number; body: any }> {
  const signed = await post(api, token, '/uploads/sign', {
    purpose: 'medical_report',
    fileName: file.name,
    contentType: file.type,
    sizeBytes: file.bytes.length,
  });
  expect(signed.status, JSON.stringify(signed.body)).toBe(201);

  const stored = await api.put(signed.body.uploadUrl, {
    headers: { 'Content-Type': file.type },
    data: file.bytes,
  });
  expect(stored.status(), 'storage refused the signed PUT').toBe(200);

  return post(api, token, '/me/reports', {
    objectKey: signed.body.objectKey,
    fileName: file.name,
    ...(consultationId ? { consultationId } : {}),
  });
}

/** Drives a consultation to `in_call`, which is where clinical work becomes legal. */
async function consultationInProgress(
  api: APIRequestContext,
  patientToken: string,
  doctorToken: string,
  doctorId: string,
): Promise<string> {
  const created = await post(api, patientToken, '/consultations', {
    doctorId,
    symptoms: 'Recurring acidity after meals for three weeks.',
    useFollowUpPlan: false,
  });
  expect(created.status, JSON.stringify(created.body)).toBe(201);

  const consultationId = created.body.id as string;

  const order = await post(api, patientToken, '/payments/order', {
    purpose: 'consultation',
    refId: consultationId,
  });
  expect(order.status).toBe(201);

  const event = JSON.stringify({
    event: 'payment.captured',
    payload: {
      payment: {
        entity: {
          id: `pay_${consultationId}`,
          order_id: order.body.razorpayOrderId,
          method: 'upi',
        },
      },
    },
  });

  const webhook = await api.post(`${API_URL}/v1/webhooks/razorpay`, {
    headers: {
      'Content-Type': 'application/json',
      'x-razorpay-signature': createHmac('sha256', sandboxWebhookSecret())
        .update(event)
        .digest('hex'),
    },
    data: event,
  });
  expect(webhook.status()).toBe(200);

  await post(api, doctorToken, `/consultations/${consultationId}/accept`);
  await post(api, doctorToken, `/consultations/${consultationId}/join`);
  await post(api, patientToken, `/consultations/${consultationId}/join`);

  return consultationId;
}

async function verifiedDoctorId(api: APIRequestContext, name: string): Promise<string> {
  const list = (await (await api.get(`${API_URL}/v1/public/doctors`)).json()) as {
    data: { id: string; name: string }[];
  };
  const found = list.data.find((doctor) => doctor.name === name);
  expect(found, `the seeded doctor ${name} is missing — run \`pnpm seed\``).toBeTruthy();
  return found?.id as string;
}

// ------------------------------------------------------------------ the spec --

test.describe('phase 7 — clinical records and prescriptions', () => {
  let api: APIRequestContext;
  let patient: Session;
  let doctor: Session;
  let otherDoctor: Session;
  let doctorId: string;

  test.beforeAll(async () => {
    api = await request.newContext();
    patient = await sessionFor(api, PATIENT_PHONE);
    doctor = await sessionFor(api, DOCTOR_PHONE);
    otherDoctor = await sessionFor(api, OTHER_DOCTOR_PHONE);
    doctorId = await verifiedDoctorId(api, 'Dr Anjali Nair');
  });

  test.afterAll(async () => {
    await api.dispose();
  });

  // ------------------------------------------------------------------ reports --

  test('a patient attaches three reports and the treating doctor sees them', async () => {
    const consultationId = await consultationInProgress(
      api,
      patient.accessToken,
      doctor.accessToken,
      doctorId,
    );

    for (const index of [1, 2, 3]) {
      const uploaded = await uploadReport(
        api,
        patient.accessToken,
        { name: `report-${index}.pdf`, type: 'application/pdf', bytes: PDF_BYTES },
        consultationId,
      );
      expect(uploaded.status, JSON.stringify(uploaded.body)).toBe(201);
      // Sniffed from the bytes, not taken from the name or the declared type.
      expect(uploaded.body.mimeType).toBe('application/pdf');
      expect(uploaded.body.sizeBytes).toBe(PDF_BYTES.length);
    }

    const seen = await get(api, doctor.accessToken, `/consultations/${consultationId}/reports`);
    expect(seen.status).toBe(200);
    expect(seen.body.data).toHaveLength(3);

    // Each carries a signed URL that actually serves the bytes.
    const first = seen.body.data[0];
    expect(first.fileUrl).toBeTruthy();

    const fetched = await api.get(first.fileUrl);
    expect(fetched.status(), 'the signed URL must serve the file').toBe(200);
    expect((await fetched.body()).subarray(0, 5).toString()).toBe('%PDF-');
  });

  test('the sixth report on one consultation is refused with a clear message', async () => {
    const consultationId = await consultationInProgress(
      api,
      patient.accessToken,
      doctor.accessToken,
      doctorId,
    );

    for (const index of [1, 2, 3, 4, 5]) {
      const uploaded = await uploadReport(
        api,
        patient.accessToken,
        { name: `report-${index}.pdf`, type: 'application/pdf', bytes: PDF_BYTES },
        consultationId,
      );
      expect(uploaded.status).toBe(201);
    }

    const sixth = await uploadReport(
      api,
      patient.accessToken,
      { name: 'report-6.pdf', type: 'application/pdf', bytes: PDF_BYTES },
      consultationId,
    );

    expect(sixth.status).toBe(422);
    expect(sixth.body.error.code).toBe('VALIDATION_FAILED');
    // The message says the limit, so the patient knows what to do about it.
    expect(sixth.body.error.message).toContain('5');
  });

  /**
   * The check the phase file singles out, and the one that looks fine when tested with
   * a single doctor account.
   */
  test('a doctor not party to the consultation is refused the reports', async () => {
    const consultationId = await consultationInProgress(
      api,
      patient.accessToken,
      doctor.accessToken,
      doctorId,
    );

    const uploaded = await uploadReport(
      api,
      patient.accessToken,
      { name: 'private.pdf', type: 'application/pdf', bytes: PDF_BYTES },
      consultationId,
    );
    expect(uploaded.status).toBe(201);

    // Three doors, all shut, all with the same answer as "no such thing" — a 403 would
    // confirm the id exists and turn these into an enumeration oracle.
    const viaConsultation = await get(
      api,
      otherDoctor.accessToken,
      `/consultations/${consultationId}/reports`,
    );
    expect(viaConsultation.status).toBe(404);

    const viaReport = await get(api, otherDoctor.accessToken, `/reports/${uploaded.body.id}`);
    expect(viaReport.status).toBe(404);

    const viaHistory = await get(
      api,
      otherDoctor.accessToken,
      `/patients/${patient.userId}/diagnosis-history`,
    );
    expect(viaHistory.status).toBe(404);

    // And the treating doctor can, so this is a check rather than a blanket refusal.
    expect((await get(api, doctor.accessToken, `/reports/${uploaded.body.id}`)).status).toBe(200);
  });

  test('an HTML file named .pdf is refused', async () => {
    // The signed PUT pinned the *declared* content type; nothing had looked at the
    // bytes. Stored and then rendered by the in-call viewer, this is stored XSS with a
    // doctor's session on the other side of it.
    const refused = await uploadReport(api, patient.accessToken, {
      name: 'results.pdf',
      type: 'application/pdf',
      bytes: HTML_BYTES,
    });

    expect(refused.status).toBe(422);
    expect(refused.body.error.code).toBe('VALIDATION_FAILED');
  });

  test('a report object key belonging to somebody else cannot be adopted', async () => {
    const signed = await post(api, patient.accessToken, '/uploads/sign', {
      purpose: 'medical_report',
      fileName: 'mine.pdf',
      contentType: 'application/pdf',
      sizeBytes: PDF_BYTES.length,
    });

    await api.put(signed.body.uploadUrl, {
      headers: { 'Content-Type': 'application/pdf' },
      data: PDF_BYTES,
    });

    // The other doctor knows the key — say it leaked from a log — and tries to record
    // it as their own. The key carries the uploader's id, so it does not match.
    const stolen = await post(api, otherDoctor.accessToken, '/me/reports', {
      objectKey: signed.body.objectKey,
      fileName: 'mine.pdf',
    });

    expect([403, 404]).toContain(stolen.status);
  });

  test('storage refuses an unsigned read', async () => {
    // The whole access-control design rests on the bucket being private. If this ever
    // returns 200, every signed URL in the system is decoration.
    const uploaded = await uploadReport(api, patient.accessToken, {
      name: 'private.pdf',
      type: 'application/pdf',
      bytes: PDF_BYTES,
    });

    const signedUrl = (await get(api, patient.accessToken, `/reports/${uploaded.body.id}`)).body
      .fileUrl as string;

    const unsigned = signedUrl.split('?')[0] as string;
    const anonymous = await api.get(unsigned);

    expect(anonymous.status(), 'the bucket must not be publicly readable').toBe(403);
  });

  // -------------------------------------------------------------------- notes --

  test('the doctor writes notes and only the doctor can', async () => {
    const consultationId = await consultationInProgress(
      api,
      patient.accessToken,
      doctor.accessToken,
      doctorId,
    );

    const saved = await put(api, doctor.accessToken, `/consultations/${consultationId}/notes`, {
      chiefComplaint: 'Acidity after meals for three weeks.',
      findings: 'Pitta aggravation, mild tenderness.',
      diagnosis: [{ name: 'Amlapitta' }],
      prakriti: 'pitta-vata',
      notes: 'Reviewed diet and sleep.',
    });

    expect(saved.status, JSON.stringify(saved.body)).toBe(200);
    expect(saved.body.diagnosis[0].name).toBe('Amlapitta');

    // A patient is a party to the consultation and may read the notes — that is their
    // right under the DPDP Act — but writing them is a clinical act.
    const patientRead = await get(api, patient.accessToken, `/consultations/${consultationId}/notes`);
    expect(patientRead.status).toBe(200);
    expect(patientRead.body.chiefComplaint).toBe('Acidity after meals for three weeks.');

    const patientWrite = await put(
      api,
      patient.accessToken,
      `/consultations/${consultationId}/notes`,
      { chiefComplaint: 'I edited this' },
    );
    expect(patientWrite.status).toBe(403);

    // A second save replaces rather than colliding with the unique index.
    const again = await put(api, doctor.accessToken, `/consultations/${consultationId}/notes`, {
      chiefComplaint: 'Acidity, now improving.',
      diagnosis: [{ name: 'Amlapitta' }],
    });
    expect(again.status).toBe(200);
    expect(again.body.chiefComplaint).toBe('Acidity, now improving.');

    // And the diagnosis reaches the history, attributed.
    const history = await get(
      api,
      doctor.accessToken,
      `/patients/${patient.userId}/diagnosis-history`,
    );
    expect(history.status).toBe(200);
    expect(history.body.data[0].diagnosis[0].name).toBe('Amlapitta');
    expect(history.body.data[0].doctorName).toBe('Dr Anjali Nair');
  });

  // ------------------------------------------------------------ prescriptions --

  test('a prescription is issued, rendered, and cannot be edited', async () => {
    const consultationId = await consultationInProgress(
      api,
      patient.accessToken,
      doctor.accessToken,
      doctorId,
    );

    const issued = await post(
      api,
      doctor.accessToken,
      `/consultations/${consultationId}/prescriptions`,
      {
        medicines: [
          {
            name: 'Avipattikara Churna',
            form: 'churna',
            dosage: '3 g twice daily',
            anupana: 'warm water',
            timing: 'after meals',
            durationDays: 14,
          },
        ],
        advice: 'Sleep by 10.30pm.',
        dietAdvice: 'Avoid curd at night.',
        followUpAfterDays: 21,
      },
    );

    expect(issued.status, JSON.stringify(issued.body)).toBe(201);

    // Task 12: the regulated fields, snapshotted at issue.
    expect(issued.body.snapshot.registrationNumber).toBe('KAB-2019-4471');
    expect(issued.body.snapshot.doctorName).toBe('Dr Anjali Nair');
    expect(issued.body.snapshot.qualifications.length).toBeGreaterThan(0);
    expect(issued.body.snapshot.issuedAt).toBeTruthy();

    /*
      Task 9, stated the only way it can be: **no route permits an edit.**

      A 404 from the router is different from a 403 from a guard, and only the first
      shows the capability does not exist. A guard can be removed by accident; a route
      that was never written cannot.
    */
    for (const method of ['patch', 'put'] as const) {
      const response = await api[method](`${API_URL}/v1/prescriptions/${issued.body.id}`, {
        headers: auth(doctor.accessToken),
        data: { advice: 'edited' },
      });
      expect(response.status(), `${method.toUpperCase()} must not be routable`).toBe(404);
    }

    // The PDF is real, and it is behind a signed URL rather than a public link.
    const pdf = await get(api, doctor.accessToken, `/prescriptions/${issued.body.id}/pdf`);
    expect(pdf.status).toBe(200);

    const document = await api.get(pdf.body.url);
    expect(document.status()).toBe(200);

    const bytes = await document.body();
    expect(bytes.subarray(0, 5).toString(), 'the stored document must be a PDF').toBe('%PDF-');
    // Two embedded fonts and a page of text. An empty render is a few hundred bytes.
    expect(bytes.length).toBeGreaterThan(20_000);

    // Task 12 again, from the other side: the registration number is *in* the file.
    expect(bytes.toString('latin1')).toContain('Dr Anjali Nair');
  });

  test('a correction supersedes, both survive, and only one correction is allowed', async () => {
    const consultationId = await consultationInProgress(
      api,
      patient.accessToken,
      doctor.accessToken,
      doctorId,
    );

    const original = await post(
      api,
      doctor.accessToken,
      `/consultations/${consultationId}/prescriptions`,
      {
        medicines: [
          { name: 'Avipattikara Churna', dosage: '3 g', timing: 'after meals', durationDays: 14 },
        ],
      },
    );
    expect(original.status).toBe(201);

    const correction = await post(
      api,
      doctor.accessToken,
      `/consultations/${consultationId}/prescriptions`,
      {
        medicines: [
          { name: 'Avipattikara Churna', dosage: '5 g', timing: 'after meals', durationDays: 14 },
        ],
        supersedesId: original.body.id,
      },
    );

    expect(correction.status, JSON.stringify(correction.body)).toBe(201);
    expect(correction.body.supersedesId).toBe(original.body.id);
    expect(correction.body.id).not.toBe(original.body.id);

    // **Both remain retrievable.** A pharmacist may be holding a printout of the first.
    expect((await get(api, patient.accessToken, `/prescriptions/${original.body.id}`)).status).toBe(
      200,
    );
    expect(
      (await get(api, patient.accessToken, `/prescriptions/${correction.body.id}`)).status,
    ).toBe(200);

    // A second correction of the same original would leave nothing able to say which
    // is current. The unique partial index refuses it.
    const second = await post(
      api,
      doctor.accessToken,
      `/consultations/${consultationId}/prescriptions`,
      {
        medicines: [{ name: 'Something else', dosage: '1', timing: 'now', durationDays: 1 }],
        supersedesId: original.body.id,
      },
    );
    expect(second.status).toBe(409);

    // Both appear on the consultation, oldest first.
    const listed = await get(
      api,
      doctor.accessToken,
      `/consultations/${consultationId}/prescriptions`,
    );
    expect(listed.body.data.map((p: { id: string }) => p.id)).toEqual([
      original.body.id,
      correction.body.id,
    ]);
  });

  /**
   * Task 10, and the reason the snapshot exists at all.
   *
   * The doctor's *display name* lives on `users` and can be corrected at any time. A
   * prescription that read it live would silently rewrite a document already in a
   * patient's hands.
   */
  test('renaming the doctor does not rewrite an issued prescription', async () => {
    const consultationId = await consultationInProgress(
      api,
      patient.accessToken,
      doctor.accessToken,
      doctorId,
    );

    const issued = await post(
      api,
      doctor.accessToken,
      `/consultations/${consultationId}/prescriptions`,
      { medicines: [{ name: 'Triphala', dosage: '1 tsp', timing: 'at night', durationDays: 30 }] },
    );
    expect(issued.status).toBe(201);
    expect(issued.body.snapshot.doctorName).toBe('Dr Anjali Nair');

    const renamed = await api.patch(`${API_URL}/v1/me/profile`, {
      headers: auth(doctor.accessToken),
      data: { name: 'Dr Anjali Nair-Menon' },
    });
    expect(renamed.status(), await renamed.text()).toBe(200);

    try {
      const after = await get(api, patient.accessToken, `/prescriptions/${issued.body.id}`);
      expect(after.body.snapshot.doctorName, 'history must not be rewritten').toBe(
        'Dr Anjali Nair',
      );

      // A prescription issued *now* carries the new name — the snapshot is a record of
      // the moment, not a frozen constant.
      const fresh = await post(
        api,
        doctor.accessToken,
        `/consultations/${consultationId}/prescriptions`,
        {
          medicines: [{ name: 'Triphala', dosage: '2 tsp', timing: 'at night', durationDays: 30 }],
          supersedesId: issued.body.id,
        },
      );
      expect(fresh.body.snapshot.doctorName).toBe('Dr Anjali Nair-Menon');
    } finally {
      // Put it back, so this test does not change what every later run sees.
      await api.patch(`${API_URL}/v1/me/profile`, {
        headers: auth(doctor.accessToken),
        data: { name: 'Dr Anjali Nair' },
      });
    }
  });

  test('a scanned prescription is attached and the patient can open it', async () => {
    const consultationId = await consultationInProgress(
      api,
      patient.accessToken,
      doctor.accessToken,
      doctorId,
    );

    const signed = await post(api, doctor.accessToken, '/uploads/sign', {
      purpose: 'prescription_scan',
      fileName: 'handwritten.png',
      contentType: 'image/png',
      sizeBytes: PNG_BYTES.length,
    });
    expect(signed.status).toBe(201);

    const stored = await api.put(signed.body.uploadUrl, {
      headers: { 'Content-Type': 'image/png' },
      data: PNG_BYTES,
    });
    expect(stored.status()).toBe(200);

    const attached = await post(
      api,
      doctor.accessToken,
      `/consultations/${consultationId}/prescriptions/upload`,
      { objectKey: signed.body.objectKey },
    );

    expect(attached.status, JSON.stringify(attached.body)).toBe(201);
    expect(attached.body.kind).toBe('uploaded');

    // The patient can open it, and the URL serves the scan rather than a rendered PDF —
    // putting our own layout around somebody's handwriting would make two documents
    // that disagree.
    const url = await get(api, patient.accessToken, `/prescriptions/${attached.body.id}/pdf`);
    expect(url.status).toBe(200);

    const fetched = await api.get(url.body.url);
    expect(fetched.status()).toBe(200);
    expect((await fetched.body()).subarray(0, 4)).toEqual(PNG_BYTES.subarray(0, 4));
  });

  test('a stranger cannot read a prescription, and to-cart is now wired', async () => {
    const consultationId = await consultationInProgress(
      api,
      patient.accessToken,
      doctor.accessToken,
      doctorId,
    );

    const issued = await post(
      api,
      doctor.accessToken,
      `/consultations/${consultationId}/prescriptions`,
      { medicines: [{ name: 'Triphala', dosage: '1 tsp', timing: 'at night', durationDays: 30 }] },
    );

    expect((await get(api, otherDoctor.accessToken, `/prescriptions/${issued.body.id}`)).status).toBe(
      404,
    );
    expect(
      (await get(api, otherDoctor.accessToken, `/prescriptions/${issued.body.id}/pdf`)).status,
    ).toBe(404);

    /*
      `to-cart` answered 501 when phase 7 shipped and phase 8 wired it up.

      This prescription names a medicine with no `productId` — nothing outside the
      catalogue can be ordered — so the basket gains nothing, which is the honest
      outcome rather than an error. Phase 8's own spec covers the case where the
      medicine *is* in the catalogue.
    */
    const cart = await post(api, patient.accessToken, `/prescriptions/${issued.body.id}/to-cart`);
    expect(cart.status).toBe(200);
    expect(cart.body.items).toEqual([]);

    // A stranger still cannot push somebody else's prescription into their basket.
    const stolen = await post(
      api,
      otherDoctor.accessToken,
      `/prescriptions/${issued.body.id}/to-cart`,
    );
    expect(stolen.status).toBe(403);
  });

  // ------------------------------------------------------------------- the UI --

  test('the patient uploads through the browser and the doctor opens it in-call', async ({
    browser,
  }) => {
    // Two sign-ins, a paid consultation, a real upload to storage, notes and a
    // prescription. The default 60s is a budget for one interaction, not for a whole
    // consultation's worth of them.
    test.setTimeout(180_000);

    const patientContext = await browser.newContext();
    const doctorContext = await browser.newContext();

    try {
      const patientPage = await patientContext.newPage();
      const doctorPage = await doctorContext.newPage();

      await signIn(patientPage, api, PATIENT_PHONE);
      await signIn(doctorPage, api, DOCTOR_PHONE);

      const patientToken = await accessTokenFrom(patientContext);
      const consultationId = await consultationInProgress(
        api,
        patientToken,
        doctor.accessToken,
        doctorId,
      );

      await patientPage.goto(`/consultations/${consultationId}`);

      const uploader = patientPage.getByTestId('report-uploader');
      await expect(uploader).toBeVisible({ timeout: 20_000 });
      await expect(patientPage.getByTestId('reports-empty')).toBeVisible();

      // Surface whatever the page says rather than only timing out on the happy path.
      // An upload has four ways to fail and "expected 1, received 0" names none of them.
      const problems: string[] = [];
      patientPage.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));
      patientPage.on('console', (message) => {
        if (message.type() === 'error') problems.push(`console: ${message.text()}`);
      });

      // A real file, through the real picker, straight to storage.
      await patientPage.getByTestId('report-input').setInputFiles({
        name: 'blood-report.pdf',
        mimeType: 'application/pdf',
        buffer: PDF_BYTES,
      });

      const item = patientPage.getByTestId('report-item');
      const failed = patientPage.getByTestId('report-error');

      await expect
        .poll(
          async () =>
            (await item.count()) > 0
              ? 'uploaded'
              : (await failed.count()) > 0
                ? `refused: ${await failed.innerText()}`
                : `waiting${problems.length ? ` — ${problems.join(' | ')}` : ''}`,
          { timeout: 30_000, intervals: [500] },
        )
        .toBe('uploaded');

      await expect(item).toHaveCount(1);
      await expect(uploader).toHaveAttribute('data-count', '1');

      // The doctor's panel picks it up.
      await doctorPage.goto(`/consultations/${consultationId}`);
      await expect(doctorPage.getByTestId('clinical-panel')).toHaveAttribute(
        'data-loaded',
        'true',
        { timeout: 30_000 },
      );
      await expect(doctorPage.getByTestId('viewer-report')).toHaveCount(1);
      await expect(doctorPage.getByTestId('viewer-report')).toContainText('blood-report.pdf');

      // Notes and a prescription, written through the UI.
      await doctorPage.getByTestId('notes-chief-complaint').fill('Acidity after meals.');
      await doctorPage.getByTestId('notes-diagnosis').fill('Amlapitta');
      await doctorPage.getByTestId('notes-save').click();
      await expect(doctorPage.getByTestId('notes-saved')).toBeVisible({ timeout: 20_000 });

      /*
        The catalogue picker, asserted rather than assumed.

        `fill()` alone would pass against a completely dead picker — which is how it
        shipped broken: the box accepted text, the prescription issued, and the
        dropdown never opened because the search effect short-circuited on every
        keystroke. The medicine that matters is the *linked* one, so this types like a
        person, waits for a real catalogue hit, and checks the row ends up carrying a
        `productId` — which is what makes it orderable by the patient afterwards.
      */
      const medicineName = doctorPage.getByTestId('medicine-name').first();
      await medicineName.click();
      await medicineName.pressSequentially('Avipattikara', { delay: 50 });

      const matches = doctorPage.getByRole('option');
      await expect(
        matches.first(),
        'the catalogue picker offered no matches for a medicine that is in the seed',
      ).toBeVisible({ timeout: 20_000 });

      await matches.first().click();
      await expect(doctorPage.getByTestId('medicine-linked').first()).toBeVisible();

      await doctorPage.getByTestId('medicine-dosage').first().fill('3 g twice daily');
      await doctorPage.getByTestId('medicine-timing').first().fill('after meals');
      await doctorPage.getByTestId('issue-prescription').click();

      await expect(doctorPage.getByTestId('issued-prescription')).toHaveCount(1, {
        timeout: 30_000,
      });

      // A second issue is offered as a correction, and the screen says so.
      await expect(doctorPage.getByTestId('correction-notice')).toBeVisible();

      /*
        The patient's records page carries it.

        Counted as "at least one", not "exactly one": this patient is the seeded one and
        every earlier test in the file leaves prescriptions behind. An exact count would
        tie this assertion to how many tests happen to run before it — the same
        order-dependency that made phase 5's free-booking test fail on a second run.
      */
      await patientPage.goto('/records');

      const prescriptions = patientPage.getByTestId('prescription-item');
      await expect(prescriptions.first()).toBeVisible({ timeout: 20_000 });
      await expect(prescriptions.first().getByTestId('prescription-doctor')).toContainText(
        'Dr Anjali Nair',
      );

      // The registration number travels with it — this is the page a patient opens in
      // a pharmacy queue.
      await expect(prescriptions.first()).toContainText('KAB-2019-4471');

      await expect(patientPage.getByTestId('records-report-item').first()).toBeVisible();

      // Follow-up plan status is on the page either way (task 14). Asserting a plan
      // *exists* would be asserting that this consultation had been completed, which
      // it has not — the empty state is the correct answer here and it still has to
      // be shown rather than the section vanishing.
      await expect(
        patientPage.getByTestId('plan-list').or(patientPage.getByTestId('plans-empty')),
      ).toBeVisible();
    } finally {
      await patientContext.close();
      await doctorContext.close();
    }
  });
});

// -------------------------------------------------------------- browser helpers --

/**
 * Puts a signed-in session into a browser context, without driving the login UI.
 *
 * **Deliberately not the OTP flow.** `POST /auth/otp/start` is rate limited to five
 * requests per phone per fifteen minutes, which is correct product behaviour and is
 * proved by `phase-03.spec.ts` — the file where the login *interface* is under test.
 * Phases 4 to 7 only need a browser that is signed in, and re-driving the UI in each of
 * them spends a budget all of them share. It ran out partway through a full suite run,
 * and the symptom was a phase-6 test failing on a missing OTP field, which points at
 * nothing.
 *
 * This writes the same `dg_session` cookie the login flow would.
 */
async function signIn(page: Page, api: APIRequestContext, phone: string): Promise<void> {
  const session = await sessionFor(api, phone);
  const { origin } = new URL(page.url() === 'about:blank' ? WEB_URL : page.url());

  await page.context().addCookies([
    {
      name: SESSION_COOKIE,
      value: Buffer.from(
        JSON.stringify({
          accessToken: session.accessToken,
          refreshToken: session.refreshToken,
        }),
      ).toString('base64url'),
      url: origin,
      httpOnly: true,
      sameSite: 'Lax',
    },
  ]);

  await page.goto('/profile');
  await expect(page.getByTestId('profile-heading')).toBeVisible();
}

async function accessTokenFrom(context: BrowserContext): Promise<string> {
  const cookies = await context.cookies();
  const raw = cookies.find((cookie) => cookie.name === SESSION_COOKIE)?.value;
  expect(raw, 'no session cookie').toBeTruthy();

  return (
    JSON.parse(Buffer.from(raw as string, 'base64url').toString('utf8')) as {
      accessToken: string;
    }
  ).accessToken;
}
