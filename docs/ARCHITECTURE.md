# Kiến trúc Framework

## Tổng quan

Framework theo mô hình **lớp (layered)**, tách biệt 4 mối quan tâm để mỗi lớp
có thể thay đổi độc lập:

```mermaid
flowchart TB
    subgraph Runners["Test Runners (không dùng chung engine)"]
        PW["Playwright\n(Web UI + API)"]
        WDIO["WebdriverIO + Appium\n(Mobile native: Android/iOS)"]
    end

    subgraph TestLayer["Test Layer"]
        WebSpecs["src/web/tests/*.spec.ts"]
        ApiSpecs["src/api/tests/*.spec.ts"]
        MobileSpecs["src/mobile/tests/*.spec.ts"]
    end

    subgraph POMLayer["Page Object / Screen Object Layer"]
        WebPages["src/web/pages"]
        MobilePages["src/mobile/pages"]
        Fixtures["src/web/fixtures (dependency injection)"]
        Mocks["src/api/mocks (route interception)"]
    end

    subgraph CoreLayer["Core / Reusable Utilities (framework lõi)"]
        Logger["logger (pino, redact secrets)"]
        Retry["retry.util (exponential backoff)"]
        Healing["smart-locator (self-healing fallback chain)"]
        DataFactory["data-factory (Faker) + data-loader (JSON/CSV)"]
        Crypto["crypto.util (AES-256 credentials)"]
        ApiClient["api-client (retry + evidence built-in)"]
        Reporting["allure.util (steps, tags, attachments)"]
    end

    subgraph ConfigLayer["Config / Environment Layer"]
        EnvConfig["config/env.config.ts (zod-validated)"]
        EnvFiles["config/environments/*.env"]
        Creds["config/credentials.enc.json (AES-256)"]
    end

    WebSpecs --> WebPages --> Fixtures
    ApiSpecs --> ApiClient
    MobileSpecs --> MobilePages
    WebPages --> Healing
    MobilePages --> Healing
    WebSpecs & ApiSpecs & MobileSpecs --> DataFactory
    ApiClient --> Retry & Reporting
    Fixtures --> Logger
    EnvConfig --> Crypto
    EnvConfig --> EnvFiles
    PW -.executes.-> WebSpecs & ApiSpecs
    WDIO -.executes.-> MobileSpecs
    TestLayer --> ConfigLayer
```

## Vì sao 2 runner (Playwright + WebdriverIO) thay vì 1?

Playwright **không điều khiển được app mobile native** (chỉ giả lập mobile
web qua device emulation). Không công cụ đơn lẻ nào phủ tốt cả Web + API +
Mobile native, nên các framework enterprise thực tế đều tách runner theo
nền tảng nhưng **dùng chung tầng lõi** (logger, retry, data, credentials,
report format) để:

- Một kỹ sư sửa `retry.util.ts` thì cả 3 nền tảng đều được lợi.
- Report merge vào **một** Allure report duy nhất (xem `ci.yml` job
  `publish-report`) — không có "báo cáo web" và "báo cáo mobile" rời rạc.
- Cùng một bộ `test-data/*.json` được cả Playwright spec và WebdriverIO spec
  dùng lại (data parameterization nhất quán).

## Ánh xạ 16 yêu cầu → nơi triển khai

| # | Yêu cầu | Triển khai |
|---|---|---|
| 1 | Parallel Testing | `playwright.config.ts` (`fullyParallel`, `workers`), `wdio.shared.conf.ts` (`maxInstances`), CI matrix + `--shard` |
| 2 | Code quality | `.eslintrc.cjs`, `.prettierrc.json`, `tsconfig.json` (strict), CI job `quality` |
| 3 | API mocking | `src/api/mocks/checkout.mock.ts` (Playwright route interception) |
| 4 | Documentation | README.md, `docs/ARCHITECTURE.md`, JSDoc trong từng file + `typedoc.json` |
| 5 | Reporting/Logging | `allure-playwright` + `@wdio/allure-reporter`, `src/core/logger/logger.ts`, `src/core/reporting/allure.util.ts` |
| 6 | CI/CD | `.github/workflows/ci.yml` |
| 7 | Retry mechanism | `src/core/retry/retry.util.ts` (action-level) + config-level retries |
| 8 | Reusable Utilities | toàn bộ `src/core/*`, Page Objects, fixtures |
| 9 | Environment Management | `config/environments/*.env` + `config/env.config.ts` |
| 10 | Data parameterizing | `src/core/data/data-loader.ts` + `test-data/*.json` |
| 11 | Credentials encryption | `src/core/security/crypto.util.ts` + `scripts/encrypt-secrets.ts` |
| 12 | Version control | `.gitignore`, `.husky/*`, `commitlint.config.cjs`, `.github/CODEOWNERS` |
| 13 | Self healing | `src/core/self-healing/smart-locator.ts` (web) + `src/mobile/pages/login.page.ts` (mobile) |
| 14 | Cross browser testing | `playwright.config.ts` `projects` (chromium/firefox/webkit/mobile-chrome) |
| 15 | Test data generation | `src/core/data/data-factory.ts` (Faker) |
| 16 | Test evidence | `playwright.config.ts` `use.screenshot/video/trace`, `allure.util.ts`, WDIO `afterStep` screenshot hook |

## Chiến lược nhánh (Version Control)

- **Trunk-based**: `main` luôn deployable; nhánh tính năng ngắn hạn
  `feature/<ticket-id>-mo-ta`, merge qua PR bắt buộc CI xanh + 1 approval
  (CODEOWNERS).
- Conventional Commits (`feat:`, `fix:`, `test:`, `chore:`) — enforce bằng
  commitlint ở `commit-msg` hook và lại ở CI.
- Không commit secrets thật — chỉ `config/credentials.enc.json` (đã mã hoá).
