/**
 * BSC Smart Invest — "Kiểm tra Lệnh" / TC2, TC3, TC10: Đặt lệnh LO lô chẵn,
 * lô lẻ, và LO-GTC (Nhiều ngày), from test-data/Kịch bản kiểm thử sau khi
 * update App.xlsx. Data-driven over test-data/lo-order-cases.json
 * (ticker/exchange + quantity + optional validity per case) so adding
 * another LO variant is a data-file edit, not a new test. Ticker/price/
 * quantity/PIN UI details discovered by manually probing the app with
 * `adb shell uiautomator dump` before writing this spec — see
 * src/mobile/utils/bsc-app.util.ts for what each UI quirk was and why.
 *
 * IMPORTANT: this places a REAL buy order against the UAT backend (no API
 * mocking is possible for a compiled Flutter app — see the framework's
 * README/ARCHITECTURE notes on this app). It is UAT, not production money,
 * but it does affect the shared UAT account's real order book/buying
 * power. Confirmed manually before encoding each case:
 *   - TC2: SHB (HOSE), LO, 11.80, 100 -> "Chờ gửi" in Sổ lệnh, sức mua reduced.
 *   - TC3: SHS (HNX), LO, 15.70, 1    -> same verification.
 *   - TC10 (LO-GTC): not yet run live — encoded from UI exploration
 *     (radio button toggle confirmed manually) but market was closed
 *     ("OMS-Mã CK bị ngừng giao dịch..." rejection) when this was written;
 *     verify during trading hours.
 *
 * Order confirmation on this account can be either PIN- or OTP-based
 * depending on a server-side setting outside this app's control — this
 * spec assumes PIN mode (matching the original test-case script). If the
 * account is switched to OTP mode, enterOrderPin() will find no matching
 * field and time out; that's a config mismatch to fix server-side, not a
 * bug in this spec.
 */
import { expect } from '@wdio/globals';
import { env } from '../../../config/env.config.js';
import { loadJson, loadJsonObject } from '../../core/data/data-loader.js';
import {
  restartAppFresh,
  ensureLoggedIn,
  dismissPromoPopupIfPresent,
  goToTradingTab,
  selectStockByCode,
  setPriceToReference,
  setQuantityByPlus100,
  setQuantityByDigits,
  selectGtcValidity,
  submitBuyOrder,
  enterOrderPin,
  confirmOrder,
  verifyOrderInBook,
} from '../utils/bsc-app.util.js';

interface OrderTickers {
  HOSE: string;
  HNX: string;
  UPCOM: string;
}

interface LoOrderCase {
  id: string;
  description: string;
  exchange: keyof OrderTickers;
  quantity: number;
  /** "GTC" selects "Nhiều ngày" validity instead of the default "Trong ngày" (TC10). */
  validity?: 'GTC';
}

const tickers = loadJsonObject<OrderTickers>('test-data/order-tickers.json');
const loOrderCases = loadJson<LoOrderCase>('test-data/lo-order-cases.json');

describe('BSC Smart Invest - đặt lệnh LO', () => {
  beforeEach(async () => {
    // Unlike bsc-login.spec.ts, this spec doesn't care HOW we got logged
    // in — it only needs to end up logged in — so it uses the idempotent
    // ensureLoggedIn() rather than forcing a `pm clear` every run (cheaper,
    // and doesn't reset first-run permission dialogs unnecessarily).
    await restartAppFresh();
    // Dashboard's promo popup can appear here even without a fresh login
    // (e.g. after ensureLoggedIn() skips login because we're already
    // authenticated) — dismiss before goToTradingTab() needs the bottom nav.
    await dismissPromoPopupIfPresent();
    await ensureLoggedIn(env.credentials.BSC_UAT_USERNAME, env.credentials.BSC_UAT_PASSWORD);
    await dismissPromoPopupIfPresent();
    await goToTradingTab();
  });

  for (const testCase of loOrderCases) {
    it(`${testCase.id} - đặt lệnh ${testCase.description} (giá tham chiếu, KL ${testCase.quantity}) thành công`, async () => {
      const ticker = tickers[testCase.exchange];

      await selectStockByCode(ticker);
      await setPriceToReference();

      if (testCase.quantity % 100 === 0) {
        await setQuantityByPlus100(testCase.quantity / 100);
      } else {
        await setQuantityByDigits(String(testCase.quantity));
      }

      if (testCase.validity === 'GTC') {
        await selectGtcValidity();
      }

      await submitBuyOrder();
      await enterOrderPin(env.credentials.BSC_UAT_PIN);
      await confirmOrder();

      // "Chờ gửi" (pending-send) is the first real status a fresh order
      // gets; it may transition to "Đã gửi" before this check runs, so
      // accept either rather than pinning to one exact status string.
      const orderStatus = await verifyOrderInBook(ticker);
      expect(orderStatus).toContain('MUA');
      expect(orderStatus).toMatch(/Chờ gửi|Đã gửi/);
    });
  }
});
