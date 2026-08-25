/**
 * Self-healing locator strategy.
 *
 * Honest scope: this is NOT an AI model. It's a deterministic, ranked
 * fallback chain — the same technique tools like Healenium/testRigor use
 * under the hood, minus the ML ranking. For each element you describe a
 * primary locator (should be the most robust: data-testid) plus one or more
 * fallback strategies (role, text, css). At runtime:
 *
 *   1. Try strategies in order, each with a short probe timeout.
 *   2. First one that resolves to a visible element "wins" and is used.
 *   3. If the primary strategy failed but a fallback healed it, log a
 *      WARN (and attach to Allure) so the team fixes the real locator —
 *      self-healing should keep the suite green WITHOUT hiding the drift.
 *
 * For a stronger version (visual-similarity / DOM-diff based healing),
 * plug in a commercial engine (Healenium, testRigor) behind the same
 * `SmartLocator` interface — call sites don't change.
 */
import type { Locator, Page } from '@playwright/test';
import { logger } from '../logger/logger.js';
import { attachLog, attachScreenshot } from '../reporting/allure.util.js';

export type LocatorStrategy = { name: string; resolve: () => Locator };

const PROBE_TIMEOUT_MS = 2000;

export async function smartLocator(
  page: Page,
  elementName: string,
  strategies: LocatorStrategy[],
): Promise<Locator> {
  if (strategies.length === 0) {
    throw new Error(`[smartLocator] No strategies provided for "${elementName}"`);
  }

  for (let i = 0; i < strategies.length; i++) {
    const { name, resolve } = strategies[i];
    const locator = resolve();
    try {
      await locator.first().waitFor({ state: 'visible', timeout: PROBE_TIMEOUT_MS });

      if (i === 0) {
        return locator; // primary strategy worked, nothing to heal
      }

      const message =
        `[self-healing] "${elementName}": primary locator failed, ` +
        `healed via fallback #${i} ("${name}"). Please update the primary selector.`;
      logger.warn({ elementName, healedWithStrategy: name, strategyIndex: i }, message);
      attachLog(`self-healing: ${elementName}`, message);
      // Capture the page state at the moment healing kicked in — useful to
      // eyeball *why* the primary selector broke (redesign? A/B test?).
      const screenshot = await page.screenshot().catch(() => null);
      if (screenshot) attachScreenshot(`self-healing: ${elementName}`, screenshot);
      return locator;
    } catch {
      // try next strategy
      continue;
    }
  }

  throw new Error(
    `[smartLocator] All ${strategies.length} strategies failed for "${elementName}". ` +
      `Tried: ${strategies.map((s) => s.name).join(', ')}`,
  );
}

/**
 * Example usage in a Page Object:
 *
 *   const loginButton = await smartLocator(page, 'login button', [
 *     { name: 'testid', resolve: () => page.getByTestId('login-btn') },
 *     { name: 'role',   resolve: () => page.getByRole('button', { name: 'Log in' }) },
 *     { name: 'text',   resolve: () => page.getByText('Log in', { exact: false }) },
 *     { name: 'css',    resolve: () => page.locator('button.login') },
 *   ]);
 *   await loginButton.click();
 */
