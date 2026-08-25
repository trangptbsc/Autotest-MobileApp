/**
 * Sample pure API test — uses the shared ApiClient (retry + logging +
 * evidence built in) and dynamically generated data (no collisions when
 * run in parallel workers).
 */
import { test, expect } from '@playwright/test';
import { ApiClient } from '../../core/api-client/api-client.js';
import { buildOrder } from '../../core/data/data-factory.js';
import { env } from '../../../config/env.config.js';

test.describe('Orders API', () => {
  test('creates an order and retrieves it back @smoke', async ({ request }) => {
    const api = new ApiClient(request, {
      Authorization: `Bearer ${env.credentials.API_TEST_TOKEN ?? ''}`,
    });
    const order = buildOrder();

    const createResponse = await api.post('/orders', order);
    const created = await createResponse.json();
    expect(created.orderId).toBeTruthy();

    const getResponse = await api.get(`/orders/${created.orderId}`);
    const fetched = await getResponse.json();
    expect(fetched.productName).toBe(order.productName);
  });
});
