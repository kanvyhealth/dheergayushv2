/**
 * Shared config for the TypeScript packages and the API. `client` sets `root: true`
 * and uses `next/core-web-vitals` instead, so the two do not fight.
 */
module.exports = {
  root: true,
  parser: '@typescript-eslint/parser',
  parserOptions: {
    ecmaVersion: 2023,
    sourceType: 'module',
  },
  plugins: ['@typescript-eslint'],
  extends: ['eslint:recommended', 'plugin:@typescript-eslint/recommended'],
  env: {
    node: true,
    es2023: true,
  },
  ignorePatterns: [
    'node_modules/',
    'dist/',
    '.next/',
    '.turbo/',
    'coverage/',
    'client/',
    // Build artifacts of `pnpm generate:clients` / `generate:tokens`. Linting
    // generated code only ever produces a rule the generator has to be taught, and
    // the emitters themselves are linted and typechecked.
    'packages/client-ts/',
    'packages/client-dart/',
    'packages/contracts/src/generated/',
    'packages/tokens/src/generated/',
    'packages/tokens/generated/',
  ],
  rules: {
    // Nest's DI decorators produce constructor params that look unused to the base rule.
    // `ignoreRestSiblings` allows the standard omit idiom: `const { secret, ...rest } = x`.
    '@typescript-eslint/no-unused-vars': [
      'error',
      { argsIgnorePattern: '^_', varsIgnorePattern: '^_', ignoreRestSiblings: true },
    ],
    // `any` erases the type safety the whole contract approach depends on.
    '@typescript-eslint/no-explicit-any': 'error',
  },
  overrides: [
    {
      files: ['**/*.spec.ts'],
      env: { node: true },
    },
    {
      // packages/ui. client has its own `next lint`; this covers the shared kit.
      files: ['**/*.tsx'],
      parserOptions: { ecmaFeatures: { jsx: true } },
      env: { browser: true },
    },
  ],
};
