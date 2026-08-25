/**
 * JS entrypoint (not .ts) — see wdio.android.real-device.conf.js for why.
 */
import { sharedConfig } from './wdio.shared.conf.js';
import { env } from './config/env.config.js';

export const config = {
  ...sharedConfig,
  specs: ['./src/mobile/tests/**/*.spec.ts'],
  capabilities: [
    {
      platformName: 'iOS',
      'appium:automationName': 'XCUITest',
      'appium:deviceName': process.env.IOS_DEVICE_NAME ?? 'iPhone 15',
      'appium:platformVersion': process.env.IOS_PLATFORM_VERSION ?? '17.5',
      'appium:app': process.env.IOS_APP_PATH ?? './builds/app-dev.app',
      'appium:bundleId': env.MOBILE_APP_PACKAGE,
      'appium:newCommandTimeout': 120,
    },
  ],
};
