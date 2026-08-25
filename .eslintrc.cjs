/**
 * ESLint config — enforces code quality gate.
 * Runs in CI (scripts/ci: lint) and pre-commit (lint-staged) so bad code
 * never reaches main. `no-console` forces use of the shared logger instead
 * of ad-hoc console.log (keeps evidence/log capture consistent).
 */
module.exports = {
  root: true,
  parser: '@typescript-eslint/parser',
  parserOptions: {
    project: './tsconfig.json',
    sourceType: 'module',
    ecmaVersion: 2022,
  },
  plugins: ['@typescript-eslint', 'playwright'],
  extends: [
    'eslint:recommended',
    'plugin:@typescript-eslint/recommended',
    'plugin:playwright/recommended',
    'prettier',
  ],
  env: {
    node: true,
    es2022: true,
  },
  rules: {
    'no-console': ['warn', { allow: ['warn', 'error'] }],
    '@typescript-eslint/no-explicit-any': 'warn',
    '@typescript-eslint/explicit-function-return-type': 'off',
    '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    'playwright/no-conditional-in-test': 'off',
    'playwright/expect-expect': 'warn',
  },
  ignorePatterns: ['dist', 'node_modules', 'reports', 'playwright-report', 'test-results'],
  overrides: [
    {
      // CLI scripts legitimately print to stdout/stderr.
      files: ['scripts/**/*.ts'],
      rules: { 'no-console': 'off' },
    },
    {
      // Mobile specs run on WebdriverIO/Mocha, not Playwright — the
      // eslint-plugin-playwright rules (e.g. "expect must be inside a test
      // block") assume Playwright's `test()`/`expect()` shape and don't
      // apply to Mocha's `it()`/`@wdio/globals` expect.
      files: ['src/mobile/**/*.ts'],
      rules: {
        'playwright/no-standalone-expect': 'off',
        'playwright/no-useless-await': 'off',
        'playwright/expect-expect': 'off',
      },
    },
  ],
};
