/**
 * Playwright config — covers Parallel Testing, Cross-browser Testing,
 * Retry mechanism, and Test Evidence (screenshot/video/trace) in one place.
 */
import { defineConfig, devices } from '@playwright/test';
import { env } from './config/env.config.js';

export default defineConfig({
  testDir: './src',
  outputDir: './reports/test-results',

  // --- Parallel Testing -----------------------------------------------
  // Files run in parallel worker processes; tests within one file also run
  // in parallel when `fullyParallel` is on. Worker count is env-driven so
  // CI (more cores) and local dev (laptop) don't fight over the same value.
  fullyParallel: true,
  workers: env.PARALLEL_WORKERS,

  // --- Retry mechanism ---------------------------------------------------
  // Whole-test retry for genuine flakiness (network blips, animation
  // timing). CI retries more than local, where a flake should be visible
  // immediately instead of silently passing on attempt 2.
  retries: process.env.CI ? env.RETRY_COUNT : 0,

  // Fail the CI build if someone leaves a `.only` in committed code.
  forbidOnly: !!process.env.CI,

  timeout: env.DEFAULT_TIMEOUT_MS,
  expect: { timeout: 10_000 },

  // --- Reporting/Logging ---------------------------------------------
  reporter: [
    ['list'],
    ['html', { outputFolder: 'reports/playwright-report', open: 'never' }],
    ['json', { outputFile: 'reports/results.json' }],
    ['allure-playwright', { resultsDir: 'reports/allure-results' }],
    ...(process.env.CI ? ([['github']] as const) : []),
  ],

  use: {
    baseURL: env.WEB_BASE_URL,
    actionTimeout: 15_000,
    navigationTimeout: 30_000,

    // --- Test Evidence ---------------------------------------------
    // Only capture on failure/retry to keep artifact size sane, but never
    // lose evidence for a flaky/failing run.
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    trace: 'retain-on-failure', // full DOM/network/console timeline, opens in Trace Viewer

    ignoreHTTPSErrors: true,
  },

  // --- Cross-browser Testing ------------------------------------------
  // `test:web` runs all three; a single `--project=chromium` narrows to one
  // for fast local iteration. `api` project has no browser at all.
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
      testMatch: /src\/web\/.*\.spec\.ts/,
    },
    {
      name: 'firefox',
      use: { ...devices['Desktop Firefox'] },
      testMatch: /src\/web\/.*\.spec\.ts/,
    },
    {
      name: 'webkit',
      use: { ...devices['Desktop Safari'] },
      testMatch: /src\/web\/.*\.spec\.ts/,
    },
    {
      name: 'mobile-chrome', // mobile WEB emulation (not native app — see src/mobile for native)
      use: { ...devices['Pixel 7'] },
      testMatch: /src\/web\/.*\.spec\.ts/,
    },
    {
      name: 'api',
      use: { baseURL: env.API_BASE_URL },
      testMatch: /src\/api\/.*\.spec\.ts/,
    },
  ],
});
