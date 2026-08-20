#!/usr/bin/env node
/**
 * Lighthouse on the public pages (phase 10, task 17).
 *
 * Three categories, floor of 90 each: performance, accessibility, SEO.
 *
 * **A run against `pnpm dev` does not count.** Next's dev server serves unminified
 * bundles, compiles routes on first request and disables caching, so performance scores
 * from it are meaningless — usually 40 or so on pages that score in the nineties when
 * built. The script refuses a dev origin rather than printing a number somebody might
 * quote. Run `pnpm build && pnpm start` first, or point it at a deployment.
 *
 * Usage:
 *   pnpm lighthouse                       # against http://localhost:3000
 *   LIGHTHOUSE_URL=https://... pnpm lighthouse
 */

import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const BASE = (process.env.LIGHTHOUSE_URL ?? 'http://localhost:3000').replace(/\/+$/, '');

/** The pages a search engine and a first-time patient actually see. */
const PAGES = ['/', '/doctors', '/store', '/store/triphala-churna'];

const CATEGORIES = ['performance', 'accessibility', 'seo'];
const FLOOR = 90;

async function assertNotDevServer() {
  const response = await fetch(BASE, { redirect: 'follow' }).catch(() => null);

  if (!response) {
    console.error(`✖ Nothing is serving ${BASE}.\n`);
    console.error('  Build and start the web app first:\n');
    console.error('    pnpm --filter=@dheergayush/web build');
    console.error('    pnpm --filter=@dheergayush/web start\n');
    process.exit(1);
  }

  const html = await response.text();

  // Next's dev server ships this; a production build does not.
  if (html.includes('/_next/static/chunks/webpack.js') || html.includes('__nextDevClientId')) {
    console.error('✖ That is a development server.\n');
    console.error(
      '  Dev bundles are unminified and uncached, so the performance score would be\n' +
        '  meaningless — and a meaningless number in a report is worse than none.\n',
    );
    console.error('    pnpm --filter=@dheergayush/web build');
    console.error('    pnpm --filter=@dheergayush/web start\n');
    process.exit(1);
  }
}

/**
 * Runs one audit.
 *
 * **A non-zero exit is not automatically a failure.** On Windows, `chrome-launcher`
 * routinely fails to delete its temporary profile directory after a successful audit
 * (`EPERM ... destroyTmp`) and exits 1 — the report has already been written by then.
 * Treating that as a failed audit would make this command unusable on the machine it is
 * most likely to be run from, so the report file is the thing that decides.
 */
function runLighthouse(url, outputPath) {
  return new Promise((resolve, reject) => {
    const child = spawn(
      'npx',
      [
        '--yes',
        'lighthouse@12',
        url,
        '--quiet',
        '--output=json',
        `--output-path=${outputPath}`,
        `--only-categories=${CATEGORIES.join(',')}`,
        '--chrome-flags=--headless=new --no-sandbox',
        // No `--preset=desktop`. Lighthouse defaults to emulated mobile on a throttled
        // connection, which is both the harder target and the one most patients here
        // actually arrive on.
      ],
      { stdio: ['ignore', 'ignore', 'inherit'], shell: process.platform === 'win32' },
    );

    child.on('error', reject);
    child.on('exit', (code) => {
      if (code === 0 || existsSync(outputPath)) {
        resolve();
        return;
      }

      reject(new Error(`lighthouse exited ${code} and wrote no report`));
    });
  });
}

const workDir = mkdtempSync(join(tmpdir(), 'dg-lighthouse-'));
let failures = 0;

try {
  await assertNotDevServer();

  console.log(`Lighthouse against ${BASE}\n`);

  for (const page of PAGES) {
    const outputPath = join(workDir, `${page.replace(/\W+/g, '_') || 'root'}.json`);

    await runLighthouse(`${BASE}${page}`, outputPath);

    const report = JSON.parse(readFileSync(outputPath, 'utf8'));
    const scores = CATEGORIES.map((category) => ({
      category,
      score: Math.round((report.categories[category]?.score ?? 0) * 100),
    }));

    const worst = Math.min(...scores.map((entry) => entry.score));
    const ok = worst >= FLOOR;
    if (!ok) failures += 1;

    console.log(
      `${ok ? 'PASS' : 'FAIL'}  ${page.padEnd(28)} ` +
        scores.map((entry) => `${entry.category}: ${entry.score}`).join('  '),
    );
  }
} finally {
  rmSync(workDir, { recursive: true, force: true });
}

console.log(
  failures === 0
    ? `\n✔ Every page clears ${FLOOR} on all three categories.`
    : `\n✖ ${failures} page(s) below ${FLOOR}.`,
);

process.exit(failures === 0 ? 0 : 1);
