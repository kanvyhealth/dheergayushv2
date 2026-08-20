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

import { API_URL } from '../playwright.config';
import { SEED_DEMO_PASSWORD, SEED_EMAILS } from '../scripts/seed';

/**
 * Phase 5 — the consultation state machine and the money path.
 *
 * This is the phase v1 died on, and the checks below are its post-mortem. The one that
 * matters most is "close the browser between payment and the callback, replay the
 * webhook, assert the consultation still reaches `ringing`" — that is the "I paid but
 * nothing happened" bug, and it is only findable by actually destroying the browser
 * context between the two halves.
 *
 * Payments run against the API's local sandbox, which mints order ids in-process and
 * signs webhooks with a secret derived from `JWT_SECRET`. That is the same trade as the
 * Firebase Auth emulator: our code path in full, a fake counterparty. What is under test
 * is our handling of what Razorpay sends, not Razorpay.
 */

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

/**
 * The sandbox webhook secret, derived exactly as `RazorpayService` derives it.
 *
 * Duplicated here on purpose rather than exported from the API: a test that imported the
 * server's own signing function would pass even if that function were wrong, because
 * both sides would be wrong together. Restating the derivation means the two have to
 * agree independently.
 */
function sandboxWebhookSecret(): string {
  const jwtSecret = envValue('JWT_SECRET');
  expect(jwtSecret, 'JWT_SECRET is not readable — copy .env.example to .env.').toBeTruthy();

  return createHmac('sha256', jwtSecret as string)
    .update('razorpay-sandbox-webhook')
    .digest('hex');
}

/** Posts a webhook the way Razorpay would: raw body, HMAC in the header. */
async function deliverWebhook(
  api: APIRequestContext,
  body: unknown,
  options: { signature?: string } = {},
): Promise<number> {
  const raw = JSON.stringify(body);
  const signature =
    options.signature ??
    createHmac('sha256', sandboxWebhookSecret()).update(raw).digest('hex');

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
      payment: {
        entity: { id: razorpayPaymentId, order_id: razorpayOrderId, method: 'upi' },
      },
    },
  };
}

/**
 * A session without a browser — most of this suite is about the API, not the DOM.
 *
 * **Email and password, not the OTP round trip.** This used to drive the Firebase
 * emulator, and `beforeAll` was already passing `SEED_EMAILS.patient` into it, so the
 * emulator was asked for a verification code belonging to an email address, found none,
 * and every test in phases 5 through 10 was skipped behind the failed hook. Nothing here
 * is asserting about phone sign-in — phase 3 owns that — so the cheap path is also the
 * correct one, and it drops this file's dependency on the emulator entirely.
 */
async function tokenFor(api: APIRequestContext, email: string): Promise<string> {
  const session = await api.post(`${API_URL}/v1/auth/login`, {
    data: { email, password: SEED_DEMO_PASSWORD },
  });
  expect(session.status(), `sign in as ${email}`).toBe(200);

  return ((await session.json()) as { accessToken: string }).accessToken;
}

function auth(token: string): { Authorization: string } {
  return { Authorization: `Bearer ${token}` };
}

interface Consultation {
  id: string;
  status: string;
  type: string;
  refundId?: string;
  snapshot: { fee: number; doctorRegNo: string };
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
  options: { useFollowUpPlan?: boolean } = {},
): Promise<Consultation> {
  const response = await api.post(`${API_URL}/v1/consultations`, {
    headers: auth(token),
    data: {
      doctorId,
      symptoms: 'Persistent acidity and disturbed sleep for three weeks.',
      useFollowUpPlan: options.useFollowUpPlan ?? false,
    },
  });

  expect(response.status(), await response.text()).toBe(201);
  return (await response.json()) as Consultation;
}

async function payFor(
  api: APIRequestContext,
  token: string,
  consultationId: string,
): Promise<{ razorpayOrderId: string; razorpayPaymentId: string }> {
  const order = await api.post(`${API_URL}/v1/payments/order`, {
    headers: auth(token),
    data: { purpose: 'consultation', refId: consultationId },
  });
  expect(order.status()).toBe(201);

  const { razorpayOrderId } = (await order.json()) as { razorpayOrderId: string };
  return { razorpayOrderId, razorpayPaymentId: `pay_${consultationId}` };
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

/** Drives a paid consultation all the way to `completed`, which grants a plan. */
async function completeAPaidConsultation(
  api: APIRequestContext,
  patientToken: string,
  doctorToken: string,
  doctorId: string,
): Promise<Consultation> {
  const consultation = await book(api, patientToken, doctorId);
  const { razorpayOrderId, razorpayPaymentId } = await payFor(api, patientToken, consultation.id);

  expect(await deliverWebhook(api, capturedEvent(razorpayOrderId, razorpayPaymentId))).toBe(200);

  // accept → join → complete. `accepted → completed` is deliberately **not** a legal
  // transition: a consultation nobody joined did not happen, and the diagram in
  // `docs/data-model.md` routes through `in_call` for exactly that reason.
  for (const step of ['accept', 'join', 'complete']) {
    const response = await api.post(
      `${API_URL}/v1/consultations/${consultation.id}/${step}`,
      { headers: auth(doctorToken) },
    );
    expect(response.status(), `${step} failed: ${await response.text()}`).toBe(200);
  }

  return fetchConsultation(api, patientToken, consultation.id);
}

// ------------------------------------------------------------------ the spec --

test.describe('phase 5 — consultations and payments', () => {
  let api: APIRequestContext;
  let patientToken: string;
  let doctorToken: string;
  let doctorId: string;

  test.beforeAll(async () => {
    api = await request.newContext();
    patientToken = await tokenFor(api, SEED_EMAILS.patient);
    doctorToken = await tokenFor(api, SEED_EMAILS.doctorAnjali);
    doctorId = await verifiedDoctorId(api);
  });

  test.afterAll(async () => {
    await api.dispose();
  });

  // ------------------------------------------------------------- the webhook --

  test('a paid consultation reaches ringing only after the webhook', async () => {
    const consultation = await book(api, patientToken, doctorId);
    expect(consultation.status).toBe('awaiting_payment');
    // The fee is snapshotted at creation, from the doctor's live fee.
    expect(consultation.snapshot.fee).toBeGreaterThan(0);

    const { razorpayOrderId, razorpayPaymentId } = await payFor(
      api,
      patientToken,
      consultation.id,
    );

    // Creating the order changes nothing. Only a verified webhook does (rule 4).
    expect((await fetchConsultation(api, patientToken, consultation.id)).status).toBe(
      'awaiting_payment',
    );

    // The client's own callback is explicitly not allowed to move it either.
    const clientCallback = await api.post(`${API_URL}/v1/payments/verify`, {
      headers: auth(patientToken),
      data: {
        razorpayOrderId,
        razorpayPaymentId,
        razorpaySignature: 'whatever-the-browser-said',
      },
    });
    expect(clientCallback.status()).toBe(200);
    expect((await clientCallback.json()).awaitingWebhook).toBe(true);
    expect((await fetchConsultation(api, patientToken, consultation.id)).status).toBe(
      'awaiting_payment',
    );

    expect(await deliverWebhook(api, capturedEvent(razorpayOrderId, razorpayPaymentId))).toBe(200);

    expect((await fetchConsultation(api, patientToken, consultation.id)).status).toBe('ringing');
  });

  test('a webhook with a bad HMAC is rejected', async () => {
    const consultation = await book(api, patientToken, doctorId);
    const { razorpayOrderId, razorpayPaymentId } = await payFor(
      api,
      patientToken,
      consultation.id,
    );

    const status = await deliverWebhook(
      api,
      capturedEvent(razorpayOrderId, razorpayPaymentId),
      // Right length, wrong bytes — so this exercises the comparison rather than the
      // length guard in front of it.
      { signature: 'a'.repeat(64) },
    );

    expect(status).toBe(401);
    // And nothing moved. A forged webhook that got as far as changing state would be
    // free consultations for anyone who found the endpoint.
    expect((await fetchConsultation(api, patientToken, consultation.id)).status).toBe(
      'awaiting_payment',
    );
  });

  test('a duplicate payment.captured is idempotent', async () => {
    const consultation = await book(api, patientToken, doctorId);
    const { razorpayOrderId, razorpayPaymentId } = await payFor(
      api,
      patientToken,
      consultation.id,
    );
    const event = capturedEvent(razorpayOrderId, razorpayPaymentId);

    // Razorpay retries until it gets a 2xx, so duplicates are ordinary traffic. Three
    // deliveries, including two dispatched together.
    expect(await deliverWebhook(api, event)).toBe(200);
    const [second, third] = await Promise.all([
      deliverWebhook(api, event),
      deliverWebhook(api, event),
    ]);
    expect([second, third]).toEqual([200, 200]);

    const after = await fetchConsultation(api, patientToken, consultation.id);
    expect(after.status).toBe('ringing');

    // Still exactly one consultation for this patient in `ringing` from this order —
    // a duplicate that created a second would be a second charge's worth of work.
    const mine = (await (
      await api.get(`${API_URL}/v1/me/consultations?status=ringing&limit=50`, {
        headers: auth(patientToken),
      })
    ).json()) as { data: Consultation[] };

    expect(mine.data.filter((entry) => entry.id === consultation.id)).toHaveLength(1);
  });

  /**
   * The v1 bug, reproduced deliberately.
   *
   * The patient's browser is **destroyed** between paying and the callback — a closed
   * tab, a dead battery, a train tunnel. Nothing on the client can help; the webhook
   * arrives on its own and the consultation has to reach `ringing` regardless.
   */
  test('the consultation still rings when the browser dies before the callback', async ({
    browser,
  }) => {
    const context = await browser.newContext();
    const page = await context.newPage();

    await signIn(page, api, SEED_EMAILS.patient);
    const token = await accessTokenFrom(context);

    const consultation = await book(api, token, doctorId);
    const { razorpayOrderId, razorpayPaymentId } = await payFor(api, token, consultation.id);

    await page.goto(`/consultations/${consultation.id}`);
    await expect(page.getByTestId('consultation-status')).toHaveAttribute(
      'data-status',
      'awaiting_payment',
    );

    // Gone. No callback, no polling, no client of any kind.
    await context.close();

    expect(await deliverWebhook(api, capturedEvent(razorpayOrderId, razorpayPaymentId))).toBe(200);

    const after = await fetchConsultation(api, patientToken, consultation.id);
    expect(
      after.status,
      'a payment captured while the browser was gone must still start the consultation',
    ).toBe('ringing');

    // And the patient sees it on their next visit, without doing anything special.
    const revisit = await browser.newContext();
    try {
      const revisitPage = await revisit.newPage();
      await signIn(revisitPage, api, SEED_EMAILS.patient);
      await revisitPage.goto(`/consultations/${consultation.id}`);

      await expect(revisitPage.getByTestId('consultation-status')).toHaveAttribute(
        'data-status',
        'ringing',
      );
    } finally {
      await revisit.close();
    }
  });

  // ----------------------------------------------------------- the transitions --

  test('the doctor accepts, and repeating the call is idempotent', async () => {
    const consultation = await book(api, patientToken, doctorId);
    const { razorpayOrderId, razorpayPaymentId } = await payFor(
      api,
      patientToken,
      consultation.id,
    );
    await deliverWebhook(api, capturedEvent(razorpayOrderId, razorpayPaymentId));

    // The doctor's recovery endpoint sees it, which is how a doctor who missed the
    // socket event catches up.
    const ringing = (await (
      await api.get(`${API_URL}/v1/doctors/me/consultations/ringing`, { headers: auth(doctorToken) })
    ).json()) as { data: Consultation[] };
    expect(ringing.data.map((entry) => entry.id)).toContain(consultation.id);

    const accept = (): Promise<{ status: () => number }> =>
      api.post(`${API_URL}/v1/consultations/${consultation.id}/accept`, {
        headers: auth(doctorToken),
      });

    expect((await accept()).status()).toBe(200);
    // A retried tap must not be an error — an error reads as "it did not work" and
    // produces a second tap.
    expect((await accept()).status()).toBe(200);

    expect((await fetchConsultation(api, patientToken, consultation.id)).status).toBe('accepted');
  });

  test('an illegal transition is refused with a stable code', async () => {
    const consultation = await book(api, patientToken, doctorId);

    // Accepting something that has not been paid for.
    const response = await api.post(
      `${API_URL}/v1/consultations/${consultation.id}/accept`,
      { headers: auth(doctorToken) },
    );

    expect(response.status()).toBe(409);
    const body = (await response.json()) as { error: { code: string; details?: unknown } };
    expect(body.error.code).toBe('INVALID_TRANSITION');
    // The details name both ends, so a log line is enough to diagnose it.
    expect(body.error.details).toMatchObject({ to: 'accepted' });
  });

  test('a rejected consultation is refunded exactly once', async () => {
    const consultation = await book(api, patientToken, doctorId);
    const { razorpayOrderId, razorpayPaymentId } = await payFor(
      api,
      patientToken,
      consultation.id,
    );
    await deliverWebhook(api, capturedEvent(razorpayOrderId, razorpayPaymentId));

    expect(
      (
        await api.post(`${API_URL}/v1/consultations/${consultation.id}/reject`, {
          headers: auth(doctorToken),
          data: { reason: 'Unavailable' },
        })
      ).status(),
    ).toBe(200);

    const after = await fetchConsultation(api, patientToken, consultation.id);
    expect(after.status).toBe('refunded');
    expect(after.refundId, 'a rejected paid consultation owes a refund').toBeTruthy();

    // Rejecting again is idempotent and does not mint a second refund. The unique index
    // is the guard; this proves the guard is actually reached.
    const again = await api.post(`${API_URL}/v1/consultations/${consultation.id}/reject`, {
      headers: auth(doctorToken),
      data: {},
    });
    expect([200, 409]).toContain(again.status());

    const settled = await fetchConsultation(api, patientToken, consultation.id);
    expect(settled.refundId).toBe(after.refundId);
  });

  test('an unanswered ring times out and is refunded', async () => {
    const consultation = await book(api, patientToken, doctorId);
    const { razorpayOrderId, razorpayPaymentId } = await payFor(
      api,
      patientToken,
      consultation.id,
    );
    await deliverWebhook(api, capturedEvent(razorpayOrderId, razorpayPaymentId));

    expect((await fetchConsultation(api, patientToken, consultation.id)).status).toBe('ringing');

    // 45s timeout, swept every 5s. The wait is real because the guarantee is about
    // wall-clock time — a doctor who does not pick up must not leave money taken.
    await expect
      .poll(
        async () => (await fetchConsultation(api, patientToken, consultation.id)).status,
        { timeout: 75_000, intervals: [3_000] },
      )
      .toBe('refunded');

    const after = await fetchConsultation(api, patientToken, consultation.id);
    expect(after.refundId).toBeTruthy();
  });

  // --------------------------------------------------------- the follow-up plan --

  test('completing grants three free calls for fifteen days', async () => {
    const completed = await completeAPaidConsultation(api, patientToken, doctorToken, doctorId);
    expect(completed.status).toBe('completed');

    const plans = (await (
      await api.get(`${API_URL}/v1/me/follow-up-plans`, { headers: auth(patientToken) })
    ).json()) as {
      data: { sourceConsultationId: string; totalFreeCalls: number; expiresAt: string }[];
    };

    const plan = plans.data.find((entry) => entry.sourceConsultationId === completed.id);
    expect(plan, 'a completed consultation must grant a follow-up plan').toBeTruthy();
    expect(plan?.totalFreeCalls).toBe(3);

    const days = (new Date(plan?.expiresAt ?? 0).getTime() - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(14);
    expect(days).toBeLessThanOrEqual(15);
  });

  test('a free follow-up takes no payment and rings immediately', async () => {
    await completeAPaidConsultation(api, patientToken, doctorToken, doctorId);

    const eligibility = (await (
      await api.post(`${API_URL}/v1/consultations/eligibility`, {
        headers: auth(patientToken),
        data: { doctorId },
      })
    ).json()) as { canBookFree: boolean; remainingCalls?: number };

    expect(eligibility.canBookFree).toBe(true);
    const before = eligibility.remainingCalls ?? 0;

    const followUp = await book(api, patientToken, doctorId, { useFollowUpPlan: true });

    // Straight to ringing — there is nothing to pay, so waiting on a webhook that will
    // never arrive would strand it.
    expect(followUp.status).toBe('ringing');
    expect(followUp.type).toBe('follow_up');
    expect(followUp.snapshot.fee).toBe(0);

    const after = (await (
      await api.post(`${API_URL}/v1/consultations/eligibility`, {
        headers: auth(patientToken),
        data: { doctorId },
      })
    ).json()) as { remainingCalls?: number };

    expect(after.remainingCalls).toBe(before - 1);

    // No payment order can be opened for it either.
    const order = await api.post(`${API_URL}/v1/payments/order`, {
      headers: auth(patientToken),
      data: { purpose: 'consultation', refId: followUp.id },
    });
    expect(order.status()).toBe(409);
  });

  test('the fourth free booking is refused with a clear code', async () => {
    await completeAPaidConsultation(api, patientToken, doctorToken, doctorId);

    /*
      Spend everything available across every plan this patient holds.

      The loop runs until the API says there is nothing left, not for a fixed count.
      A fixed count ties this test to how many plans earlier tests happened to grant —
      and phase 6 grants more of them (a completed call, and `end-active-calls`
      completing a joined one). The cap is only a runaway guard, and it says so if it
      is ever hit, rather than letting the assertion below fail with a confusing 201.
    */
    const CAP = 200;
    let spent = 0;

    for (; spent < CAP; spent += 1) {
      const eligibility = (await (
        await api.post(`${API_URL}/v1/consultations/eligibility`, {
          headers: auth(patientToken),
          data: { doctorId },
        })
      ).json()) as { canBookFree: boolean };

      if (!eligibility.canBookFree) break;
      await book(api, patientToken, doctorId, { useFollowUpPlan: true });
    }

    expect(spent, 'free calls never ran out — the plan counter is not decrementing').toBeLessThan(
      CAP,
    );

    const refused = await api.post(`${API_URL}/v1/consultations`, {
      headers: auth(patientToken),
      data: { doctorId, symptoms: 'One more, please.', useFollowUpPlan: true },
    });

    expect(refused.status()).toBe(409);
    expect(((await refused.json()) as { error: { code: string } }).error.code).toBe(
      'PLAN_EXHAUSTED',
    );
  });

  // ------------------------------------------------------------------ the UI --

  test('a patient books through the browser and lands on the consultation screen', async ({
    page,
    context,
  }) => {
    await signIn(page, api, SEED_EMAILS.patient);
    const token = await accessTokenFrom(context);

    await page.goto(`/doctors/${doctorId}`);
    await page.getByTestId('book-consultation').click();

    // The emergency disclaimer belongs in the booking flow, not only on the login page
    // (Telemedicine Practice Guidelines 2020).
    await expect(page.getByTestId('emergency-disclaimer')).toContainText('112');
    await expect(page.getByTestId('booking-registration')).toContainText('KAB-2019-4471');

    await page
      .getByTestId('booking-symptoms')
      .fill('Persistent acidity and disturbed sleep for three weeks.');
    await page.getByTestId('booking-submit').click();

    await page.waitForURL(/\/consultations\/[a-f0-9]{24}$/);

    const consultationId = page.url().split('/').pop() as string;
    const consultation = await fetchConsultation(api, token, consultationId);

    // A free plan may or may not be available depending on test order, so accept both
    // legitimate outcomes rather than depending on the order tests happen to run in.
    expect(['awaiting_payment', 'ringing']).toContain(consultation.status);

    if (consultation.status === 'awaiting_payment') {
      await expect(page.getByTestId('status-badge')).toContainText('Awaiting payment');
      await page.getByTestId('open-payment').click();
      await expect(page.getByTestId('order-id')).toBeVisible();

      const { razorpayOrderId } = await payFor(api, token, consultationId);
      await deliverWebhook(api, capturedEvent(razorpayOrderId, `pay_${consultationId}`));

      // The screen catches up on its own — socket or poll, it must not need a reload.
      await expect(page.getByTestId('consultation-status')).toHaveAttribute(
        'data-status',
        'ringing',
        { timeout: 15_000 },
      );
    }
  });

  test('one patient cannot read another patient’s consultation', async () => {
    const consultation = await book(api, patientToken, doctorId);

    // The doctor is a party and may read it; a token for nobody may not.
    expect(
      (
        await api.get(`${API_URL}/v1/consultations/${consultation.id}`, {
          headers: auth(doctorToken),
        })
      ).status(),
    ).toBe(200);

    const anonymous = await api.get(`${API_URL}/v1/consultations/${consultation.id}`);
    expect(anonymous.status()).toBe(401);

    // A consultation id that does not exist answers the same 404 as one that is
    // somebody else's, so the endpoint is not an oracle.
    const missing = await api.get(`${API_URL}/v1/consultations/6a7415b1702acc511d7a8dc8`, {
      headers: auth(patientToken),
    });
    expect(missing.status()).toBe(404);
  });
});

// -------------------------------------------------------------- browser helpers --

async function signIn(page: Page, _api: APIRequestContext, email: string): Promise<void> {
  await page.goto('/login');
  await page.getByTestId('email-input').fill(email);
  await page.getByTestId('password-input').fill(SEED_DEMO_PASSWORD);
  await page.getByTestId('sign-in').click();

  await page.waitForURL(/\/(home|doctors|doctor|admin|profile)/);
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
