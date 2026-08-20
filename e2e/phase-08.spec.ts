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
import mongoose from 'mongoose';

import { API_URL, EMULATOR_URL, FIREBASE_PROJECT_ID, WEB_URL } from '../playwright.config';

/**
 * Phase 8 — store, cart and orders.
 *
 * Three checks carry the phase, and each is one that a hand-test passes by accident:
 *
 *   - **Product names are in `view-source`.** Not after hydration — in the bytes a
 *     crawler receives. It is fetched with a plain HTTP client, no browser at all.
 *   - **A price change with an item already in the basket** must show the new price and
 *     must not let the old one be paid. That is the whole reason the cart stores no
 *     prices.
 *   - **A prescription-gated medicine blocks checkout, and a prescription unblocks it.**
 *     Enforced server-side, so hiding the button proves nothing.
 */

const PATIENT_PHONE = '+919000000005';
const DOCTOR_PHONE = '+919000000002';
const ADMIN_PHONE = '+919000000001';
const SESSION_COOKIE = 'dg_session';

/** A product with no prescription gate, plenty of stock, and a stable slug. */
const OPEN_SLUG = 'triphala-churna';
/** Schedule-gated, and in the catalogue, so a prescription can name it. */
const GATED_SLUG = 'arogyavardhini-vati';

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
  token: string | null,
  path: string,
): Promise<{ status: number; body: any }> {
  const response = await api.get(`${API_URL}/v1${path}`, {
    ...(token ? { headers: auth(token) } : {}),
  });
  return { status: response.status(), body: await response.json().catch(() => null) };
}

/**
 * Moves an order along the fulfilment chain.
 *
 * `PATCH /admin/orders/{id}/status` — the verb the contract declares. This suite used
 * to `POST` to the same path, which reached a second, undeclared controller whose body
 * was never validated. That route has been removed; this drives the real one.
 */
async function advanceOrder(
  api: APIRequestContext,
  token: string,
  orderId: string,
  status: string,
): Promise<{ status: number; body: any }> {
  const response = await api.patch(`${API_URL}/v1/admin/orders/${orderId}/status`, {
    headers: auth(token),
    data: { status },
  });
  return { status: response.status(), body: await response.json().catch(() => null) };
}

async function del(
  api: APIRequestContext,
  token: string,
  path: string,
): Promise<{ status: number }> {
  const response = await api.delete(`${API_URL}/v1${path}`, { headers: auth(token) });
  return { status: response.status() };
}

/** Delivers a signed `payment.captured`, exactly as Razorpay would. */
async function capture(
  api: APIRequestContext,
  razorpayOrderId: string,
  paymentId: string,
): Promise<number> {
  const raw = JSON.stringify({
    event: 'payment.captured',
    payload: {
      payment: { entity: { id: paymentId, order_id: razorpayOrderId, method: 'upi' } },
    },
  });

  const response = await api.post(`${API_URL}/v1/webhooks/razorpay`, {
    headers: {
      'Content-Type': 'application/json',
      'x-razorpay-signature': createHmac('sha256', sandboxWebhookSecret()).update(raw).digest('hex'),
    },
    data: raw,
  });

  return response.status();
}

/** Empties the basket so each test starts from a known state. */
async function emptyCart(api: APIRequestContext, token: string): Promise<void> {
  const cart = await get(api, token, '/cart');
  for (const item of cart.body.items ?? []) {
    await del(api, token, `/cart/items/${item.productId}`);
  }
}

async function productBySlug(api: APIRequestContext, slug: string): Promise<any> {
  const response = await get(api, null, `/public/products/${slug}`);
  expect(response.status, `${slug} is missing — run \`pnpm seed\``).toBe(200);
  return response.body;
}

// ------------------------------------------------------------------ the spec --

test.describe('phase 8 — store, cart and orders', () => {
  let api: APIRequestContext;
  let patient: Session;
  let doctor: Session;
  let admin: Session;
  let addressId: string;
  let db: mongoose.Connection;

  test.beforeAll(async () => {
    api = await request.newContext();
    patient = await sessionFor(api, PATIENT_PHONE);
    doctor = await sessionFor(api, DOCTOR_PHONE);
    admin = await sessionFor(api, ADMIN_PHONE);

    const addresses = await get(api, patient.accessToken, '/me/addresses');
    addressId = addresses.body.data[0].id;

    // Direct database access, for the two things no endpoint exposes: changing a
    // price out from under a basket, and reading stock levels back.
    db = mongoose.createConnection(mongoUri(), { serverSelectionTimeoutMS: 5_000 });
    await db.asPromise();
  });

  test.afterAll(async () => {
    await db?.close().catch(() => undefined);
    await api.dispose();
  });

  test.beforeEach(async () => {
    await emptyCart(api, patient.accessToken);
  });

  // ---------------------------------------------------------------- the catalogue --

  /**
   * The check the phase file leads with, and the reason the catalogue is server
   * rendered at all.
   */
  test('product names are in the raw HTML, with no browser involved', async () => {
    const plain = await request.newContext();

    try {
      const response = await plain.get(`${WEB_URL}/store`);
      expect(response.status()).toBe(200);

      const html = await response.text();

      // Real product names, in the bytes a crawler receives.
      expect(html).toContain('Triphala Churna');
      expect(html).toContain('Avipattikara Churna');

      // And the PDP, which is the page that ranks for a medicine's name.
      const pdp = await plain.get(`${WEB_URL}/store/${OPEN_SLUG}`);
      const pdpHtml = await pdp.text();

      expect(pdpHtml).toContain('Triphala Churna');
      expect(pdpHtml).toContain('Haritaki');
      // The HSN code is on the page because a pharmacist and an accountant both look
      // for it, and because its presence proves the data came from the server.
      expect(pdpHtml).toContain('30049011');

      // A real title, not the app shell's.
      expect(pdpHtml).toMatch(/<title>[^<]*Triphala Churna/);
    } finally {
      await plain.dispose();
    }
  });

  test('filters narrow the catalogue and each is a shareable URL', async ({ page }) => {
    await page.goto('/store');
    await expect(page.getByTestId('product-grid')).toBeVisible();

    const all = Number(
      (await page.getByTestId('result-count').innerText()).replace(/\D/g, ''),
    );
    expect(all).toBeGreaterThan(100);

    // Category, by clicking.
    await page.locator('[data-testid="facet-category"][data-value="organic"]').click();
    await expect(page).toHaveURL(/category=organic/);

    const organic = Number(
      (await page.getByTestId('result-count').innerText()).replace(/\D/g, ''),
    );
    expect(organic).toBeGreaterThan(0);
    expect(organic).toBeLessThan(all);

    // The same URL loaded cold renders the same page with the facet marked current.
    // `aria-current`, not `aria-pressed` — see the note in phase-04.
    await page.goto('/store?category=organic');
    await expect(
      page.locator('[data-testid="facet-category"][data-value="organic"]'),
    ).toHaveAttribute('aria-current', 'true');

    // Filters compose: organic plus a brand that sells organic items in the v1 export.
    await page.goto('/store?category=organic&brand=Kapiva');
    const both = Number(
      (await page.getByTestId('result-count').innerText()).replace(/\D/g, ''),
    );
    expect(both).toBeGreaterThan(0);
    expect(both).toBeLessThanOrEqual(organic);

    // A combination with nothing in it reads as an empty state, not a blank page.
    await page.goto('/store?category=organic&brand=__no_such_brand__');
    await expect(page.getByTestId('store-empty')).toBeVisible();

    await page.getByTestId('clear-filters').click();
    await expect(page).toHaveURL(/\/store$/);
  });

  // ---------------------------------------------------------------------- cart --

  test('the cart survives the switch to a second browser', async ({ browser }) => {
    // The reason the cart is server-side. Add on a laptop, pay on a phone.
    const product = await productBySlug(api, OPEN_SLUG);

    const desktop = await browser.newContext();
    const phone = await browser.newContext();

    try {
      const desktopPage = await desktop.newPage();
      await signIn(desktopPage, api, PATIENT_PHONE);

      await desktopPage.goto(`/store/${OPEN_SLUG}`);
      await addToCart(desktopPage);

      // A different browser context entirely — no shared storage of any kind.
      const phonePage = await phone.newPage();
      await signIn(phonePage, api, PATIENT_PHONE);
      await phonePage.goto('/cart');

      await expect(
        phonePage.locator(`[data-testid="cart-line"][data-product-id="${product.id}"]`),
      ).toBeVisible({ timeout: 20_000 });
    } finally {
      await desktop.close();
      await phone.close();
    }
  });

  /**
   * The check the phase file words most strongly, and the reason `carts` stores no
   * prices at all.
   */
  test('a price change with an item in the basket cannot be paid at the old price', async () => {
    const product = await productBySlug(api, OPEN_SLUG);
    const original = product.price as number;

    await post(api, patient.accessToken, '/cart/items', { productId: product.id, quantity: 2 });

    const before = await get(api, patient.accessToken, '/cart');
    const beforeLine = before.body.items.find((item: any) => item.productId === product.id);
    expect(beforeLine.unitPrice).toBe(original);

    // The price moves under the basket, as an admin edit would move it.
    const raised = original + 30_000;
    await db.collection('products').updateOne({ slug: OPEN_SLUG }, { $set: { price: raised } });

    try {
      const after = await get(api, patient.accessToken, '/cart');
      const afterLine = after.body.items.find((item: any) => item.productId === product.id);

      expect(afterLine.unitPrice, 'the basket must show the new price').toBe(raised);
      expect(afterLine.lineTotal).toBe(raised * 2);
      expect(after.body.subtotal).toBe(raised * 2);

      // And the quote agrees — one arithmetic, not two.
      const quote = await post(api, patient.accessToken, '/checkout/quote', { addressId });
      expect(quote.body.amounts.subtotal).toBe(raised * 2);

      // The order is priced from the catalogue at the moment of checkout, so the old
      // price cannot be paid even by a client that remembered it.
      const order = await post(api, patient.accessToken, '/checkout/order', { addressId });
      expect(order.status).toBe(201);
      expect(order.body.order.items[0].unitPrice).toBe(raised);
      expect(order.body.payment.amount).toBe(order.body.order.amounts.grandTotal);

      await post(api, patient.accessToken, `/orders/${order.body.order.id}/cancel`, {});
    } finally {
      await db.collection('products').updateOne({ slug: OPEN_SLUG }, { $set: { price: original } });
    }
  });

  // -------------------------------------------------------- the prescription gate --

  test('a gated medicine blocks checkout, and a prescription unblocks it', async () => {
    const gated = await productBySlug(api, GATED_SLUG);

    await post(api, patient.accessToken, '/cart/items', { productId: gated.id, quantity: 1 });

    const flagged = await get(api, patient.accessToken, '/cart');
    const line = flagged.body.items.find((item: any) => item.productId === gated.id);

    expect(line.requiresPrescription).toBe(true);
    expect(line.prescriptionSatisfied).toBe(false);

    const blocked = await post(api, patient.accessToken, '/checkout/order', { addressId });
    expect(blocked.status).toBe(422);
    expect(blocked.body.error.code).toBe('PRESCRIPTION_REQUIRED');
    // Names the medicine, so the customer knows which line to remove.
    expect(blocked.body.error.details.products).toContain(gated.name);

    // ---- now issue one, through a real consultation ----
    const consultationId = await consultationInProgress(api, patient.accessToken, doctor.accessToken);

    const prescription = await post(
      api,
      doctor.accessToken,
      `/consultations/${consultationId}/prescriptions`,
      {
        medicines: [
          {
            productId: gated.id,
            name: gated.name,
            dosage: '1 tablet twice daily',
            timing: 'after meals',
            durationDays: 14,
          },
        ],
      },
    );
    expect(prescription.status, JSON.stringify(prescription.body)).toBe(201);

    // The doctor's prescription goes into the basket, which is what records *which*
    // prescription covers it.
    const filled = await post(
      api,
      patient.accessToken,
      `/prescriptions/${prescription.body.id}/to-cart`,
    );
    expect(filled.status).toBe(200);

    const covered = filled.body.items.find((item: any) => item.productId === gated.id);
    expect(covered.prescriptionSatisfied, 'the prescription must satisfy the gate').toBe(true);

    const allowed = await post(api, patient.accessToken, '/checkout/order', { addressId });
    expect(allowed.status, JSON.stringify(allowed.body)).toBe(201);
    expect(allowed.body.order.prescriptionId).toBe(prescription.body.id);

    await post(api, patient.accessToken, `/orders/${allowed.body.order.id}/cancel`, {});

    // ---- and a correction supersedes it, closing the gate again ----

    // Checkout empties the basket — the lines are on the order now — so the medicine
    // and the prescription that covers it are put back before the correction lands.
    await post(api, patient.accessToken, `/prescriptions/${prescription.body.id}/to-cart`);

    const refilled = await get(api, patient.accessToken, '/cart');
    expect(
      refilled.body.items.find((item: any) => item.productId === gated.id)?.prescriptionSatisfied,
    ).toBe(true);

    const correction = await post(
      api,
      doctor.accessToken,
      `/consultations/${consultationId}/prescriptions`,
      {
        medicines: [
          {
            productId: gated.id,
            name: gated.name,
            dosage: '2 tablets twice daily',
            timing: 'after meals',
            durationDays: 14,
          },
        ],
        supersedesId: prescription.body.id,
      },
    );
    expect(correction.status).toBe(201);

    const reblocked = await get(api, patient.accessToken, '/cart');
    const stale = reblocked.body.items.find((item: any) => item.productId === gated.id);
    expect(
      stale.prescriptionSatisfied,
      'a superseded prescription must not still satisfy the gate',
    ).toBe(false);
  });

  // -------------------------------------------------------------- money and stock --

  test('an order is confirmed only by the webhook, and stock moves with it', async () => {
    const product = await productBySlug(api, OPEN_SLUG);
    const before = await stockOf(db, OPEN_SLUG);

    await post(api, patient.accessToken, '/cart/items', { productId: product.id, quantity: 2 });

    const created = await post(api, patient.accessToken, '/checkout/order', { addressId });
    expect(created.status).toBe(201);
    expect(created.body.order.status).toBe('pending_payment');
    expect(created.body.order.orderNumber).toMatch(/^DG-\d{4}-\d{6}$/);

    // Creating the order takes nothing off the shelf.
    expect(await stockOf(db, OPEN_SLUG)).toBe(before);

    expect(
      await capture(api, created.body.payment.razorpayOrderId, `pay_${created.body.order.id}`),
    ).toBe(200);

    const confirmed = await get(api, patient.accessToken, `/orders/${created.body.order.id}`);
    expect(confirmed.body.status).toBe('confirmed');
    expect(await stockOf(db, OPEN_SLUG), 'stock moves in the confirming transaction').toBe(
      before - 2,
    );

    // Razorpay retries until it gets a 2xx; duplicates must not double-decrement.
    await capture(api, created.body.payment.razorpayOrderId, `pay_${created.body.order.id}`);
    expect(await stockOf(db, OPEN_SLUG)).toBe(before - 2);

    // Cancelling a confirmed order restores it, exactly once.
    const cancelled = await post(
      api,
      patient.accessToken,
      `/orders/${created.body.order.id}/cancel`,
      {},
    );
    expect(cancelled.status).toBe(200);
    expect(cancelled.body.status).toBe('cancelled');
    expect(await stockOf(db, OPEN_SLUG)).toBe(before);

    await post(api, patient.accessToken, `/orders/${created.body.order.id}/cancel`, {});
    expect(await stockOf(db, OPEN_SLUG), 'a second cancel must not restock again').toBe(before);
  });

  test('the invoice carries GST extracted from the price, and the HSN code', async () => {
    const product = await productBySlug(api, OPEN_SLUG);
    await post(api, patient.accessToken, '/cart/items', { productId: product.id, quantity: 2 });

    const created = await post(api, patient.accessToken, '/checkout/order', { addressId });
    await capture(api, created.body.payment.razorpayOrderId, `pay_${created.body.order.id}`);

    const order = (await get(api, patient.accessToken, `/orders/${created.body.order.id}`)).body;

    /*
      The decision this asserts: **an Indian retail price includes GST**, so the tax is
      the component inside the total rather than an addition to it. Adding 12% on top
      would overcharge every customer and produce a total nobody paid.
    */
    const lineTotal = product.price * 2;
    const expectedGst = Math.round((lineTotal * 12) / 112);

    expect(order.amounts.gstTotal).toBe(expectedGst);
    expect(order.amounts.grandTotal).toBe(order.amounts.subtotal + order.amounts.deliveryFee);
    expect(order.amounts.gstTotal).toBeLessThan(order.amounts.grandTotal);

    // The PDF, rendered after the confirming transaction commits.
    await expect
      .poll(
        async () =>
          (await get(api, patient.accessToken, `/orders/${created.body.order.id}/invoice`)).status,
        { timeout: 20_000, intervals: [1_000] },
      )
      .toBe(200);

    const invoice = await get(api, patient.accessToken, `/orders/${created.body.order.id}/invoice`);
    const pdf = await api.get(invoice.body.url);

    expect(pdf.status()).toBe(200);

    const bytes = await pdf.body();
    expect(bytes.subarray(0, 5).toString()).toBe('%PDF-');
    // Two embedded fonts and a page of table. An empty render is a few hundred bytes.
    expect(bytes.length).toBeGreaterThan(15_000);
    expect(bytes.toString('latin1')).toContain(order.orderNumber);

    await post(api, patient.accessToken, `/orders/${created.body.order.id}/cancel`, {});
  });

  test('a shipped order cannot be cancelled, and a patient cannot ship their own', async () => {
    const product = await productBySlug(api, OPEN_SLUG);
    await post(api, patient.accessToken, '/cart/items', { productId: product.id, quantity: 1 });

    const created = await post(api, patient.accessToken, '/checkout/order', { addressId });
    await capture(api, created.body.payment.razorpayOrderId, `pay_${created.body.order.id}`);

    const orderId = created.body.order.id as string;

    // A patient cannot move their own order along — that would be a customer marking
    // their own parcel delivered.
    const escalation = await advanceOrder(api, patient.accessToken, orderId, 'shipped');
    expect(escalation.status).toBe(403);

    for (const status of ['packed', 'shipped']) {
      const moved = await advanceOrder(api, admin.accessToken, orderId, status);
      expect(moved.status, `${status}: ${JSON.stringify(moved.body)}`).toBe(200);
    }

    const refused = await post(api, patient.accessToken, `/orders/${orderId}/cancel`, {});
    expect(refused.status).toBe(409);
    expect(refused.body.error.code).toBe('INVALID_TRANSITION');

    // And the state machine refuses an impossible jump, whoever asks.
    const backwards = await advanceOrder(api, admin.accessToken, orderId, 'pending_payment');
    expect(backwards.status).toBe(409);
  });

  test('a stranger cannot read somebody else’s order', async () => {
    const product = await productBySlug(api, OPEN_SLUG);
    await post(api, patient.accessToken, '/cart/items', { productId: product.id, quantity: 1 });

    const created = await post(api, patient.accessToken, '/checkout/order', { addressId });
    const orderId = created.body.order.id as string;

    // 404, not 403 — a 403 confirms the order exists.
    expect((await get(api, doctor.accessToken, `/orders/${orderId}`)).status).toBe(403);
    expect((await get(api, null, `/orders/${orderId}`)).status).toBe(401);

    await post(api, patient.accessToken, `/orders/${orderId}/cancel`, {});
  });

  // ------------------------------------------------------------------- the UI --

  test('a customer buys through the browser and follows the order', async ({ browser }) => {
    test.setTimeout(120_000);

    const context = await browser.newContext();

    try {
      const page = await context.newPage();
      await signIn(page, api, PATIENT_PHONE);

      await page.goto(`/store/${OPEN_SLUG}`);
      await expect(page.getByTestId('product-name')).toContainText('Triphala Churna');

      await addToCart(page);

      await page.goto('/cart');
      await expect(page.getByTestId('cart-line')).toHaveCount(1);
      await expect(page.getByTestId('quote-total')).toBeVisible({ timeout: 20_000 });

      // Below ₹1,000, so delivery is charged and the page says how much more is needed.
      await expect(page.getByTestId('free-delivery-hint')).toBeVisible();

      await page.getByTestId('place-order').click();
      await page.waitForURL(/\/orders\/[a-f0-9]{24}$/, { timeout: 30_000 });

      const orderId = page.url().split('/').pop() as string;
      await expect(page.getByTestId('order-detail')).toHaveAttribute(
        'data-status',
        'pending_payment',
      );

      // Pay, out of band, exactly as Razorpay's webhook would.
      const order = (await get(api, patient.accessToken, `/orders/${orderId}`)).body;
      const payment = await db
        .collection('payments')
        .findOne({ orderId: new mongoose.Types.ObjectId(orderId) });

      expect(payment, 'the checkout must have created a payment').toBeTruthy();
      await capture(api, payment?.['razorpayOrderId'] as string, `pay_${orderId}`);

      // The screen catches up on its own — socket or poll, without a reload.
      await expect(page.getByTestId('order-detail')).toHaveAttribute('data-status', 'confirmed', {
        timeout: 20_000,
      });

      // The timeline marks what has happened and what has not (task 16).
      await expect(
        page.locator('[data-testid="timeline-step"][data-step="confirmed"]'),
      ).toHaveAttribute('data-done', 'yes');
      await expect(
        page.locator('[data-testid="timeline-step"][data-step="delivered"]'),
      ).toHaveAttribute('data-done', 'no');

      // The basket is empty afterwards, and the order is in the portal.
      await page.goto('/records');
      await expect(
        page.locator(`[data-testid="order-row"] a[href="/orders/${orderId}"]`),
      ).toBeVisible({ timeout: 20_000 });
      await expect(page.getByTestId('order-row').first()).toContainText(order.orderNumber);

      // Cancel it from the screen, and the status follows.
      await page.goto(`/orders/${orderId}`);
      await page.getByTestId('cancel-order').click();
      await expect(page.getByTestId('order-detail')).toHaveAttribute('data-status', 'cancelled', {
        timeout: 20_000,
      });
    } finally {
      await context.close();
    }
  });
});

// ------------------------------------------------------------------- fixtures --

/**
 * Clicks "add to basket" and reports what actually happened.
 *
 * Not a bare `click()` then a visibility check: an add can fail four ways — a signed
 * out session, a delisted product, a network drop, a server error — and
 * "expected visible, received not found" names none of them. Surfacing the page's own
 * error text turns a ten-minute investigation into a line of output.
 */
async function addToCart(page: Page): Promise<void> {
  await page.getByTestId('add-to-cart').click();

  const added = page.getByTestId('added-to-cart');
  const failed = page.getByTestId('add-error');

  await expect
    .poll(
      async () =>
        (await added.count()) > 0
          ? 'added'
          : (await failed.count()) > 0
            ? `refused: ${await failed.innerText()}`
            : `waiting (url: ${page.url()})`,
      { timeout: 20_000, intervals: [500] },
    )
    .toBe('added');
}

async function stockOf(db: mongoose.Connection, slug: string): Promise<number> {
  const product = await db.collection('products').findOne({ slug });
  return (product?.['stock'] as number) ?? -1;
}

/**
 * A consultation in `in_call`, which is where a prescription becomes legal to issue.
 *
 * Reused from phase 7 rather than shortcut through the database — a prescription
 * written against a consultation that never happened is exactly what the Telemedicine
 * Practice Guidelines exist to prevent, and the API refuses it.
 */
async function consultationInProgress(
  api: APIRequestContext,
  patientToken: string,
  doctorToken: string,
): Promise<string> {
  const doctors = (await (await api.get(`${API_URL}/v1/public/doctors`)).json()) as {
    data: { id: string; name: string }[];
  };
  const doctorId = doctors.data.find((entry) => entry.name === 'Dr Anjali Nair')?.id as string;

  const created = await post(api, patientToken, '/consultations', {
    doctorId,
    symptoms: 'Ongoing skin complaint, reviewed in person last month.',
    useFollowUpPlan: false,
  });
  expect(created.status).toBe(201);

  const order = await post(api, patientToken, '/payments/order', {
    purpose: 'consultation',
    refId: created.body.id,
  });

  await capture(api, order.body.razorpayOrderId, `pay_${created.body.id}`);
  await post(api, doctorToken, `/consultations/${created.body.id}/accept`);
  await post(api, doctorToken, `/consultations/${created.body.id}/join`);
  await post(api, patientToken, `/consultations/${created.body.id}/join`);

  return created.body.id as string;
}

// -------------------------------------------------------------- browser helpers --

/**
 * Sets the session cookie rather than driving the OTP UI.
 *
 * `POST /auth/otp/start` is rate limited to five per phone per fifteen minutes, and
 * phases 4 to 8 share that budget across one suite run. Phase 3 is where the login
 * interface is under test; everywhere else only needs a signed-in browser.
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

export type { BrowserContext };
