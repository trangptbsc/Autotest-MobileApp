/**
 * Reusable action helpers for the BSC Smart Invest app (com.bsc.mobiletrading),
 * extracted from manual `adb shell uiautomator dump` exploration recorded in
 * bsc-login.spec.ts and bsc-order-lo.spec.ts. Centralizing these here means a
 * UI change only needs fixing in one place instead of in every spec that
 * logs in or places an order.
 */
import { typeDigitsViaKeyEvent } from './android-keys.util.js';

/** Full login flow: dashboard -> "Đăng nhập" -> (normalize away from quick-login
 * if remembered) -> fill username/password -> submit. See bsc-login.spec.ts
 * file header for why the password field needs pressKeyCode() instead of
 * setValue(). */
export async function loginToBscApp(username: string, password: string): Promise<void> {
  await $('~Đăng nhập').click();

  const switchAccountButton = await $('~Đăng nhập tài khoản khác');
  if (await switchAccountButton.isExisting()) {
    await switchAccountButton.click();
  }

  await browser.waitUntil(async () => (await $$('android.widget.EditText')).length >= 2, {
    timeout: 10_000,
    timeoutMsg: 'Expected both username and password fields to be present',
  });
  const [usernameField, passwordField] = await $$('android.widget.EditText');

  // Explicit click before setValue() — without it, setValue() was observed
  // to silently no-op on this field (looked identical to the password
  // field's set-text block at first, but unlike that one, an explicit
  // click()-then-setValue() reliably fixes it here; it's a focus/timing
  // issue, not the same deliberate anti-automation behavior).
  await usernameField.click();
  await usernameField.setValue(username);
  const actualUsername = await usernameField.getText();
  if (actualUsername !== username) {
    await usernameField.click();
    await usernameField.setValue(username);
  }

  await passwordField.click();
  await typeDigitsViaKeyEvent(password);

  await $('~Đăng nhập').click();

  // Wait for the login form sheet to actually close before returning —
  // without this, callers that immediately interact with the dashboard
  // (e.g. goToTradingTab()) can race the submit-to-dashboard transition and
  // fail against a UI that hasn't finished settling yet. If login itself
  // fails (e.g. wrong credentials), the form stays open and this times out
  // with a clear message instead of the caller failing on an unrelated
  // "element not found" further down.
  await browser.waitUntil(async () => (await $$('android.widget.EditText')).length === 0, {
    timeout: 15_000,
    timeoutMsg: 'Expected the login form to close after submitting',
  });
}

/**
 * Idempotent variant for `beforeEach` hooks: only runs the login flow if
 * the app is actually showing the logged-out dashboard. Session tokens on
 * this app can outlive a terminateApp()+activateApp() cycle (observed:
 * back-to-back runs sometimes land straight on the authenticated dashboard
 * instead of the logged-out one with the "Đăng nhập" button) — a hook that
 * unconditionally waits for "Đăng nhập" times out in that case even though
 * the app is in a perfectly fine, already-usable state.
 */
export async function ensureLoggedIn(username: string, password: string): Promise<void> {
  const loginButton = await $('~Đăng nhập');
  const isLoggedOut = await loginButton
    // Bumped from 15s — see wdio.android.bsc-uat.conf.js's waitforTimeout
    // comment: the accessibility tree this queries has been observed to
    // stay empty for 30+ seconds despite the dashboard rendering
    // correctly on screen the whole time.
    .waitForDisplayed({ timeout: 45_000 })
    .then(() => true)
    .catch(() => false);

  if (isLoggedOut) {
    await loginToBscApp(username, password);
  }
}

/**
 * Restarts the app via a REAL `adb shell am force-stop` + `am start`
 * (through `mobile: shell`) instead of WebdriverIO's
 * `terminateApp()`/`activateApp()` — `terminateApp()` on this app was
 * observed to NOT reliably reset Flutter's in-memory Navigator/dialog
 * state the way an actual force-stop does; `am force-stop` genuinely kills
 * the process, guaranteeing a cold restart.
 *
 * The trailing tap is the real fix for a much stranger bug this surfaced:
 * verified live (screenshot + `getPageSource()` captured at the exact same
 * instant, in the exact same failing beforeEach) that the app can be
 * rendering its dashboard PERFECTLY — "Đăng nhập"/"Giao dịch" clearly
 * visible in the screenshot — while `getPageSource()` returns a
 * completely empty accessibility tree (just bare layout containers, no
 * text/labels/buttons at all) for 30+ seconds straight. This is a known
 * Flutter+UiAutomator2 interaction: Flutter only populates its semantics
 * (accessibility) tree once it detects an active accessibility consumer
 * and finishes a semantics-enabled frame, and that negotiation after a
 * fresh cold start can stall well past the actual visual splash duration
 * (confirmed separately, via `adb shell screencap` at 2s intervals, to be
 * only ~2-4s) — no amount of waiting/polling fixes it because the tree
 * genuinely never gets built until *something* nudges Flutter into it.
 * A harmless tap on a known-blank area of the dashboard (the empty ad
 * banner region, well above any real button) reliably does that: it
 * forces a semantics-enabled hit-test frame, after which findElement()
 * against "Đăng nhập"/"Giao dịch"/etc. starts working immediately.
 */
export async function restartAppFresh(): Promise<void> {
  await browser.execute('mobile: shell', {
    command: 'am',
    args: ['force-stop', 'com.bsc.mobiletrading'],
  });
  await browser.pause(1_000);
  await browser.execute('mobile: shell', {
    command: 'am',
    args: ['start', '-n', 'com.bsc.mobiletrading/.MainActivity'],
  });
  // Give the splash screen (confirmed live to run ~2-4s) time to clear.
  await browser.pause(4_000);
  // Nudge Flutter into building its semantics tree — see doc comment.
  await browser.execute('mobile: shell', { command: 'input', args: ['tap', '540', '620'] });
  await browser.pause(500);
}

/**
 * Forces a deterministic logged-out state via `adb shell pm clear` (through
 * Appium's `mobile: shell`, which requires the server started with
 * `relaxedSecurity` — see wdio.android.bsc-uat.conf.js) instead of
 * hoping terminateApp()+activateApp() landed on the logged-out dashboard.
 * Use this in specs that specifically test the login flow itself (e.g.
 * bsc-login.spec.ts) where starting from an already-authenticated session
 * would skip the very thing under test. `pm clear` also resets first-run
 * state, so this dismisses the resulting notification-permission dialog too.
 */
export async function forceLoggedOut(): Promise<void> {
  await browser.execute('mobile: shell', {
    command: 'pm',
    args: ['clear', 'com.bsc.mobiletrading'],
  });
  // `pm clear`'s "Success" response can return slightly before the package
  // manager has fully finished tearing down the app's data dir — launching
  // immediately after was observed to sometimes cold-start into an unusually
  // slow first-run state that didn't settle within a normal wait window.
  await browser.pause(2_000);
  await browser.activateApp('com.bsc.mobiletrading');

  const allowButton = await $('android=new UiSelector().text("Cho phép")');
  const hasPermissionDialog = await allowButton
    .waitForDisplayed({ timeout: 10_000 })
    .then(() => true)
    .catch(() => false);
  if (hasPermissionDialog) {
    await allowButton.click();
  }

  await dismissOnboardingIfPresent();
}

/**
 * After a `pm clear`, this app sometimes (not always — looked non-
 * deterministic across runs, possibly a remote feature flag) shows a
 * first-run sequence before the normal dashboard: a "Bắt đầu" splash, a
 * language picker, a theme picker, then a promo popup — each step's exact
 * presence/order isn't guaranteed. Rather than encode one fixed sequence,
 * this repeatedly checks for any KNOWN dismiss action and clicks whichever
 * is currently on screen, stopping as soon as the real dashboard's "Đăng
 * nhập" button appears (or after a step budget, to avoid hanging forever
 * if the app shows something genuinely unrecognized).
 */
async function dismissOnboardingIfPresent(): Promise<void> {
  const dismissSelectors = [
    '~Bắt đầu',
    'android=new UiSelector().description("Tiếp tục")',
    '~Đóng',
  ];

  const maxSteps = 6;
  for (let step = 0; step < maxSteps; step++) {
    if (await $('~Đăng nhập').isExisting()) {
      return; // reached the real dashboard
    }

    let dismissedSomething = false;
    for (const selector of dismissSelectors) {
      const el = await $(selector);
      if (await el.isExisting()) {
        await el.click();
        dismissedSomething = true;
        await browser.pause(1_000); // let the next screen render
        break;
      }
    }

    if (!dismissedSomething) {
      await browser.pause(1_000); // still loading — give it another moment
    }
  }
}

/**
 * Dismisses the promo popup ("Đăng ký mua Trái phiếu F88...", or whatever
 * campaign is running) that this app shows on dashboard load — not just on
 * first run. Observed re-appearing after a fresh login too, which blocked
 * the post-login dashboard assertion and, most likely, every
 * `goToTradingTab()` call in bsc-order-lo.spec.ts's `beforeEach` (that's
 * probably been the real cause of the recurring "~Giao dịch not found"
 * failures, not an app-state/timing issue). Call this after any action
 * that reloads the dashboard, before interacting with it further.
 */
export async function dismissPromoPopupIfPresent(): Promise<void> {
  const closeButton = await $('~Đóng');
  const hasPopup = await closeButton
    .waitForDisplayed({ timeout: 5_000 })
    .then(() => true)
    .catch(() => false);
  if (hasPopup) {
    await closeButton.click();
  }
}

/** Navigates to the "Giao dịch" (Trading) tab from the main dashboard bottom nav. */
export async function goToTradingTab(): Promise<void> {
  await $('~Giao dịch').click();
  await $('android=new UiSelector().className("android.widget.EditText")').waitForDisplayed({
    timeout: 10_000,
  });
}

/**
 * Types a stock code and selects it from the autocomplete dropdown rather
 * than typing the full code + Enter — free-typing an exact code and
 * submitting was observed to reject otherwise-valid-looking codes ("Mã
 * chứng khoán không hợp lệ") in this UAT environment; picking from the
 * dropdown is the reliable path.
 */
export async function selectStockByCode(code: string): Promise<void> {
  const codeField = await $('android=new UiSelector().className("android.widget.EditText")');
  await codeField.click();
  await codeField.setValue(code);

  // Suggestion content-desc looks like "SHB\n | \nNgân hàng ...". Anchor to
  // the start of the string so e.g. "SHB" doesn't also match "SHB125017".
  const suggestion = await $(`android=new UiSelector().descriptionMatches("^${code}\\n.*")`);
  await suggestion.waitForDisplayed({ timeout: 10_000 });
  await suggestion.click();
}

/**
 * Switches order type to "Market" and picks a market sub-type (ATC, MTL,
 * MOK, MAK, PLO). Market orders have no editable price field — the exchange
 * fills at the best available price, so callers should skip
 * setPriceToReference()/price handling entirely for these.
 *
 * NOTE: "ATO" ("At The Opening") was NOT in this dropdown when explored
 * against an HNX-listed stock (SHS) — HNX doesn't offer it; ATO is a
 * HOSE-only session order type. Use a HOSE ticker (e.g. tickers.HOSE) for
 * an ATO test case, not an HNX one.
 */
export async function selectMarketOrderType(
  type: 'ATC' | 'MTL' | 'MOK' | 'MAK' | 'PLO' | 'ATO',
): Promise<void> {
  await $('~Market').click();
  // The sub-type selector shows whatever was last picked (defaults to
  // "MAK") as its own content-desc — so tap it by class, not by a fixed
  // label, to open the picker.
  const orderTypeSelector = await $(
    'android=new UiSelector().className("android.view.View").descriptionMatches("^(ATC|MTL|MOK|MAK|PLO|ATO)$")',
  );
  await orderTypeSelector.click();
  await $(`~${type}`).click();
}

/**
 * Selects "Nhiều ngày" (GTC / good-till-cancelled) for order validity
 * instead of the default "Trong ngày" (day order). Both options render as
 * plain android.widget.RadioButton nodes with no content-desc/label of
 * their own (their text is merged into an ancestor's content-desc instead)
 * — "Trong ngày" is always first in document order, "Nhiều ngày" second.
 */
export async function selectGtcValidity(): Promise<void> {
  const radioButtons = await $$('android.widget.RadioButton');
  if (radioButtons.length < 2) {
    throw new Error(
      `[bsc-app.util] Expected 2 validity radio buttons (Trong ngày/Nhiều ngày), found ${radioButtons.length}`,
    );
  }
  await radioButtons[1].click(); // Nhiều ngày
}

/**
 * Taps the middle of the 3 quick-price buttons (Trần/TC/Sàn) to set the
 * order price to the reference price, matching test-case step "Nhập giá là
 * giá tham chiếu". These buttons have no resource-id and their content-desc
 * IS the price value, so we match the numeric price format itself
 * (e.g. "12.60") rather than a fixed price, and rely on document order
 * (Trần, TC, Sàn left-to-right) to pick the middle one.
 */
export async function setPriceToReference(): Promise<void> {
  const priceButtons = await $$(
    'android=new UiSelector().descriptionMatches("^\\d{1,3}\\.\\d{2}$")',
  );
  if (priceButtons.length < 3) {
    throw new Error(
      `[bsc-app.util] Expected 3 quick-price buttons (Trần/TC/Sàn), found ${priceButtons.length}`,
    );
  }
  await priceButtons[1].click(); // TC = reference price, the middle button
}

/**
 * Sets order quantity via the numpad's fixed increment buttons (there is no
 * plain EditText for quantity — see file header). Only supports the exact
 * deltas the numpad exposes (±100/500/1000); pass how many times to tap
 * "+100" to reach a multiple of 100, matching every quantity used in the
 * "Kiểm tra Lệnh" test cases.
 *
 * MUST be called after selectStockByCode() + setPriceToReference(): once a
 * stock is selected the price display shows a decimal (e.g. "11.80", which
 * doesn't match `^\d+$`), leaving the quantity view ("0") as the only
 * plain-integer content-desc on screen — call this before a price is set
 * and there'd be two ("0" price + "0" quantity), breaking the match.
 */
export async function setQuantityByPlus100(times: number): Promise<void> {
  const quantityDisplay = await $(
    'android=new UiSelector().className("android.view.View").descriptionMatches("^\\d+$")',
  );
  await quantityDisplay.click(); // opens the numeric keypad

  const plus100 = await $('~+100');
  await plus100.waitForDisplayed({ timeout: 10_000 });
  for (let i = 0; i < times; i++) {
    await plus100.click();
  }

  await $('~Đóng').click(); // dismiss the keypad
}

/**
 * Sets order quantity by tapping individual digit keys on the same numpad
 * (e.g. "1" once for an odd-lot quantity of 1) — for quantities that aren't
 * a clean multiple of 100 handled by setQuantityByPlus100(). Same
 * call-order requirement as setQuantityByPlus100(): call after a stock is
 * selected and its price is set.
 */
export async function setQuantityByDigits(quantity: string): Promise<void> {
  const quantityDisplay = await $(
    'android=new UiSelector().className("android.view.View").descriptionMatches("^\\d+$")',
  );
  await quantityDisplay.click(); // opens the numeric keypad

  for (const digit of quantity) {
    const digitButton = await $(`~${digit}`);
    await digitButton.waitForDisplayed({ timeout: 10_000 });
    await digitButton.click();
  }

  await $('~Đóng').click(); // dismiss the keypad
}

/**
 * Taps the buy button. For Limit orders its label includes the live order
 * value (e.g. "MUA : 1,180,000"); Market orders have no price to compute a
 * value from and the label is bare "MUA" — the regex accepts both.
 */
export async function submitBuyOrder(): Promise<void> {
  const buyButton = await $('android=new UiSelector().descriptionMatches("^MUA(\\s*:\\s*.*)?$")');
  await buyButton.click();
}

/** Fills the order-confirmation PIN field. Same set-text block as the login
 * password field (see file header) — uses hardware keycodes, not setValue(). */
export async function enterOrderPin(pin: string): Promise<void> {
  // Filter on the `password` attribute, not just className: the underlying
  // "Đặt lệnh" screen's mã CK EditText can still be present in the
  // accessibility tree while this confirmation sheet is open on top of it,
  // and a bare className query would non-deterministically match whichever
  // one comes first in document order. (UiSelector has no `.password()`
  // builder method — that's an element *attribute*, so it has to be
  // filtered on the WebdriverIO side via getAttribute(), not in the
  // UiSelector query string itself.)
  const editTexts = await $$('android.widget.EditText');
  let pinField;
  for (const el of editTexts) {
    if ((await el.getAttribute('password')) === 'true') {
      pinField = el;
      break;
    }
  }
  if (!pinField) {
    throw new Error('[bsc-app.util] Could not find a password-type EditText for the order PIN');
  }

  await pinField.click();
  await typeDigitsViaKeyEvent(pin);
}

/**
 * Taps "Xác nhận" on the order confirmation sheet and waits for the sheet
 * to actually close before returning — without this, a caller that
 * immediately navigates elsewhere (e.g. to "Sổ lệnh" to verify the order)
 * can race the closing animation and fail to find its target.
 */
export async function confirmOrder(): Promise<void> {
  const confirmButton = await $('~Xác nhận');
  await confirmButton.click();
  await confirmButton.waitForExist({ reverse: true, timeout: 15_000 });
}

/**
 * Navigates to "Sổ lệnh" and returns the content-desc of the row matching
 * `ticker`, for asserting a just-placed order actually landed (status
 * "Chờ gửi" / "Đã gửi", etc.). Assumes the ticker is unique among visible
 * rows — reasonable for a test account with a small, controlled order
 * history. See bsc-order-lo.spec.ts for why this can't also filter on
 * "MUA"/"BÁN" in the same UiSelector query (UiSelector doesn't AND two
 * calls to the same property together).
 */
export async function verifyOrderInBook(ticker: string): Promise<string> {
  await $('android=new UiSelector().descriptionContains("Sổ lệnh")').click();
  const orderRow = await $(`android=new UiSelector().descriptionContains("${ticker}")`);
  await orderRow.waitForDisplayed({ timeout: 15_000 });
  return (await orderRow.getAttribute('content-desc')) ?? '';
}

/**
 * Switches to the "Điều kiện" order tab (Stop Limit / Trailing Stop). Note
 * this is distinct from goToOcoTab(): manually probing the tab row showed
 * Limit / Market / Điều kiện / OCO as 4 SIBLING top-level tabs — OCO is not
 * a "Kiểu lệnh" option nested inside Điều kiện, it's its own tab with its
 * own combined-legs form.
 */
export async function goToConditionalTab(): Promise<void> {
  await $('~Điều kiện').click();
}

/**
 * Picks the conditional order sub-type ("Kiểu lệnh" dropdown, only present
 * under the Điều kiện tab): Stop Limit or Trailing Stop. Same pattern as
 * selectMarketOrderType() — the selector's own content-desc is whatever was
 * last picked, so match by the union of possible values rather than a
 * fixed label.
 */
export async function selectConditionalOrderKind(
  kind: 'Stop Limit' | 'Trailing Stop',
): Promise<void> {
  const kindSelector = await $(
    'android=new UiSelector().className("android.view.View").descriptionMatches("^(Stop Limit|Trailing Stop)$")',
  );
  await kindSelector.click();
  await $(`~${kind}`).click();
}

/**
 * Switches to the "OCO" order tab — see goToConditionalTab() for why this
 * is a separate top-level tab rather than a Kiểu lệnh option. Its form
 * combines an LO leg ("Giá đặt" ≤ reference) with a Stop Limit leg ("Giá
 * kích hoạt" > reference, plus its own auto-filled execution price) in one
 * screen.
 */
export async function goToOcoTab(): Promise<void> {
  await $('~OCO').click();
}

/**
 * Reads the reference ("TC") price for the currently selected stock from
 * the 3 quick-price buttons (Trần/TC/Sàn) without clicking any of them.
 * Conditional-order target prices are computed from this rather than from
 * a price field's own starting value + the numpad's quick +/-delta
 * buttons: verified live that those buttons adjust whatever the field
 * ALREADY shows by a fixed amount (e.g. current 11.95, tap "-0.5" ->
 * 11.45) — they are not "jump to reference ± X" presets, and a
 * conditional price field's starting value isn't reliably the reference
 * price (observed OCO's "Giá đặt" default to the live last-traded price
 * instead, e.g. 11.95 vs a reference of 11.80).
 */
async function getReferencePrice(): Promise<number> {
  const priceButtons = await $$(
    'android=new UiSelector().descriptionMatches("^\\d{1,3}\\.\\d{2}$")',
  );
  if (priceButtons.length < 3) {
    throw new Error(
      `[bsc-app.util] Expected at least 3 quick-price buttons (Trần/TC/Sàn) to read the reference price, found ${priceButtons.length}`,
    );
  }
  const text = await priceButtons[1].getAttribute('content-desc'); // TC = reference, the middle button
  const reference = Number.parseFloat(text ?? '');
  if (Number.isNaN(reference)) {
    throw new Error(`[bsc-app.util] Could not parse reference price from "${text}"`);
  }
  return reference;
}

/**
 * Finds the numeric value-display element sharing a form row with the
 * `fieldIndex`-th unlabeled stepper pair (see getUnlabeledStepperButtons())
 * — matched by vertical position, not array index/regex-match order.
 *
 * Verified live this is necessary, not just defensive: "Giá kích hoạt"
 * starts as a bare "0" (same as Khối lượng's own starting "0", and unlike
 * "11.80"-style 2-decimal values), so a regex like `^\d{1,3}\.\d{2}$`
 * doesn't match it at all until it already has a value — the ONLY 3
 * matches for that pattern turn out to be the Trần/TC/Sàn quick-price
 * buttons themselves, so `typeConditionalPrice(0, ...)`'s old
 * "take match[fieldIndex]" approach silently clicked Trần instead (which
 * just sets a value directly with no numpad, hence the numpad's digit "1"
 * never being found). Anchoring to the stepper row's Y-position sidesteps
 * that regardless of which fields already have values or how many exist.
 */
async function getFieldValueDisplay(fieldIndex: number) {
  const steppers = await getUnlabeledStepperButtons();
  const minusButton = steppers[fieldIndex * 2];
  if (!minusButton) {
    throw new Error(
      `[bsc-app.util] Expected a stepper pair at field index ${fieldIndex}, found ${steppers.length} stepper buttons total`,
    );
  }
  const rowLocation = await minusButton.getLocation();
  const rowSize = await minusButton.getSize();
  const rowCenterY = rowLocation.y + rowSize.height / 2;

  // Broadened to match bare integers ("0") as well as decimals ("11.80",
  // "0.1") — the field's format varies by state/type, geometry (not the
  // pattern) is what disambiguates it from every other numeric display.
  const candidates = await $$(
    'android=new UiSelector().className("android.view.View").descriptionMatches("^\\d{1,3}(\\.\\d{1,2})?$")',
  );
  for (const candidate of candidates) {
    const loc = await candidate.getLocation();
    const size = await candidate.getSize();
    const centerY = loc.y + size.height / 2;
    if (Math.abs(centerY - rowCenterY) < 20) {
      return candidate;
    }
  }
  throw new Error(
    `[bsc-app.util] Could not find a numeric value display aligned with stepper row ${fieldIndex}`,
  );
}

/**
 * Opens the numpad for the field sharing a row with the `fieldIndex`-th
 * stepper pair (see getFieldValueDisplay()) and types `value` digit-by-
 * digit to set it exactly. Verified live that typing digits into an
 * already-populated field (e.g. "11.80") cleanly replaces it rather than
 * appending — same clean-slate behavior setQuantityByDigits() relies on
 * for quantity, just confirmed separately here since price fields can
 * start non-empty (auto-filled) unlike quantity's "0".
 */
async function typeConditionalPrice(fieldIndex: number, value: number): Promise<void> {
  const field = await getFieldValueDisplay(fieldIndex);
  await field.click(); // opens the numpad

  for (const ch of value.toFixed(2)) {
    await $(`~${ch}`).click();
  }

  await $('~Đóng').click();
}

/**
 * Sets "Giá kích hoạt" (activation price) for a Stop Limit order to
 * reference + offset, matching test-case wording "Giá kích hoạt: Giá gợi ý
 * + 0.5" (TC11/TC12). Call right after selectConditionalOrderKind('Stop
 * Limit') and before setQuantityByPlus100()/setQuantityByDigits() — until
 * this field has a value, the still-blank Khối lượng ("0") is the only
 * other bare/decimal content-desc on screen; setting this first avoids any
 * ambiguity once more numeric fields render.
 */
export async function setStopLimitActivationPrice(offset: number): Promise<void> {
  const reference = await getReferencePrice();
  await typeConditionalPrice(0, reference + offset); // Giá kích hoạt is the first editable price field
}

/**
 * Sets both OCO legs' prices: the LO leg's "Giá đặt" and the Stop Limit
 * leg's "Giá kích hoạt", each relative to the reference price — matching
 * test-case wording "Giá đặt tại LO: Giá gợi ý - 0.5" / "Giá kích hoạt:
 * Giá gợi ý + 0.5" (TC15/TC16). Verified live document order on the OCO
 * form: index 0 = Giá đặt (LO leg), index 1 = Giá kích hoạt (Stop Limit
 * leg). A 3rd decimal field (Stop Limit leg's own auto-filled execution
 * price) is left untouched — the app keeps it valid as the other two
 * change.
 */
export async function setOcoPrices(loOffset: number, activationOffset: number): Promise<void> {
  const reference = await getReferencePrice();
  await typeConditionalPrice(0, reference + loOffset); // Giá đặt (LO leg)
  await typeConditionalPrice(1, reference + activationOffset); // Giá kích hoạt (Stop Limit leg)
}

/**
 * Finds the unlabeled external +/- stepper icon buttons shared by the
 * Điều kiện tab's numeric fields (Giá kích hoạt, Biên độ, Bước giá, Khối
 * lượng, ...). They render as plain android.view.View leaves with empty
 * content-desc.
 *
 * IMPORTANT — two things this deliberately does NOT do, both verified
 * live to fail, not just theorized:
 *  1. Querying ALL android.view.View elements client-side and calling
 *     getAttribute() 4x per element in a JS loop, retried every 300ms: on
 *     a screen with hundreds of View nodes, that fan-out of HTTP
 *     round-trips was enough to crash the Appium/UiAutomator2 session
 *     outright ("invalid session id: A session is either terminated or
 *     not started" on nearly every subsequent call) — a self-inflicted
 *     DoS, not a flaky timing issue.
 *  2. Expressing "empty content-desc" inside the UiSelector query string
 *     itself (either `.description("")` or `descriptionMatches("^$")`):
 *     an element with no content-desc apparently has no string value at
 *     all server-side (not even `""`), so neither exact-match nor regex
 *     against it ever matches — this returned 0 results even though the
 *     buttons were confirmed on-screen via a raw `adb shell uiautomator
 *     dump`.
 *
 * The fix: narrow server-side on clickable+focusable+non-checkable only
 * (cuts hundreds of View nodes down to a few dozen interactive ones),
 * then check just the ONE content-desc attribute per remaining candidate
 * client-side, where `getAttribute()` reliably returns the JS `null` for
 * "no content-desc" and can be checked with a plain `!desc`.
 *
 * Verified live (via `adb shell uiautomator dump` + PowerShell XML
 * parsing, not guesswork) that exactly 6 such buttons exist per
 * conditional-order screen, in document order: field-N's "-" at index 2N,
 * field-N's "+" at index 2N+1.
 *
 * Retries for up to 5s: querying this immediately after
 * selectConditionalOrderKind() can race the Kiểu lệnh switch's async
 * layout swap (Stop Limit -> Trailing Stop, etc.) and see 0 buttons before
 * the new field rows have rendered.
 */
async function getUnlabeledStepperButtons() {
  let steppers: Array<Awaited<ReturnType<typeof $>>> = [];
  await browser
    .waitUntil(
      async () => {
        const candidates = await $$(
          'android=new UiSelector().className("android.view.View").clickable(true).focusable(true).checkable(false)',
        );
        const matches: Array<Awaited<ReturnType<typeof $>>> = [];
        for (const el of candidates) {
          const desc = await el.getAttribute('content-desc');
          if (!desc) {
            matches.push(el);
          }
        }
        steppers = matches;
        return matches.length > 0;
      },
      {
        timeout: 5_000,
        interval: 300,
        timeoutMsg: '[bsc-app.util] No unlabeled stepper buttons ever appeared',
      },
    )
    .catch(() => {
      // Let the caller's own length check produce the specific error message
      // (which field/count it expected) instead of this generic one.
    });
  return steppers;
}

/**
 * Sets Trailing Stop's "Biên độ" (margin) and "Bước giá" (step) fields to
 * 0.1 each, matching test-case wording (TC13/TC14) — via their external
 * +/- stepper icons rather than the numpad, since (unlike price fields)
 * verified live that starting from "0", exactly ONE tap of "+" reaches 0.1
 * directly (no ceiling-snap, no per-tick counting needed). Uses
 * getUnlabeledStepperButtons()'s field-N-at-2N/2N+1 ordering: Biên độ is
 * field 0, Bước giá is field 1.
 */
export async function setTrailingStopMarginAndStep(): Promise<void> {
  const steppers = await getUnlabeledStepperButtons();
  if (steppers.length < 4) {
    throw new Error(
      `[bsc-app.util] Expected at least 4 unlabeled stepper buttons (Biên độ -/+, Bước giá -/+), found ${steppers.length}`,
    );
  }
  await steppers[1].click(); // Biên độ "+" (index 2*0 + 1)
  await steppers[3].click(); // Bước giá "+" (index 2*1 + 1)
}
