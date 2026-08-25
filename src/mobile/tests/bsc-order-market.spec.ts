/**
 * BSC Smart Invest — "Kiểm tra Lệnh" / TC4-TC6: Market order sub-types
 * (ATO, MTL, ATC), from test-data/Kịch bản kiểm thử sau khi update
 * App.xlsx. Data-driven over test-data/market-order-cases.json.
 *
 * Discovered by manually probing the "Loại lệnh" dropdown under the
 * "Market" tab (see selectMarketOrderType() in bsc-app.util.ts):
 *   - HOSE-listed stocks (SHB): ATO, ATC, MTL only.
 *   - HNX-listed stocks (SHS):  ATC, MTL, MOK, MAK, PLO — NO ATO.
 * ATO ("At The Opening") is a HOSE-only session order type, so TC4 uses
 * tickers.HOSE while TC5/TC6 (MTL/ATC, available on both) use tickers.HNX
 * per the user's request to exercise the HNX ticker for these cases.
 *
 * Market orders have no editable price — the exchange fills at the best
 * available price — so there's no setPriceToReference() step here, unlike
 * bsc-order-lo.spec.ts's Limit orders.
 *
 * IMPORTANT: this places a REAL buy order against the UAT backend (no API
 * mocking is possible for a compiled Flutter app — see the framework's
 * README/ARCHITECTURE notes on this app). It is UAT, not production money,
 * but it affects the shared UAT account's real order book/buying power.
 *
 * NOTE: order placement was observed to be rejected outside trading hours
 * ("OMS-Mã CK bị ngừng giao dịch/hủy niêm yết/kiểm soát/cảnh báo...") —
 * that's a real exchange/OMS business rule, not a bug in this spec. Run
 * during HOSE/HNX trading hours (~9:00-15:00 VN time) to get a genuine
 * pass/fail result.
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
  selectMarketOrderType,
  setQuantityByPlus100,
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

interface MarketOrderCase {
  id: string;
  description: string;
  exchange: keyof OrderTickers;
  orderType: 'ATO' | 'MTL' | 'ATC';
  quantity: number;
}

const tickers = loadJsonObject<OrderTickers>('test-data/order-tickers.json');
const marketOrderCases = loadJson<MarketOrderCase>('test-data/market-order-cases.json');

describe('BSC Smart Invest - đặt lệnh Market', () => {
  beforeEach(async () => {
    await restartAppFresh();
    await dismissPromoPopupIfPresent();
    await ensureLoggedIn(env.credentials.BSC_UAT_USERNAME, env.credentials.BSC_UAT_PASSWORD);
    await dismissPromoPopupIfPresent();
    await goToTradingTab();
  });

  for (const testCase of marketOrderCases) {
    it(`${testCase.id} - đặt lệnh ${testCase.orderType} (KL ${testCase.quantity}) thành công`, async () => {
      const ticker = tickers[testCase.exchange];

      await selectStockByCode(ticker);
      await selectMarketOrderType(testCase.orderType);
      await setQuantityByPlus100(testCase.quantity / 100);

      await submitBuyOrder();
      await enterOrderPin(env.credentials.BSC_UAT_PIN);
      await confirmOrder();

      const orderStatus = await verifyOrderInBook(ticker);
      expect(orderStatus).toContain('MUA');
      expect(orderStatus).toMatch(/Chờ gửi|Đã gửi/);
    });
  }
});
