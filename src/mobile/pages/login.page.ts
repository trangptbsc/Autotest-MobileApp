/**
 * Mobile (native) Login page object — WebdriverIO/Appium equivalent of
 * src/web/pages/login.page.ts. Uses the same self-healing fallback-chain
 * idea as the web SmartLocator, adapted to WDIO's `$` selector API since
 * Appium selectors (accessibility id / UiAutomator / iOS predicate) are a
 * different API shape than Playwright locators.
 */
import { logger } from '../../core/logger/logger.js';

async function smartElement(name: string, selectors: string[]) {
  for (let i = 0; i < selectors.length; i++) {
    const el = await $(selectors[i]);
    if (await el.isExisting()) {
      if (i > 0) {
        logger.warn(
          { elementName: name, healedWithSelector: selectors[i], index: i },
          `[self-healing] "${name}": primary selector failed, healed via fallback #${i}.`,
        );
      }
      return el;
    }
  }
  throw new Error(`[smartElement] All selectors failed for "${name}": ${selectors.join(', ')}`);
}

export class MobileLoginPage {
  async login(username: string, password: string) {
    const usernameField = await smartElement('username field', [
      '~username-input', // accessibility id (preferred, stable across UI redesigns)
      'android=new UiSelector().resourceId("com.example.app:id/username")',
      '-ios predicate string:name == "username_field"',
    ]);
    await usernameField.setValue(username);

    const passwordField = await smartElement('password field', [
      '~password-input',
      'android=new UiSelector().resourceId("com.example.app:id/password")',
      '-ios predicate string:name == "password_field"',
    ]);
    await passwordField.setValue(password);

    const loginButton = await smartElement('login button', [
      '~login-button',
      'android=new UiSelector().text("Log In")',
      '-ios predicate string:label == "Log In"',
    ]);
    await loginButton.click();
  }

  async getErrorText(): Promise<string> {
    const error = await $('~login-error');
    return error.getText();
  }
}
