import {
  expect,
  request,
  test,
  type APIRequestContext,
  type BrowserContext,
  type Page,
} from '@playwright/test';
import { createHmac, createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { inflateSync } from 'node:zlib';
import mongoose from 'mongoose';

import { API_URL, EMULATOR_URL, FIREBASE_PROJECT_ID, WEB_URL } from '../playwright.config';

/**
 * Phase 6 — video and reliable ringing.
 *
 * The phase exists because of one v1 failure: **doctors missed calls.** So the checks
 * that matter most here are not about video at all. They are about whether a doctor
 * finds out, by every route, and whether a patient's screen still advances when the
 * fast route is gone:
 *
 *   - the socket ring arrives in under two seconds
 *   - the *paid* path rings, which it did not before this phase
 *   - the push half is fanned out with a data-only payload, even with no FCM account
 *   - the waiting screen advances with **every socket blocked**
 *   - a twenty-second drop does not end a call, and rejoining works
 *
 * What is deliberately **not** here: any assertion that a remote video stream arrives.
 * No Agora credentials have been supplied, and a media server is not something that can
 * be stood up locally the way the Razorpay sandbox can. Both sides are proven to compute
 * the same channel and the same uid — the value whose mismatch is silent and looks
 * exactly like a network fault — and the live handshake is recorded as owed in
 * build/PROGRESS.md.
 */

const PATIENT_PHONE = '+919000000005';
const DOCTOR_PHONE = '+919000000002';
const SESSION_COOKIE = 'dg_session';

// ------------------------------------------------------------------ helpers --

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

async function deliverWebhook(api: APIRequestContext, body: unknown): Promise<number> {
  const raw = JSON.stringify(body);
  const signature = createHmac('sha256', sandboxWebhookSecret()).update(raw).digest('hex');

  const response = await api.post(`${API_URL}/v1/webhooks/razorpay`, {
    headers: { 'Content-Type': 'application/json', 'x-razorpay-signature': signature },
    data: raw,
  });

  return response.status();
}

function capturedEvent(razorpayOrderId: string, razorpayPaymentId: string): unknown {
  return {
    event: 'payment.captured',
    payload: {
      payment: { entity: { id: razorpayPaymentId, order_id: razorpayOrderId, method: 'upi' } },
    },
  };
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

interface Consultation {
  id: string;
  status: string;
  refundId?: string;
  agoraChannel: string;
  snapshot: { fee: number };
  timestamps: { joinedAt: string | null };
  participants: {
    patientJoinedAt: string | null;
    doctorJoinedAt: string | null;
    patientLeftAt: string | null;
    doctorLeftAt: string | null;
    patientLastSeenAt: string | null;
    doctorLastSeenAt: string | null;
  };
}

interface JoinResponse {
  channel: string;
  token: string;
  uid: number;
  appId: string;
  expiresAt: string;
}

async function verifiedDoctorId(api: APIRequestContext): Promise<string> {
  const list = (await (await api.get(`${API_URL}/v1/public/doctors`)).json()) as {
    data: { id: string; name: string }[];
  };
  const anjali = list.data.find((doctor) => doctor.name === 'Dr Anjali Nair');
  expect(anjali, 'the seeded doctor is missing — run `pnpm seed`').toBeTruthy();
  return anjali?.id as string;
}

async function book(
  api: APIRequestContext,
  token: string,
  doctorId: string,
): Promise<Consultation> {
  const response = await api.post(`${API_URL}/v1/consultations`, {
    headers: auth(token),
    // Never a follow-up: a free consultation cannot be refunded, and half this file is
    // about what happens to the money when a call fails.
    data: { doctorId, symptoms: 'Recurring headaches in the afternoons.', useFollowUpPlan: false },
  });

  expect(response.status(), await response.text()).toBe(201);
  return (await response.json()) as Consultation;
}

async function fetchConsultation(
  api: APIRequestContext,
  token: string,
  consultationId: string,
): Promise<Consultation> {
  const response = await api.get(`${API_URL}/v1/consultations/${consultationId}`, {
    headers: auth(token),
  });
  expect(response.status()).toBe(200);
  return (await response.json()) as Consultation;
}

/** Books, pays, and delivers the webhook — a consultation that is genuinely ringing. */
async function ringing(
  api: APIRequestContext,
  patientToken: string,
  doctorId: string,
): Promise<Consultation> {
  const consultation = await book(api, patientToken, doctorId);

  const order = await api.post(`${API_URL}/v1/payments/order`, {
    headers: auth(patientToken),
    data: { purpose: 'consultation', refId: consultation.id },
  });
  expect(order.status()).toBe(201);

  const { razorpayOrderId } = (await order.json()) as { razorpayOrderId: string };
  expect(await deliverWebhook(api, capturedEvent(razorpayOrderId, `pay_${consultation.id}`))).toBe(
    200,
  );

  return fetchConsultation(api, patientToken, consultation.id);
}

async function post(
  api: APIRequestContext,
  token: string,
  path: string,
  data?: unknown,
): Promise<{ status: number; body: unknown }> {
  const response = await api.post(`${API_URL}/v1${path}`, {
    headers: auth(token),
    ...(data === undefined ? {} : { data }),
  });

  return { status: response.status(), body: await response.json().catch(() => null) };
}

// ------------------------------------------------------------- shared values --

/**
 * `agoraUid`, restated from the contract rather than imported.
 *
 * The whole risk this guards is two implementations of one function disagreeing. A test
 * that imported the implementation would agree with it whatever it did, including
 * wrong — so this is written from the documented rule: SHA-256 the user id, take the
 * first four bytes big-endian, and map into 1..2^31-1.
 */
function expectedAgoraUid(userId: string): number {
  const digest = createHash('sha256').update(userId, 'utf8').digest();
  return (digest.readUInt32BE(0) % 2_147_483_647) + 1;
}

/** Pulls the channel and uid back out of an AccessToken2, without the builder's help. */
function decodeTokenChannelAndUid(token: string): { channel: string; uid: string } {
  const raw = inflateSync(Buffer.from(token.slice(3), 'base64'));

  let offset = 0;
  const readBytes = (): Buffer => {
    const length = raw.readUInt16LE(offset);
    offset += 2;
    const value = raw.subarray(offset, offset + length);
    offset += length;
    return value;
  };

  readBytes(); // signature
  readBytes(); // appId
  offset += 12; // issuedAt, ttl, salt

  const services = raw.readUInt16LE(offset);
  offset += 2;
  expect(services).toBe(1);

  offset += 2; // service type
  const privileges = raw.readUInt16LE(offset);
  offset += 2 + privileges * 6;

  return { channel: readBytes().toString('utf8'), uid: readBytes().toString('utf8') };
}

// ------------------------------------------------------------------ the spec --

test.describe('phase 6 — video and reliable ringing', () => {
  let api: APIRequestContext;
  let patient: Session;
  let doctor: Session;
  let doctorId: string;

  test.beforeAll(async () => {
    api = await request.newContext();
    patient = await sessionFor(api, PATIENT_PHONE);
    doctor = await sessionFor(api, DOCTOR_PHONE);
    doctorId = await verifiedDoctorId(api);
  });

  test.afterAll(async () => {
    await api.dispose();
  });

  // -------------------------------------------------------------- the ring --

  /**
   * The headline check, and the bug this phase found.
   *
   * Before phase 6 a *paid* consultation reached `ringing` in silence: `announceRing`
   * was wired to the free-follow-up path only, so the webhook moved the status and told
   * nobody. The doctor learned about it from a poll, seconds later, if at all.
   */
  test('the doctor’s socket receives the ring within two seconds of the webhook', async ({
    browser,
  }) => {
    const context = await browser.newContext();
    const page = await context.newPage();

    await signIn(page, api, DOCTOR_PHONE);
    await page.goto('/doctor');
    await expect(page.getByTestId('ring-panel')).toBeVisible();
    await waitForSocket(page);

    // Watch the socket itself rather than the DOM: the panel also polls every 3s, and
    // a DOM assertion would pass on the poll and prove nothing about the ring event.
    const ringSeen = page.evaluate(
      () =>
        new Promise<number>((resolve, reject) => {
          const started = performance.now();
          const timer = setTimeout(() => reject(new Error('no consultation:ring in 10s')), 10_000);

          // The page's own socket, exposed by the realtime module for this purpose.
          const socket = (window as unknown as { __dgSocket: { on: (e: string, f: () => void) => void } })
            .__dgSocket;

          socket.on('consultation:ring', () => {
            clearTimeout(timer);
            resolve(performance.now() - started);
          });
        }),
    );

    // Give the listener a moment to attach before the webhook fires.
    await page.waitForTimeout(500);
    const consultation = await ringing(api, patient.accessToken, doctorId);
    expect(consultation.status).toBe('ringing');

    const elapsedMs = await ringSeen;
    expect(elapsedMs, 'a ring must reach a connected doctor immediately').toBeLessThan(2_000);

    // And it reaches the UI, which is what the doctor actually sees.
    await expect(page.getByTestId('ring-item').first()).toBeVisible();

    await context.close();
  });

  test('the push half of the fan-out runs with a data-only payload', async () => {
    /*
      No FCM account exists, so nothing leaves the process — but the fan-out still
      resolves the doctor's devices and records what it would have sent. That is the
      part worth asserting: task 4 is entirely about the *shape* of the message, and a
      `notification` key here would silently downgrade every ring to a banner.

      Read straight from MongoDB rather than through a test-only endpoint. A backdoor
      route that exists to make a test pass is a route that exists in production.
    */
    const uri =
      envValue('MONGODB_URI') ??
      'mongodb://localhost:27017/dheergayush?replicaSet=rs0&directConnection=true';

    const connection = mongoose.createConnection(uri, { serverSelectionTimeoutMS: 5_000 });
    await connection.asPromise();

    try {
      // A device to ring. Registered through the API, as the Flutter app would.
      const registered = await post(api, doctor.accessToken, '/me/device-tokens', {
        token: `e2e-device-${Date.now()}`,
        platform: 'android',
      });
      expect([200, 201, 204]).toContain(registered.status);

      const consultation = await ringing(api, patient.accessToken, doctorId);

      const deliveries = connection.collection('pushDeliveries');

      await expect
        .poll(
          async () =>
            deliveries.countDocuments({ entityId: new mongoose.Types.ObjectId(consultation.id) }),
          { timeout: 10_000, intervals: [500] },
        )
        .toBeGreaterThan(0);

      const row = await deliveries.findOne({
        entityId: new mongoose.Types.ObjectId(consultation.id),
      });

      expect(row?.['type']).toBe('consultation_ring');
      expect(row?.['platform']).toBe('android');
      // No FCM credentials in this environment, and the record says so rather than
      // claiming a delivery that did not happen.
      expect(row?.['outcome']).toBe('not_configured');

      const data = row?.['data'] as Record<string, string>;
      expect(Object.keys(data).sort()).toEqual([
        'consultationId',
        'expiresAt',
        'fee',
        'patientName',
        'type',
      ]);

      // Rule 8, applied to a lock screen: a ring says who and how much, never why.
      expect(JSON.stringify(data)).not.toContain('headaches');
      expect(data['fee']).toBe(String(consultation.snapshot.fee));

      // The full registration token is a capability — anyone holding it can ring the
      // handset — so only a fingerprint is stored.
      expect(row?.['tokenFingerprint']).toMatch(/…/);
      expect(row?.['tokenFingerprint']).not.toContain('e2e-device-');
    } finally {
      await connection.close();
    }
  });

  // -------------------------------------------------------- the shared room --

  /**
   * Task 2, and the failure mode the phase file calls the worst possible one.
   *
   * If the two participants derive different uids or different channels, nothing errors
   * — they simply join different rooms and each sees an empty call. It looks like a
   * network problem, it is reported as one, and it is unfixable by anybody debugging
   * the network.
   */
  test('both parties compute the same channel and their own stable uid', async () => {
    const consultation = await ringing(api, patient.accessToken, doctorId);

    expect((await post(api, doctor.accessToken, `/consultations/${consultation.id}/accept`)).status).toBe(200);

    const doctorJoin = (await post(api, doctor.accessToken, `/consultations/${consultation.id}/join`))
      .body as JoinResponse;
    const patientJoin = (await post(api, patient.accessToken, `/consultations/${consultation.id}/join`))
      .body as JoinResponse;

    // One room.
    expect(doctorJoin.channel).toBe(patientJoin.channel);
    expect(doctorJoin.channel).toBe(consultation.agoraChannel);
    expect(doctorJoin.channel).toBe(`room_cons_${consultation.id}`);

    // Two occupants. A shared uid means Agora evicts one of them mid-consultation.
    expect(doctorJoin.uid).not.toBe(patientJoin.uid);

    // And each uid is the one the contract says it is, derived here independently.
    expect(patientJoin.uid).toBe(expectedAgoraUid(patient.userId));
    expect(doctorJoin.uid).toBe(expectedAgoraUid(doctor.userId));

    for (const uid of [patientJoin.uid, doctorJoin.uid]) {
      expect(uid).toBeGreaterThanOrEqual(1);
      expect(uid).toBeLessThanOrEqual(2_147_483_647);
    }
  });

  test('the RTC token carries the channel and uid it was issued for', async () => {
    const consultation = await ringing(api, patient.accessToken, doctorId);
    await post(api, doctor.accessToken, `/consultations/${consultation.id}/accept`);

    const join = (await post(api, patient.accessToken, `/consultations/${consultation.id}/join`))
      .body as JoinResponse;

    // Structurally a real AccessToken2 even in sandbox mode — the builder is the same
    // one a configured deployment uses, and only the app id and certificate differ.
    expect(join.token.startsWith('007')).toBe(true);
    expect(join.appId).toMatch(/^[0-9a-f]{32}$/);

    const decoded = decodeTokenChannelAndUid(join.token);
    expect(decoded.channel).toBe(join.channel);
    expect(decoded.uid).toBe(String(join.uid));

    // Longer than any consultation, so a token never expires mid-call.
    expect(new Date(join.expiresAt).getTime() - Date.now()).toBeGreaterThan(60_000);
  });

  test('a consultation that is not accepted cannot be joined', async () => {
    const consultation = await ringing(api, patient.accessToken, doctorId);

    const refused = await post(api, patient.accessToken, `/consultations/${consultation.id}/join`);
    expect(refused.status).toBe(409);
    expect((refused.body as { error: { code: string } }).error.code).toBe('INVALID_TRANSITION');
  });

  // ------------------------------------------------- surviving a socket loss --

  /**
   * Task 7, stated as strongly as it can be: **every socket blocked.**
   *
   * Not "disconnected" — blocked at the network layer, so nothing reconnects behind the
   * test's back. Sockets make this screen fast; polling is what makes it correct, and
   * the difference only shows when the fast path is genuinely unavailable.
   */
  test('the waiting screen advances with every socket blocked', async ({ browser }) => {
    const context = await browser.newContext();

    // Kill Socket.io in both transports before the page ever loads.
    await context.route('**/rt/**', (route) => route.abort());
    await context.route('**/socket.io/**', (route) => route.abort());

    const page = await context.newPage();
    await signIn(page, api, PATIENT_PHONE);

    const token = await accessTokenFrom(context);
    const consultation = await book(api, token, doctorId);

    await page.goto(`/consultations/${consultation.id}`);
    await expect(page.getByTestId('consultation-status')).toHaveAttribute(
      'data-status',
      'awaiting_payment',
    );

    const order = await api.post(`${API_URL}/v1/payments/order`, {
      headers: auth(token),
      data: { purpose: 'consultation', refId: consultation.id },
    });
    const { razorpayOrderId } = (await order.json()) as { razorpayOrderId: string };
    await deliverWebhook(api, capturedEvent(razorpayOrderId, `pay_${consultation.id}`));

    // Poll interval is 3s; this must arrive on it, with no socket and no reload.
    await expect(page.getByTestId('consultation-status')).toHaveAttribute(
      'data-status',
      'ringing',
      { timeout: 15_000 },
    );

    // And it keeps advancing. The doctor accepts entirely outside the browser.
    await post(api, doctor.accessToken, `/consultations/${consultation.id}/accept`);

    await expect(page.getByTestId('consultation-status')).toHaveAttribute(
      'data-status',
      'in_call',
      { timeout: 20_000 },
    );

    await context.close();
  });

  test('the doctor’s ring queue also survives a blocked socket', async ({ browser }) => {
    const context = await browser.newContext();
    await context.route('**/rt/**', (route) => route.abort());
    await context.route('**/socket.io/**', (route) => route.abort());

    const page = await context.newPage();
    await signIn(page, api, DOCTOR_PHONE);
    await page.goto('/doctor');

    const consultation = await ringing(api, patient.accessToken, doctorId);

    await expect(
      page.locator(`[data-testid="ring-item"][data-consultation-id="${consultation.id}"]`),
    ).toBeVisible({ timeout: 15_000 });

    await context.close();
  });

  // ------------------------------------------------------ the grace window --

  /**
   * Task 10. Twenty seconds of silence from both sides, and the call must still be
   * there afterwards.
   *
   * Real wall-clock time, because the guarantee is about wall-clock time. The sweeper
   * runs every ten seconds throughout, so this is two full sweeps with no heartbeat
   * from anybody — exactly the shape of a tunnel.
   */
  test('a twenty-second silence does not end a call, and rejoining works', async () => {
    test.setTimeout(120_000);

    const consultation = await ringing(api, patient.accessToken, doctorId);
    await post(api, doctor.accessToken, `/consultations/${consultation.id}/accept`);
    await post(api, doctor.accessToken, `/consultations/${consultation.id}/join`);
    await post(api, patient.accessToken, `/consultations/${consultation.id}/join`);

    expect((await fetchConsultation(api, patient.accessToken, consultation.id)).status).toBe(
      'in_call',
    );

    // The patient's network drops. They say goodbye — a clean `leave` is the *best*
    // case, and it still must not end the consultation.
    await post(api, patient.accessToken, `/consultations/${consultation.id}/leave`);

    const left = await fetchConsultation(api, patient.accessToken, consultation.id);
    expect(left.status, 'a departure is not an ending').toBe('in_call');
    expect(left.participants.patientLeftAt).toBeTruthy();

    // Twenty seconds of nothing from either side.
    await new Promise((done) => setTimeout(done, 20_000));

    const during = await fetchConsultation(api, patient.accessToken, consultation.id);
    expect(during.status, 'a twenty-second drop must not end a consultation').toBe('in_call');

    // They come back. Rejoining clears the departure and does not rewrite when they
    // first arrived — a duration billed from the rejoin would be wrong.
    const rejoin = await post(api, patient.accessToken, `/consultations/${consultation.id}/join`);
    expect(rejoin.status).toBe(200);

    const after = await fetchConsultation(api, patient.accessToken, consultation.id);
    expect(after.status).toBe('in_call');
    expect(after.participants.patientLeftAt, 'a rejoin clears the departure').toBeNull();
    expect(after.participants.patientJoinedAt).toBe(during.participants.patientJoinedAt);

    // The heartbeat records liveness and moves nothing.
    const beat = await post(api, patient.accessToken, `/consultations/${consultation.id}/heartbeat`);
    expect(beat.status).toBe(200);
    expect((beat.body as Consultation).status).toBe('in_call');
    expect((beat.body as Consultation).participants.patientLastSeenAt).toBeTruthy();
  });

  // ------------------------------------------------------------- failures --

  test('a token error fails the consultation and refunds it exactly once', async () => {
    const consultation = await ringing(api, patient.accessToken, doctorId);
    await post(api, doctor.accessToken, `/consultations/${consultation.id}/accept`);
    await post(api, patient.accessToken, `/consultations/${consultation.id}/join`);

    const reported = await post(
      api,
      patient.accessToken,
      `/consultations/${consultation.id}/report-failure`,
      { reason: 'token_error' },
    );
    expect(reported.status).toBe(200);

    const failed = await fetchConsultation(api, patient.accessToken, consultation.id);
    expect(failed.status).toBe('refunded');
    expect(failed.refundId, 'a failed video call owes the patient their money').toBeTruthy();

    // Reporting again does not mint a second refund. The unique index is the guard;
    // this proves the guard is reached rather than assumed.
    const again = await post(
      api,
      patient.accessToken,
      `/consultations/${consultation.id}/report-failure`,
      { reason: 'token_error' },
    );
    expect([200, 409]).toContain(again.status);

    const settled = await fetchConsultation(api, patient.accessToken, consultation.id);
    expect(settled.refundId).toBe(failed.refundId);
  });

  /**
   * Task 12, and the part of it that is a money decision.
   *
   * A call **both** sides joined happened, and completing it is right. A call only the
   * doctor ever reached did not, and keeping the fee for it would leave the patient
   * with a record saying their consultation took place.
   */
  test('going offline completes a joined call and refunds an unjoined one', async () => {
    const joined = await ringing(api, patient.accessToken, doctorId);
    await post(api, doctor.accessToken, `/consultations/${joined.id}/accept`);
    await post(api, doctor.accessToken, `/consultations/${joined.id}/join`);
    await post(api, patient.accessToken, `/consultations/${joined.id}/join`);

    const abandoned = await ringing(api, patient.accessToken, doctorId);
    await post(api, doctor.accessToken, `/consultations/${abandoned.id}/accept`);
    await post(api, doctor.accessToken, `/consultations/${abandoned.id}/join`);

    const ended = await post(api, doctor.accessToken, '/doctors/me/end-active-calls');
    expect(ended.status).toBe(200);
    expect((ended.body as { count: number }).count).toBeGreaterThanOrEqual(2);

    expect((await fetchConsultation(api, patient.accessToken, joined.id)).status).toBe('completed');

    const stranded = await fetchConsultation(api, patient.accessToken, abandoned.id);
    expect(stranded.status, 'a call the patient never reached is not a consultation').toBe(
      'refunded',
    );
    expect(stranded.refundId).toBeTruthy();
  });

  // ------------------------------------------------------------- the screen --

  test('the doctor accepts through the browser and both sides land in the call', async ({
    browser,
  }) => {
    const doctorContext = await browser.newContext();
    const patientContext = await browser.newContext({
      // Chromium prompts for camera and microphone otherwise, and a prompt blocks the
      // page. Granting them is what a real patient does at the first consultation.
      permissions: ['camera', 'microphone'],
    });

    try {
      const doctorPage = await doctorContext.newPage();
      const patientPage = await patientContext.newPage();

      await signIn(doctorPage, api, DOCTOR_PHONE);
      await signIn(patientPage, api, PATIENT_PHONE);

      const patientToken = await accessTokenFrom(patientContext);
      const consultation = await ringing(api, patientToken, doctorId);

      await patientPage.goto(`/consultations/${consultation.id}`);
      await doctorPage.goto('/doctor');

      const ring = doctorPage.locator(
        `[data-testid="ring-item"][data-consultation-id="${consultation.id}"]`,
      );
      await expect(ring).toBeVisible({ timeout: 15_000 });

      // The spoken alert and the ringtone are announced in a live region as well, so a
      // doctor using a screen reader is told rather than only being chimed at.
      await expect(doctorPage.getByTestId('ring-announcement')).not.toBeEmpty();

      await ring.getByTestId('ring-accept').click();
      await doctorPage.waitForURL(new RegExp(`/consultations/${consultation.id}$`));

      // The doctor's own screen joins, which is what moves it to `in_call`.
      await expect(doctorPage.getByTestId('call-stage')).toBeVisible({ timeout: 20_000 });
      await expect(doctorPage.getByTestId('consultation-status')).toHaveAttribute(
        'data-status',
        'in_call',
        { timeout: 20_000 },
      );

      // The patient's screen follows, socket or poll, with no reload.
      await expect(patientPage.getByTestId('consultation-status')).toHaveAttribute(
        'data-status',
        'in_call',
        { timeout: 20_000 },
      );
      await expect(patientPage.getByTestId('call-stage')).toBeVisible();

      // No Agora credentials in this environment. The screen says so plainly rather
      // than spinning on a handshake that cannot complete — the same honesty the
      // payment sandbox notice applies.
      await expect(patientPage.getByTestId('video-not-configured')).toBeVisible();

      // The controls are real regardless.
      await expect(patientPage.getByTestId('toggle-mic')).toBeVisible();
      await expect(patientPage.getByTestId('toggle-camera')).toBeVisible();
      await expect(patientPage.getByTestId('call-timer')).toBeVisible();
      await expect(patientPage.getByTestId('call-quality')).toBeVisible();

      // Swapping views is a client concern and must not disturb the call.
      await patientPage.getByTestId('swap-views').click();
      await expect(patientPage.getByTestId('consultation-status')).toHaveAttribute(
        'data-status',
        'in_call',
      );

      // Ending is behind a confirmation, and only the doctor has it.
      await expect(patientPage.getByTestId('end-call')).toHaveCount(0);

      await doctorPage.getByTestId('end-call').click();
      await expect(doctorPage.getByTestId('confirm-end')).toBeVisible();
      await doctorPage.getByTestId('confirm-end-yes').click();

      await expect(doctorPage.getByTestId('consultation-status')).toHaveAttribute(
        'data-status',
        'completed',
        { timeout: 20_000 },
      );

      // The post-call summary, on the patient's side, without a reload.
      await expect(patientPage.getByTestId('call-summary')).toBeVisible({ timeout: 20_000 });
      await expect(patientPage.getByTestId('summary-duration')).toContainText(':');
    } finally {
      await doctorContext.close();
      await patientContext.close();
    }
  });

  test('failure copy names a way to reach a human', async ({ browser }) => {
    // Task 15. A patient whose call failed needs a phone number, not an apology.
    const context = await browser.newContext();

    try {
      const page = await context.newPage();
      await signIn(page, api, PATIENT_PHONE);

      const token = await accessTokenFrom(context);
      const consultation = await ringing(api, token, doctorId);

      await post(api, doctor.accessToken, `/consultations/${consultation.id}/accept`);

      /*
        Kill the join, by killing the network under it.

        The join is a **server action**, so it is a POST from the browser to Next — not
        to the API — and intercepting the API route would never match.

        **Every** POST to this URL is aborted, not just the first. Server actions all
        post to the current page URL and are indistinguishable from outside, so "abort
        the first one" quietly depended on the join being the first thing to fire — and
        it stopped being that the moment phase 9 put a notification bell in the layout,
        which fetches on mount. The test failed with no obvious connection to the change
        that broke it.

        Aborting all of them is the honest simulation anyway: the patient's connection
        is down, so nothing gets through, and the error state persists.
      */
      await context.route(`**/consultations/${consultation.id}`, async (route) => {
        if (route.request().method() === 'POST') {
          await route.abort('connectionfailed');
          return;
        }
        await route.continue();
      });

      await page.goto(`/consultations/${consultation.id}`);

      const problem = page.getByTestId('call-join-error');
      await expect(problem).toBeVisible({ timeout: 20_000 });
      await expect(page.getByTestId('support-contact')).toContainText('support@dheergayush.net');
      await expect(page.getByTestId('support-contact')).toContainText('7842736777');
    } finally {
      await context.close();
    }
  });

  test('a stranger cannot watch a consultation room over the socket', async ({ browser }) => {
    // The membership check the gateway gained this phase. Naming a room must not be
    // enough to enter it, or one patient watches another patient's consultation.
    const context = await browser.newContext();

    try {
      const page = await context.newPage();
      await signIn(page, api, PATIENT_PHONE);

      const token = await accessTokenFrom(context);
      const mine = await book(api, token, doctorId);

      // A page that actually holds a socket. `/profile` mounts no realtime component
      // and therefore opens no connection — there would be nothing to test on.
      await page.goto(`/consultations/${mine.id}`);
      await waitForSocket(page);

      const refused = await page.evaluate(async (consultationId) => {
        const socket = (
          window as unknown as {
            __dgSocket: {
              emit: (e: string, p: unknown) => void;
              on: (e: string, f: (p: unknown) => void) => void;
            };
          }
        ).__dgSocket;

        return new Promise<string>((resolve) => {
          const timer = setTimeout(() => resolve('no-answer'), 5_000);
          socket.on('error', (payload) => {
            clearTimeout(timer);
            resolve((payload as { code?: string }).code ?? 'unknown');
          });
          socket.emit('consultation:watch', { consultationId });
        });
      }, '6a7415b1702acc511d7a8dc8');

      expect(refused, 'a consultation that is not yours must be refused').toBe('FORBIDDEN');

      // The party to it is allowed in — the check is a check, not a blanket refusal.
      const allowed = await page.evaluate(async (consultationId) => {
        const socket = (
          window as unknown as {
            __dgSocket: {
              emit: (e: string, p: unknown) => void;
              on: (e: string, f: (p: unknown) => void) => void;
            };
          }
        ).__dgSocket;

        return new Promise<string>((resolve) => {
          const timer = setTimeout(() => resolve('accepted'), 2_000);
          socket.on('error', (payload) => {
            clearTimeout(timer);
            resolve((payload as { code?: string }).code ?? 'unknown');
          });
          socket.emit('consultation:watch', { consultationId });
        });
      }, mine.id);

      expect(allowed).toBe('accepted');
    } finally {
      await context.close();
    }
  });
});

// -------------------------------------------------------------- browser helpers --

/**
 * Puts a signed-in session into a browser context, without driving the login UI.
 *
 * **Deliberately not the OTP flow.** `POST /auth/otp/start` is rate limited to five
 * requests per phone per fifteen minutes — correct product behaviour, and proved by
 * `phase-03.spec.ts`, which is where the login *interface* is under test. Every later
 * phase only needs a browser that is signed in, and re-driving the UI four times per
 * file spends a budget that phases 3 to 7 share. It exhausted partway through a full
 * suite run, and the symptom was a phase-6 test failing on a missing OTP field.
 *
 * This writes the same cookie the login flow would: `dg_session`, holding both tokens
 * as base64url JSON. It is also several seconds faster per context.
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

  // Land somewhere inside the app, as the real flow does, so the layout's own session
  // check has run before a test starts asserting on a page.
  await page.goto('/profile');
  await expect(page.getByTestId('profile-heading')).toBeVisible();
}

/**
 * Waits for the page's shared socket to exist.
 *
 * It is acquired asynchronously — the handshake token is fetched from
 * `/api/socket-token` first — so a component being visible does not mean the socket is
 * up yet. Only pages that mount a realtime component acquire one at all.
 */
async function waitForSocket(page: Page): Promise<void> {
  await page.waitForFunction(
    () => Boolean((window as unknown as { __dgSocket?: unknown }).__dgSocket),
    undefined,
    { timeout: 15_000 },
  );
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
