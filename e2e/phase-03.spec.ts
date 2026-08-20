import { expect, request, test, type APIRequestContext, type Page } from '@playwright/test';
import { createHmac } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { API_URL } from '../playwright.config';
import { SEED_DEMO_PASSWORD, SEED_EMAILS } from '../scripts/seed';

/**
 * Phase 3 — Auth and users, end to end.
 *
 * Everything here runs against the real stack: the Firebase Auth emulator issues real
 * ID tokens, `firebase-admin` verifies them for real, Mongo stores real users and
 * Redis counts real OTP attempts. Nothing is stubbed and there is no test-only
 * backdoor endpoint — a login path that only works in tests proves nothing about the
 * one users get.
 *
 * The emulator is what makes that possible without a Firebase account: unlike the
 * Firestore and Database emulators it needs no JVM, only a project id starting with
 * `demo-`.
 */

const EMULATOR_HOST = process.env['E2E_FIREBASE_EMULATOR'] ?? 'http://127.0.0.1:9099';
const PROJECT_ID = process.env['FIREBASE_PROJECT_ID'] ?? 'demo-dheergayush';

/** Seeded by `pnpm seed`. `+919000000005` is the patient. */
const PATIENT_PHONE = '+919000000005';
const PATIENT_NAME = 'Lakshmi Menon';

/** Not seeded, and not used by any other test — its rate-limit bucket is its own. */
const RATE_LIMIT_PHONE = '+919000000091';

const SESSION_COOKIE = 'dg_session';

// ------------------------------------------------------------------- helpers --

function repoRoot(): string {
  return resolve(__dirname, '..');
}

/**
 * Reads a value out of the repo `.env`.
 *
 * The spec needs `JWT_SECRET` to mint a *genuinely expired* access token — see the
 * refresh test. Parsed by hand rather than adding dotenv for one lookup, the same way
 * `scripts/seed.ts` does it.
 */
function envValue(key: string): string | undefined {
  const path = resolve(repoRoot(), '.env');
  if (!existsSync(path)) return process.env[key];

  for (const line of readFileSync(path, 'utf8').split('\n')) {
    const match = new RegExp(`^\\s*${key}\\s*=\\s*(.*)\\s*$`).exec(line);
    if (match) return (match[1] ?? '').replace(/^["']|["']$/g, '');
  }
  return process.env[key];
}

/**
 * The OTP the emulator "sent".
 *
 * This is the emulator's stand-in for reading an SMS. It is the only test-only
 * affordance in the whole flow: everything either side of it — the Firebase
 * credential, the ID token, the verification in `firebase-admin` — is the production
 * path.
 */
async function latestVerificationCode(
  api: APIRequestContext,
  phone: string,
): Promise<string> {
  const response = await api.get(
    `${EMULATOR_HOST}/emulator/v1/projects/${PROJECT_ID}/verificationCodes`,
  );
  expect(response.ok(), 'The Firebase Auth emulator is not reachable.').toBeTruthy();

  const body = (await response.json()) as {
    verificationCodes?: { phoneNumber?: string; code?: string }[];
  };

  const codes = (body.verificationCodes ?? []).filter(
    (entry) => entry.phoneNumber === phone && entry.code,
  );
  const code = codes[codes.length - 1]?.code;

  expect(code, `The emulator holds no verification code for ${phone}.`).toBeTruthy();
  return code as string;
}

/** Signs in through the UI with email and password. */
async function signIn(page: Page, _api: APIRequestContext, email: string): Promise<void> {
  await page.goto('/login');

  await page.getByTestId('email-input').fill(email);
  await page.getByTestId('password-input').fill(SEED_DEMO_PASSWORD);
  await page.getByTestId('sign-in').click();

  await page.waitForURL(/\/(home|doctors|doctor|admin|profile)/);
}

async function readSessionCookie(
  page: Page,
): Promise<{ accessToken: string; refreshToken: string }> {
  const cookies = await page.context().cookies();
  const raw = cookies.find((cookie) => cookie.name === SESSION_COOKIE)?.value;
  expect(raw, 'No session cookie was set.').toBeTruthy();

  return JSON.parse(Buffer.from(raw as string, 'base64url').toString('utf8')) as {
    accessToken: string;
    refreshToken: string;
  };
}

async function writeSessionCookie(
  page: Page,
  session: { accessToken: string; refreshToken: string },
): Promise<void> {
  await page.context().addCookies([
    {
      name: SESSION_COOKIE,
      value: Buffer.from(JSON.stringify(session), 'utf8').toString('base64url'),
      url: page.url().startsWith('http') ? new URL(page.url()).origin : 'http://localhost:3000',
      httpOnly: true,
      sameSite: 'Lax',
    },
  ]);
}

/**
 * Mints an access token that is correctly signed and genuinely expired.
 *
 * Faking expiry by editing a client-side "expiresAt" field would only test our own
 * bookkeeping. This produces a token the API itself rejects with 401, which is the
 * thing the refresh path has to survive.
 */
function expiredAccessToken(userId: string): string {
  const secret = envValue('JWT_SECRET');
  expect(secret, 'JWT_SECRET is not readable — copy .env.example to .env.').toBeTruthy();

  const encode = (value: object): string =>
    Buffer.from(JSON.stringify(value), 'utf8').toString('base64url');

  const header = encode({ alg: 'HS256', typ: 'JWT' });
  const issued = Math.floor(Date.now() / 1000) - 7_200;
  const payload = encode({ sub: userId, role: 'patient', iat: issued, exp: issued + 900 });

  const signature = createHmac('sha256', secret as string)
    .update(`${header}.${payload}`)
    .digest('base64url');

  return `${header}.${payload}.${signature}`;
}

// ------------------------------------------------------------------- the spec --

test.describe('phase 3 — auth and users', () => {
  let api: APIRequestContext;

  test.beforeAll(async () => {
    api = await request.newContext();
  });

  test.afterAll(async () => {
    await api.dispose();
  });

  test('the emulator, the API and the seeded data are all present', async () => {
    const health = await api.get(`${API_URL}/v1/health`);
    expect(health.status(), 'Start the stack with `docker compose up -d`.').toBe(200);

    const config = await api.get(
      `${EMULATOR_HOST}/emulator/v1/projects/${PROJECT_ID}/config`,
    );
    expect(config.ok(), 'Start the Firebase Auth emulator with `pnpm emulator`.').toBeTruthy();
  });

  test('an email and password sign a seeded patient in', async ({ page }) => {
    await signIn(page, api, SEED_EMAILS.patient);

    await expect(page).toHaveURL(/\/home/);

    await page.goto('/profile');
    await expect(page.getByTestId('profile-heading')).toContainText(PATIENT_NAME);
    await expect(page.getByTestId('account-phone')).toHaveText(PATIENT_PHONE);
    await expect(page.getByTestId('account-role')).toHaveText('Patient');
  });

  test('the session survives a reload', async ({ page }) => {
    await signIn(page, api, SEED_EMAILS.patient);
    await page.goto('/profile');
    const before = await readSessionCookie(page);

    await page.reload();

    await expect(page.getByTestId('profile-heading')).toContainText(PATIENT_NAME);
    // Still the same tokens: a reload must not silently rotate the refresh token, or
    // two tabs would fight over the family and log each other out.
    expect((await readSessionCookie(page)).refreshToken).toBe(before.refreshToken);
  });

  test('a profile edit persists across a reload', async ({ page }) => {
    await signIn(page, api, SEED_EMAILS.patient);
    await page.goto('/profile');

    const edited = `Lakshmi Menon ${Date.now() % 100_000}`;
    await page.getByTestId('profile-name').fill(edited);
    await page.getByTestId('profile-save').click();
    await expect(page.getByTestId('profile-saved')).toHaveText('Saved.');

    await page.reload();
    await expect(page.getByTestId('profile-name')).toHaveValue(edited);
    await expect(page.getByTestId('profile-heading')).toContainText(edited);

    // Leave the seed data as we found it, so re-running the suite is idempotent.
    await page.getByTestId('profile-name').fill(PATIENT_NAME);
    await page.getByTestId('profile-save').click();
    await expect(page.getByTestId('profile-saved')).toHaveText('Saved.');
  });

  test('two addresses, the second made default, leaves exactly one default', async ({
    page,
  }) => {
    await signIn(page, api, SEED_EMAILS.patient);
    await page.goto('/profile');

    // Start from a known state — earlier runs may have left addresses behind.
    for (const button of await page.getByTestId(/^delete-/).all()) {
      await button.click();
      await expect(button).toBeHidden();
    }
    await expect(page.getByTestId('address-empty')).toBeVisible();

    await addAddress(page, { label: 'Home', line1: '12 Temple Road', pincode: '682001' });
    await addAddress(page, { label: 'Work', line1: '4 Marine Drive', pincode: '682031' });

    // The first address is default on its own; the second is not.
    await expect(page.getByTestId('default-badge')).toHaveCount(1);

    await page.getByTestId('make-default-Work').click();
    await expect(page.getByTestId('make-default-Home')).toBeVisible();

    // Exactly one, and it is the one we promoted. Not "at least one".
    await expect(page.getByTestId('default-badge')).toHaveCount(1);
    const defaults = page.locator('[data-testid="address-card"][data-default="true"]');
    await expect(defaults).toHaveCount(1);
    await expect(defaults).toContainText('Work');

    // Deleting the default promotes the survivor rather than leaving none.
    await page.getByTestId('delete-Work').click();
    await expect(page.getByTestId('default-badge')).toHaveCount(1);
    await expect(
      page.locator('[data-testid="address-card"][data-default="true"]'),
    ).toContainText('Home');
  });

  test('the sixth OTP request in a window is rate limited', async () => {
    // Straight at the API: the point is the Redis window, and driving six full UI
    // rounds would test the browser rather than the limit.
    const codes: number[] = [];

    for (let attempt = 0; attempt < 6; attempt += 1) {
      const response = await api.post(`${API_URL}/v1/auth/otp/start`, {
        data: { phone: RATE_LIMIT_PHONE },
      });
      codes.push(response.status());

      if (response.status() === 200) {
        const body = (await response.json()) as { remainingAttempts: number };
        expect(body.remainingAttempts).toBe(4 - attempt);
      } else {
        const body = (await response.json()) as {
          error: { code: string; details?: { retryAfterSeconds?: number } };
        };
        // The client switches on the code, never the message.
        expect(body.error.code).toBe('RATE_LIMITED');
        // A real countdown, not "try again later".
        expect(body.error.details?.retryAfterSeconds).toBeGreaterThan(0);
      }
    }

    expect(codes).toEqual([200, 200, 200, 200, 200, 429]);
  });

  test('a malformed number is rejected without being echoed back', async () => {
    const response = await api.post(`${API_URL}/v1/auth/otp/start`, {
      data: { phone: '+1555000111' },
    });

    expect(response.status()).toBe(422);
    const raw = await response.text();
    expect(JSON.parse(raw).error.code).toBe('VALIDATION_FAILED');
    // Rule 8 is about logs, but a validation message is a log line's most common
    // source. The number must not survive the round trip.
    expect(raw).not.toContain('555000111');
  });

  test('an expired access token is refreshed automatically and the page still renders', async ({
    page,
  }) => {
    await signIn(page, api, SEED_EMAILS.patient);
    const original = await readSessionCookie(page);

    const claims = JSON.parse(
      Buffer.from(original.accessToken.split('.')[1] as string, 'base64url').toString('utf8'),
    ) as { sub: string };

    // A correctly signed token that expired two hours ago, paired with the live
    // refresh token — exactly what a browser holds after a laptop wakes up.
    const expired = expiredAccessToken(claims.sub);
    await writeSessionCookie(page, {
      accessToken: expired,
      refreshToken: original.refreshToken,
    });

    await page.goto('/profile');

    // No redirect to /login, and the page rendered from the API.
    await expect(page).toHaveURL(/\/profile$/);
    await expect(page.getByTestId('profile-heading')).toContainText(PATIENT_NAME);

    const rotated = await readSessionCookie(page);

    // Compared against the *expired* token, not the one sign-in produced: an access
    // token is `{sub, role, iat, exp}` and nothing else, so a token minted in the same
    // second as the original is byte-identical to it. Asserting inequality there would
    // fail roughly whenever the machine is fast, which is precisely backwards.
    expect(rotated.accessToken).not.toBe(expired);
    // Rotating: the refresh token is consumed and replaced, never reused.
    expect(rotated.refreshToken).not.toBe(original.refreshToken);

    // And the replaced one is dead, which is what makes the rotation worth having.
    const replay = await api.post(`${API_URL}/v1/auth/refresh`, {
      data: { refreshToken: original.refreshToken },
    });
    expect(replay.status()).toBe(401);
  });

  test('a replayed refresh token kills the whole family', async () => {
    const context = await request.newContext();
    const session = await sessionViaApi(context, PATIENT_PHONE);

    const first = await context.post(`${API_URL}/v1/auth/refresh`, {
      data: { refreshToken: session.refreshToken },
    });
    expect(first.status()).toBe(200);
    const rotated = (await first.json()) as { refreshToken: string };

    // The replay.
    const replay = await context.post(`${API_URL}/v1/auth/refresh`, {
      data: { refreshToken: session.refreshToken },
    });
    expect(replay.status()).toBe(401);

    // And the legitimately rotated token dies with it — at this point the attacker
    // and the real holder are indistinguishable, so both are signed out.
    const after = await context.post(`${API_URL}/v1/auth/refresh`, {
      data: { refreshToken: rotated.refreshToken },
    });
    expect(after.status()).toBe(401);

    await context.dispose();
  });

  test('a patient calling an admin endpoint gets 403 with a stable code', async ({ page }) => {
    await signIn(page, api, SEED_EMAILS.patient);
    const { accessToken } = await readSessionCookie(page);

    const response = await api.get(`${API_URL}/v1/admin/dashboard`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    expect(response.status()).toBe(403);
    expect(((await response.json()) as { error: { code: string } }).error.code).toBe(
      'FORBIDDEN',
    );
  });

  test('an unauthenticated call is refused, and a protected page redirects', async ({
    page,
  }) => {
    const unauthenticated = await api.get(`${API_URL}/v1/auth/me`);
    expect(unauthenticated.status()).toBe(401);
    expect(((await unauthenticated.json()) as { error: { code: string } }).error.code).toBe(
      'UNAUTHORIZED',
    );

    await page.goto('/profile');
    await expect(page).toHaveURL(/\/login\?next=%2Fprofile/);
  });

  test('signing out ends the session and the protected route redirects again', async ({
    page,
  }) => {
    await signIn(page, api, SEED_EMAILS.patient);
    const { refreshToken } = await readSessionCookie(page);

    await page.getByTestId('nav-user-menu').click();
    await page.getByTestId('sign-out').click();
    await page.waitForURL('**/login**');

    // The cookie is gone from the browser…
    const cookies = await page.context().cookies();
    expect(cookies.find((cookie) => cookie.name === SESSION_COOKIE)?.value ?? '').toBe('');

    // …and the refresh token is revoked server-side, so a copy of it is worthless.
    const revoked = await api.post(`${API_URL}/v1/auth/refresh`, { data: { refreshToken } });
    expect(revoked.status()).toBe(401);

    await page.goto('/profile');
    await expect(page).toHaveURL(/\/login/);
  });

  test('the register screen carries visible consent and login shows an emergency notice', async ({
    page,
  }) => {
    await page.goto('/register');

    const consent = page.getByTestId('consent');
    // DPDP Act 2023: consent is captured, not assumed. An unchecked box is the
    // difference between consent and a dark pattern.
    await expect(consent).not.toBeChecked();

    await page.getByTestId('email-input').fill('newuser@demo.dheergayush.local');
    await page.getByTestId('password-input').fill('Demo1234!');
    await page.getByTestId('confirm-password-input').fill('Demo1234!');
    await page.getByTestId('register-submit').click();
    await expect(page.getByTestId('register-error')).toBeVisible();

    await page.goto('/login');
    // Telemedicine Practice Guidelines 2020.
    await expect(page.getByTestId('emergency-note')).toContainText('112');
  });
});

// ---------------------------------------------------------------- utilities --

async function addAddress(
  page: Page,
  address: { label: string; line1: string; pincode: string },
): Promise<void> {
  await page.getByTestId('address-label').fill(address.label);
  await page.getByTestId('address-line1').fill(address.line1);
  await page.getByTestId('address-city').fill('Kochi');
  await page.getByTestId('address-state').fill('Kerala');
  await page.getByTestId('address-pincode').fill(address.pincode);
  await page.getByTestId('address-save').click();

  await expect(page.getByTestId('address-list')).toContainText(address.label);
}

/**
 * A session obtained without a browser.
 *
 * The emulator's `signInWithPhoneNumber` REST pair is the same one the JS SDK calls,
 * so this is the app's own flow minus the DOM — worth it for the token-replay test,
 * where a browser adds nothing but seconds.
 */
async function sessionViaApi(
  context: APIRequestContext,
  phone: string,
): Promise<{ accessToken: string; refreshToken: string }> {
  const key = process.env['NEXT_PUBLIC_FIREBASE_API_KEY'] ?? 'demo-api-key';

  const sent = await context.post(
    `${EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:sendVerificationCode?key=${key}`,
    { data: { phoneNumber: phone } },
  );
  expect(sent.ok(), 'The emulator refused to send a verification code.').toBeTruthy();
  const { sessionInfo } = (await sent.json()) as { sessionInfo: string };

  const code = await latestVerificationCode(context, phone);

  const verified = await context.post(
    `${EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:signInWithPhoneNumber?key=${key}`,
    { data: { sessionInfo, code } },
  );
  expect(verified.ok(), 'The emulator refused the verification code.').toBeTruthy();
  const { idToken } = (await verified.json()) as { idToken: string };

  const session = await context.post(`${API_URL}/v1/auth/session`, {
    data: { firebaseIdToken: idToken, consent: true },
  });
  expect(session.status(), 'The API refused the Firebase ID token.').toBe(200);

  return (await session.json()) as { accessToken: string; refreshToken: string };
}
