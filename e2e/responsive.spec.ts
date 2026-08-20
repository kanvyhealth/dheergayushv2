import {
  expect,
  request,
  test,
  type APIRequestContext,
  type BrowserContext,
  type Page,
} from '@playwright/test';

import { API_URL, WEB_URL } from '../playwright.config';
import { SEED_DEMO_PASSWORD, SEED_EMAILS } from '../scripts/seed';

/**
 * Responsive layout, across every screen the redesign touched.
 *
 * The property under test is narrow but the one that actually breaks: **no page may
 * scroll the document sideways.** A horizontal scrollbar on a phone is the symptom of a
 * fixed-width table, an unwrapped flex row or a `min-w-` that survived a breakpoint, and
 * it makes the page feel broken in a way no screenshot review reliably catches — the
 * offending element is usually just off the right edge where nobody looks.
 *
 * Wide content is allowed to scroll *inside its own container* (the earnings chart and
 * every `ResponsiveTable` do), so the assertion is on `documentElement`, not on
 * descendants. Anything that legitimately overflows must clip itself.
 *
 * 360 is the narrowest phone worth supporting, 768 is a tablet in portrait, 1024 lands
 * between the `md` and `lg` breakpoints where two-column layouts are most fragile, and
 * 1280 is where the consultation workspace switches to three columns.
 */

const SESSION_COOKIE = 'dg_session';

const VIEWPORTS = [
  { name: '360 phone', width: 360, height: 780 },
  { name: '768 tablet', width: 768, height: 1024 },
  { name: '1024 small laptop', width: 1024, height: 768 },
  { name: '1280 desktop', width: 1280, height: 900 },
] as const;

interface Screen {
  path: string;
  /**
   * Something that proves the page rendered rather than 404ing or redirecting. A
   * `data-testid` where the page has one, otherwise the `h1` — asserting on *some*
   * heading is what stops a silent redirect to `/login` passing as a clean layout.
   */
  ready?: string;
}

const PUBLIC_SCREENS: Screen[] = [
  { path: '/', ready: 'hero-headline' },
  { path: '/doctors' },
];

const PATIENT_SCREENS: Screen[] = [
  { path: '/home', ready: 'patient-home-heading' },
  { path: '/records', ready: 'records-heading' },
];

const DOCTOR_SCREENS: Screen[] = [
  { path: '/doctor', ready: 'doctor-dashboard-heading' },
  { path: '/doctor/patients', ready: 'patients-heading' },
  { path: '/doctor/earnings', ready: 'earnings-heading' },
];

const ADMIN_SCREENS: Screen[] = [
  { path: '/admin/payouts', ready: 'payouts-heading' },
  { path: '/admin/profile-changes', ready: 'changes-heading' },
  { path: '/admin/franchises', ready: 'franchises-heading' },
  { path: '/admin/banners', ready: 'banners-heading' },
  { path: '/admin/landing', ready: 'landing-heading' },
];

let api: APIRequestContext;

test.beforeAll(async () => {
  api = await request.newContext();
});

test.afterAll(async () => {
  await api.dispose();
});

test.describe('responsive layout', () => {
  for (const viewport of VIEWPORTS) {
    test(`no sideways scroll at ${viewport.name}`, async ({ browser }) => {
      const context = await browser.newContext({
        viewport: { width: viewport.width, height: viewport.height },
      });

      try {
        const page = await context.newPage();

        for (const screen of PUBLIC_SCREENS) {
          await visit(page, screen);
          await expectNoHorizontalScroll(page, screen.path, viewport.width);
        }

        await signIn(context, page, SEED_EMAILS.patient);
        for (const screen of PATIENT_SCREENS) {
          await visit(page, screen);
          await expectNoHorizontalScroll(page, screen.path, viewport.width);
        }

        await signIn(context, page, SEED_EMAILS.doctorAnjali);
        for (const screen of DOCTOR_SCREENS) {
          await visit(page, screen);
          await expectNoHorizontalScroll(page, screen.path, viewport.width);
        }

        await signIn(context, page, SEED_EMAILS.admin);
        for (const screen of ADMIN_SCREENS) {
          await visit(page, screen);
          await expectNoHorizontalScroll(page, screen.path, viewport.width);
        }
      } finally {
        await context.close();
      }
    });
  }

  /**
   * `ResponsiveTable` is a table on a laptop and cards on a phone.
   *
   * Driven against the franchise directory with a row this test creates itself. Every
   * other `ResponsiveTable` on the platform is empty on a fresh seed, and an empty one
   * renders its `EmptyState` instead — so a test that pointed at those would assert
   * "no table" on a phone and pass for entirely the wrong reason, then fail on a laptop
   * for that same reason. Owning the row means both halves are real.
   */
  test('data tables are tables on a laptop and cards on a phone', async ({ browser }) => {
    const name = `Responsive QA Centre ${Date.now()}`;
    await createFranchise(name);

    for (const [width, expectation] of [
      [1280, 'table'],
      [360, 'cards'],
    ] as const) {
      const context = await browser.newContext({ viewport: { width, height: 900 } });

      try {
        const page = await context.newPage();
        await signIn(context, page, SEED_EMAILS.admin);
        await visit(page, { path: '/admin/franchises', ready: 'franchises-heading' });

        const list = page.getByTestId('franchise-list');

        /*
          Both layouts are always in the DOM — `ResponsiveTable` renders the table and
          the card list and lets CSS pick one, so `getByText(name)` matches twice and
          Playwright's strict mode rejects it. Asserting inside the container that is
          supposed to be showing is the sharper claim anyway: it is the row being
          visible *in the right layout*, not merely present somewhere.
        */
        const table = list.locator('table');
        const cards = list.locator('li');

        if (expectation === 'table') {
          await expect(table).toBeVisible();
          await expect(table.getByText(name)).toBeVisible();
          await expect(cards.getByText(name)).toBeHidden();
        } else {
          await expect(table).toBeHidden();
          await expect(cards.getByText(name)).toBeVisible();
        }
      } finally {
        await context.close();
      }
    }
  });

  /**
   * Every control a finger has to hit is at least 44px tall.
   *
   * Checked on the phone viewport only: this is a touch target rule, and the same button
   * on a laptop is being clicked with a mouse. `min-h-touch` is the token that carries
   * this, so a regression here means somebody dropped the class rather than that they
   * chose a smaller size deliberately.
   */
  test('touch targets are big enough to hit on a phone', async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 360, height: 780 } });

    try {
      const page = await context.newPage();
      await signIn(context, page, SEED_EMAILS.patient);
      await visit(page, { path: '/records', ready: 'records-heading' });

      const small = await page.evaluate(() => {
        const targets = [...document.querySelectorAll('main a, main button')];

        return targets
          .filter((el) => {
            const rect = el.getBoundingClientRect();

            // Zero-sized elements are hidden, not small — skip them rather than
            // reporting every collapsed menu on the page.
            if (rect.height === 0 || rect.width === 0) return false;

            // A link inside a sentence is not a touch target and must not be padded to
            // 44px — that would tear the paragraph apart. `display: inline` is exactly
            // what separates prose links from the buttons and cards this rule is about.
            if (getComputedStyle(el).display === 'inline') return false;

            /*
              Rounded, because `getBoundingClientRect` returns sub-pixel heights.

              A control with `min-height: 44px` measured 43.99-something depending on
              where it landed on the device pixel grid, and this reported it as a
              too-small tap target. It is a 44px control; the fractional part is the
              renderer, not the design.
            */
            return Math.round(rect.height) < 44;
          })
          .map(
            (el) =>
              `${el.tagName} "${(el.textContent ?? '').trim().slice(0, 40)}" ` +
              `(${el.getBoundingClientRect().height.toFixed(1)}px)`,
          );
      });

      expect(small, `controls under 44px tall: ${small.join(', ')}`).toEqual([]);
    } finally {
      await context.close();
    }
  });
});

// -------------------------------------------------------------------- helpers --

async function visit(page: Page, screen: Screen): Promise<void> {
  await page.goto(screen.path);

  const heading = screen.ready
    ? page.getByTestId(screen.ready)
    : page.getByRole('heading', { level: 1 });

  await expect(heading, `${screen.path} should render its heading`).toBeVisible();
}

/**
 * The document must not scroll sideways.
 *
 * One pixel of slack for sub-pixel rounding: a `50%` column in an odd-width viewport can
 * land on 179.5px and round up, and failing a build over that would be noise. Anything
 * genuinely broken overflows by tens of pixels.
 */
async function expectNoHorizontalScroll(
  page: Page,
  path: string,
  width: number,
): Promise<void> {
  const overflow = await page.evaluate(() => {
    const doc = document.documentElement;
    const widest = [...document.querySelectorAll('body *')]
      .map((el) => ({ el, right: el.getBoundingClientRect().right }))
      .sort((a, b) => b.right - a.right)[0];

    return {
      scrollWidth: doc.scrollWidth,
      clientWidth: doc.clientWidth,
      // Named so a failure says which element to go and look at, rather than only that
      // the page is too wide.
      culprit: widest
        ? `${widest.el.tagName}.${String(widest.el.className).split(' ').slice(0, 3).join('.')} @ ${Math.round(widest.right)}px`
        : 'none',
    };
  });

  expect(
    overflow.scrollWidth,
    `${path} at ${width}px scrolls sideways (widest: ${overflow.culprit})`,
  ).toBeLessThanOrEqual(overflow.clientWidth + 1);
}

/**
 * One franchise, so the directory has a row to lay out.
 *
 * Named uniquely by the caller rather than cleaned up afterwards: the franchise
 * directory is an admin-managed list with no fixture of its own, and a delete in
 * `afterAll` that failed would leave the next run asserting against a row it did not
 * create. An extra row is harmless; a missing one is a false failure.
 */
async function createFranchise(name: string): Promise<void> {
  const token = await accessTokenFor(SEED_EMAILS.admin);

  const response = await api.post(`${API_URL}/v1/admin/franchises`, {
    headers: { authorization: `Bearer ${token}` },
    data: { name, state: 'Kerala', district: 'Ernakulam', status: 'active' },
  });

  expect(response.status(), await response.text()).toBe(201);
}

async function accessTokenFor(email: string): Promise<string> {
  const response = await api.post(`${API_URL}/v1/auth/login`, {
    data: { email, password: SEED_DEMO_PASSWORD },
  });

  expect(response.status(), `sign in as ${email}`).toBe(200);
  return ((await response.json()) as { accessToken: string }).accessToken;
}

/** Writes the same `dg_session` cookie the login form would, without spending an OTP. */
async function signIn(
  context: BrowserContext,
  page: Page,
  email: string,
): Promise<void> {
  const response = await api.post(`${API_URL}/v1/auth/login`, {
    data: { email, password: SEED_DEMO_PASSWORD },
  });
  expect(response.status(), `sign in as ${email}`).toBe(200);

  const session = (await response.json()) as {
    accessToken: string;
    refreshToken: string;
  };

  await context.clearCookies();
  await context.addCookies([
    {
      name: SESSION_COOKIE,
      value: Buffer.from(
        JSON.stringify({
          accessToken: session.accessToken,
          refreshToken: session.refreshToken,
        }),
      ).toString('base64url'),
      url: new URL(WEB_URL).origin,
      httpOnly: true,
      sameSite: 'Lax',
    },
  ]);

  // Land somewhere neutral so the next `visit` is a real navigation rather than a
  // no-op on the page the previous role was looking at.
  await page.goto('/');
}
