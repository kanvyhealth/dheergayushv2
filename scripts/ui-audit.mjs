#!/usr/bin/env node
/**
 * Walks every route as each role and reports what is visibly wrong.
 *
 * Written because a redesign touches thirty pages and typecheck says nothing about any
 * of it. This is the cheap half of the check — the expensive half is looking at the
 * screenshots, which it writes to disk for exactly that reason.
 *
 * What it flags, and why each one is worth flagging:
 *
 *  - **Console errors and failed requests.** A hydration mismatch logs here and nowhere
 *    else, and it silently detaches every event handler on the page. That has already
 *    happened twice in this codebase.
 *  - **Horizontal overflow.** The single most common symptom of a full-bleed refactor:
 *    one element wider than the viewport gives the whole page a sideways scrollbar.
 *  - **Light-theme leakage.** Any element that ended up with a near-white background,
 *    which is what a hardcoded colour looks like after a theme switch.
 *  - **Unreadable text.** Foreground and background within a hair of each other,
 *    computed from what the browser actually painted rather than from the tokens.
 *  - **Invisible focus.** Tab to the first control and check something changed.
 *
 * Usage:
 *   node scripts/ui-audit.mjs                  # against http://localhost:3000
 *   AUDIT_URL=http://localhost:3100 node scripts/ui-audit.mjs
 */

import { chromium } from '@playwright/test';
import { mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const BASE = (process.env.AUDIT_URL ?? 'http://localhost:3000').replace(/\/+$/, '');
const API = (process.env.AUDIT_API ?? 'http://localhost:4000').replace(/\/+$/, '');
const EMU = process.env.AUDIT_EMULATOR ?? 'http://127.0.0.1:9099';
const PROJECT = process.env.FIREBASE_PROJECT_ID ?? 'demo-dheergayush';
const KEY = process.env.NEXT_PUBLIC_FIREBASE_API_KEY ?? 'demo-api-key';
const SHOTS = join(process.cwd(), '.ui-audit');

const ROLES = {
  anon: null,
  patient: '+919000000005',
  doctor: '+919000000002',
  admin: '+919000000001',
};

/** Route, the role that can see it, and how wide to render it. */
const ROUTES = [
  ['anon', '/'],
  ['anon', '/doctors'],
  ['anon', '/store'],
  ['anon', '/store/triphala-churna'],
  ['anon', '/login'],
  ['anon', '/gallery'],
  ['anon', '/health'],
  ['patient', '/profile'],
  ['patient', '/profile'],
  ['patient', '/records'],
  ['patient', '/cart'],
  ['doctor', '/doctor'],
  ['doctor', '/doctor/availability'],
  ['doctor', '/doctor/profile'],
  ['admin', '/admin'],
  ['admin', '/admin/consultations'],
  ['admin', '/admin/doctors'],
  ['admin', '/admin/orders'],
  ['admin', '/admin/products'],
  ['admin', '/admin/reviews'],
  ['admin', '/admin/analytics'],
  ['admin', '/admin/audit'],
  ['admin', '/admin/privacy'],
  ['admin', '/admin/settings'],
];

async function sessionCookie(phone) {
  const sent = await fetch(
    `${EMU}/identitytoolkit.googleapis.com/v1/accounts:sendVerificationCode?key=${KEY}`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ phoneNumber: phone }),
    },
  );
  const { sessionInfo } = await sent.json();

  const codes = await (
    await fetch(`${EMU}/emulator/v1/projects/${PROJECT}/verificationCodes`)
  ).json();
  const code = codes.verificationCodes.filter((c) => c.phoneNumber === phone).pop().code;

  const signed = await fetch(
    `${EMU}/identitytoolkit.googleapis.com/v1/accounts:signInWithPhoneNumber?key=${KEY}`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ sessionInfo, code }),
    },
  );
  const { idToken } = await signed.json();

  const res = await fetch(`${API}/v1/auth/session`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ firebaseIdToken: idToken, consent: true }),
  });

  const s = await res.json();
  if (!res.ok) throw new Error(`session for ${phone}: ${JSON.stringify(s)}`);

  return Buffer.from(
    JSON.stringify({ accessToken: s.accessToken, refreshToken: s.refreshToken }),
  ).toString('base64url');
}

/** Relative luminance of an `rgb(...)` string, for the contrast check. */
function luminance(rgb) {
  const parts = String(rgb).match(/\d+(\.\d+)?/g);
  if (!parts || parts.length < 3) return null;

  const [r, g, b] = parts.slice(0, 3).map((value) => {
    const channel = Number(value) / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });

  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * Everything checked inside the page.
 *
 * Runs in the browser against computed styles, so it sees what was actually painted
 * rather than what the stylesheet intended — which is the only way to catch a token
 * that failed to resolve or a colour somebody hardcoded.
 */
function inspect() {
  const problems = [];

  const doc = document.documentElement;
  if (doc.scrollWidth > doc.clientWidth + 1) {
    // Find the widest offender so the report names something actionable.
    let worst = null;
    for (const node of document.querySelectorAll('body *')) {
      const box = node.getBoundingClientRect();
      if (box.right > doc.clientWidth + 1 && (!worst || box.right > worst.right)) {
        worst = {
          right: Math.round(box.right),
          tag: node.tagName.toLowerCase(),
          cls: String(node.className ?? '').slice(0, 70),
        };
      }
    }
    problems.push(
      `horizontal overflow: page is ${doc.scrollWidth}px in a ${doc.clientWidth}px viewport` +
        (worst ? ` — widest is <${worst.tag} class="${worst.cls}"> ending at ${worst.right}px` : ''),
    );
  }

  /*
    A theme has to be declared, but which one is the page's business.

    This used to demand `dark` everywhere. The landing page is deliberately light — a
    peach marketing theme scoped to that route — so the check that matters is that
    `data-theme` is set at all (an unset attribute means the token block never applies
    and the page falls back to whatever `:root` happens to hold), not that it is any
    particular value. The contrast checks below measure what was actually painted, so
    they are correct in either theme without being told which one.
  */
  const theme = doc.getAttribute('data-theme');
  if (theme !== 'dark' && theme !== 'light') {
    problems.push(`<html data-theme> is "${theme}" — expected "dark" or "light"`);
  }

  const family = getComputedStyle(document.body).fontFamily;
  if (!/poppins/i.test(family)) problems.push(`body font is "${family}", expected Poppins`);

  return { problems, family };
}

const shots = [];
let failures = 0;

rmSync(SHOTS, { recursive: true, force: true });
mkdirSync(SHOTS, { recursive: true });

const browser = await chromium.launch();

try {
  const cookies = {};
  for (const [role, phone] of Object.entries(ROLES)) {
    if (phone) cookies[role] = await sessionCookie(phone);
  }

  for (const [role, route] of ROUTES) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });

    if (cookies[role]) {
      await context.addCookies([
        {
          name: 'dg_session',
          value: cookies[role],
          url: BASE,
          httpOnly: true,
          sameSite: 'Lax',
        },
      ]);
    }

    const page = await context.newPage();
    const console_ = [];
    const network = [];

    page.on('console', (message) => {
      if (message.type() === 'error') console_.push(message.text().slice(0, 200));
    });
    page.on('pageerror', (error) => console_.push(`uncaught: ${String(error).slice(0, 200)}`));
    /*
      A 404 is a *successful* HTTP exchange, so it never reaches `requestfailed`.

      That gap hid a real problem: after moving pages into a route group, the dev
      server kept serving a manifest pointing at chunk names that no longer existed.
      Every page rendered, the audit passed, and none of the client JavaScript ran —
      the gallery dialog silently stopped opening. A missing chunk is the most
      consequential thing this script can find and it was the one thing it ignored.
    */
    page.on('response', (response) => {
      if (response.status() >= 400) {
        network.push(`HTTP ${response.status()} ${response.url().slice(0, 80)}`);
      }
    });

    page.on('requestfailed', (request) => {
      const url = request.url();
      if (url.startsWith('data:')) return;
      const reason = request.failure()?.errorText ?? 'unknown';

      /*
        `ERR_ABORTED` is not a failure worth reporting here.

        The notification bell polls on an interval through a server action, which is a
        POST to the current URL. Closing the browser context mid-poll cancels it, and
        the route that happens to be in flight differs between runs — the first two runs
        of this script blamed /profile and /records, the third blamed /cart. A check
        that names a different innocent page each time is worse than no check.
      */
      if (reason === 'net::ERR_ABORTED') return;

      network.push(`${request.method()} ${url.slice(0, 80)} — ${reason}`);
    });

    const problems = [];
    let status = 0;

    try {
      const response = await page.goto(`${BASE}${route}`, {
        waitUntil: 'networkidle',
        timeout: 45_000,
      });
      status = response?.status() ?? 0;

      if (status >= 400) problems.push(`HTTP ${status}`);

      // Let the reveal animations settle before the screenshot, or every section is
      // caught mid-fade and the image says nothing about the finished layout.
      await page.waitForTimeout(900);

      const { problems: found, family } = await page.evaluate(inspect);
      problems.push(...found);

      /*
        Light-theme leakage.

        Any painted surface whose luminance is high is either a hardcoded colour or a
        token that did not resolve. Checked against what the browser computed, since
        that is the only place the answer actually lives.
      */
      /*
        `/gallery` is exempt from the light-surface check.

        It is the palette page: rendering every scale stop, including the near-white
        ones, is the entire point of it. Exempting the route is honest; loosening the
        threshold would blind the check everywhere else.
      */
      const pageTheme = await page.evaluate(() =>
        document.documentElement.getAttribute('data-theme'),
      );

      /*
        Light surfaces are only a defect on a dark page.

        `/gallery` is exempt because it is the palette page and rendering every scale
        stop, including the near-white ones, is the entire point of it. A page that
        declares itself light is exempt because a light surface is what it asked for —
        the contrast check below still holds it to the same floor either way.
      */
      const bright = route === '/gallery' || pageTheme !== 'dark' ? [] : await page.evaluate(() => {
        const lum = (rgb) => {
          const parts = String(rgb).match(/\d+(\.\d+)?/g);
          if (!parts || parts.length < 3) return null;
          if (parts.length > 3 && Number(parts[3]) === 0) return null;
          const [r, g, b] = parts.slice(0, 3).map((v) => {
            const c = Number(v) / 255;
            return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
          });
          return 0.2126 * r + 0.7152 * g + 0.0722 * b;
        };

        const offenders = [];
        for (const node of document.querySelectorAll('body *')) {
          const box = node.getBoundingClientRect();
          if (box.width < 120 || box.height < 40) continue;

          const bg = getComputedStyle(node).backgroundColor;
          const l = lum(bg);
          if (l !== null && l > 0.6) {
            offenders.push(
              `<${node.tagName.toLowerCase()} class="${String(node.className ?? '').slice(0, 60)}"> ${bg}`,
            );
          }
          if (offenders.length >= 3) break;
        }
        return offenders;
      });

      for (const offender of bright) {
        problems.push(`light surface on a dark theme: ${offender}`);
      }

      // Text that cannot be read against what is behind it.
      const lowContrast = await page.evaluate(() => {
        const lum = (rgb) => {
          const parts = String(rgb).match(/\d+(\.\d+)?/g);
          if (!parts || parts.length < 3) return null;
          const [r, g, b] = parts.slice(0, 3).map((v) => {
            const c = Number(v) / 255;
            return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
          });
          return 0.2126 * r + 0.7152 * g + 0.0722 * b;
        };

        const painted = (node) => {
          let current = node;
          while (current && current !== document.documentElement) {
            const bg = getComputedStyle(current).backgroundColor;
            const parts = String(bg).match(/\d+(\.\d+)?/g);
            if (parts && (parts.length < 4 || Number(parts[3]) > 0.5)) return bg;
            current = current.parentElement;
          }
          return getComputedStyle(document.body).backgroundColor;
        };

        const bad = [];
        for (const node of document.querySelectorAll(
          'p, h1, h2, h3, h4, span, a, li, td, th, label, button',
        )) {
          const text = (node.textContent ?? '').trim();
          if (!text || node.children.length > 0) continue;

          const style = getComputedStyle(node);
          if (style.visibility === 'hidden' || style.display === 'none') continue;

          const box = node.getBoundingClientRect();
          if (box.height === 0) continue;

          /*
            Screen-reader-only text. `sr-only` clips to a 1px box rather than using
            `display: none`, precisely so assistive technology still reads it — so it is
            present in the DOM, has a computed colour, and is never seen by anybody. Its
            contrast against a swatch behind it is not a defect.
          */
          if (box.height <= 2 || box.width <= 2) continue;
          if (style.clipPath !== 'none' && style.position === 'absolute') continue;

          /*
            Gradient display text sets `color: transparent` and paints the glyphs from a
            clipped background. The computed colour is meaningless here; what matters is
            whether the clip is supported, and the stylesheet has an `@supports` fallback
            for when it is not.
          */
          const clip = style.backgroundClip || style.webkitBackgroundClip;
          if (clip === 'text') continue;

          const fg = lum(style.color);
          const bg = lum(painted(node));
          if (fg === null || bg === null) continue;

          const ratio = (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05);
          if (ratio < 3) {
            bad.push(`"${text.slice(0, 40)}" ${ratio.toFixed(1)}:1 (${style.color})`);
          }
          if (bad.length >= 3) break;
        }
        return bad;
      });

      for (const entry of lowContrast) problems.push(`unreadable: ${entry}`);

      // Focus has to be visible on a dark surface.
      await page.keyboard.press('Tab');
      const focusVisible = await page.evaluate(() => {
        const active = document.activeElement;
        if (!active || active === document.body) return true;
        const style = getComputedStyle(active);
        return (
          style.outlineStyle !== 'none' ||
          style.boxShadow !== 'none' ||
          style.textDecorationLine !== 'none'
        );
      });
      if (!focusVisible) problems.push('the first tab stop has no visible focus indicator');

      const name = `${role}${route.replace(/\//g, '_') || '_root'}`;
      const file = join(SHOTS, `${name}.png`);
      await page.screenshot({ path: file, fullPage: true });
      shots.push(file);
    } catch (error) {
      problems.push(`navigation failed: ${String(error).slice(0, 160)}`);
    }

    problems.push(...console_.map((entry) => `console error: ${entry}`));
    problems.push(...network.map((entry) => `request failed: ${entry}`));

    if (problems.length > 0) failures += 1;

    console.log(
      `${problems.length === 0 ? 'PASS' : 'FAIL'}  ${status || '---'}  ${role.padEnd(7)} ${route}`,
    );
    for (const problem of problems) console.log(`         ${problem}`);

    await context.close();
  }
} finally {
  await browser.close();
}

console.log(`\nscreenshots: ${SHOTS} (${shots.length})`);
console.log(failures === 0 ? '\nALL PASS' : `\n${failures} route(s) with problems`);
process.exit(failures === 0 ? 0 : 1);
