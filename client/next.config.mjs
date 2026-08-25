import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import createNextIntlPlugin from 'next-intl/plugin';

const repoRoot = fileURLToPath(new URL('../', import.meta.url));

/**
 * The monorepo keeps one `.env` at the root — the API, `pnpm seed` and the Playwright
 * specs all read it from there. Next, on the other hand, only looks inside `client`,
 * so without this the web app would need a second copy of the same file and the two
 * would drift.
 *
 * Loading it here rather than in a module the app imports is what makes it work at
 * all: Next inlines `NEXT_PUBLIC_*` into the browser bundle by rewriting
 * `process.env.NEXT_PUBLIC_FOO` during the webpack pass, which runs after this config
 * is evaluated. A value that arrives any later is simply not in the bundle — and the
 * failure is silent, showing up in the browser as `undefined`.
 *
 * Existing values win, so a real environment variable always beats the file.
 */
function loadRepoEnv() {
  const path = `${repoRoot}.env`;
  if (!existsSync(path)) return;

  for (const line of readFileSync(path, 'utf8').split('\n')) {
    const match = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line);
    if (!match) continue;
    const [, key, rawValue] = match;
    if (process.env[key] === undefined) {
      process.env[key] = rawValue.replace(/^["']|["']$/g, '');
    }
  }
}

loadRepoEnv();

// English-only in v1, but every user-facing string goes through next-intl from
// phase 2 onward so multilingual in v2 is a translation job (spec Section 5).
const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,

  // Tree-shake icon and motion imports — without this, lucide-react alone pulls hundreds
  // of modules into every route's first compile in dev.
  experimental: {
    optimizePackageImports: ['lucide-react', 'framer-motion', '@dheergayush/ui'],
  },

  // Workspace packages ship TypeScript source, not a build artifact the browser can
  // use. `@dheergayush/ui` in particular must be transpiled here rather than
  // precompiled, or its `'use client'` directives are lost.
  transpilePackages: ['@dheergayush/ui', '@dheergayush/tokens', '@dheergayush/client-ts'],

  // A type or lint error must fail `pnpm build`, not be waved through. CI runs
  // typecheck and lint separately too, but this closes the local bypass.
  typescript: { ignoreBuildErrors: false },
  eslint: { ignoreDuringBuilds: false },

  // The monorepo root, not client, is the file-tracing root.
  // fileURLToPath, not URL.pathname — the latter yields "/D:/gokul%20files/..." on Windows.
  outputFileTracingRoot: repoRoot,

  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'res.cloudinary.com',
        pathname: '/hra1hmsw/image/upload/**',
      },
      {
        protocol: 'https',
        hostname: 'images.unsplash.com',
      },
      // Signed R2 / S3-compatible URLs (prescription PDFs use signed GETs; catalogue
      // images may also land here once storage is wired on staging).
      {
        protocol: 'https',
        hostname: '*.r2.cloudflarestorage.com',
      },
    ],
  },
};

export default withNextIntl(nextConfig);
