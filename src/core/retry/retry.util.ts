/**
 * Retry mechanism for flaky steps that are narrower than "retry the whole
 * test" (Playwright's built-in `retries` config, set in playwright.config.ts,
 * already re-runs an entire failed test up to N times). Use this util for a
 * single flaky action/assertion/API call inside an otherwise-good test, so
 * you don't pay the cost of re-running everything before it.
 */
import { logger } from '../logger/logger.js';

export interface RetryOptions {
  /** Max attempts including the first one. Default 3. */
  attempts?: number;
  /** Base delay in ms between attempts. Default 500. */
  delayMs?: number;
  /** Backoff multiplier applied to delayMs each retry. Default 2 (exponential). */
  backoffFactor?: number;
  /** Label used in log lines, e.g. "GET /orders" or "click checkout button". */
  label?: string;
  /** Only retry if this returns true for the thrown error (default: always retry). */
  shouldRetry?: (error: unknown) => boolean;
}

export async function retry<T>(fn: () => Promise<T>, options: RetryOptions = {}): Promise<T> {
  const { attempts = 3, delayMs = 500, backoffFactor = 2, label = 'action', shouldRetry } = options;

  let lastError: unknown;
  let currentDelay = delayMs;

  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      const isLastAttempt = attempt === attempts;
      const retryable = shouldRetry ? shouldRetry(error) : true;

      if (isLastAttempt || !retryable) {
        logger.error({ label, attempt, error }, `[retry] "${label}" failed permanently`);
        throw error;
      }

      logger.warn(
        { label, attempt, nextDelayMs: currentDelay },
        `[retry] "${label}" failed on attempt ${attempt}/${attempts}, retrying...`,
      );
      await sleep(currentDelay);
      currentDelay *= backoffFactor;
    }
  }

  // Unreachable, but keeps TypeScript happy.
  throw lastError;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Example usage:
 *   const balance = await retry(() => apiClient.get('/wallet/balance'), {
 *     label: 'get wallet balance',
 *     attempts: 4,
 *     shouldRetry: (e) => e instanceof ApiTimeoutError, // don't retry 4xx
 *   });
 */
