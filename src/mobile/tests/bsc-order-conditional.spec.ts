/**
 * BSC Smart Invest — "Kiểm tra Lệnh" / TC11-TC14: Điều kiện (conditional)
 * order sub-types Stop Limit and Trailing Stop, each in "Trong ngày"/"Nhiều
 * ngày" variants, from test-data/Kịch bản kiểm thử sau khi update
 * App.xlsx. Data-driven over test-data/conditional-order-cases.json.
 *
 * Discovered by manually probing the "Điều kiện" tab with
 * `adb shell uiautomator dump` (see setStopLimitActivationPrice() and
 * setTrailingStopMarginAndStep() in bsc-app.util.ts for exactly what was
 * verified and how):
 *   - Stop Limit: "Giá kích hoạt" = reference price + 0.5 (typed digit-by-
 *     digit into the numpad after reading the reference off the Trần/TC/Sàn
 *     buttons — NOT via the field's own +/-0.5 quick-delta buttons, which
 *     adjust the field's current value rather than jumping to an absolute
 *     "reference ± X").
 *   - Trailing Stop: "Biên độ" and "Bước giá" both = 0.1, reached with
 *     exactly one tap each of the unlabeled external "+" stepper icon
 *     (index-based UiSelector, since these buttons have no content-desc).
 *
 * IMPORTANT: this places a REAL buy order against the UAT backend. Not yet
 * run live — encoded from UI exploration while the market was closed
 * ("OMS-Mã CK bị ngừng giao dịch..." rejection expected on any order
 * placed outside trading hours); verify during trading hours (~9:00-15:00
 * VN time). Only the pre-submission UI steps (tab/kind/price/quantity/
 * validity) are expected to be reliably verifiable outside those hours.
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
  goToConditionalTab,
  selectConditionalOrderKind,
  setStopLimitActivationPrice,
  setTrailingStopMarginAndStep,
  setQuantityByPlus100,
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

interface ConditionalOrderCase {
  id: string;
  description: string;
  kind: 'Stop Limit' | 'Trailing Stop';
  exchange: keyof OrderTickers;
  /** Only used for Stop Limit — Trailing Stop's margin/step are fixed at 0.1 (see file header). */
  activationOffset?: number;
  quantity: number;
  /** "GTC" selects "Nhiều ngày" validity instead of the default "Trong ngày". */
  validity?: 'GTC';
}

const tickers = loadJsonObject<OrderTickers>('test-data/order-tickers.json');
const conditionalOrderCases = loadJson<ConditionalOrderCase>(
  'test-data/conditional-order-cases.json',
);

describe('BSC Smart Invest - đặt lệnh Điều kiện', () => {
  beforeEach(async () => {
    await restartAppFresh();
    await dismissPromoPopupIfPresent();
    await ensureLoggedIn(env.credentials.BSC_UAT_USERNAME, env.credentials.BSC_UAT_PASSWORD);
    await dismissPromoPopupIfPresent();
    await goToTradingTab();
  });

  for (const testCase of conditionalOrderCases) {
    it(`${testCase.id} - đặt lệnh ${testCase.description} (KL ${testCase.quantity}) thành công`, async () => {
      const ticker = tickers[testCase.exchange];

      await selectStockByCode(ticker);
      await goToConditionalTab();
      await selectConditionalOrderKind(testCase.kind);

      if (testCase.kind === 'Stop Limit') {
        await setStopLimitActivationPrice(testCase.activationOffset ?? 0.5);
      } else {
        await setTrailingStopMarginAndStep();
      }

      await setQuantityByPlus100(testCase.quantity / 100);

      if (testCase.validity === 'GTC') {
        await selectGtcValidity();
      }

      await submitBuyOrder();
      await enterOrderPin(env.credentials.BSC_UAT_PIN);
      await confirmOrder();

      const orderStatus = await verifyOrderInBook(ticker);
      expect(orderStatus).toContain('MUA');
      expect(orderStatus).toMatch(/Chờ gửi|Đã gửi/);
    });
  }
});
