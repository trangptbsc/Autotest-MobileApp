/**
 * JS entrypoint (not .ts) for WDIO's CLI — WebdriverIO 8's built-in
 * ts-node auto-compile is incompatible with newer Node (>=22) module-hook
 * APIs ("did not call the next hook in its chain") and crashes before any
 * in-file `autoCompileOpts` setting or CLI flag can take effect, because
 * @wdio/cli eagerly registers ts-node the moment the entry config path
 * itself ends in `.ts`. Keeping this one file as plain JS sidesteps that
 * entirely; everything it imports (sharedConfig, env.config, page objects)
 * stays TypeScript and resolves fine because `tsx` is registered process-
 * wide via `NODE_OPTIONS=--import=tsx` (see package.json scripts).
 *
 * See wdio.android.conf.js / wdio.ios.conf.js for the emulator/CI and
 * device-farm variants — this one targets a real, USB-connected device.
 */
import { sharedConfig } from './wdio.shared.conf.js';

export const config = {
  ...sharedConfig,
  specs: ['./src/mobile/tests/settings-real-device.spec.ts'],
  // Only 1 physical device is attached — sharedConfig's maxInstances (tuned
  // for CI/device-farm parallelism) would otherwise spawn N workers that
  // all fight over the same device/Appium session.
  maxInstances: 1,
  // Fail fast on a bad/slow ADB connection instead of the WebDriver client's
  // default 3x retry (which turned a real config problem into a 20+ minute
  // hang the first time this was run against a real device).
  connectionRetryTimeout: 30_000,
  connectionRetryCount: 1,
  capabilities: [
    {
      platformName: 'Android',
      'appium:automationName': 'UiAutomator2',
      'appium:udid': process.env.ANDROID_DEVICE_UDID, // omit if only one device is attached
      // No 'app' key: we attach to an already-installed app instead of
      // installing/uninstalling one, so a real device isn't wiped/altered.
      'appium:appPackage': 'com.android.settings',
      'appium:appActivity': '.Settings',
      'appium:noReset': true,
      'appium:newCommandTimeout': 120,
      // This Samsung/OneUI device blocks `adb shell settings put global
      // hidden_api_policy*` ("Can't find service: settings"), likely a
      // Knox/OEM restriction. That toggle only affects instrumentation of
      // non-SDK APIs and isn't needed for basic automation — see
      // https://github.com/appium/appium/issues/13802.
      'appium:ignoreHiddenApiPolicyError': true,
    },
  ],
};
