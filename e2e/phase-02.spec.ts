import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

// Playwright transpiles specs to CommonJS, so __dirname is available.
const repoRoot = resolve(__dirname, '..');

/**
 * Phase 2 — Contracts and design tokens.
 *
 * Two things are being proved here, and neither can be established by reading code.
 *
 * The contract half: the spec really is the single source, the generated clients are
 * reproducible, and the TypeScript and Dart UID derivations agree byte for byte.
 *
 * The design half: the tokens survive the whole pipeline into a real browser, the
 * fonts genuinely load rather than falling back, and the primitives every future
 * screen inherits from are actually accessible — measured with axe against rendered
 * pixels, not asserted from a class name.
 */

// ---------------------------------------------------------------- the contract --

test.describe('phase 2 — the contract is the source of truth', () => {
  test('regenerating the clients produces no diff', async () => {
    // This is the mechanism that prevents web/app drift (spec 6.2). If the generator
    // is not deterministic, or someone edited a generated file by hand, this fails —
    // and without it the whole single-contract rule is decoration.
    execFileSync('pnpm', ['generate:tokens'], {
      cwd: repoRoot,
      stdio: 'pipe',
      shell: process.platform === 'win32',
      timeout: 120_000,
    });
    execFileSync('pnpm', ['generate:clients'], {
      cwd: repoRoot,
      stdio: 'pipe',
      shell: process.platform === 'win32',
      timeout: 120_000,
    });

    // `status --porcelain`, not `diff`: it also reports untracked files, so a newly
    // emitted artifact that nobody committed fails here too. `diff` alone would pass
    // silently on exactly that case.
    const dirty = execFileSync(
      'git',
      [
        'status',
        '--porcelain',
        '--',
        'packages/client-ts',
        'packages/client-dart',
        'packages/contracts/src/generated',
        'packages/tokens/generated',
        'packages/tokens/src/generated',
      ],
      { cwd: repoRoot, encoding: 'utf8', shell: process.platform === 'win32' },
    );

    expect(
      dirty.trim(),
      'Generated output is not in sync with the committed tree. Either the generator ' +
        'is not deterministic, a generated file was edited by hand, or a new artifact ' +
        'was never committed. All three break the cross-platform contract.',
    ).toBe('');
  });

  test('the Dart client derives the same Agora UIDs as TypeScript', () => {
    // The failure this guards against is silent: a UID mismatch puts the patient and
    // the Vaidya in two different Agora channels and each sees an empty call.
    const output = execFileSync('pnpm', ['test:dart'], {
      cwd: repoRoot,
      encoding: 'utf8',
      shell: process.platform === 'win32',
      timeout: 300_000,
    });

    // Not a silent pass: if the SDK is absent the check is recorded as skipped in
    // the report rather than counted as green.
    test.skip(
      output.includes('Dart SDK not found'),
      'Dart SDK not installed — the cross-language UID check did not run here. CI runs it.',
    );

    expect(output).toContain('All tests passed!');
  });

  test('the shared UID fixture is read by both languages and has 20 vectors', () => {
    const fixture = JSON.parse(
      readFileSync(join(repoRoot, 'packages/contracts/shared/uid-vectors.json'), 'utf8'),
    ) as { vectors: Array<{ userId: string; uid: number }> };

    expect(fixture.vectors).toHaveLength(20);

    const tsSpec = readFileSync(
      join(repoRoot, 'packages/contracts/src/constants.spec.ts'),
      'utf8',
    );
    const dartSpec = readFileSync(
      join(repoRoot, 'packages/client-dart/test/uid_vectors_test.dart'),
      'utf8',
    );

    expect(tsSpec).toContain('uid-vectors.json');
    expect(dartSpec).toContain('uid-vectors.json');
  });
});

// ------------------------------------------------------------------ the tokens --

test.describe('phase 2 — tokens reach the browser', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/gallery');
  });

  test('--dg-saffron computes to the brand colour', async ({ page }) => {
    const saffron = await page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue('--dg-saffron').trim(),
    );

    // The brand is fixed by the existing logo and the theme-color meta tag
    // (spec Section 7). A generator that "improved" it would rebrand the product.
    expect(saffron.toLowerCase()).toBe('#f26727');
  });

  test('the full 50–900 scale is present for every palette colour', async ({ page }) => {
    const names = ['saffron', 'saffron-deep', 'tulsi', 'copper', 'manuscript', 'ink', 'clay', 'alert'];
    const stops = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900];

    const missing = await page.evaluate(
      ([colours, levels]) => {
        const style = getComputedStyle(document.documentElement);
        const gaps: string[] = [];
        /*
          "Is this a colour the browser accepts", not "is this a six-digit hex".

          The regex used to be `/^#[0-9a-f]{6}$/i`, which asserted the *serialisation*
          the generator happens to emit rather than the claim the test is making. The
          production CSS optimiser shortens `#ffddcc` to `#fdc` and rewrites `#800000`
          as `maroon`; both are the same colour and both failed. `CSS.supports` asks the
          engine whether the value parses as a colour, which is the actual guarantee —
          that every stop reaches the browser as something it can paint.
        */
        for (const colour of colours as string[]) {
          for (const level of levels as number[]) {
            const value = style.getPropertyValue(`--dg-${colour}-${level}`).trim();
            if (!value || !CSS.supports('color', value)) gaps.push(`--dg-${colour}-${level}`);
          }
        }
        return gaps;
      },
      [names, stops] as const,
    );

    expect(missing).toEqual([]);
  });

  test('the page paints from tokens rather than from hardcoded colours', async ({ page }) => {
    const { background, surface, theme } = await page.evaluate(() => {
      const style = getComputedStyle(document.documentElement);
      return {
        background: getComputedStyle(document.body).backgroundColor,
        surface: style.getPropertyValue('--dg-surface').trim(),
        theme: document.documentElement.getAttribute('data-theme'),
      };
    });

    /*
      Asserted against the token rather than against a literal.

      This test used to hardcode `#fbf6ec`, which meant the theme could not change
      without editing the test to match — so the test was checking that somebody had
      updated it, not that the page was painting from tokens. Reading `--dg-surface`
      and comparing the painted body colour to it is the actual claim.
    */
    expect(theme).toBeNull();

    /*
      Three-digit hex counts.

      The token source says `#FFFFFF`, but the CSS generator emits the shorthand
      `#fff` — and this asserted six digits, so the test failed on a page that was
      painting from the token perfectly. The claim is "the body colour equals the
      token", not "the token is written the long way", so the shorthand is expanded
      before the comparison rather than rejected.
    */
    expect(surface).toMatch(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);

    const hex =
      surface.length === 4
        ? surface
            .slice(1)
            .split('')
            .map((digit) => digit + digit)
            .join('')
        : surface.slice(1);

    const expected = hex.match(/../g)!.map((pair) => Number.parseInt(pair, 16));

    expect(background).toBe(`rgb(${expected.join(', ')})`);
  });
});

// ------------------------------------------------------------------- the fonts --

test.describe('phase 2 — the type loads', () => {
  /*
    Poppins replaced Fraunces + Inter.

    These three checks used to name those two faces. They are not weakened here, only
    repointed: the claim worth testing has never been "Fraunces is present", it is
    "the declared family is actually available and the browser is not silently
    painting a fallback with different metrics".
  */
  test('Poppins is loaded, not substituted', async ({ page }) => {
    await page.goto('/gallery');
    await page.evaluate(() => document.fonts.ready);

    const loaded = await page.evaluate(() =>
      Array.from(document.fonts)
        .filter((face) => face.status === 'loaded')
        .map((face) => face.family),
    );

    // next/font hashes the family name, so match on the substring rather than an
    // exact string — the hash changes whenever the font file does.
    expect(
      loaded.some((family) => /Poppins/i.test(family)),
      `loaded families: ${loaded.join(', ')}`,
    ).toBe(true);
  });

  test('the script faces are wired but not downloaded on an English page', async ({ page }) => {
    await page.goto('/gallery');
    await page.evaluate(() => document.fonts.ready);

    const loaded = await page.evaluate(() =>
      Array.from(document.fonts)
        .filter((face) => face.status === 'loaded')
        .map((face) => face.family),
    );

    /*
      `preload: false` in `fonts.ts`. The Devanagari and Malayalam faces are declared —
      switching a string to Hindi later is a translation job, not a font project — but
      they are about 100 kB that no English page needs, and Lighthouse found fonts to be
      the largest thing on the wire. The `@font-face` rule exists; the file is fetched
      the first time a glyph needs it.
    */
    expect(loaded.some((family) => /Noto/i.test(family))).toBe(false);
  });

  test('the h1 renders in the declared face and not the fallback', async ({ page }) => {
    await page.goto('/gallery');
    await page.evaluate(() => document.fonts.ready);

    const heading = page.getByRole('heading', { level: 1 });
    const { family, size } = await heading.evaluate((element) => {
      const style = getComputedStyle(element);
      return { family: style.fontFamily, size: parseFloat(style.fontSize) };
    });

    // Cormorant, not Poppins. The Ayurvedic redesign put an editorial serif back on the
    // headings and left Poppins to the UI chrome — see the note on the test below. The
    // claim this test makes has never been "the face is X"; it is "the declared face is
    // actually available and the browser is not painting a fallback with different
    // metrics", which is what the `document.fonts.check` below asserts.
    expect(family).toMatch(/Cormorant/i);

    // Spec Section 7: display type is never set below 20px. The face changed; the
    // hierarchy rule did not.
    expect(size).toBeGreaterThanOrEqual(20);

    // The declared family must actually be available, otherwise the browser is
    // silently painting a fallback and the metrics the user sees are not ours.
    const firstFamily = family.split(',')[0]!.replace(/['"]/g, '').trim();
    const available = await page.evaluate(
      ([candidate, px]) => document.fonts.check(`${px}px "${candidate}"`),
      [firstFamily, size] as const,
    );
    expect(available).toBe(true);
  });

  /*
    This test used to assert the opposite: that chrome and display were the same family
    at different weights. That was the Poppins-only decision, and the Ayurvedic redesign
    reversed it deliberately — a single geometric sans cannot carry an editorial serif
    hero, and one weight step is not enough hierarchy when the headline is the whole
    design. The guarantee is repointed rather than dropped: the two must be *different*
    faces, and both must actually be loaded rather than silently falling back.
  */
  test('display and UI chrome are two distinct loaded faces', async ({ page }) => {
    await page.goto('/gallery');
    await page.evaluate(() => document.fonts.ready);

    const button = page.getByRole('button', { name: /book consultation/i });
    const buttonStyle = await button.evaluate((element) => {
      const style = getComputedStyle(element);
      return { family: style.fontFamily, weight: style.fontWeight };
    });

    const headingStyle = await page
      .getByRole('heading', { level: 1 })
      .evaluate((element) => {
        const style = getComputedStyle(element);
        return { family: style.fontFamily, weight: style.fontWeight };
      });

    expect(buttonStyle.family).toMatch(/Poppins/i);
    expect(headingStyle.family).toMatch(/Cormorant/i);

    // And both are really resolved, not one declared face plus a fallback wearing its
    // name. A missing Cormorant would still report the declared family here.
    const bothLoaded = await page.evaluate(() =>
      Array.from(document.fonts)
        .filter((face) => face.status === 'loaded')
        .map((face) => face.family.replace(/['"]/g, '')),
    );
    expect(bothLoaded.some((family) => /Poppins/i.test(family))).toBe(true);
    expect(bothLoaded.some((family) => /Cormorant/i.test(family))).toBe(true);
  });
});

// ----------------------------------------------------------- the accessibility --

test.describe('phase 2 — the gallery is accessible', () => {
  test('axe reports zero violations on the gallery', async ({ page }) => {
    await page.goto('/gallery');
    await page.evaluate(() => document.fonts.ready);

    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();

    // Print the detail before asserting — "1 violation" with no locator is useless
    // when this fails in CI.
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

  test('axe reports zero violations with the dialog open', async ({ page }) => {
    await page.goto('/gallery');
    await page.getByTestId('open-dialog').click();
    await expect(page.getByRole('dialog')).toBeVisible();

    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();

    expect(results.violations.map((violation) => violation.id)).toEqual([]);
  });

  test('every interactive element meets the 44px touch target', async ({ page }) => {
    await page.goto('/gallery');

    const controls = page.locator(
      'main button:visible, main a:visible, main input:visible, main select:visible',
    );
    const count = await controls.count();
    expect(count).toBeGreaterThan(10);

    const undersized: string[] = [];

    for (let index = 0; index < count; index += 1) {
      const control = controls.nth(index);
      const box = await control.boundingBox();
      if (!box) continue;

      if (box.height < 44) {
        undersized.push(
          `${await describe(control)} is ${Math.round(box.height)}px tall`,
        );
      }
    }

    // Spec Section 7 puts the 44px minimum in the non-negotiable list. A 32px button
    // is usable with a mouse and genuinely hard to hit on a phone.
    expect(undersized).toEqual([]);
  });

  test('tabbing through the gallery shows a visible focus ring on every control', async ({
    page,
  }) => {
    await page.goto('/gallery');
    await page.evaluate(() => document.fonts.ready);

    const invisible: string[] = [];
    const seen = new Set<string>();

    // 60 stops is comfortably more than the gallery has; the loop exits when focus
    // wraps back to the first element.
    for (let step = 0; step < 60; step += 1) {
      await page.keyboard.press('Tab');

      const focused = await page.evaluate(() => {
        const element = document.activeElement;
        if (!element || element === document.body) return null;

        const style = getComputedStyle(element);
        const description =
          `${element.tagName.toLowerCase()}` +
          (element.getAttribute('data-testid') ? `[${element.getAttribute('data-testid')}]` : '') +
          `: ${(element.textContent ?? '').trim().slice(0, 40)}`;

        // A ring counts if the browser is painting an outline or a box-shadow. Both
        // are legitimate; `outline: none` with nothing replacing it is not.
        const outlineWidth = parseFloat(style.outlineWidth) || 0;
        const hasOutline = outlineWidth > 0 && style.outlineStyle !== 'none';
        const hasShadow = style.boxShadow !== 'none' && style.boxShadow !== '';

        return { description, visible: hasOutline || hasShadow };
      });

      if (!focused) continue;
      if (seen.has(focused.description)) break;
      seen.add(focused.description);

      if (!focused.visible) invisible.push(focused.description);
    }

    expect(seen.size, 'expected to tab through several controls').toBeGreaterThan(8);
    expect(invisible).toEqual([]);
  });

  test('the dialog traps focus and closes on Escape', async ({ page }) => {
    await page.goto('/gallery');

    await page.getByTestId('open-dialog').click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();

    // Native <dialog>.showModal() is what provides the trap; this asserts we are
    // actually getting it rather than a plain div wearing role="dialog".
    //
    // The assertion is "focus never reaches the page behind", not "focus is always
    // inside the dialog". With a single focusable child, Chromium's modal cycle is
    // button -> document.body -> button; body is not a control and not reachable
    // content, so that is a trap working, not a trap leaking.
    const escaped: string[] = [];

    for (let step = 0; step < 8; step += 1) {
      await page.keyboard.press('Tab');

      const outside = await page.evaluate(() => {
        const element = document.activeElement;
        if (!element || element === document.body) return null;
        if (element.closest('dialog')) return null;
        return `${element.tagName.toLowerCase()}: ${(element.textContent ?? '').trim().slice(0, 40)}`;
      });

      if (outside) escaped.push(outside);
    }

    expect(escaped, 'focus escaped the modal dialog into the page behind it').toEqual([]);

    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
  });

  test('toasts announce themselves through a live region', async ({ page }) => {
    await page.goto('/gallery');
    await page.getByTestId('show-toasts').click();

    // A failed payment must interrupt (`alert`); "address saved" must not (`status`).
    // Scoped by text: the page also carries a field-level error alert and Next's own
    // route announcer, and neither is what this is asserting.
    await expect(
      page.getByRole('alert').filter({ hasText: /payment could not be confirmed/i }),
    ).toBeVisible();

    await expect(page.getByRole('status').filter({ hasText: /address saved/i })).toBeVisible();
  });
});

// ------------------------------------------------------------ i18n and the SSR --

test.describe('phase 2 — strings and rendering', () => {
  test('user-facing text is server-rendered from the message file', async ({ request }) => {
    const response = await request.get('/gallery');
    expect(response.status()).toBe(200);

    const html = await response.text();
    const messages = JSON.parse(
      readFileSync(join(repoRoot, 'client/messages/en.json'), 'utf8'),
    ) as { gallery: { heading: string }; components: { button: { primary: string } } };

    // Present in the raw document, so the string came from next-intl on the server
    // rather than appearing after hydration.
    expect(html).toContain(messages.gallery.heading);
    expect(html).toContain(messages.components.button.primary);
  });

  test('the document declares its language', async ({ page }) => {
    await page.goto('/gallery');
    // Drives the script-specific font rules as well as screen-reader pronunciation.
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  });

  test('the health page still works, now through the generated client', async ({ page }) => {
    // Phase 1 hand-typed this response in client/src/lib/health.ts. That file is
    // gone; if the generated client is wrong, this page breaks.
    await page.goto('/health');

    await expect(page.getByTestId('health-report')).toBeVisible();
    await expect(page.getByTestId('health-mongo')).toHaveText('connected');
    await expect(page.getByTestId('health-redis')).toHaveText('connected');
  });
});

async function describe(locator: Locator): Promise<string> {
  return locator.evaluate((element) => {
    const label =
      element.getAttribute('aria-label') ??
      (element.textContent ?? '').trim().slice(0, 40) ??
      '';
    return `${element.tagName.toLowerCase()} "${label}"`;
  });
}
