/**
 * Real-device smoke test — runs against the phone's built-in Settings app
 * (see wdio.android.real-device.conf.js) rather than a fictional app, so
 * it's genuinely runnable the moment a device is plugged in via USB.
 *
 * Flow verified manually via `adb shell input tap` + `dumpsys window` before
 * being encoded here:
 *   .Settings (main list) --tap "Kết nối" row--> .SubSettings --back--> .Settings
 *
 * `beforeEach` explicitly (re)launches the Settings activity and waits for
 * it to become frontmost instead of assuming it already is. On a real
 * device, whatever was on screen before the session started (home
 * launcher, lock screen dismiss animation, a notification) can still be
 * frontmost for a moment after Appium reports the session as ready — the
 * same "don't trust the first state you see" principle behind this
 * project's self-healing locator (see src/core/self-healing).
 */
import { expect } from '@wdio/globals';

describe('Settings app - real device smoke test', () => {
  beforeEach(async () => {
    await browser.execute('mobile: startActivity', { intent: 'com.android.settings/.Settings' });
    await browser.waitUntil(async () => (await browser.getCurrentActivity()) === '.Settings', {
      timeout: 10_000,
      interval: 500,
      timeoutMsg: 'Expected Settings (.Settings) to come to the foreground',
    });
  });

  it('opens on the main Settings screen', async () => {
    const activity = await browser.getCurrentActivity();
    expect(activity).toBe('.Settings');
  });

  it('navigates into "Kết nối" (Connections) and back', async () => {
    const connectionsRow = await $('android=new UiSelector().text("Kết nối")');
    await connectionsRow.waitForDisplayed({ timeout: 10_000 });
    await connectionsRow.click();

    await browser.waitUntil(async () => (await browser.getCurrentActivity()) === '.SubSettings', {
      timeout: 10_000,
      timeoutMsg: 'Expected to navigate into the Connections sub-screen',
    });

    await browser.back();

    await browser.waitUntil(async () => (await browser.getCurrentActivity()) === '.Settings', {
      timeout: 10_000,
      timeoutMsg: 'Expected the back button to return to the main Settings screen',
    });
  });
});
