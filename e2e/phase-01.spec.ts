import { expect, test } from '@playwright/test';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

const API_URL = process.env['E2E_API_URL'] ?? 'http://localhost:4000';

// Playwright transpiles specs to CommonJS, so __dirname is available and import.meta is not.
const repoRoot = resolve(__dirname, '..');
const apiDir = join(repoRoot, 'apps', 'api');

/**
 * Phase 1 — Foundation.
 *
 * Proves the monorepo actually runs rather than merely compiling: the browser reaches
 * the web app, the web app server-side reaches the API, and the API reaches both
 * MongoDB and Redis. Everything after this phase assumes all four links hold.
 */
test.describe('phase 1 — foundation', () => {
  test('the SSR health page reports mongo and redis connected', async ({ page }) => {
    await page.goto('/health');

    // Server-rendered: the status must be in the HTML, not fetched by the client.
    await expect(page.getByTestId('health-report')).toBeVisible();

    await expect(page.getByTestId('health-mongo')).toHaveText('connected');
    await expect(page.getByTestId('health-redis')).toHaveText('connected');
    await expect(page.getByTestId('health-status')).toHaveText('ok');
  });

  test('the health page is rendered on the server, not hydrated on the client', async ({
    request,
  }) => {
    // Fetching the raw document with no JS engine involved — if the statuses are in
    // this HTML, Next rendered them server-side. Spec Section 2: public pages are SSR.
    const response = await request.get('/health');
    expect(response.status()).toBe(200);

    const html = await response.text();
    expect(html).toContain('data-testid="health-mongo"');
    expect(html).toMatch(/data-testid="health-mongo"[^>]*data-status="connected"/);
    expect(html).toMatch(/data-testid="health-redis"[^>]*data-status="connected"/);
  });

  test('GET /v1/health returns 200 with both dependencies healthy', async ({ request }) => {
    const response = await request.get(`${API_URL}/v1/health`);

    expect(response.status()).toBe(200);

    const body = (await response.json()) as {
      status: string;
      mongo: string;
      redis: string;
      version: string;
    };

    expect(body.status).toBe('ok');
    expect(body.mongo).toBe('connected');
    expect(body.redis).toBe('connected');
    // Real value from APP_VERSION, not a hardcoded string.
    expect(body.version).toBeTruthy();
  });

  test('errors leave the API as { error: { code, message } }', async ({ request }) => {
    // Clients switch on `code`, never on `message` (docs/api-contract.md). If Nest's
    // default { statusCode, message, error } shape ever leaks out, both clients break.
    const response = await request.get(`${API_URL}/v1/this-route-does-not-exist`);

    expect(response.status()).toBe(404);

    const body = (await response.json()) as {
      error?: { code?: string; message?: string };
      statusCode?: number;
    };

    expect(body.error).toBeDefined();
    expect(body.error?.code).toBe('NOT_FOUND');
    expect(typeof body.error?.message).toBe('string');
    // Nest's default envelope must not be present.
    expect(body.statusCode).toBeUndefined();
  });

  test('an error message never echoes PII from the request URL', async ({ request }) => {
    // Nest's router default is "Cannot GET <url>", which would put a phone number from
    // a query string into the response body and the log line. CLAUDE.md rule 8.
    const response = await request.get(
      `${API_URL}/v1/nope?phone=%2B919876543210&pincode=682001`,
    );

    const raw = await response.text();
    expect(raw).not.toContain('919876543210');
    expect(raw).not.toContain('682001');

    const body = (await response.json()) as { error: { code: string; message: string } };
    expect(body.error.code).toBe('NOT_FOUND');
  });

  test('the API refuses to boot on a malformed env var', () => {
    // Task 8 of the phase spec: a bad variable stops the process at second zero rather
    // than surfacing as a 500 the first time somebody logs in.
    const entrypoint = join(apiDir, 'dist', 'main.js');

    if (!existsSync(entrypoint)) {
      // Self-healing: `pnpm test:e2e` should work without remembering to build first.
      execFileSync('pnpm', ['--filter', '@dheergayush/api', 'build'], {
        cwd: repoRoot,
        stdio: 'inherit',
        shell: process.platform === 'win32',
        timeout: 180_000,
      });
    }

    const result = spawnSync(process.execPath, [entrypoint], {
      cwd: apiDir,
      encoding: 'utf8',
      timeout: 30_000,
      env: {
        ...process.env,
        NODE_ENV: 'production',
        // Deliberately too short — the schema requires 32 characters. dotenv does not
        // override variables already present in the environment, so this wins over
        // the valid value in the repo-root .env file.
        JWT_SECRET: 'too-short',
        PORT: '4999',
      },
    });

    expect(result.status, 'the API must exit non-zero on invalid config').not.toBe(0);

    const output = `${result.stdout ?? ''}${result.stderr ?? ''}`;
    expect(output).toContain('Invalid environment configuration');
    expect(output).toContain('JWT_SECRET');
    // The offending value is a secret in every real deployment — never echo it.
    expect(output).not.toContain('too-short');
  });
});
