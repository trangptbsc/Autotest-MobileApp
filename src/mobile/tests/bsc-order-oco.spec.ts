/**
 * BSC Smart Invest — "Kiểm tra Lệnh" / TC15-TC16: OCO (One-Cancels-the-
 * Other) orders, "Trong ngày"/"Nhiều ngày" variants, from test-data/Kịch
 * bản kiểm thử sau khi update App.xlsx. Data-driven over
 * test-data/oco-order-cases.json.
 *
 * OCO renders as its own top-level tab (Limit / Market / Điều kiện / OCO
 * are 4 siblings — see goToOcoTab() in bsc-app.util.ts), combining an LO
 * leg ("Giá đặt tại LO" ≤ reference) with a Stop Limit leg ("Giá kích
 * hoạt" > reference) in one form. Test-case wording: "Giá đặt tại LO: Giá
 * gợi ý - 0.5" / "Giá kích hoạt: Giá gợi ý + 0.5" — set via
 * setOcoPrices(), same digit-typed-against-reference approach as
 * bsc-order-conditional.spec.ts's Stop Limit case (see that file's header
 * and setOcoPrices()'s own doc comment for why, not the field's relative
 * +/-delta quick buttons).
 *
 * IMPORTANT: this places a REAL buy order against the UAT backend. Not yet
 * run live — encoded from UI exploration while the market was closed;
 * verify during trading hours (~9:00-15:00 VN time).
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
  goToOcoTab,
  setOcoPrices,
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

interface OcoOrderCase {
  id: string;
  description: string;
  exchange: keyof OrderTickers;
  loOffset: number;
  activationOffset: number;
  quantity: number;
  /** "GTC" selects "Nhiều ngày" validity instead of the default "Trong ngày". */
  validity?: 'GTC';
}

const tickers = loadJsonObject<OrderTickers>('test-data/order-tickers.json');
const ocoOrderCases = loadJson<OcoOrderCase>('test-data/oco-order-cases.json');

describe('BSC Smart Invest - đặt lệnh OCO', () => {
  beforeEach(async () => {
    await restartAppFresh();
    await dismissPromoPopupIfPresent();
    await ensureLoggedIn(env.credentials.BSC_UAT_USERNAME, env.credentials.BSC_UAT_PASSWORD);
    await dismissPromoPopupIfPresent();
    await goToTradingTab();
  });

  for (const testCase of ocoOrderCases) {
    it(`${testCase.id} - đặt lệnh ${testCase.description} (KL ${testCase.quantity}) thành công`, async () => {
      const ticker = tickers[testCase.exchange];

      await selectStockByCode(ticker);
      await goToOcoTab();
      await setOcoPrices(testCase.loOffset, testCase.activationOffset);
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
