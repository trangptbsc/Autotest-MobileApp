/**
 * Test-evidence helpers built on top of allure-playwright.
 *
 * Screenshots/video/trace-on-failure are already configured globally in
 * playwright.config.ts (see `use.screenshot/video/trace`) and are
 * auto-attached by the Playwright <-> Allure integration. This file adds
 * evidence Playwright doesn't attach for you: request/response bodies,
 * custom logs, and step-level annotations — so a failed test's Allure page
 * tells the full story without re-running it.
 */
import { allure } from 'allure-playwright';
import type { APIResponse } from '@playwright/test';

/** Wraps an action as a named Allure step (shows up as a collapsible node in the report). */
export async function step<T>(name: string, action: () => Promise<T>): Promise<T> {
  return allure.step(name, action);
}

/** Attaches a plain-text log excerpt (e.g. from the shared logger) to the report. */
export function attachLog(name: string, content: string): void {
  allure.attachment(name, content, 'text/plain');
}

/** Attaches a PNG screenshot buffer (e.g. captured at the moment a self-healing fallback fired). */
export function attachScreenshot(name: string, png: Buffer): void {
  allure.attachment(name, png, 'image/png');
}

/** Attaches a full HTTP request/response pair as evidence for an API test. */
export async function attachApiEvidence(label: string, response: APIResponse): Promise<void> {
  const body = await response.text().catch(() => '<binary or empty body>');
  const evidence = {
    url: response.url(),
    status: response.status(),
    headers: response.headers(),
    body,
  };
  allure.attachment(`${label} - response`, JSON.stringify(evidence, null, 2), 'application/json');
}

/** Tags for filtering/reporting (e.g. @smoke, @regression) — surfaced in Allure as labels. */
export function tag(...tags: string[]): void {
  tags.forEach((t) => allure.tag(t));
}

/** Links the test to an external ticket/test-case id (Jira/TestRail/Azure Boards). */
export function link(url: string, name = 'Ticket'): void {
  allure.link(url, name);
}
