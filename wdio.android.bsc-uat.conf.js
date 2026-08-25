/**
 * Real-device config targeting the BSC Smart Invest app (UAT build) —
 * see wdio.android.real-device.conf.js for why this is plain JS.
 */
import { sharedConfig } from './wdio.shared.conf.js';

export const config = {
  ...sharedConfig,
  specs: ['./src/mobile/tests/bsc-*.spec.ts'],
  // Only 1 physical device is attached — sharedConfig's maxInstances (tuned
  // for CI/device-farm parallelism) would otherwise spawn N workers that
  // all fight over the same device/Appium session.
  maxInstances: 1,
  connectionRetryTimeout: 30_000,
  connectionRetryCount: 1,
  // sharedConfig's mochaOpts.timeout (env.DEFAULT_TIMEOUT_MS, 30s — tuned
  // for web/API) is too tight for this app's `beforeEach`: `pm clear` +
  // cold-start + settling can alone approach 15-20s before the actual
  // test body even starts. Mocha enforces this ceiling on hooks too, so a
  // hook that internally awaits up to 30s can still get killed by Mocha's
  // own timer first with a generic, unhelpful "Timeout" error.
  mochaOpts: { ui: 'bdd', timeout: 90_000 },
  // Default WDIO implicit wait (used by e.g. `$(...).click()` when the
  // element isn't there yet) is 5s — verified live to be far too tight
  // right now: a screenshot and getPageSource() captured at the exact
  // same instant, inside the exact failing beforeEach, showed the
  // dashboard rendering correctly on screen while the accessibility tree
  // WebdriverIO actually queries stayed completely empty for 30+ seconds
  // straight. A `mobile: shell input tap` nudge (the usual fix for
  // Flutter's semantics tree not being built yet) didn't shorten it
  // either, pointing to a broader today-specific slowdown (also seen as
  // repeated Appium 30s startup timeouts and transient USB/adb dropouts
  // this same session) rather than a fixable race in this framework's own
  // code. Raising the ceiling is the honest mitigation until the
  // environment itself recovers.
  waitforTimeout: 45_000,
  // Enables the `mobile: shell` command (used by forceLoggedOut() in
  // bsc-app.util.ts to `pm clear` the app for a deterministic logged-out
  // starting state) — off by default in Appium for security, safe to opt
  // into here since this config only ever targets a local UAT test device.
  //
  // useDrivers restricts Appium to loading only uiautomator2 at startup —
  // by default it also loads xcuitest (iOS, unused here), and on this
  // machine loading both was observed to take well over @wdio/appium-
  // service's hardcoded 30s APPIUM_START_TIMEOUT (uiautomator2 alone took
  // ~24.5s; that constant isn't configurable, see launcher.js), causing
  // repeated "Appium did not start within expected time" failures.
  //
  // On a heavily-loaded machine even uiautomator2-only can exceed 30s
  // (observed live), and there's no way to raise that hardcoded timeout —
  // so as an escape hatch, set APPIUM_EXTERNAL=true to skip the
  // service-managed spawn entirely and connect to an Appium server started
  // separately (e.g. `node node_modules/appium/index.js --base-path / ---
  // relaxed-security --use-drivers uiautomator2 --port 4723`), which has
  // no such timeout since wdio never waits on its startup.
  ...(process.env.APPIUM_EXTERNAL === 'true'
    ? { services: [], hostname: '127.0.0.1', port: 4723, path: '/' }
    : { services: [['appium', { args: { relaxedSecurity: true, useDrivers: 'uiautomator2' } }]] }),
  capabilities: [
    {
      platformName: 'Android',
      'appium:automationName': 'UiAutomator2',
      'appium:udid': process.env.ANDROID_DEVICE_UDID,
      // App is already installed (UAT build); attach to it rather than
      // installing/resetting so the tester's existing app state is kept.
      'appium:appPackage': 'com.bsc.mobiletrading',
      'appium:appActivity': '.MainActivity',
      'appium:noReset': true,
      'appium:newCommandTimeout': 120,
      'appium:ignoreHiddenApiPolicyError': true,
    },
  ],
};
