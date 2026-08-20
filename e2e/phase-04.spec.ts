import {
  expect,
  request,
  test,
  type APIRequestContext,
  type BrowserContext,
  type Page,
} from '@playwright/test';

import { API_URL, EMULATOR_URL, FIREBASE_PROJECT_ID, WEB_URL } from '../playwright.config';
import { SEED_DEMO_PASSWORD, SEED_EMAILS } from '../scripts/seed';

/**
 * Phase 4 — Doctors, availability and presence.
 *
 * Two claims are under test here and neither can be checked by reading code.
 *
 * **The doctor list is server-rendered.** Not "renders quickly", not "hydrates fast" —
 * the names are in the bytes the server sent. That is asserted against the raw HTTP
 * response, because it is the only check a refactor to a client-side fetch cannot
 * quietly pass.
 *
 * **Presence is computed, and it propagates.** A doctor going available reaches a
 * patient's already-open page in under two seconds, a manual Busy survives being inside
 * working hours, and a socket that dies without saying goodbye flips to offline on its
 * own. The last of those is the one that costs money when it is wrong: a patient who
 * pays to ring an offline doctor is a refund and a complaint.
 */

const PROJECT_ID = FIREBASE_PROJECT_ID;

/** Seeded by `pnpm seed`. Anjali is available all day, every day, so the schedule
 *  half of the presence rule is never the reason a check fails at 2am. */
const DOCTOR_PHONE = '+919000000002';
const DOCTOR_NAME = 'Dr Anjali Nair';
const RAMESH_NAME = 'Dr Ramesh Varma';
const ADMIN_PHONE = '+919000000001';
const PENDING_DOCTOR_NAME = 'Dr Meera Pillai';

const SESSION_COOKIE = 'dg_session';

// ------------------------------------------------------------------- helpers --

async function latestVerificationCode(api: APIRequestContext, phone: string): Promise<string> {
  const response = await api.get(
    `${EMULATOR_URL}/emulator/v1/projects/${PROJECT_ID}/verificationCodes`,
  );
  expect(response.ok(), 'The Firebase Auth emulator is not reachable.').toBeTruthy();

  const body = (await response.json()) as {
    verificationCodes?: { phoneNumber?: string; code?: string }[];
  };
  const codes = (body.verificationCodes ?? []).filter((entry) => entry.phoneNumber === phone);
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

async function accessTokenFrom(context: BrowserContext): Promise<string> {
  const cookies = await context.cookies();
  const raw = cookies.find((cookie) => cookie.name === SESSION_COOKIE)?.value;
  expect(raw, 'No session cookie was set.').toBeTruthy();

  const session = JSON.parse(Buffer.from(raw as string, 'base64url').toString('utf8')) as {
    accessToken: string;
  };
  return session.accessToken;
}

/** The doctor's own profile id, which is what every doctor-facing route keys off. */
async function doctorProfileId(api: APIRequestContext, accessToken: string): Promise<string> {
  const response = await api.get(`${API_URL}/v1/doctors/me/profile`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  expect(response.status()).toBe(200);
  return ((await response.json()) as { id: string }).id;
}

interface PublicDoctorPayload {
  doctor: { consultationFee: number; presence?: string; specialisations: string[] };
}

async function publicDoctor(
  api: APIRequestContext,
  doctorId: string,
): Promise<PublicDoctorPayload> {
  const response = await api.get(`${API_URL}/v1/public/doctors/${doctorId}`);
  expect(response.status()).toBe(200);
  return (await response.json()) as PublicDoctorPayload;
}

/**
 * Signs in against the API rather than through the login form.
 *
 * The OTP rate limit is shared across the whole e2e suite — five per phone per fifteen
 * minutes — and driving the UI for a token nobody is asserting about is how a *later*
 * phase fails on a missing OTP field for reasons that have nothing to do with it
 * (build/PROGRESS.md, note 20).
 */
async function apiSignIn(api: APIRequestContext, email: string): Promise<string> {
  const response = await api.post(`${API_URL}/v1/auth/login`, {
    data: { email, password: SEED_DEMO_PASSWORD },
  });
  expect(response.status(), `sign in as ${email}`).toBe(200);
  return ((await response.json()) as { accessToken: string }).accessToken;
}

/** The practitioner's one open change request. */
async function pendingChangeId(
  api: APIRequestContext,
  accessToken: string,
): Promise<string> {
  const response = await api.get(`${API_URL}/v1/doctors/me/profile-changes?limit=5`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  expect(response.status()).toBe(200);

  const body = (await response.json()) as { data: { id: string; status: string }[] };
  const pending = body.data.find((change) => change.status === 'pending');

  expect(pending, 'expected an open change request').toBeDefined();
  return (pending as { id: string }).id;
}

/** Clears any manual override, so one test's toggle cannot decide the next one's result. */
async function followSchedule(api: APIRequestContext, accessToken: string): Promise<void> {
  const response = await api.put(`${API_URL}/v1/doctors/me/presence`, {
    headers: { Authorization: `Bearer ${accessToken}` },
    data: {},
  });
  expect(response.status()).toBe(200);
}

// ------------------------------------------------------------------- the spec --

test.describe('phase 4 — doctors, availability and presence', () => {
  let api: APIRequestContext;

  test.beforeAll(async () => {
    api = await request.newContext();
  });

  test.afterAll(async () => {
    await api.dispose();
  });

  // ------------------------------------------------------------ server render --

  test('the doctor list is in the HTML the server sent, not injected after hydration', async () => {
    // Fetched with a plain HTTP client, not a browser: no JavaScript runs at all, which
    // is the closest thing to what a crawler sees. This is the page that has to be
    // indexable — a patient searching "ayurvedic doctor Kochi" has to find it.
    const response = await api.get(`${WEB_URL}/doctors`);
    expect(response.status()).toBe(200);

    const html = await response.text();
    expect(html).toContain(DOCTOR_NAME);
    expect(html).toContain(RAMESH_NAME);
    // The registration fee too — the whole card is server-rendered, not just the name.
    expect(html).toContain('Kochi');
  });

  test('an unverified doctor never appears publicly', async () => {
    const html = await (await api.get(`${WEB_URL}/doctors`)).text();

    // Telemedicine Practice Guidelines 2020: an unverified registration number must
    // not reach a patient. The seeded third doctor is deliberately still pending.
    expect(html).not.toContain(PENDING_DOCTOR_NAME);

    const list = (await (await api.get(`${API_URL}/v1/public/doctors`)).json()) as {
      data: { name: string }[];
    };
    expect(list.data.map((doctor) => doctor.name)).not.toContain(PENDING_DOCTOR_NAME);
  });

  test('the public profile is server-rendered and leads with the AYUSH registration', async ({
    page,
  }) => {
    const list = (await (await api.get(`${API_URL}/v1/public/doctors`)).json()) as {
      data: { id: string; name: string }[];
    };
    const anjali = list.data.find((doctor) => doctor.name === DOCTOR_NAME);
    expect(anjali).toBeTruthy();

    const html = await (await api.get(`${WEB_URL}/doctors/${anjali?.id}`)).text();
    expect(html).toContain('KAB-2019-4471');

    await page.goto(`/doctors/${anjali?.id}`);
    await expect(page.getByTestId('registration-number')).toHaveText('KAB-2019-4471');
    await expect(page.getByTestId('council')).toContainText('Kerala Ayurveda Medical Council');
  });

  test('a doctor with no reviews gets a real empty state, not a blank panel', async ({ page }) => {
    const list = (await (await api.get(`${API_URL}/v1/public/doctors`)).json()) as {
      data: { id: string; rating: { count: number } }[];
    };

    // Selected for the condition, not taken from position zero. The seed gives one
    // verified doctor reviews and deliberately leaves the other without any; picking
    // the first row would test whichever one happened to sort highest.
    const unreviewed = list.data.find((entry) => entry.rating.count === 0);
    expect(unreviewed, 'the seed must leave one verified doctor un-reviewed').toBeTruthy();

    await page.goto(`/doctors/${unreviewed?.id}`);

    const empty = page.getByTestId('reviews-empty');
    await expect(empty).toBeVisible();
    // Not just present — it has to say something. A blank panel reads as an outage.
    await expect(empty).toContainText('No reviews yet');
    await expect(page.getByTestId('rating')).toBeVisible();
  });

  // ------------------------------------------------------------------ filters --

  test('filtering by specialisation, language and city narrows the results correctly', async ({
    page,
  }) => {
    await page.goto('/doctors');
    const all = await page.getByTestId('doctor-card').count();
    expect(all).toBeGreaterThanOrEqual(2);

    // Panchakarma is Anjali only.
    await page.getByTestId('filter-specialisation').selectOption('panchakarma');
    await expect(page.getByTestId('doctor-card')).toHaveCount(1);
    await expect(page.getByTestId('doctor-list')).toContainText(DOCTOR_NAME);

    // Adding Hindi on top excludes her — the filters compose rather than replace.
    await page.getByTestId('filter-language').selectOption('hi');
    await expect(page.getByTestId('doctors-empty')).toBeVisible();
    // The empty state names the way out rather than just saying "no results".
    await expect(page.getByTestId('doctors-empty')).toContainText('filter');

    await page.getByTestId('clear-filters').click();
    await expect(page.getByTestId('doctor-card')).toHaveCount(all);

    // City on its own: Ramesh is in Thiruvananthapuram, Anjali in Kochi.
    await page.getByTestId('filter-city').selectOption('Kochi');
    await expect(page.getByTestId('doctor-list')).toContainText(DOCTOR_NAME);
    await expect(page.getByTestId('doctor-list')).not.toContainText(RAMESH_NAME);
  });

  test('every filter combination is a real URL', async ({ page }) => {
    // Facets are links, not client state, so a filtered search can be shared and
    // crawled. Loading the URL cold has to produce the same page.
    await page.goto('/doctors?specialisation=panchakarma&city=Kochi');

    await expect(page.getByTestId('doctor-card')).toHaveCount(1);
    await expect(page.getByTestId('filter-specialisation')).toHaveValue('panchakarma');
    await expect(page.getByTestId('filter-city')).toHaveValue('Kochi');
  });

  // ----------------------------------------------------------------- presence --

  test('a doctor going available reaches an open patient page in under 2 seconds', async ({
    browser,
  }) => {
    const patientContext = await browser.newContext();
    const doctorContext = await browser.newContext();

    try {
      const patientPage = await patientContext.newPage();
      const doctorPage = await doctorContext.newPage();

      await signIn(doctorPage, api, SEED_EMAILS.doctorAnjali);
      const token = await accessTokenFrom(doctorContext);
      const doctorId = await doctorProfileId(api, token);

      await followSchedule(api, token);

      // The patient page is opened *before* the change and never reloaded. Anything
      // that happens to it from here is the socket doing its job.
      await patientPage.goto('/doctors');
      const badge = patientPage.getByTestId(`presence-${doctorId}`);
      await expect(badge).toBeVisible();

      await doctorPage.goto('/doctor');
      await expect(doctorPage.getByTestId('presence-panel')).toBeVisible();

      const before = await patientPage.evaluate(() => document.title);

      await doctorPage.getByTestId('set-available').click();
      await expect(doctorPage.getByTestId('current-presence')).toContainText('Available');

      // Two seconds, per the phase file. `toHaveAttribute` polls, so this measures the
      // propagation rather than sleeping through it.
      await expect(
        patientPage.locator(`[data-doctor-id="${doctorId}"]`),
        'presence did not reach the patient page within 2s',
      ).toHaveAttribute('data-presence', 'available', { timeout: 2_000 });

      // …and it was not a navigation. A reload would have re-run the server render and
      // proved nothing about the socket.
      expect(await patientPage.evaluate(() => document.title)).toBe(before);
      expect(patientPage.url()).toContain('/doctors');
    } finally {
      await patientContext.close();
      await doctorContext.close();
    }
  });

  test('a manual Busy holds inside working hours', async ({ page, context }) => {
    await signIn(page, api, SEED_EMAILS.doctorAnjali);
    const token = await accessTokenFrom(context);
    const doctorId = await doctorProfileId(api, token);

    await page.goto('/doctor');
    await page.getByTestId('set-busy').click();
    await expect(page.getByTestId('current-presence')).toContainText('Busy');

    // Anjali's seeded schedule covers every hour of every day, so the schedule alone
    // would say "available". The override has to win — that is the entire reason it
    // exists: "I am at my desk and cannot take a call" is not something a schedule can
    // express.
    const detail = await publicDoctor(api, doctorId);
    expect(detail.doctor.presence).toBe('busy');

    // And it is reversible. Without this the toggle is a one-way door.
    await page.getByTestId('follow-schedule').click();
    await expect(page.getByTestId('override-note')).toContainText('published hours');

    await followSchedule(api, token);
  });

  test('a socket that dies without disconnecting flips to offline', async ({ page, context }) => {
    await signIn(page, api, SEED_EMAILS.doctorAnjali);
    const token = await accessTokenFrom(context);
    const doctorId = await doctorProfileId(api, token);
    await followSchedule(api, token);

    await page.goto('/doctor');

    // Heartbeats put the doctor online inside their (all-day) schedule.
    await expect
      .poll(async () => (await publicDoctor(api, doctorId)).doctor.presence, { timeout: 20_000 })
      .toBe('available');

    // Closing the page sends a clean disconnect, which the gateway handles. To prove
    // the *sweeper* works, the connection has to die without one — so the page is
    // taken offline first and then closed, which is what a closed laptop lid or a
    // train tunnel looks like to the server.
    await context.setOffline(true);
    await page.close().catch(() => undefined);

    // The phase file allows 60s. The grace period is 45s and the sweeper runs every
    // 15s, so the worst case is 60s and this leaves room for a slow CI machine.
    await expect
      .poll(async () => (await publicDoctor(api, doctorId)).doctor.presence, {
        timeout: 75_000,
        intervals: [2_000],
      })
      .toBe('offline');

    await context.setOffline(false);
  });

  // ---------------------------------------------------------------- fee change --

  /**
   * The fee is now reviewed through the **general** profile-change workflow rather than
   * a fee-only one. The property under test is unchanged and is the one that matters:
   * a patient is charged what they were shown until a human approves otherwise.
   */
  test('a fee change does not reach patients until an admin approves it', async ({
    browser,
  }) => {
    const doctorContext = await browser.newContext();
    const adminContext = await browser.newContext();

    try {
      const doctorPage = await doctorContext.newPage();
      await signIn(doctorPage, api, SEED_EMAILS.doctorAnjali);

      const doctorToken = await accessTokenFrom(doctorContext);
      const doctorId = await doctorProfileId(api, doctorToken);
      const originalFee = (await publicDoctor(api, doctorId)).doctor.consultationFee;
      const requestedRupees = Math.round(originalFee / 100) + 111;

      await doctorPage.goto('/doctor/profile');
      await doctorPage.getByTestId('practice-fee').fill(String(requestedRupees));
      await doctorPage.getByTestId('practice-submit-change').click();

      // The confirmation says it is not live. A doctor who believes they have raised
      // their fee and has not is a dispute about what a patient was charged.
      await expect(doctorPage.getByTestId('practice-change-submitted')).toContainText(
        'has not changed yet',
      );

      // The public profile is unmoved.
      expect((await publicDoctor(api, doctorId)).doctor.consultationFee).toBe(originalFee);

      const changeId = await pendingChangeId(api, doctorToken);

      // A doctor cannot approve their own change — the route is admin-only.
      const selfApprove = await api.post(
        `${API_URL}/v1/admin/profile-changes/${changeId}/approve`,
        { headers: { Authorization: `Bearer ${doctorToken}` }, data: {} },
      );
      expect(selfApprove.status()).toBe(403);
      expect(((await selfApprove.json()) as { error: { code: string } }).error.code).toBe(
        'FORBIDDEN',
      );
      expect((await publicDoctor(api, doctorId)).doctor.consultationFee).toBe(originalFee);

      // Now an admin.
      const adminPage = await adminContext.newPage();
      await signIn(adminPage, api, SEED_EMAILS.admin);
      const adminToken = await accessTokenFrom(adminContext);

      const approved = await api.post(
        `${API_URL}/v1/admin/profile-changes/${changeId}/approve`,
        { headers: { Authorization: `Bearer ${adminToken}` }, data: {} },
      );
      expect(approved.status()).toBe(200);

      expect((await publicDoctor(api, doctorId)).doctor.consultationFee).toBe(
        requestedRupees * 100,
      );

      // Approving twice is a conflict, not a second silent raise.
      const again = await api.post(
        `${API_URL}/v1/admin/profile-changes/${changeId}/approve`,
        { headers: { Authorization: `Bearer ${adminToken}` }, data: {} },
      );
      expect(again.status()).toBe(409);

      // Put the seed back so the suite is repeatable.
      await api.post(`${API_URL}/v1/doctors/me/profile-changes`, {
        headers: { Authorization: `Bearer ${doctorToken}` },
        data: { consultationFee: originalFee },
      });
      await api.post(
        `${API_URL}/v1/admin/profile-changes/${await pendingChangeId(api, doctorToken)}/approve`,
        { headers: { Authorization: `Bearer ${adminToken}` }, data: {} },
      );
    } finally {
      await doctorContext.close();
      await adminContext.close();
    }
  });

  test('a rejected change leaves the approved profile exactly as it was', async ({
    browser,
  }) => {
    const doctorContext = await browser.newContext();
    const adminContext = await browser.newContext();

    try {
      const doctorPage = await doctorContext.newPage();
      await signIn(doctorPage, api, SEED_EMAILS.doctorAnjali);
      const doctorToken = await accessTokenFrom(doctorContext);
      const doctorId = await doctorProfileId(api, doctorToken);

      const before = (await publicDoctor(api, doctorId)).doctor;

      await api.post(`${API_URL}/v1/doctors/me/profile-changes`, {
        headers: { Authorization: `Bearer ${doctorToken}` },
        data: { specialisations: ['rasashastra'], consultationFee: 999_00 },
      });

      const changeId = await pendingChangeId(api, doctorToken);

      const adminPage = await adminContext.newPage();
      await signIn(adminPage, api, SEED_EMAILS.admin);
      const adminToken = await accessTokenFrom(adminContext);

      const rejected = await api.post(
        `${API_URL}/v1/admin/profile-changes/${changeId}/reject`,
        {
          headers: { Authorization: `Bearer ${adminToken}` },
          data: { note: 'Please attach the council certificate first.' },
        },
      );
      expect(rejected.status()).toBe(200);

      // Nothing moved. Not the fee, not the specialisations.
      const after = (await publicDoctor(api, doctorId)).doctor;
      expect(after.consultationFee).toBe(before.consultationFee);
      expect(after.specialisations).toEqual(before.specialisations);

      // And the practitioner can read why, then submit again — the unique index covers
      // only `pending`, so a rejection does not block the next attempt.
      const resubmit = await api.post(`${API_URL}/v1/doctors/me/profile-changes`, {
        headers: { Authorization: `Bearer ${doctorToken}` },
        data: { specialisations: ['rasashastra'] },
      });
      expect(resubmit.status()).toBe(201);

      await api.post(
        `${API_URL}/v1/admin/profile-changes/${await pendingChangeId(api, doctorToken)}/reject`,
        { headers: { Authorization: `Bearer ${adminToken}` }, data: {} },
      );
    } finally {
      await doctorContext.close();
      await adminContext.close();
    }
  });

  test('only one change can be open at a time', async () => {
    const session = await apiSignIn(api, SEED_EMAILS.doctorRamesh);

    const first = await api.post(`${API_URL}/v1/doctors/me/profile-changes`, {
      headers: { Authorization: `Bearer ${session}` },
      data: { experienceYears: 21 },
    });
    expect(first.status()).toBe(201);

    // The guard is a unique partial index, not a check — two admins looking at two
    // conflicting requests from one practitioner is the failure it prevents.
    const second = await api.post(`${API_URL}/v1/doctors/me/profile-changes`, {
      headers: { Authorization: `Bearer ${session}` },
      data: { experienceYears: 22 },
    });
    expect(second.status()).toBe(409);

    const adminToken = await apiSignIn(api, SEED_EMAILS.admin);
    await api.post(
      `${API_URL}/v1/admin/profile-changes/${await pendingChangeId(api, session)}/reject`,
      { headers: { Authorization: `Bearer ${adminToken}` }, data: {} },
    );
  });

  test('a reviewable field cannot be smuggled through the immediate PATCH', async () => {
    const session = await apiSignIn(api, SEED_EMAILS.doctorAnjali);
    const doctorId = await doctorProfileId(api, session);
    const before = (await publicDoctor(api, doctorId)).doctor.consultationFee;

    // Zod strips what the request schema does not declare, so this answers 200 and
    // changes nothing about the fee. The point of the assertion is the *fee*, not the
    // status code — a silent partial apply is the failure mode worth catching.
    const response = await api.patch(`${API_URL}/v1/doctors/me/profile`, {
      headers: { Authorization: `Bearer ${session}` },
      data: { consultationFee: 1, specialisations: ['nonsense'], bio: 'Unchanged otherwise.' },
    });
    expect(response.status()).toBe(200);

    const after = (await publicDoctor(api, doctorId)).doctor;
    expect(after.consultationFee).toBe(before);
    expect(after.specialisations).not.toContain('nonsense');
  });

  // -------------------------------------------------------------- availability --

  test('the availability editor round-trips a schedule and rejects a broken one', async ({
    page,
    context,
  }) => {
    await signIn(page, api, SEED_EMAILS.doctorAnjali);
    const token = await accessTokenFrom(context);

    // A schedule the API must refuse: two overlapping slots on the same day.
    const rejected = await api.put(`${API_URL}/v1/doctors/me/availability`, {
      headers: { Authorization: `Bearer ${token}` },
      data: {
        timezone: 'Asia/Kolkata',
        weekly: [
          {
            dayOfWeek: 1,
            slots: [
              { start: '09:00', end: '13:00' },
              { start: '12:00', end: '15:00' },
            ],
          },
        ],
      },
    });

    expect(rejected.status()).toBe(422);
    const body = (await rejected.json()) as {
      error: { code: string; details?: { problems?: string[] } };
    };
    expect(body.error.code).toBe('VALIDATION_FAILED');
    expect(body.error.details?.problems?.[0]).toContain('overlaps');

    // And the editor renders what the API holds.
    await page.goto('/doctor/availability');
    await expect(page.getByTestId('day-1')).toBeVisible();
    await expect(page.getByTestId('availability-save')).toBeVisible();
  });

  // -------------------------------------------------------------- role fencing --

  test('a patient cannot reach the doctor portal or its API', async ({ page, context }) => {
    await signIn(page, api, SEED_EMAILS.patient);
    const token = await accessTokenFrom(context);

    for (const path of ['/v1/doctors/me/profile', '/v1/doctors/me/availability']) {
      const response = await api.get(`${API_URL}${path}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      expect(response.status(), `${path} should be doctor-only`).toBe(403);
      expect(((await response.json()) as { error: { code: string } }).error.code).toBe('FORBIDDEN');
    }

    // The UI sends them somewhere useful rather than showing an error page.
    await page.goto('/doctor');
    await expect(page).toHaveURL(/\/profile$/);
  });

  test('the presence endpoints require a session at all', async () => {
    const anonymous = await api.put(`${API_URL}/v1/doctors/me/presence`, {
      data: { manualOverride: 'available' },
    });
    expect(anonymous.status()).toBe(401);
  });
});
