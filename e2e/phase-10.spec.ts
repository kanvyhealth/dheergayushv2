import AxeBuilder from '@axe-core/playwright';
import {
  expect,
  request,
  test,
  type APIRequestContext,
  type Page,
} from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import mongoose from 'mongoose';

import { API_URL, EMULATOR_URL, FIREBASE_PROJECT_ID, WEB_URL } from '../playwright.config';

/**
 * Phase 10 — admin, hardening and DPDP.
 *
 * The checks that carry the phase:
 *
 *   - **Analytics match a direct aggregation.** A dashboard nobody can verify is a
 *     dashboard nobody believes; the figures are checked against the same query run
 *     against MongoDB from here.
 *   - **A non-admin is refused on every `/admin` route**, enumerated from the contract
 *     rather than hand-listed, so a route added later is covered the day it appears.
 *   - **The audit log has no edit or delete affordance**, and no such path exists.
 *   - **Approving a review recomputes the rating**, and un-approving takes it back out.
 *   - **A settings change is honoured by checkout**, not just stored.
 *   - **The injection guard refuses an operator in a query string.**
 *
 * The browser half sets the session cookie directly rather than driving the login form.
 * The OTP limiter is per phone and shared across the whole suite (phase 6's lesson);
 * phase 3 is where the login UI is proved.
 */

const PATIENT_PHONE = '+919000000005';
const ADMIN_PHONE = '+919000000001';
const DOCTOR_PHONE = '+919000000002';
const SESSION_COOKIE = 'dg_session';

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

function mongoUri(): string {
  return (
    envValue('MONGODB_URI') ??
    'mongodb://localhost:27017/dheergayush?replicaSet=rs0&directConnection=true'
  );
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

  const codesResponse = await api.get(
    `${EMULATOR_URL}/emulator/v1/projects/${FIREBASE_PROJECT_ID}/verificationCodes`,
  );
  const body = (await codesResponse.json()) as {
    verificationCodes?: { phoneNumber?: string; code?: string }[];
  };
  const codes = (body.verificationCodes ?? []).filter((entry) => entry.phoneNumber === phone);

  const verified = await api.post(
    `${EMULATOR_URL}/identitytoolkit.googleapis.com/v1/accounts:signInWithPhoneNumber?key=${key}`,
    { data: { sessionInfo, code: codes[codes.length - 1]?.code } },
  );
  const { idToken } = (await verified.json()) as { idToken: string };

  const created = await api.post(`${API_URL}/v1/auth/session`, {
    data: { firebaseIdToken: idToken, consent: true },
  });
  expect(created.status()).toBe(200);

  const session = (await created.json()) as {
    accessToken: string;
    refreshToken: string;
    user: { id: string };
  };

  return {
    accessToken: session.accessToken,
    refreshToken: session.refreshToken,
    userId: session.user.id,
  };
}

function auth(token: string): { Authorization: string } {
  return { Authorization: `Bearer ${token}` };
}

/* eslint-disable @typescript-eslint/no-explicit-any */
async function get(
  api: APIRequestContext,
  token: string | null,
  path: string,
): Promise<{ status: number; body: any }> {
  const response = await api.get(`${API_URL}/v1${path}`, {
    ...(token ? { headers: auth(token) } : {}),
  });
  return { status: response.status(), body: await response.json().catch(() => null) };
}

async function post(
  api: APIRequestContext,
  token: string | null,
  path: string,
  data?: unknown,
): Promise<{ status: number; body: any }> {
  const response = await api.post(`${API_URL}/v1${path}`, {
    ...(token ? { headers: auth(token) } : {}),
    ...(data === undefined ? {} : { data }),
  });
  return { status: response.status(), body: await response.json().catch(() => null) };
}

async function patch(
  api: APIRequestContext,
  token: string,
  path: string,
  data: unknown,
): Promise<{ status: number; body: any }> {
  const response = await api.patch(`${API_URL}/v1${path}`, { headers: auth(token), data });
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

/** Sets the session cookie rather than spending the shared OTP budget. See phase 6. */
async function signIn(page: Page, session: Session): Promise<void> {
  const { origin } = new URL(WEB_URL);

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
}

/**
 * Every path under `/admin` the contract declares, with its method.
 *
 * Read from the OpenAPI document rather than hand-listed, so an `/admin` route added in
 * a later change is covered by the authorization test the day it appears rather than
 * the day somebody remembers to add it here.
 */
function adminRoutesFromContract(): { method: string; path: string }[] {
  const yaml = readFileSync(
    resolve(__dirname, '..', 'packages', 'contracts', 'openapi.yaml'),
    'utf8',
  );

  const routes: { method: string; path: string }[] = [];
  let current: string | null = null;

  for (const line of yaml.split('\n')) {
    const pathMatch = /^ {2}(\/\S+):\s*$/.exec(line);
    if (pathMatch) {
      current = pathMatch[1] ?? null;
      continue;
    }

    const methodMatch = /^ {4}(get|post|put|patch|delete):\s*$/.exec(line);
    if (methodMatch && current?.startsWith('/admin')) {
      routes.push({ method: (methodMatch[1] ?? 'get').toUpperCase(), path: current });
    }
  }

  return routes;
}

/**
 * A completed consultation for this patient, inserted directly.
 *
 * Driving one through the real state machine means a doctor accepting, both sides
 * joining and one of them ending the call — which phases 5 and 6 already prove, at the
 * cost of thirty seconds and a Socket.io connection per test. Nothing under test here
 * depends on *how* the consultation reached `completed`, only that it is there.
 *
 * Written as a fixture rather than assumed from the seed: `pnpm seed` clears
 * `consultations`, so a test that relied on one being present passed or failed
 * depending on whether somebody had run the phase-5 suite recently. That is exactly
 * the kind of order dependence that makes a suite stop being trusted.
 */
async function completedConsultation(
  db: mongoose.Connection,
  patientId: string,
): Promise<{ id: mongoose.Types.ObjectId; doctorId: mongoose.Types.ObjectId }> {
  const doctor = await db
    .collection('doctorProfiles')
    .findOne({ 'verification.status': 'verified' });

  expect(doctor, 'the seed needs at least one verified doctor').toBeTruthy();

  const endedAt = new Date(Date.now() - 3_600_000);

  const result = await db.collection('consultations').insertOne({
    patientId: new mongoose.Types.ObjectId(patientId),
    doctorId: doctor?._id,
    type: 'instant',
    status: 'completed',
    roomId: `e2e-${Date.now()}`,
    paymentId: null,
    followUpPlanId: null,
    refundId: null,
    symptoms: 'e2e fixture',
    reportIds: [],
    scheduledAt: null,
    timestamps: {
      ringingAt: endedAt,
      acceptedAt: endedAt,
      joinedAt: endedAt,
      endedAt,
    },
    participants: {
      patientJoinedAt: endedAt,
      doctorJoinedAt: endedAt,
      patientLeftAt: endedAt,
      doctorLeftAt: endedAt,
      patientLastSeenAt: endedAt,
      doctorLastSeenAt: endedAt,
    },
    failureReason: null,
    cancelledBy: null,
    snapshot: {
      doctorName: 'Fixture',
      doctorRegNo: String(doctor?.['registrationNumber'] ?? 'FIXTURE'),
      fee: 49_900,
    },
    createdAt: endedAt,
    updatedAt: endedAt,
  });

  return { id: result.insertedId, doctorId: doctor?._id as mongoose.Types.ObjectId };
}

// ------------------------------------------------------------------ the spec --

test.describe('phase 10 — admin, hardening and DPDP', () => {
  let api: APIRequestContext;
  let patient: Session;
  let admin: Session;
  let doctor: Session;
  let db: mongoose.Connection;

  test.beforeAll(async () => {
    api = await request.newContext();
    patient = await sessionFor(api, PATIENT_PHONE);
    admin = await sessionFor(api, ADMIN_PHONE);
    doctor = await sessionFor(api, DOCTOR_PHONE);

    db = mongoose.createConnection(mongoUri(), { serverSelectionTimeoutMS: 5_000 });
    await db.asPromise();
  });

  test.afterAll(async () => {
    await db?.close().catch(() => undefined);
    await api.dispose();
  });

  // ---------------------------------------------------------- authorization --

  /**
   * The check the phase asks for by name, and the reason the route list is derived.
   *
   * `@Roles('admin')` sits on the controller class, so this passing today says the
   * decorator is there. Enumerating from the contract is what makes it keep saying so.
   */
  test('a non-admin is refused on every /admin route in the contract', async () => {
    const routes = adminRoutesFromContract();
    expect(routes.length, 'the contract scan found nothing — it is broken').toBeGreaterThan(15);

    const refused: string[] = [];

    for (const route of routes) {
      // A concrete id so the failure is authorization rather than a bad path param.
      const path = route.path.replace(/\{[^}]+\}/g, '6a7415b1702acc511d7a8dc8');

      const response = await api.fetch(`${API_URL}/v1${path}`, {
        method: route.method,
        headers: auth(patient.accessToken),
        ...(route.method === 'GET' || route.method === 'DELETE' ? {} : { data: {} }),
      });

      if (response.status() !== 403) {
        refused.push(`${route.method} ${route.path} → ${response.status()}`);
      }
    }

    expect(refused, `these did not answer 403 to a patient:\n${refused.join('\n')}`).toEqual([]);
  });

  test('a doctor is refused too — admin is not the top of a ladder', async () => {
    const response = await get(api, doctor.accessToken, '/admin/dashboard');
    expect(response.status).toBe(403);
  });

  // --------------------------------------------------------------- analytics --

  /**
   * The figures are checked against the same aggregation run directly.
   *
   * Comparing the endpoint to itself would prove nothing. This runs the query the
   * screen claims to be showing and asserts the two agree — which is the only version
   * of this test that would catch a `$match` that quietly dropped a status.
   */
  test('revenue analytics match a direct aggregation', async () => {
    const to = new Date();
    const from = new Date(to.getTime() - 30 * 86_400_000);

    const report = await get(
      api,
      admin.accessToken,
      `/admin/analytics/revenue?from=${from.toISOString()}&to=${to.toISOString()}`,
    );
    expect(report.status).toBe(200);

    const [direct] = await db
      .collection('orders')
      .aggregate<{ total: number }>([
        {
          $match: {
            createdAt: { $gte: from, $lte: to },
            status: { $ne: 'pending_payment' },
          },
        },
        { $group: { _id: null, total: { $sum: '$amounts.grandTotal' } } },
      ])
      .toArray();

    expect(report.body.total).toBe(direct?.total ?? 0);

    // And the headline equals the series, so the chart and the number cannot diverge.
    const seriesTotal = report.body.series.reduce(
      (sum: number, point: { value: number }) => sum + point.value,
      0,
    );
    expect(seriesTotal).toBe(report.body.total);
  });

  test('the consultation funnel is cumulative, not a status census', async () => {
    const report = await get(api, admin.accessToken, '/admin/analytics/consultations');
    expect(report.status).toBe(200);

    const points = Object.fromEntries(
      report.body.series.map((point: { label: string; value: number }) => [
        point.label,
        point.value,
      ]),
    );

    // A completed consultation also rang and was also accepted. If these were counts of
    // the *current* status, `ringing` would be near zero on a healthy day and every
    // stage would be smaller than the one after it at least sometimes.
    expect(points['booked']).toBeGreaterThanOrEqual(points['ringing']);
    expect(points['ringing']).toBeGreaterThanOrEqual(points['accepted']);
    expect(points['accepted']).toBeGreaterThanOrEqual(points['completed']);

    const bookedDirect = await db.collection('consultations').countDocuments({
      createdAt: { $gte: new Date(Date.now() - 30 * 86_400_000) },
    });
    expect(points['booked']).toBe(bookedDirect);
  });

  test('a reversed date range is refused rather than answered with an empty chart', async () => {
    const response = await get(
      api,
      admin.accessToken,
      '/admin/analytics/revenue?from=2026-08-01T00:00:00Z&to=2026-01-01T00:00:00Z',
    );

    expect(response.status).toBe(400);
  });

  // ------------------------------------------------------------- force-end --

  /**
   * Force-ending goes to `failed`, not `completed`.
   *
   * `completed` is a clinical record and is outside `REFUNDABLE_STATUSES`, so marking a
   * force-ended call complete would both falsify the record and silently deny the
   * refund. This asserts the status and the audit row.
   */
  test('force-ending a live consultation fails it and records who did it', async () => {
    // Its own fixture, moved to `in_call`. Depending on the seed having a live call
    // would make this pass or fail on whether somebody had run phase 6 recently.
    const fixture = await completedConsultation(db, patient.userId);
    await db
      .collection('consultations')
      .updateOne({ _id: fixture.id }, { $set: { status: 'in_call' } });

    const response = await post(
      api,
      admin.accessToken,
      `/admin/consultations/${fixture.id.toString()}/force-end`,
      { note: 'e2e: stuck with no heartbeat' },
    );

    expect(response.status, JSON.stringify(response.body)).toBe(200);
    // `failed`, not `completed`. A force-ended call did not happen as sold, and
    // `completed` is outside REFUNDABLE_STATUSES — it would silently deny the refund.
    expect(response.body.status).toBe('failed');

    const entry = await db.collection('auditLogs').findOne(
      { entityId: fixture.id, action: 'consultation.force_ended' },
      { sort: { createdAt: -1 } },
    );

    expect(entry, 'a force-end must be auditable').toBeTruthy();
    expect(entry?.['actorRole']).toBe('admin');
    expect(entry?.['before']).toMatchObject({ status: 'in_call' });

    // And a completed consultation is a clinical record: the same endpoint refuses it.
    const done = await completedConsultation(db, patient.userId);
    const refused = await post(
      api,
      admin.accessToken,
      `/admin/consultations/${done.id.toString()}/force-end`,
      { note: 'should be refused' },
    );

    expect(refused.status).toBe(409);
  });

  // --------------------------------------------------------------- reviews --

  /**
   * Approving a review recomputes the rating from the whole approved set.
   *
   * The rating is recomputed rather than incremented precisely so that the second half
   * of this test — rejecting it again — takes the stars back out. An incremental
   * implementation passes the first assertion and fails the second.
   */
  test('approving a review recomputes the rating, and rejecting it undoes that', async () => {
    const fixture = await completedConsultation(db, patient.userId);
    const doctorId = fixture.doctorId;

    const created = await post(
      api,
      patient.accessToken,
      `/consultations/${fixture.id.toString()}/review`,
      { rating: 5, text: 'Careful and unhurried.' },
    );

    expect(created.status, JSON.stringify(created.body)).toBe(201);
    expect(created.body.status, 'nothing is visible before moderation').toBe('pending');

    const before = await db.collection('doctorProfiles').findOne({ _id: doctorId });

    const approved = await patch(api, admin.accessToken, `/admin/reviews/${created.body.id}`, {
      status: 'approved',
    });
    expect(approved.status, JSON.stringify(approved.body)).toBe(200);

    const after = await db.collection('doctorProfiles').findOne({ _id: doctorId });

    /*
      Asserted against the approved set, not as `before + 1`.

      The delta version is what this test said first, and it failed — because the seed
      used to write `{ average: 4.8, count: 132 }` with no review rows behind it. The
      recompute replaced the invented figure with the true one and the count went *down*.
      The seed now derives the rating from the reviews it inserts, but the invariant
      worth asserting is the one that holds regardless: the stored rating equals the
      aggregate over the approved reviews.
    */
    const approvedReviews = await db
      .collection('reviews')
      .find({ doctorId, status: 'approved' })
      .toArray();

    const mean =
      approvedReviews.reduce((sum, row) => sum + (row['rating'] as number), 0) /
      approvedReviews.length;

    expect((after?.['rating'] as { count: number }).count).toBe(approvedReviews.length);
    expect((after?.['rating'] as { average: number }).average).toBe(Math.round(mean * 10) / 10);

    // The new review is in that set, so the approval did something.
    expect(approvedReviews.some((row) => row['_id'].toString() === created.body.id)).toBe(true);
    expect((after?.['rating'] as { count: number }).count).toBe(
      (before?.['rating'] as { count: number }).count + 1,
    );

    // Now take it back. This is what an incremental implementation gets wrong.
    const rejected = await patch(api, admin.accessToken, `/admin/reviews/${created.body.id}`, {
      status: 'rejected',
      note: 'e2e: withdrawing',
    });
    expect(rejected.status).toBe(200);

    const undone = await db.collection('doctorProfiles').findOne({ _id: doctorId });
    expect((undone?.['rating'] as { count: number }).count).toBe(
      (before?.['rating'] as { count: number }).count,
    );
  });

  test('a patient cannot review the same consultation twice', async () => {
    const fixture = await completedConsultation(db, patient.userId);

    const first = await post(
      api,
      patient.accessToken,
      `/consultations/${fixture.id.toString()}/review`,
      { rating: 4 },
    );
    expect(first.status, JSON.stringify(first.body)).toBe(201);

    const second = await post(
      api,
      patient.accessToken,
      `/consultations/${fixture.id.toString()}/review`,
      { rating: 1 },
    );

    // A unique index, not a count query. Two taps on a slow connection are two inserts.
    expect(second.status).toBe(409);
  });

  test('only approved reviews are public', async () => {
    const fixture = await completedConsultation(db, patient.userId);

    const created = await post(
      api,
      patient.accessToken,
      `/consultations/${fixture.id.toString()}/review`,
      { rating: 2, text: 'PENDING-MARKER-SHOULD-NOT-BE-PUBLIC' },
    );
    expect(created.status, JSON.stringify(created.body)).toBe(201);

    const publicList = await get(api, null, `/doctors/${fixture.doctorId.toString()}/reviews`);

    expect(publicList.status).toBe(200);
    expect(JSON.stringify(publicList.body)).not.toContain('PENDING-MARKER');
  });

  // -------------------------------------------------------------- settings --

  /**
   * A settings change has to be *honoured*, not merely stored.
   *
   * The free-delivery threshold is read by the checkout quote. Asserting the PUT
   * returned the new value would pass even if nothing downstream ever read it — which
   * is exactly the bug a settings screen invites.
   */
  test('changing the free-delivery threshold changes what checkout quotes', async () => {
    const original = (await get(api, admin.accessToken, '/admin/settings')).body;
    const addressId = (await get(api, patient.accessToken, '/me/addresses')).body.data[0].id;

    // Make sure there is something in the basket to quote against.
    const product = (await get(api, null, '/public/products/triphala-churna')).body;
    await post(api, patient.accessToken, '/cart/items', { productId: product.id, quantity: 1 });

    /*
      No polling, deliberately.

      `SettingsService` caches for a minute but calls `invalidate()` on every write, so
      the change is visible on the very next read. Polling here would hide a regression
      that removed the invalidation — the test would go green sixty seconds later and
      nobody would notice the admin screen had started lying for a minute after a save.
    */
    try {
      // Threshold above the basket: delivery is charged.
      await put(api, admin.accessToken, '/admin/settings', {
        freeDeliveryThreshold: 10_000_000,
        deliveryFee: 5_000,
      });

      const charged = await post(api, patient.accessToken, '/checkout/quote', { addressId });
      expect(charged.status, JSON.stringify(charged.body)).toBe(200);
      expect(charged.body.amounts.deliveryFee).toBe(5_000);

      // Threshold below the basket: delivery is free.
      await put(api, admin.accessToken, '/admin/settings', { freeDeliveryThreshold: 1 });

      const free = await post(api, patient.accessToken, '/checkout/quote', { addressId });
      expect(free.body.amounts.deliveryFee).toBe(0);
    } finally {
      await put(api, admin.accessToken, '/admin/settings', {
        freeDeliveryThreshold: original.freeDeliveryThreshold,
        deliveryFee: original.deliveryFee,
      });
    }
  });

  test('the emergency disclaimer cannot be softened from the settings screen', async () => {
    // Regulatory copy under the Telemedicine Practice Guidelines. Refused, not silently
    // dropped — a 200 that changed nothing would be worse than an error.
    const response = await put(api, admin.accessToken, '/admin/settings', {
      emergencyDisclaimer: 'Call us if you feel unwell.',
    });

    expect(response.status).toBe(400);
  });

  test('a settings change is audited with before and after', async () => {
    const original = (await get(api, admin.accessToken, '/admin/settings')).body;

    try {
      await put(api, admin.accessToken, '/admin/settings', { supportPhone: '+91 9999900000' });

      const entry = await db
        .collection('auditLogs')
        .findOne({ action: 'settings.updated' }, { sort: { createdAt: -1 } });

      expect(entry).toBeTruthy();
      expect(entry?.['after']).toMatchObject({ supportPhone: '+91 9999900000' });
      // Only what changed, so the row is readable.
      expect(Object.keys(entry?.['after'] as object)).toEqual(['supportPhone']);
    } finally {
      await put(api, admin.accessToken, '/admin/settings', {
        supportPhone: original.supportPhone,
      });
    }
  });

  // -------------------------------------------------------------- hardening --

  test('an operator smuggled into a query string is refused', async () => {
    // What Express parses `?category[$ne]=churna` into. Without the guard this reaches
    // a Mongoose filter and runs as an operator.
    const injected = await api.get(
      `${API_URL}/v1/public/products?category%5B%24ne%5D=churna`,
    );
    expect(injected.status()).toBe(400);

    const regex = await api.get(`${API_URL}/v1/public/products?q%5B%24regex%5D=.%2A`);
    expect(regex.status()).toBe(400);

    // And an ordinary query still works, which is the half that makes the guard usable.
    const normal = await api.get(`${API_URL}/v1/public/products?q=triphala`);
    expect(normal.status()).toBe(200);
  });

  test('an operator key in a body is refused at any depth', async () => {
    const response = await post(api, patient.accessToken, '/cart/items', {
      productId: { $ne: null },
      quantity: 1,
    });

    expect(response.status).toBe(400);
  });

  test('security headers are set', async () => {
    const response = await api.get(`${API_URL}/v1/health`);
    const headers = response.headers();

    expect(headers['x-content-type-options']).toBe('nosniff');
    expect(headers['x-frame-options']).toBeTruthy();
    expect(headers['strict-transport-security']).toContain('max-age=');
    // Helmet removes this; an API advertising its framework helps nobody but a scanner.
    expect(headers['x-powered-by']).toBeUndefined();
  });

  // ------------------------------------------------------------------ DPDP --

  test('the data export carries every section and no bare file bytes', async () => {
    const response = await get(api, patient.accessToken, '/me/data-export');
    expect(response.status).toBe(200);

    for (const section of [
      'profile',
      'addresses',
      'consent',
      'consultations',
      'prescriptions',
      'reports',
      'orders',
      'notifications',
      'files',
    ]) {
      expect(response.body, `the export is missing ${section}`).toHaveProperty(section);
    }

    expect(response.body.retentionNotice).toContain('Telemedicine Practice Guidelines');

    // Files are links with an expiry, not inlined bytes.
    for (const file of response.body.files) {
      expect(file.downloadUrl).toMatch(/^https?:\/\//);
      expect(file.expiresAt).toBeTruthy();
      expect(JSON.stringify(file)).not.toContain('base64');
    }
  });

  test('an erasure request is recorded, not executed, and can be withdrawn', async () => {
    // Clear anything a previous run left open.
    await api.delete(`${API_URL}/v1/me/deletion-request`, { headers: auth(patient.accessToken) });

    const created = await post(api, patient.accessToken, '/me/deletion-request', {
      confirm: true,
      reason: 'e2e',
    });

    // 409 is a legitimate outcome: the seeded patient has consultations and orders in
    // flight, and refusing then is the documented behaviour rather than a failure.
    expect([201, 409]).toContain(created.status);

    if (created.status === 409) {
      expect(created.body.error.message).toMatch(/consultation|order/i);
      return;
    }

    expect(created.body.status).toBe('pending');
    expect(created.body.retentionNotice).toBeTruthy();

    // The account still works — recording a request must not disable anything.
    const stillFine = await get(api, patient.accessToken, '/me/profile');
    expect(stillFine.status).toBe(200);

    const withdrawn = await api.delete(`${API_URL}/v1/me/deletion-request`, {
      headers: auth(patient.accessToken),
    });
    expect(withdrawn.status()).toBe(200);
  });

  test('confirm:false is refused — erasure is not a mis-click', async () => {
    const response = await post(api, patient.accessToken, '/me/deletion-request', {
      confirm: false,
    });

    expect(response.status).toBe(400);
  });

  // ---------------------------------------------------------------- the SEO --

  test('robots.txt keeps crawlers out of the private routes', async () => {
    const response = await api.get(`${WEB_URL}/robots.txt`);
    expect(response.status()).toBe(200);

    const text = await response.text();

    for (const path of ['/admin/', '/consultations/', '/prescriptions/', '/orders/']) {
      expect(text, `${path} must be disallowed`).toContain(`Disallow: ${path}`);
    }

    expect(text).toContain('Sitemap:');
  });

  test('the sitemap lists the public pages and real products', async () => {
    const response = await api.get(`${WEB_URL}/sitemap.xml`);
    expect(response.status()).toBe(200);

    const xml = await response.text();

    expect(xml).toContain('/doctors');
    expect(xml).toContain('/store');
    expect(xml).toContain('/store/triphala-churna');

    // And nothing private. A sitemap advertising an admin URL undoes the robots file.
    expect(xml).not.toContain('/admin');
    expect(xml).not.toContain('/cart');
  });

  test('the product page carries structured data a validator would accept', async ({ page }) => {
    await page.goto('/store/triphala-churna');

    const blocks = await page.locator('script[type="application/ld+json"]').allTextContents();
    const product = blocks.map((raw) => JSON.parse(raw)).find((data) => data['@type'] === 'Product');

    expect(product, 'no Product block on the PDP').toBeTruthy();
    expect(product.offers.priceCurrency).toBe('INR');
    // A decimal string in rupees, not paise. `126` here would be off by a hundred.
    expect(product.offers.price).toMatch(/^\d+\.\d{2}$/);
    expect(product.offers.availability).toContain('schema.org/');
  });

  test('the doctor page carries a Physician block with the registration number', async ({
    page,
  }) => {
    const doctors = await get(api, null, '/public/doctors?limit=1');
    const first = doctors.body.data[0];

    await page.goto(`/doctors/${first.id}`);

    const blocks = await page.locator('script[type="application/ld+json"]').allTextContents();
    const physician = blocks
      .map((raw) => JSON.parse(raw))
      .find((data) => data['@type'] === 'Physician');

    expect(physician).toBeTruthy();
    expect(physician.identifier.value).toBe(first.registrationNumber);

    // Invalid markup, and misleading: 0/5 on an unreviewed doctor is worse than none.
    if (first.rating.count === 0) {
      expect(physician.aggregateRating).toBeUndefined();
    }
  });

  // ------------------------------------------------------------ the screens --

  test('a patient gets 404 on the admin screens, not a 403 that confirms they exist', async ({
    page,
  }) => {
    await signIn(page, patient);

    const response = await page.goto('/admin');
    expect(response?.status()).toBe(404);
  });

  test('the admin screens render and the audit log offers no way to change it', async ({
    page,
  }) => {
    await signIn(page, admin);

    await page.goto('/admin');
    await expect(page.getByTestId('tile-consultations')).toBeVisible();
    await expect(page.getByTestId('tile-revenue')).toBeVisible();

    await page.goto('/admin/audit');
    await expect(page.getByTestId('audit-append-only')).toBeVisible();

    /*
      No affordance to edit or delete an entry (task 1).

      Checked as "no such control exists on the page" rather than "the delete button is
      hidden", because the requirement is that the capability is absent — and it is:
      `AuditService` exposes `record()` and nothing else, and no route accepts a write
      to `auditLogs`.
    */
    const buttons = await page.getByRole('button').allInnerTexts();
    const dangerous = buttons.filter((label) => /delete|remove|edit|amend/i.test(label));
    expect(dangerous, `the audit log must offer no way to change it: ${dangerous}`).toEqual([]);
  });

  test('the settings screen shows the disclaimer without offering to edit it', async ({ page }) => {
    await signIn(page, admin);
    await page.goto('/admin/settings');

    await expect(page.getByTestId('emergency-disclaimer')).toBeVisible();

    // Every editable field is an input; the disclaimer is not one of them.
    const disclaimer = page.getByTestId('emergency-disclaimer');
    expect(await disclaimer.evaluate((node) => node.tagName)).toBe('P');
  });

  /**
   * axe on every admin page.
   *
   * These are dense, table-heavy screens with a control in most cells, which is exactly
   * the shape that produces unlabelled inputs — the reason `labelHidden` keeps the label
   * in the accessibility tree rather than removing it.
   */
  for (const path of [
    '/admin',
    '/admin/consultations',
    '/admin/doctors',
    '/admin/orders',
    '/admin/products',
    '/admin/reviews',
    '/admin/analytics',
    '/admin/audit',
    '/admin/privacy',
    '/admin/settings',
  ]) {
    test(`axe reports zero violations on ${path}`, async ({ page }) => {
      await signIn(page, admin);
      await page.goto(path);
      await page.evaluate(() => document.fonts.ready);

      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze();

      if (results.violations.length > 0) {
        console.error(
          results.violations
            .map(
              (violation) =>
                `${violation.id} (${violation.impact}): ${violation.help}\n` +
                violation.nodes.map((node) => `    ${node.target.join(' ')}`).join('\n'),
            )
            .join('\n\n'),
        );
      }

      expect(results.violations.map((violation) => violation.id)).toEqual([]);
    });
  }
});
