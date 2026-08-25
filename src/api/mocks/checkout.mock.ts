/**
 * API mocking helpers using Playwright's native network interception
 * (`page.route`). Use this to isolate a UI test from a slow/flaky/3rd-party
 * backend (e.g. payment gateway) — the front end behaves exactly as if the
 * real API responded, but deterministically and instantly.
 */
import type { Page } from '@playwright/test';

/** Mocks a successful payment so checkout UI tests don't depend on the real gateway. */
export async function mockPaymentSuccess(page: Page): Promise<void> {
  await page.route('**/api/payments/**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ status: 'approved', transactionId: 'mock-txn-123' }),
    });
  });
}

/** Mocks a declined payment to test the failure path without needing a real declined card. */
export async function mockPaymentDeclined(page: Page): Promise<void> {
  await page.route('**/api/payments/**', async (route) => {
    await route.fulfill({
      status: 402,
      contentType: 'application/json',
      body: JSON.stringify({ status: 'declined', reason: 'insufficient_funds' }),
    });
  });
}

/** Mocks a slow backend (3s delay) to verify the UI shows a loading state correctly. */
export async function mockSlowInventoryCheck(page: Page, delayMs = 3000): Promise<void> {
  await page.route('**/api/inventory/**', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, delayMs));
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ inStock: true }),
    });
  });
}
