/**
 * Page Object for the Login page — a Reusable Utility other tests import
 * instead of duplicating selectors/steps. Uses smartLocator so a broken
 * primary selector degrades to a fallback instead of failing the suite.
 */
import type { Page } from '@playwright/test';
import { smartLocator } from '../../core/self-healing/smart-locator.js';
import { step } from '../../core/reporting/allure.util.js';

export class LoginPage {
  constructor(private readonly page: Page) {}

  async goto() {
    await step('Navigate to login page', () => this.page.goto('/login'));
  }

  async login(username: string, password: string) {
    await step(`Login as "${username}"`, async () => {
      const usernameInput = await smartLocator(this.page, 'username input', [
        { name: 'testid', resolve: () => this.page.getByTestId('username-input') },
        { name: 'role', resolve: () => this.page.getByRole('textbox', { name: /username/i }) },
        { name: 'css', resolve: () => this.page.locator('#username') },
      ]);
      await usernameInput.fill(username);

      const passwordInput = await smartLocator(this.page, 'password input', [
        { name: 'testid', resolve: () => this.page.getByTestId('password-input') },
        { name: 'role', resolve: () => this.page.getByLabel(/password/i) },
        { name: 'css', resolve: () => this.page.locator('#password') },
      ]);
      await passwordInput.fill(password);

      const submitButton = await smartLocator(this.page, 'submit button', [
        { name: 'testid', resolve: () => this.page.getByTestId('login-submit') },
        { name: 'role', resolve: () => this.page.getByRole('button', { name: /log ?in/i }) },
      ]);
      await submitButton.click();
    });
  }

  async getErrorMessage(): Promise<string | null> {
    return this.page.getByTestId('login-error').textContent();
  }
}
