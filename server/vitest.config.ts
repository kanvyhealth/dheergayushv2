import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    /*
     * `.int-spec.ts` files talk to the local MongoDB replica set.
     *
     * They are part of `pnpm test` rather than a separate opt-in command on purpose:
     * the guarantees they cover — the refund unique index, webhook idempotency, the
     * follow-up counter under concurrency — are properties of the database, not of our
     * code, and a suite you have to remember to run is a suite that stops being run.
     * They fail loudly when Mongo is absent rather than skipping.
     */
    include: ['src/**/*.spec.ts', 'src/**/*.int-spec.ts'],
    // A transaction test waits on a real replica set election in the worst case.
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
