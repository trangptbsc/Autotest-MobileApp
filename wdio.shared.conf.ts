/**
 * Shared WebdriverIO + Appium config for NATIVE mobile apps (Android/iOS).
 * Playwright cannot drive native apps, so mobile uses its own runner here —
 * but it reuses the same core/ utilities (logger, retry, data-factory,
 * crypto) and the same Allure report format as the web/API suite, so CI can
 * merge everything into one report (see .github/workflows/ci.yml).
 */
import type { Options, Frameworks } from '@wdio/types';
import { env } from './config/env.config.js';

// `capabilities` is intentionally omitted here — wdio.android.conf.ts /
// wdio.ios.conf.ts spread this in and add their own platform capabilities.
export const sharedConfig: Omit<Options.Testrunner, 'capabilities'> = {
  runner: 'local',
  framework: 'mocha',
  mochaOpts: { ui: 'bdd', timeout: env.DEFAULT_TIMEOUT_MS },

  // Project uses `tsx` (ESM-native) to run TS, not ts-node. WDIO's built-in
  // ts-node auto-compile is broken on newer Node (>=22) module-hook APIs
  // ("did not call the next hook in its chain") — this setting alone does
  // NOT disable it (ConfigParser reads autoCompileOpts before this file is
  // even loaded); the effective switch is the `--autoCompileOpts.autoCompile=false`
  // CLI flag in package.json's test:mobile:* scripts, combined with
  // `NODE_OPTIONS=--import=tsx` so Node loads .ts files directly instead.
  // Kept here too for documentation/defense-in-depth.
  autoCompileOpts: { autoCompile: false },

  // --- Parallel Testing (mobile) ---------------------------------------
  // Each `maxInstances` device/emulator session runs suites in parallel,
  // same idea as Playwright workers.
  maxInstances: env.PARALLEL_WORKERS,

  // --- Retry mechanism ---------------------------------------------------
  specFileRetries: process.env.CI ? env.RETRY_COUNT : 0,
  specFileRetriesDelay: 2,

  services: ['appium'],

  // --- Reporting/Logging + Test Evidence -------------------------------
  reporters: [
    'spec',
    [
      'allure',
      {
        outputDir: 'reports/allure-results', // same folder as Playwright -> one merged report
        disableWebdriverStepsReporting: false,
        disableWebdriverScreenshotsReporting: false, // auto screenshot on failure
      },
    ],
  ],

  logLevel: (env.LOG_LEVEL as Options.Testrunner['logLevel']) ?? 'info',

  // Attach a screenshot to Allure whenever a test fails. The `allure`
  // reporter's `disableWebdriverScreenshotsReporting: false` above already
  // does this automatically — this hook is the explicit fallback/example if
  // you swap reporters later.
  afterTest: async function (
    _test: Frameworks.Test,
    _context: unknown,
    result: Frameworks.TestResult,
  ) {
    if (!result.passed) {
      await browser.takeScreenshot();
    }
  },
};
