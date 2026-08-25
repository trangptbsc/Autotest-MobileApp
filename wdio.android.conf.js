/**
 * JS entrypoint (not .ts) — see wdio.android.real-device.conf.js for why.
 * Targets an emulator/CI device farm and installs a fresh APK each run
 * (as opposed to wdio.android.real-device.conf.js, which attaches to an
 * already-installed app on a physically-connected device).
 */
import { sharedConfig } from './wdio.shared.conf.js';
import { env } from './config/env.config.js';

export const config = {
  ...sharedConfig,
  specs: ['./src/mobile/tests/**/*.spec.ts'],
  capabilities: [
    {
      platformName: 'Android',
      'appium:automationName': 'UiAutomator2',
      // Point at a local emulator for dev; CI swaps this for a real-device
      // farm (BrowserStack App Automate / Sauce Labs) via env-driven caps.
      'appium:deviceName': process.env.ANDROID_DEVICE_NAME ?? 'Pixel_7_API_34',
      'appium:app': process.env.ANDROID_APP_PATH ?? './builds/app-dev.apk',
      'appium:appPackage': env.MOBILE_APP_PACKAGE,
      'appium:autoGrantPermissions': true,
      'appium:newCommandTimeout': 120,
    },
  ],
};
