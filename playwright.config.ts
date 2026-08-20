import { defineConfig, devices } from '@playwright/test';

const WEB_URL = process.env['E2E_WEB_URL'] ?? 'http://localhost:3000';
const API_URL = process.env['E2E_API_URL'] ?? 'http://localhost:4000';
const EMULATOR_URL = process.env['E2E_FIREBASE_EMULATOR'] ?? 'http://127.0.0.1:9099';
const FIREBASE_PROJECT_ID = process.env['FIREBASE_PROJECT_ID'] ?? 'demo-dheergayush';

/**
 * Every phase ships a Playwright spec that drives a real browser. A phase is done when
 * its spec passes, not when the code looks right (build/RUNBOOK.md).
 *
 * By default this starts the whole stack itself via `pnpm dev`, so `pnpm test:e2e` works
 * from a cold checkout. Point E2E_WEB_URL / E2E_API_URL at staging to run it there
 * instead, and set E2E_NO_SERVER=1 when a dev server is already running locally.
 */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  forbidOnly: !!process.env['CI'],
  retries: process.env['CI'] ? 2 : 0,
  workers: 1,
  reporter: process.env['CI'] ? [['github'], ['html', { open: 'never' }]] : [['list']],

  timeout: 60_000,
  expect: { timeout: 15_000 },

  use: {
    baseURL: WEB_URL,
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },

  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],

  webServer: process.env['E2E_NO_SERVER']
    ? undefined
    : [
        {
          /*
           * The Firebase Auth emulator. Started first because the API refuses to boot
           * without a Firebase target and phase 3 onward signs in for real against it.
           *
           * It needs no Firebase account and no JVM — unlike the Firestore and
           * Database emulators, the Auth one ships as a Node binary and a `demo-`
           * project id puts it in demo mode, where it refuses to reach any real
           * Google service.
           */
          command: 'pnpm emulator',
          url: `${EMULATOR_URL}/emulator/v1/projects/${FIREBASE_PROJECT_ID}/config`,
          timeout: 120_000,
          reuseExistingServer: !process.env['CI'],
          stdout: 'pipe',
          stderr: 'pipe',
        },
        {
          command: 'pnpm dev',
          url: `${API_URL}/v1/health`,
          // Both apps must come up; Next's first compile is slow on a cold .next cache.
          timeout: 180_000,
          reuseExistingServer: !process.env['CI'],
          stdout: 'pipe',
          stderr: 'pipe',
        },
      ],
});

export { API_URL, EMULATOR_URL, FIREBASE_PROJECT_ID, WEB_URL };
