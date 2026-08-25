# Automation Framework — Web + API (Playwright) + Mobile Native (Appium/WebdriverIO)

Framework kiểm thử tự động hợp nhất: **Web UI**, **API**, và **Mobile
native (Android/iOS)**, dùng chung một tầng tiện ích lõi (logging, retry,
data generation, mã hoá credentials, self-healing locator) và hợp nhất báo
cáo vào một Allure report duy nhất.

Xem [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) để hiểu sơ đồ kiến trúc
và bảng ánh xạ đầy đủ 16 yêu cầu chất lượng → nơi triển khai trong code.

## Yêu cầu hệ thống

- Node.js >= 18.17
- Cho mobile: Appium 2.x + Android SDK (emulator) hoặc Xcode Simulator
  (macOS, cho iOS)

## Cài đặt

```bash
npm ci
npx playwright install --with-deps   # trình duyệt cho web/api
cp .env.example .env                 # rồi điền CREDENTIALS_MASTER_KEY thật
npm run prepare                      # cài git hooks (husky)
```

### Quản lý bí mật (Credentials encryption)

Không bao giờ commit mật khẩu/token dạng plaintext. Quy trình:

```bash
# 1. Tạo file tạm (KHÔNG commit, đã có trong .gitignore)
echo '{"QA_USER_PASSWORD":"S3cret!","API_TEST_TOKEN":"sk_xxx"}' > secrets.plain.json

# 2. Mã hoá vào config/credentials.enc.json
CREDENTIALS_MASTER_KEY=<key-32-byte-hex> npx tsx scripts/encrypt-secrets.ts ./secrets.plain.json

# 3. Xoá file tạm
rm secrets.plain.json
```

`config/credentials.enc.json` (ciphertext) được commit bình thường;
`CREDENTIALS_MASTER_KEY` chỉ tồn tại trong `.env` local (git-ignored) và
GitHub Secrets khi chạy CI.

## Chạy test

```bash
# Web — cross-browser (chromium + firefox + webkit), song song
npm run test:web

# Web — 4 worker song song, chỉ chromium
npm run test:web:parallel

# API
npm run test:api

# Smoke test trên môi trường staging
npm run test:smoke

# Mobile native — emulator/CI device farm (cần app build sẵn ở ./builds/*.apk)
npm run test:mobile:android
npm run test:mobile:ios

# Mobile native — thiết bị Android thật cắm qua USB (đã bật USB debugging,
# `adb devices` thấy máy). Chạy sẵn test smoke lên app Settings có sẵn trên
# máy, không cần build APK riêng — dùng để verify pipeline Appium hoạt động.
npm run test:mobile:android:real-device
```

Chọn environment bằng biến `ENV` (đọc `config/environments/<ENV>.env`):

```bash
ENV=staging npm run test:web
```

## Xem báo cáo (Reporting/Evidence)

```bash
npm run report:allure:generate
npm run report:allure:open
```

Report bao gồm: log có cấu trúc, screenshot khi fail, video khi fail,
Playwright trace (mở bằng Trace Viewer: `npx playwright show-trace <file>`),
request/response body của API call, và cảnh báo self-healing (locator nào
đã bị "chữa" bằng fallback).

## Code quality

```bash
npm run lint        # ESLint
npm run typecheck    # tsc --noEmit strict
npm run format       # Prettier
```

Pre-commit hook (Husky + lint-staged) tự chạy lint+format trên file thay
đổi; commit message bị chặn nếu không theo Conventional Commits.

## Tài liệu (Documentation)

```bash
npm run docs:generate   # sinh TypeDoc từ JSDoc trong src/core -> docs/api
```

Mỗi util trong `src/core/*` có JSDoc giải thích **mục đích + cách dùng**
ngay trong file — đọc code chính là đọc tài liệu.

## Cấu trúc thư mục

```
config/                  # environment configs + credentials mã hoá
src/
  core/                  # tiện ích dùng chung: logger, retry, self-healing,
                          # data-factory/loader, crypto, api-client, allure
  web/                   # Playwright: fixtures, pages (POM), specs
  api/                   # Playwright: mocks (route interception), specs
  mobile/                # WebdriverIO/Appium: pages (Screen Object), specs
test-data/               # dataset JSON/CSV cho data-driven testing
scripts/encrypt-secrets.ts
playwright.config.ts     # parallel, cross-browser, retries, evidence, reporters
wdio.shared.conf.ts      # cấu hình dùng chung (parallel, retry, report, evidence hook)
wdio.*.conf.js            # entrypoint Appium cho Android/iOS/real-device (JS thuần —
                          # xem ghi chú trong file: WDIO's ts-node auto-compile không
                          # tương thích Node >=22, nên entrypoint phải là .js;
                          # nội dung import vẫn là .ts nhờ tsx)
.github/workflows/ci.yml # pipeline: quality -> web/api (matrix+shard) -> mobile -> merge report
```

## Thêm 1 test case mới (quy trình chuẩn)

1. Thêm Page Object mới trong `src/web/pages/` nếu cần (dùng `smartLocator`
   thay vì `page.locator()` trực tiếp cho các phần tử hay đổi selector).
2. Thêm fixture vào `src/web/fixtures/base.fixture.ts` nếu Page Object cần
   được inject vào nhiều spec.
3. Data cố định (boundary/negative cases) → thêm vào `test-data/*.json` và
   đọc bằng `loadJson`. Data cần unique mỗi lần chạy (user mới, order mới)
   → dùng `buildUser`/`buildOrder` từ `data-factory.ts`.
4. Gắn tag bằng `tag('@smoke')` / `tag('@regression')` để CI có thể lọc.
5. Không dùng `console.log` — dùng `logger` (đã redact secrets tự động).
