/**
 * Sample native-mobile spec (runs via `npm run test:mobile:android` or
 * `:ios`). Reuses the same data-factory used by web/API tests.
 */
import { expect } from '@wdio/globals';
import { MobileLoginPage } from '../pages/login.page.js';
import { loadJson } from '../../core/data/data-loader.js';

interface LoginCase {
  description: string;
  username: string;
  password: string;
  expected: string;
}

describe('Mobile app login', () => {
  const cases = loadJson<LoginCase>('test-data/login-cases.json');
  const loginPage = new MobileLoginPage();

  cases.forEach((testCase) => {
    it(`login - ${testCase.description}`, async () => {
      await loginPage.login(testCase.username, testCase.password);

      if (testCase.expected === 'dashboard') {
        const homeScreen = await $('~home-screen');
        await expect(homeScreen).toBeDisplayed();
      } else {
        const [, expectedMessage] = testCase.expected.split(':');
        await expect(await loginPage.getErrorText()).toContain(expectedMessage);
      }
    });
  });
});
