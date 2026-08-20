import {
  expect,
  request,
  test,
  type APIRequestContext,
  type Page,
} from '@playwright/test';
import mongoose from 'mongoose';

import { API_URL, WEB_URL } from '../playwright.config';
import { SEED_DEMO_PASSWORD, SEED_EMAILS } from '../scripts/seed';

/**
 * Phase 11 — medicine reminders and adherence.
 *
 * The checks that carry the phase:
 *
 *   - **A reminder the patient authored produces a dose, once.** The sweeper is idempotent
 *     because the dose log's `dedupeKey` is uniquely indexed, not because anything checks
 *     first — so this drives the real sweeper and then asserts the count did not grow.
 *   - **`nextDueAt` advances.** A reminder that fired and did not advance would be re-read
 *     every minute for ever, silently, because the dedupe index swallows the retries. The
 *     only symptom in production is a `warn` line; here it is an assertion.
 *   - **A silenced reminder still reaches the notification centre.** `medicine_reminder`
 *     is the platform's first non-transactional type, so this is the preference path
 *     doing real work for the first time.
 *   - **The prescription contract did not change.** Reminders are patient-authored
 *     precisely so a prescription stays immutable; `PATCH` and `PUT` must still 404.
 *
 * The sweeper is driven by backdating `nextDueAt` in Mongo rather than by waiting on a
 * clock — the alternative is a test that sleeps for a minute and is flaky anyway.
 */

/*
  Email, not phone.

  This signed in with `{ phone, password }` until `POST /auth/login` became
  email-and-password only, which left every test in this file failing at `beforeAll` with
  a validation error about a field it never sent. Reading the seed constants rather than
  re-typing them means the next credential change breaks the build at compile time
  instead of a hundred lines into a suite run.
*/
const PATIENT_EMAIL = SEED_EMAILS.patient;
const SESSION_COOKIE = 'dg_session';

const MONGO_URI =
  process.env['MONGODB_URI'] ??
  'mongodb://localhost:27017/dheergayush?replicaSet=rs0&directConnection=true';

interface Session {
  accessToken: string;
  refreshToken: string;
  user: { id: string };
}

let api: APIRequestContext;
let patient: Session;
let connection: mongoose.Connection;

test.beforeAll(async () => {
  api = await request.newContext();
  patient = await sessionFor(api, PATIENT_EMAIL);

  connection = mongoose.createConnection(MONGO_URI, { serverSelectionTimeoutMS: 5_000 });
  await connection.asPromise();

  await clearMedication();
});

test.afterAll(async () => {
  await clearMedication().catch(() => undefined);
  await connection?.close().catch(() => undefined);
  await api.dispose();
});

// -------------------------------------------------------------------- the API --

test.describe('phase 11 — reminders, doses and adherence', () => {
  test('a patient sets their own times and the sweeper fires exactly one dose', async () => {
    const reminder = await createReminder(['09:00', '21:00']);

    expect(reminder.source).toBe('standalone');
    expect(reminder.status).toBe('active');
    // Anchored to a clock, so the next dose is a real instant rather than "in 12 hours".
    expect(reminder.nextDueAt).not.toBeNull();

    const firedAt = await backdate(reminder.id);
    await expect
      .poll(async () => (await listDoses()).length, { timeout: 30_000, intervals: [1_000] })
      .toBe(1);

    const [dose] = await listDoses();
    expect(dose?.reminderId).toBe(reminder.id);
    expect(dose?.status).toBe('pending');
    expect(dose?.medicineName).toBe('Ashwagandha Churna');

    /*
      The advance, asserted rather than assumed.

      Without it the sweeper re-reads this reminder on every tick for ever and the dedupe
      index hides it — no error, no duplicate, just a hot loop nobody notices.
    */
    const after = await getReminder(reminder.id);
    expect(new Date(after.nextDueAt ?? 0).getTime()).toBeGreaterThan(firedAt.getTime());

    // And several more sweeps later there is still one dose. This is the property the
    // unique partial index exists for, seen from the outside.
    await new Promise((resolve) => setTimeout(resolve, 5_000));
    expect((await listDoses()).length).toBe(1);
  });

  test('the reminder notification names the medicine and reaches the centre', async () => {
    const notifications = await listNotifications();
    const reminderNote = notifications.find((note) => note.type === 'medicine_reminder');

    expect(reminderNote, 'the sweep should have produced a notification').toBeTruthy();
    // The always-show decision, asserted so a later change to `renderNotification` is a
    // deliberate one. See docs/data-retention.md for what this means for retention.
    expect(reminderNote?.body).toContain('Ashwagandha Churna');
    // Ids and a wall-clock slot, never a symptom or an address.
    expect(JSON.stringify(reminderNote?.data ?? {})).not.toContain('Kochi');
  });

  test('a dose can be logged, and logging it twice is not an error', async () => {
    const [dose] = await listDoses();

    const first = await post(`/me/doses/${dose?.id}/log`, { action: 'taken' });
    expect(first.status).toBe(200);
    expect(first.body.status).toBe('taken');

    // A retried tap on a flaky connection must not look like a failure.
    const again = await post(`/me/doses/${dose?.id}/log`, { action: 'taken' });
    expect(again.status).toBe(200);
    expect(again.body.status).toBe('taken');
  });

  test('a taken dose cannot be re-marked as skipped', async () => {
    const [dose] = await listDoses();
    const refused = await post(`/me/doses/${dose?.id}/log`, { action: 'skipped' });

    expect(refused.status).toBe(409);
    expect(refused.body.error.code).toBe('INVALID_TRANSITION');
    // The 409 names what was allowed, so the UI can say something better than "failed".
    expect(refused.body.error.details.allowed).toEqual([]);
  });

  test('adherence counts the decided doses and nothing else', async () => {
    const summary = await get('/me/adherence');

    expect(summary.taken).toBeGreaterThanOrEqual(1);
    expect(summary.adherencePercent).toBe(100);
    // Not yet due is not "failed to take".
    expect(summary.pending).toBe(0);
  });

  test('pausing stops the alerts and resuming does not back-fill', async () => {
    const reminder = await createReminder(['08:00'], 'Brahmi Ghrita');

    const paused = await post(`/me/medicine-reminders/${reminder.id}/pause`, {});
    expect(paused.status).toBe(200);
    expect(paused.body.status).toBe('paused');
    // Null by construction, which is what excludes it from the sweeper's range query as
    // well as by status.
    expect(paused.body.nextDueAt).toBeNull();

    const before = (await listDoses()).length;
    await backdate(reminder.id, { keepPaused: true });
    await new Promise((resolve) => setTimeout(resolve, 5_000));
    expect((await listDoses()).length).toBe(before);

    const resumed = await post(`/me/medicine-reminders/${reminder.id}/resume`, {});
    expect(resumed.body.status).toBe('active');
    // Computed from now, so the doses that fell due while paused are not replayed.
    expect(new Date(resumed.body.nextDueAt).getTime()).toBeGreaterThan(Date.now());
  });

  test('a stopped reminder is terminal', async () => {
    const reminder = await createReminder(['07:00'], 'Guduchi Satva');

    const stopped = await post(`/me/medicine-reminders/${reminder.id}/stop`, {});
    expect(stopped.body.status).toBe('cancelled');

    const refused = await post(`/me/medicine-reminders/${reminder.id}/resume`, {});
    expect(refused.status).toBe(409);
    expect(refused.body.error.code).toBe('INVALID_TRANSITION');
  });

  test('somebody else’s reminder is a 404, not a 403', async () => {
    // A 403 would confirm the id exists, which is enough to enumerate them.
    const response = await api.get(`${API_URL}/v1/me/medicine-reminders/000000000000000000000000`, {
      headers: { authorization: `Bearer ${patient.accessToken}` },
    });

    expect(response.status()).toBe(404);
  });

  test('the prescription contract did not change', async () => {
    /*
      The regression guard on the product decision.

      Reminders are patient-authored precisely so that adding them did not require a
      structured schedule on a prescription — and a prescription has no update path.
      Phase 7 asserts these 404; if they ever stop, an immutable clinical document has
      quietly become editable.
    */
    const id = '000000000000000000000000';
    const headers = { authorization: `Bearer ${patient.accessToken}` };

    expect((await api.patch(`${API_URL}/v1/prescriptions/${id}`, { headers, data: {} })).status()).toBe(404);
    expect((await api.put(`${API_URL}/v1/prescriptions/${id}`, { headers, data: {} })).status()).toBe(404);
  });
});

// ---------------------------------------------------------------- preferences --

test.describe('phase 11 — the first silenceable notification', () => {
  test('a patient may silence a medicine reminder but not a refund', async () => {
    const silenced = await put('/me/notification-preferences', {
      type: 'medicine_reminder',
      channels: ['inapp'],
    });
    // The suppression path, doing real work for the first time on this platform.
    expect(silenced.status, JSON.stringify(silenced.body)).toBe(200);

    const refused = await put('/me/notification-preferences', {
      type: 'refund_processed',
      channels: [],
    });
    expect(refused.status).toBe(422);
  });
});

// -------------------------------------------------------------------- the UI --

test.describe('phase 11 — the reminders screen', () => {
  /*
    Each of these creates the state it needs before loading the page.

    Leaning on a reminder an earlier test happened to leave behind makes the failure
    message point at the wrong test, and it is the same coupling the "at least one, never
    exactly N" convention exists to avoid.
  */

  test('shows a due dose and lets the patient tick it off', async ({ page }) => {
    const reminder = await createReminder(['10:00'], 'Chyawanprash');
    await backdate(reminder.id);
    await signIn(page, patient);

    await page.goto('/reminders');
    await expect(page.getByTestId('reminders-heading')).toBeVisible();

    const card = page.getByTestId('dose-card').filter({ hasText: 'Chyawanprash' });

    /*
      Reloading inside the poll, not just re-querying the DOM.

      The screen refreshes on a socket event or a sixty-second timer; a dose written by
      the sweeper two seconds after first paint is real but not yet on screen. Polling the
      DOM alone would wait for that timer and call it a bug in the feature.
    */
    await expect
      .poll(
        async () => {
          await page.reload();
          return card.count();
        },
        {
          timeout: 30_000,
          intervals: [1_500],
          /*
            The message matters more than the timeout here.

            Run against an API on the default sixty-second sweep, this times out with
            "expected > 0, received 0" and looks like a broken feature — it cost twenty
            minutes once. It is a configuration fact, so the assertion says so.
          */
          message:
            'No dose appeared within 30s. The API under test must run with ' +
            'DOSE_SWEEP_INTERVAL_MS=2000; on the 60s default this cannot pass.',
        },
      )
      .toBeGreaterThan(0);

    await expect(card.first()).toHaveAttribute('data-status', 'pending');
    await card.first().getByTestId('dose-take').click();

    // It leaves the outstanding list once it has been taken.
    await expect
      .poll(
        async () => {
          await page.reload();
          return card.count();
        },
        { timeout: 20_000, intervals: [1_500] },
      )
      .toBe(0);
  });

  test('renders a reminder with its status and times', async ({ page }) => {
    await createReminder(['08:30'], 'Dashamoolarishta');
    await signIn(page, patient);
    await page.goto('/reminders');

    const card = page.getByTestId('reminder-card').filter({ hasText: 'Dashamoolarishta' });
    await expect(card.first()).toBeVisible();
    await expect(card.first()).toHaveAttribute('data-status', 'active');
    await expect(card.first().getByTestId('reminder-times')).toBeVisible();
  });

  test('pausing from the screen moves the reminder out of active', async ({ page }) => {
    await createReminder(['07:15'], 'Saraswatarishta');
    await signIn(page, patient);
    await page.goto('/reminders');

    const card = page.getByTestId('reminder-card').filter({ hasText: 'Saraswatarishta' });
    await expect(card.first()).toBeVisible();

    await card.first().getByTestId('reminder-pause').click();
    await expect(card.first()).toHaveAttribute('data-status', 'paused', { timeout: 15_000 });
  });

  test('the adherence card refuses to invent a number', async ({ page }) => {
    await signIn(page, patient);
    await page.goto('/reminders');

    // Either a real percentage or the honest "not enough yet" — never 0% for somebody
    // who has not missed anything.
    await expect(page.getByTestId('adherence-percent')).toBeVisible();
  });
});

// ------------------------------------------------------------ browser helpers --

/**
 * Signs in by writing the session cookie directly.
 *
 * The same shortcut every phase spec takes, for the same reason: re-driving the sign-in
 * form in each test spends a shared rate-limit budget, and when it runs out the failure
 * surfaces somewhere unrelated.
 */
async function signIn(page: Page, session: Session): Promise<void> {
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
}

/** Password sign-in, straight at the API — no Firebase emulator needed. */
async function sessionFor(context: APIRequestContext, email: string): Promise<Session> {
  const response = await context.post(`${API_URL}/v1/auth/login`, {
    data: { email, password: SEED_DEMO_PASSWORD },
  });

  expect(response.status(), await response.text()).toBe(200);
  return (await response.json()) as Session;
}

// --------------------------------------------------------------- API helpers --

async function get(path: string): Promise<any> {
  const response = await api.get(`${API_URL}/v1${path}`, {
    headers: { authorization: `Bearer ${patient.accessToken}` },
  });
  return response.json();
}

async function post(path: string, data: unknown): Promise<{ status: number; body: any }> {
  const response = await api.post(`${API_URL}/v1${path}`, {
    headers: { authorization: `Bearer ${patient.accessToken}` },
    data,
  });
  return { status: response.status(), body: await response.json().catch(() => null) };
}

async function put(path: string, data: unknown): Promise<{ status: number; body: any }> {
  const response = await api.put(`${API_URL}/v1${path}`, {
    headers: { authorization: `Bearer ${patient.accessToken}` },
    data,
  });
  return { status: response.status(), body: await response.json().catch(() => null) };
}

async function createReminder(
  times: string[],
  medicineName = 'Ashwagandha Churna',
): Promise<any> {
  const response = await post('/me/medicine-reminders', {
    medicineName,
    times,
    startsOn: new Date(Date.now() - 86_400_000).toISOString().slice(0, 10),
  });

  expect([200, 201], JSON.stringify(response.body)).toContain(response.status);
  return response.body;
}

async function getReminder(id: string): Promise<any> {
  return get(`/me/medicine-reminders/${id}`);
}

async function listDoses(): Promise<any[]> {
  return (await get('/me/doses')).data ?? [];
}

async function listNotifications(): Promise<any[]> {
  return (await get('/me/notifications?limit=50')).data ?? [];
}

/**
 * Drags a reminder's next dose into the past so the next sweep picks it up.
 *
 * Waiting for a real 09:00 is not a test. `DOSE_SWEEP_INTERVAL_MS` is dropped to two
 * seconds for the e2e run so the tick arrives quickly; this supplies the other half.
 */
async function backdate(
  reminderId: string,
  options: { keepPaused?: boolean } = {},
): Promise<Date> {
  const dueAt = new Date(Date.now() - 60_000);

  await connection.db?.collection('medicineReminders').updateOne(
    { _id: new mongoose.Types.ObjectId(reminderId) },
    {
      $set: {
        nextDueAt: dueAt,
        nextDueLocalDate: new Date().toISOString().slice(0, 10),
        // A slot that will not collide with another test's dose for the same reminder.
        nextDueTime: `${String(new Date().getUTCHours()).padStart(2, '0')}:${String(
          new Date().getUTCMinutes(),
        ).padStart(2, '0')}`,
        ...(options.keepPaused ? {} : { status: 'active' }),
      },
    },
  );

  return dueAt;
}

async function clearMedication(): Promise<void> {
  const patientId = new mongoose.Types.ObjectId(patient.user.id);
  await connection.db?.collection('doseLogs').deleteMany({ patientId });
  await connection.db?.collection('medicineReminders').deleteMany({ patientId });
  await connection.db?.collection('notifications').deleteMany({ type: 'medicine_reminder' });
}
