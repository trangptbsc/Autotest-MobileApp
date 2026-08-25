/**
 * Thin, reusable API client wrapping Playwright's APIRequestContext with:
 *   - shared base URL / auth headers (Environment Management)
 *   - retry on transient failures (Retry mechanism)
 *   - structured logging + Allure evidence attachment (Reporting/Evidence)
 * Import this instead of calling `request.get/post` ad hoc in every test.
 */
import type { APIRequestContext } from '@playwright/test';
import { retry } from '../retry/retry.util.js';
import { logger } from '../logger/logger.js';
import { attachApiEvidence } from '../reporting/allure.util.js';

export class ApiClient {
  constructor(
    private readonly request: APIRequestContext,
    private readonly defaultHeaders: Record<string, string> = {},
  ) {}

  async get(url: string, options: { attemptsOnFailure?: number } = {}) {
    return retry(
      async () => {
        const response = await this.request.get(url, { headers: this.defaultHeaders });
        logger.info({ url, status: response.status() }, 'GET request');
        await attachApiEvidence(`GET ${url}`, response);
        if (!response.ok()) {
          throw new Error(`GET ${url} failed with status ${response.status()}`);
        }
        return response;
      },
      { label: `GET ${url}`, attempts: options.attemptsOnFailure ?? 2 },
    );
  }

  async post(url: string, data: unknown, options: { attemptsOnFailure?: number } = {}) {
    return retry(
      async () => {
        const response = await this.request.post(url, { data, headers: this.defaultHeaders });
        logger.info({ url, status: response.status() }, 'POST request');
        await attachApiEvidence(`POST ${url}`, response);
        if (!response.ok()) {
          throw new Error(`POST ${url} failed with status ${response.status()}`);
        }
        return response;
      },
      { label: `POST ${url}`, attempts: options.attemptsOnFailure ?? 2 },
    );
  }
}
