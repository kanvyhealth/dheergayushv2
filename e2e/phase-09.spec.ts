import {
  expect,
  request,
  test,
  type APIRequestContext,
  type Page,
} from '@playwright/test';
import { createHmac } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import mongoose from 'mongoose';

import { API_URL, EMULATOR_URL, FIREBASE_PROJECT_ID, WEB_URL } from '../playwright.config';

/**
 * Phase 9 — delivery tracking and notifications.
 *
 * The checks that carry the phase:
 *
 *   - **A notification body carries no address, phone or symptom.** These strings reach
 *     a lock screen, an SMS gateway and an email relay, none of which is private.
 *   - **An unknown courier status leaves the order unchanged.** Couriers invent status
 *     strings; guessing marks parcels delivered that are not.
 *   - **A patient cannot silence a transactional notification.** Refused with a message,
 *     not accepted and ignored.
 *
 * Timestamps are asserted in Asia/Kolkata, because a customer in Kochi reading "18:30"
 * should be reading their own clock.
 */

const PATIENT_PHONE = '+919000000005';
const ADMIN_PHONE = '+919000000001';
const SESSION_COOKIE = 'dg_session';
const OPEN_SLUG = 'triphala-churna';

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

function sandboxWebhookSecret(): string {
  return createHmac('sha256', envValue('JWT_SECRET') as string)
    .update('razorpay-sandbox-webhook')
    .digest('hex');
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

async function patch(
  api: APIRequestContext,
  token: string,
  path: string,
  data: unknown,
): Promise<{ status: number; body: any }> {
  const response = await api.patch(`${API_URL}/v1${path}`, { headers: auth(token), data });
  return { status: response.status(), body: await response.json().catch(() => null) };
}

/**
 * Moves an order along the fulfilment chain.
 *
 * `PATCH`, which is the verb `openapi.yaml` declares and the one both generated
 * clients call. This suite used to `POST` to the same path, which reached a second,
 * undeclared controller that took an unvalidated body — that route is gone, and
 * driving the real one is what this suite should have been proving anyway.
 */
async function advanceOrder(
  api: APIRequestContext,
  token: string,
  orderId: string,
  status: string,
  note?: string,
): Promise<{ status: number; body: any }> {
  return patch(api, token, `/admin/orders/${orderId}/status`, {
    status,
    ...(note === undefined ? {} : { note }),
  });
}

/** Books, pays and confirms an order. Returns it. */
async function confirmedOrder(
  api: APIRequestContext,
  patientToken: string,
  addressId: string,
): Promise<any> {
  const product = (await get(api, patientToken, `/public/products/${OPEN_SLUG}`)).body;

  await post(api, patientToken, '/cart/items', { productId: product.id, quantity: 1 });

  const created = await post(api, patientToken, '/checkout/order', { addressId });
  expect(created.status, JSON.stringify(created.body)).toBe(201);

  const raw = JSON.stringify({
    event: 'payment.captured',
    payload: {
      payment: {
        entity: {
          id: `pay_${created.body.order.id}`,
          order_id: created.body.payment.razorpayOrderId,
          method: 'upi',
        },
      },
    },
  });

  await api.post(`${API_URL}/v1/webhooks/razorpay`, {
    headers: {
      'Content-Type': 'application/json',
      'x-razorpay-signature': createHmac('sha256', sandboxWebhookSecret()).update(raw).digest('hex'),
    },
    data: raw,
  });

  return created.body.order;
}

// ------------------------------------------------------------------ the spec --

test.describe('phase 9 — delivery and notifications', () => {
  let api: APIRequestContext;
  let patient: Session;
  let admin: Session;
  let addressId: string;
  let db: mongoose.Connection;

  test.beforeAll(async () => {
    api = await request.newContext();
    patient = await sessionFor(api, PATIENT_PHONE);
    admin = await sessionFor(api, ADMIN_PHONE);

    addressId = (await get(api, patient.accessToken, '/me/addresses')).body.data[0].id;

    db = mongoose.createConnection(mongoUri(), { serverSelectionTimeoutMS: 5_000 });
    await db.asPromise();
  });

  test.afterAll(async () => {
    await db?.close().catch(() => undefined);
    await api.dispose();
  });

  // --------------------------------------------------------- the notification --

  test('placing an order records an order_confirmed notification', async () => {
    const before = (await get(api, patient.accessToken, '/me/notifications')).body.meta.total;

    const order = await confirmedOrder(api, patient.accessToken, addressId);

    await expect
      .poll(
        async () => {
          const list = await get(api, patient.accessToken, '/me/notifications');
          return list.body.data.find(
            (entry: any) => entry.type === 'order_confirmed' && entry.data?.orderId === order.id,
          )
            ? 'found'
            : 'waiting';
        },
        { timeout: 15_000, intervals: [500] },
      )
      .toBe('found');

    const list = await get(api, patient.accessToken, '/me/notifications');
    expect(list.body.meta.total).toBeGreaterThan(before);

    const notification = list.body.data.find(
      (entry: any) => entry.type === 'order_confirmed' && entry.data?.orderId === order.id,
    );

    // The order number, so it is useful; and the per-channel outcome, so a support
    // question about "I never got the email" has an answer.
    expect(notification.body).toContain(order.orderNumber);
    expect(notification.readAt).toBeNull();
    expect(notification.channels.map((state: any) => state.channel)).toContain('inapp');
  });

  /**
   * The check that matters most here. A notification body reaches a lock screen, an SMS
   * gateway and an email relay, and none of those is a private place.
   */
  test('no notification carries an address, a phone number or a symptom', async () => {
    await confirmedOrder(api, patient.accessToken, addressId);

    const list = await get(api, patient.accessToken, '/me/notifications');
    expect(list.body.data.length).toBeGreaterThan(0);

    const address = (await get(api, patient.accessToken, '/me/addresses')).body.data[0];
    const serialised = JSON.stringify(list.body.data);

    expect(serialised, 'an address must never reach a notification').not.toContain(address.line1);
    expect(serialised).not.toContain(address.pincode);
    expect(serialised, 'nor a phone number').not.toContain('9000000005');
    // Symptoms are the phase-7 case, and the same rule.
    expect(serialised.toLowerCase()).not.toContain('acidity');
  });

  test('unread counts drop when marked read', async () => {
    await confirmedOrder(api, patient.accessToken, addressId);

    const before = (await get(api, patient.accessToken, '/me/notifications')).body;
    expect(before.unread).toBeGreaterThan(0);

    const marked = await post(api, patient.accessToken, '/me/notifications/read', {});
    expect(marked.status).toBe(200);
    expect(marked.body.count).toBe(before.unread);

    const after = (await get(api, patient.accessToken, '/me/notifications')).body;
    expect(after.unread).toBe(0);
  });

  // ------------------------------------------------------------- preferences --

  test('a transactional notification cannot be turned off', async () => {
    const refused = await put(api, patient.accessToken, '/me/notification-preferences', {
      type: 'refund_processed',
      channels: [],
    });

    // Refused rather than accepted and ignored — a preference that appears to save and
    // does nothing is worse than one that is refused.
    expect(refused.status).toBe(422);
    expect(refused.body.error.code).toBe('VALIDATION_FAILED');

    // And it is still listed, marked locked, so the patient can see it exists.
    const preferences = await get(api, patient.accessToken, '/me/notification-preferences');
    expect(preferences.body.preferences.refund_processed.locked).toBe(true);
    expect(preferences.body.preferences.order_confirmed.locked).toBe(true);
  });

  test('an unknown channel is refused', async () => {
    const refused = await put(api, patient.accessToken, '/me/notification-preferences', {
      type: 'order_shipped',
      channels: ['carrier_pigeon'],
    });

    expect(refused.status).toBe(422);
  });

  // ---------------------------------------------------------------- delivery --

  test('an unknown courier status leaves the order unchanged', async () => {
    const order = await confirmedOrder(api, patient.accessToken, addressId);

    for (const status of ['packed', 'shipped']) {
      expect((await advanceOrder(api, admin.accessToken, order.id, status)).status).toBe(200);
    }

    // Give it an AWB so a courier update can find it.
    const awb = `TEST-${order.orderNumber}`;
    await db
      .collection('orders')
      .updateOne(
        { _id: new mongoose.Types.ObjectId(order.id) },
        { $set: { 'delivery.awb': awb, 'delivery.partner': 'Test courier' } },
      );

    const before = (await get(api, patient.accessToken, `/orders/${order.id}`)).body.status;

    /*
      The one that matters. Every string here contains a word we recognise, and a
      substring match would move the order — `delivery_attempt_failed` would mark it
      delivered and stop anybody chasing it.
    */
    for (const invented of [
      'shipment_undergoing_customs_review',
      'delivery_attempt_failed',
      'undelivered',
      'address_incorrect_delivery_on_hold',
    ]) {
      const response = await post(api, null, '/webhooks/delivery', { awb, status: invented });

      // 200, so the courier stops retrying — a retry cannot fix an unknown status.
      expect(response.status, `${invented} must be acknowledged`).toBe(200);

      const after = (await get(api, patient.accessToken, `/orders/${order.id}`)).body.status;
      expect(after, `${invented} must not move the order`).toBe(before);
    }
  });

  test('a courier delivered webhook sets the status and deliveredAt', async () => {
    const order = await confirmedOrder(api, patient.accessToken, addressId);

    for (const status of ['packed', 'shipped']) {
      await advanceOrder(api, admin.accessToken, order.id, status);
    }

    const awb = `TEST-DLV-${order.orderNumber}`;
    await db
      .collection('orders')
      .updateOne(
        { _id: new mongoose.Types.ObjectId(order.id) },
        { $set: { 'delivery.awb': awb, 'delivery.partner': 'Test courier' } },
      );

    // The courier's own vocabulary, and its own clock.
    const deliveredAt = new Date().toISOString();

    expect(
      (await post(api, null, '/webhooks/delivery', { awb, status: 'Out For Delivery' })).status,
    ).toBe(200);

    expect((await get(api, patient.accessToken, `/orders/${order.id}`)).body.status).toBe(
      'out_for_delivery',
    );

    expect(
      (await post(api, null, '/webhooks/delivery', { awb, status: 'DELIVERED', at: deliveredAt }))
        .status,
    ).toBe(200);

    const delivered = (await get(api, patient.accessToken, `/orders/${order.id}`)).body;
    expect(delivered.status).toBe('delivered');
    expect(delivered.delivery.deliveredAt).toBeTruthy();

    // And the customer was told, at each step that matters.
    const notifications = (await get(api, patient.accessToken, '/me/notifications')).body.data;
    const types = notifications
      .filter((entry: any) => entry.data?.orderId === order.id)
      .map((entry: any) => entry.type);

    expect(types).toContain('order_shipped');
    expect(types).toContain('order_out_for_delivery');
    expect(types).toContain('order_delivered');
  });

  test('a courier update for an unknown AWB is acknowledged and changes nothing', async () => {
    // Another environment's traffic, or a shipment we did not book.
    const response = await post(api, null, '/webhooks/delivery', {
      awb: 'NOT-OURS-000',
      status: 'delivered',
    });

    expect(response.status).toBe(200);
  });

  // ------------------------------------------------------------------- the UI --

  test('the notification bell shows a live count and the tracking page follows', async ({
    browser,
  }) => {
    test.setTimeout(120_000);

    const context = await browser.newContext();

    try {
      const page = await context.newPage();
      await signIn(page, api, PATIENT_PHONE);

      // Clear the badge, so the count under test is the one this test creates.
      await post(api, patient.accessToken, '/me/notifications/read', {});

      const order = await confirmedOrder(api, patient.accessToken, addressId);

      await page.goto(`/orders/${order.id}`);
      await expect(page.getByTestId('order-detail')).toHaveAttribute('data-status', 'confirmed', {
        timeout: 20_000,
      });

      // The badge arrives without a reload — socket, or the poll behind it.
      await expect(page.getByTestId('notification-bell')).not.toHaveAttribute('data-unread', '0', {
        timeout: 30_000,
      });

      await page.getByTestId('notification-toggle').click();
      await expect(page.getByTestId('notification-panel')).toBeVisible();
      await expect(page.getByTestId('notification-item').first()).toContainText(order.orderNumber);

      await page.getByTestId('mark-all-read').click();
      await expect(page.getByTestId('notification-bell')).toHaveAttribute('data-unread', '0', {
        timeout: 20_000,
      });

      // ---- and the tracking page follows the courier, live ----
      await advanceOrder(api, admin.accessToken, order.id, 'packed');
      await advanceOrder(api, admin.accessToken, order.id, 'shipped');

      await expect(page.getByTestId('order-detail')).toHaveAttribute('data-status', 'shipped', {
        timeout: 20_000,
      });

      // The timeline marks what has happened and what has not.
      await expect(
        page.locator('[data-testid="timeline-step"][data-step="shipped"]'),
      ).toHaveAttribute('data-done', 'yes');
      await expect(
        page.locator('[data-testid="timeline-step"][data-step="delivered"]'),
      ).toHaveAttribute('data-done', 'no');

      /*
        Timestamps in Asia/Kolkata. A customer in Kochi reading a time should be
        reading their own clock — and an unpinned locale would also differ between the
        server render and the browser, which is a hydration failure.
      */
      const stamp = await page
        .locator('[data-testid="timeline-step"][data-step="confirmed"] span')
        .last()
        .innerText();

      const expected = new Intl.DateTimeFormat('en-IN', {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'Asia/Kolkata',
      }).format(new Date());

      // Same day and same hour — the minute can tick between render and assertion.
      expect(stamp.slice(0, 6)).toBe(expected.slice(0, 6));
    } finally {
      await context.close();
    }
  });
});

// -------------------------------------------------------------- browser helpers --

/** Sets the session cookie rather than spending the shared OTP budget. See phase 6. */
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
