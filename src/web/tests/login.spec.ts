/**
 * Sample spec demonstrating: Page Object reuse, data parameterization
 * (static JSON dataset), tagging for CI filtering, and Allure evidence.
 */
import { test, expect } from '../fixtures/base.fixture.js';
import { loadJson } from '../../core/data/data-loader.js';
import { tag } from '../../core/reporting/allure.util.js';

interface LoginCase {
  description: string;
  username: string;
  password: string;
  expected: string; // 'dashboard' | 'error:<message>'
}

const cases = loadJson<LoginCase>('test-data/login-cases.json');

test.describe('Login', () => {
  for (const testCase of cases) {
    test(`login - ${testCase.description}`, async ({ page, loginPage }) => {
      tag('@regression');
      if (testCase.description === 'valid credentials') tag('@smoke');

      await loginPage.goto();
      await loginPage.login(testCase.username, testCase.password);

      if (testCase.expected === 'dashboard') {
        await expect(page).toHaveURL(/.*dashboard/);
      } else {
        const [, expectedMessage] = testCase.expected.split(':');
        await expect(loginPage.getErrorMessage()).resolves.toContain(expectedMessage);
      }
    });
  }
});
