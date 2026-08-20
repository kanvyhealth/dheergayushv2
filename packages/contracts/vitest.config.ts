import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    // Generated code is not tested directly — it is tested through the behaviour
    // that depends on it (the Zod drift guards, the UID vectors).
    include: ['src/**/*.spec.ts'],
  },
});
