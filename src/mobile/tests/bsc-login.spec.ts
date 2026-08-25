/**
 * BSC Smart Invest (UAT build, package com.bsc.mobiletrading) — login flow.
 *
 * Credentials come from the project's encrypted credential store
 * (config/credentials.enc.json, decrypted at runtime via env.credentials —
 * see src/core/security/crypto.util.ts) instead of being hardcoded here,
 * so this file stays safe to commit even though it drives a real login.
 *
 * UI notes discovered by manually probing the app with `adb shell
 * uiautomator dump` + `adb shell input tap` / `input keyevent` before
 * writing this spec:
 *   - The app renders via Flutter's accessibility/semantics bridge: most
 *     controls have no resource-id, only a class name and (for
 *     buttons/tabs) a content-desc — so locators below use accessibility id
 *     (~content-desc) or class-name (implicit "class name" strategy).
 *   - The username EditText accepts Appium's normal setValue() fine.
 *   - The PASSWORD EditText does NOT: neither `adb shell input text` nor
 *     Appium's setValue() (Accessibility "set text" action) registered —
 *     the app submitted the form as if password were empty every time,
 *     even though both calls returned success with no error. Individual
 *     hardware KeyEvents (`adb shell input keyevent KEYCODE_1` / Appium's
 *     `pressKeyCode()`) DID work. This is consistent with the field
 *     deliberately blocking non-key-event text injection — a real
 *     anti-automation security control, not a test bug. See
 *     src/mobile/utils/android-keys.util.ts for the workaround.
 *   - Flow: dashboard → tap "Đăng nhập" → login form → fill both → tap
 *     "Đăng nhập" submit → dashboard now shows the account holder's name
 *     instead of the "Đăng nhập" button.
 *   - The login form has TWO variants depending on app state: a first-time
 *     form (username prefilled with just "002C", password empty — 2
 *     EditTexts), or, once ANY account has logged in successfully before
 *     (persisted in app prefs, survives our terminateApp+activateApp reset
 *     since that doesn't clear app data), a "quick login" screen showing
 *     the remembered account as static text with only 1 EditText
 *     (password). This test normalizes to the first-time form every run
 *     via "Đăng nhập tài khoản khác" (login with a different account) so
 *     the fill logic below doesn't have to branch on app history.
 *
 * The actual login steps now live in src/mobile/utils/bsc-app.util.ts
 * (loginToBscApp) so other specs — e.g. bsc-order-lo.spec.ts, which needs
 * to be logged in before it can place an order — can reuse them.
 */
import { expect } from '@wdio/globals';
import { env } from '../../../config/env.config.js';
import {
  loginToBscApp,
  forceLoggedOut,
  dismissPromoPopupIfPresent,
} from '../utils/bsc-app.util.js';

describe('BSC Smart Invest - login', () => {
  beforeEach(async () => {
    // This spec tests the login flow itself, so it needs a guaranteed
    // logged-out starting point — terminateApp()+activateApp() alone isn't
    // enough since the app's session token can outlive that (observed:
    // sometimes lands straight on the authenticated dashboard instead of
    // the logged-out one). forceLoggedOut() does an actual `pm clear`.
    await forceLoggedOut();
    // Generous timeout: a `pm clear` cold-start was observed to occasionally
    // take noticeably longer to settle than a plain terminateApp+activateApp.
    await $('~Đăng nhập').waitForDisplayed({ timeout: 30_000 });
  });

  it('logs in with valid UAT credentials', async () => {
    await loginToBscApp(env.credentials.BSC_UAT_USERNAME, env.credentials.BSC_UAT_PASSWORD);

    // Negative guard: the app shows this exact dialog when the password
    // field didn't register — fail with a clear message instead of a
    // generic timeout further down if that regresses.
    const emptyPasswordDialog = await $('~Không để trống trường mật khẩu');
    expect(await emptyPasswordDialog.isExisting()).toBe(false);

    // The dashboard's promo popup was observed to re-appear right after a
    // fresh login too (not just on first app run) — dismiss it before
    // checking the dashboard header, or it blocks that element.
    await dismissPromoPopupIfPresent();

    // Positive assertion: on success the dashboard header switches from the
    // "Đăng nhập" button to the account holder's name + account number
    // (content-desc is a multi-line string, e.g. "PHAN THỊ TRANG -
    // 002C000806\nThường - ...", so match on the account number substring
    // rather than an exact accessibility id).
    const accountHeader = await $(
      `android=new UiSelector().descriptionContains("${env.credentials.BSC_UAT_USERNAME}")`,
    );
    await accountHeader.waitForDisplayed({ timeout: 15_000 });
    await expect($('~Đăng nhập')).not.toBeExisting();
  });
});
