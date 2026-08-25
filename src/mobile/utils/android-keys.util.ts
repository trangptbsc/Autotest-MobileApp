/**
 * Android hardware-keycode text entry — a fallback for fields that reject
 * the normal Appium `setValue()` (Accessibility "set text" action) or
 * `adb shell input text` (IME text composition).
 *
 * Discovered on the BSC Smart Invest app (com.bsc.mobiletrading, UAT build):
 * its password field silently ignored both of the above (the app submitted
 * as if the field were empty) but DID accept individual hardware KeyEvents
 * (`adb shell input keyevent KEYCODE_1 ...`) — this is consistent with the
 * field deliberately filtering out non-key-event text injection as a
 * defense against Accessibility-service-based credential theft, a real
 * security control common in banking/trading apps.
 *
 * Use this ONLY when setValue() has been confirmed not to register — it's
 * slower (one Appium command per character) and only covers digits.
 */
const DIGIT_KEYCODES: Record<string, number> = {
  '0': 7,
  '1': 8,
  '2': 9,
  '3': 10,
  '4': 11,
  '5': 12,
  '6': 13,
  '7': 14,
  '8': 15,
  '9': 16,
};

/** Sends each character of `digits` as an individual Android KeyEvent (numeric only). */
export async function typeDigitsViaKeyEvent(digits: string): Promise<void> {
  for (const char of digits) {
    const keyCode = DIGIT_KEYCODES[char];
    if (keyCode === undefined) {
      throw new Error(`[android-keys.util] "${char}" is not a supported digit (0-9 only)`);
    }
    await browser.pressKeyCode(keyCode);
  }
}
