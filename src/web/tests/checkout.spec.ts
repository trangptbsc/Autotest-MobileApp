/**
 * Sample UI test using API mocking to test a failure path (declined
 * payment) deterministically, without needing a real declined test card
 * from the payment gateway.
 */
import { test, expect } from '../fixtures/base.fixture.js';
import { mockPaymentDeclined } from '../../api/mocks/checkout.mock.js';

test.describe('Checkout', () => {
  test('shows an error when payment is declined', async ({ page }) => {
    await mockPaymentDeclined(page);

    await page.goto('/checkout');
    await page.getByTestId('pay-now-button').click();

    await expect(page.getByTestId('payment-error')).toHaveText(/declined/i);
  });
});
