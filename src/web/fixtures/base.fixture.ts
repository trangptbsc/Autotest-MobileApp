/**
 * Base fixture — the single place Page Objects and shared utilities are
 * wired into Playwright's `test`. Every spec imports `test`/`expect` from
 * here instead of '@playwright/test' directly, so adding a new reusable
 * fixture (e.g. an authenticated session, a DB handle) benefits every test
 * without touching each spec file.
 */
import { test as base, expect } from '@playwright/test';
import { LoginPage } from '../pages/login.page.js';
import { loggerFor } from '../../core/logger/logger.js';

type Fixtures = {
  loginPage: LoginPage;
  testLogger: ReturnType<typeof loggerFor>;
};

export const test = base.extend<Fixtures>({
  loginPage: async ({ page }, use) => {
    await use(new LoginPage(page));
  },

  testLogger: async ({}, use, testInfo) => {
    await use(loggerFor(testInfo.title));
  },
});

export { expect };
