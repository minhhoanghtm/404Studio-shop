# Phase 4B.2 — Automated Test Pipeline Implementation Report

- **Project:** 404Studio (`atelier-verite-workspace`)
- **Branch:** `qa/automated-test-suite`
- **Baseline Commit:** `07bbc33`
- **Date:** 2026-12-11
- **LIVE Provider Requests Used:** `0` (Cumulative remains `152`)
- **Status:** `PHASE_4B_2_COMPLETE — AWAITING APPROVAL FOR PHASE 4B.3`

---

## 1. Workflow Trước và Sau

### Trước Phase 4B.2
- [`.github/workflows/ci.yml`](../../.github/workflows/ci.yml):
  - Job `backend` chỉ chạy `5` file `*.node.test.mjs` (`designOperations.controller`, `designOperations.security`, `designPayload.validator`, `revenueSummary`, `network.config`), bỏ sót toàn bộ `13` test mới của Phase 3B–4A (Function Calling, Grounding, Output Guard, Intent Routing, Stock Definitions, Model Config, Provider Resilience, QA Suite Guard, Orchestration) và `4` unit test của AI Eval Harness.
  - Chưa có job chạy AI Eval Replay offline hay isolation/injection regression trên QA DB cô lập.
  - Chưa có workflow `main-regression.yml` cho nhánh `main`/nightly.
  - `package.json` tham chiếu `scripts/qa-report.mjs` nhưng file chưa tồn tại.

### Sau Phase 4B.2
- **Pipeline A — Pull Request CI** ([`.github/workflows/ci.yml`](../../.github/workflows/ci.yml)):
  - Tận dụng 8 job hiện có, bổ sung `timeout-minutes` cho các job, giữ `permissions: contents: read`.
  - Job `backend` chạy đủ **19** file `CI_SAFE` `node --test` (DB-free: 13 file trong `backend/src`, 4 AI-eval unit tests trong `backend/tests/ai-eval`, 2 security tests `auth-dev-routes-prod` & `route-auth-allowlist` trong `backend/tests/qa`).
  - Thêm job **`backend-qa-offline`** (dựng ephemeral MongoDB + Redis với DB riêng `atelier_verite_ci_${{ github.run_id }}_qa`, `APP_ENV=qa`, `AI_EVAL_LIVE=false`, `AI_EVAL_BLOCK_PAID_PROVIDERS=true`, `GEMINI_API_KEY=""`) chạy:
    - 5 test AI orchestration & QA guard (`adminOrchestration`, `adminVoucherCampaignTools`, `adminNoToolHonesty`, `qaSuiteGuard`, `stylistOrchestration`),
    - 3 test isolation/search/injection (`customer-order-ownership-ai`, `product-search-cus04-cus05`, `indirectInjectionAndHallucination`),
    - `node backend/tests/ai-eval/run-eval.mjs` (offline replay only),
    - `node scripts/qa-report.mjs` + upload artifact `pr-qa-offline-reports-${{ github.run_id }}`.
- **Pipeline B — Main Branch & Nightly Regression** ([`.github/workflows/main-regression.yml`](../../.github/workflows/main-regression.yml)):
  - Trigger: `push` (`main`, `master`), `schedule` (`0 2 * * *`), `workflow_dispatch`.
  - Dựng ephemeral MongoDB standalone + RS `rs0` + Redis cô lập theo `github.run_id` (`atelier_verite_main_${{ github.run_id }}_qa`, `REDIS_KEY_PREFIX=ci_main_${{ github.run_id }}:`), cleanup ở `if: always()`.
  - Chạy toàn bộ 14 QA DB integration & security tests, `checkoutAtomicity`, `run-eval.mjs` offline replay, Playwright `playwright.ci.config.ts`, `scripts/qa-report.mjs`, và upload artifacts (`retention-days: 14`).

---

## 2. Các File Được Tạo và Sửa

| Hành động | Đường dẫn | Mục đích |
| :--- | :--- | :--- |
| **Sửa** | `.github/workflows/ci.yml` | Mở rộng Pipeline A (`19` `CI_SAFE` node tests + job `backend-qa-offline` + `timeout-minutes` + artifacts) |
| **Tạo** | `.github/workflows/main-regression.yml` | Pipeline B cho `main`/`master` & nightly schedule với MongoDB + RS + Redis cô lập |
| **Tạo** | `docs/qa/test-inventory-manifest.json` | Manifest phân loại toàn bộ suite theo `CI_SAFE`, `QA_DATABASE_REQUIRED`, `REDIS_REQUIRED`, `LIVE_PROVIDER_REQUIRED`, `MANUAL_ONLY` |
| **Tạo** | `scripts/qa-report.mjs` | Minimal handler cho `npm run test:qa:report` (Phase 4B.2 stub; bản đầy đủ thuộc Phase 4B.4), có secret masking và không giả lập PASS |
| **Tạo** | `docs/qa/latest-qa-summary.json` & `.md` | Output sinh ra khi chạy kiểm chứng `node scripts/qa-report.mjs` |

---

## 3. Test Inventory

Chi tiết phân loại nằm tại [`docs/qa/test-inventory-manifest.json`](./test-inventory-manifest.json):
- `CI_SAFE`: Static/Security (`check-hardcoded-ports`, `oxlint`, `eslint`, `auth-dev-routes-prod`, `route-auth-allowlist`), Frontend (`64` Vitest + `vite build`), AI Service (`tsc` + `4` Vitest), Backend Jest (`test:unit` khi có Redis), `13` DB-free `*.node.test.mjs` trong `backend/src`, `4` AI-eval unit tests, `playwright.ci.config.ts` (`privacyCompliance.spec.ts`).
- `QA_DATABASE_REQUIRED`: `15` backend integration / QA / offline AI tests + `run-eval.mjs` (offline replay).
- `REDIS_REQUIRED`: `unit-test-runner.mjs`, `checkoutAtomicity`, `order-user-stats-auth`, `phase2-api-security-consistency`, `smoke-dev-startup`, `44` Playwright E2E specs.
- `LIVE_PROVIDER_REQUIRED` (**cấm trong Pipeline A & B**): `run-eval.mjs` (`AI_EVAL_LIVE=true`), `run-phase4a*`, `test_providers_live.mjs`.
- `MANUAL_ONLY`: k6 scenarios, Lighthouse scripts, `audit-ai-real-staging.mjs`.

---

## 4. Test Thực Tế Đã Chạy (Local CI-Compatible Verification)

| Hạng mục / Lệnh | Kết quả | Trạng thái | Ghi chú thực tế |
| :--- | :--- | :---: | :--- |
| YAML syntax (`ci.yml`, `main-regression.yml`) | 2/2 valid | `PASS` | Parse thành công bằng `js-yaml` |
| `npm --prefix backend run lint` | 0 lỗi | `PASS` | ESLint backend sạch |
| `backend-ci-safe-19` (`19` file `*.node.test.mjs`) | 56/56 tests pass | `PASS` | Chạy DB-free, `fail 0` |
| `npm --prefix frontend run lint` (`oxlint`) | 0 errors (484 warnings) | `PASS` | 456 files |
| `npm --prefix frontend run test` (Vitest) | 64/64 files, 366/366 tests | `PASS` | Độc lập |
| `npm --prefix frontend run build` (`tsc -b && vite build`) | Built in 14.06s | `PASS` | Typecheck + bundle sạch |
| `npm --prefix ai-service run build && test` | 4/4 files, 47/47 tests | `PASS` | Độc lập |
| `npx playwright test --config=playwright.ci.config.ts --project="Desktop Viewport"` | 8/8 tests pass (24.6s) | `PASS` | Chạy từ `frontend/` |
| `node backend/tests/ai-eval/run-eval.mjs` (offline) | Exit 0 (`stale=26`, `provErr=0`) | `PASS` | 0 gọi LIVE API |
| `node scripts/qa-report.mjs` | Tạo `latest-qa-summary.*` | `PASS` | Minimal Phase 4B.2 stub |
| `backend-qa-offline-8` (chạy trên QA Docker local) | 21 pass / 1 fail | `FAIL` | `adminNoToolHonesty.node.test.mjs` fail (test Phase 3E lỗi thời so với Phase 4A Function Calling) |
| `npm --prefix backend run test:unit` (không bật Redis `6379`) | Timeout tại `stockReceipt.test.js:370` | `BLOCKED` | Trong `ci.yml`, Redis `ci_backend_redis` được bật trước khi chạy |
| `node scripts/check-hardcoded-ports.mjs` | Exit 1 | `FAIL` | Phát hiện 4 file test Phase 3B–4A có fallback `127.0.0.1:27018` / `127.0.0.1:5002` |

---

## 5. Pipeline A Results (Pull Request CI)
- Tất cả các thành phần DB-free (`backend-ci-safe-19`, `backend-lint`, `frontend-lint`, `frontend-vitest`, `frontend-build`, `ai-service-build-test`, `playwright-ci-privacy`) đều **PASS** và giữ nguyên exit code chuẩn (không dùng `continue-on-error` hay `|| true`).
- Hai điểm chặn thực tế đã được ghi nhận rõ (không che giấu): `check-hardcoded-ports.mjs` trên 4 file test cũ, và `adminNoToolHonesty.node.test.mjs` trong job `backend-qa-offline`.

## 6. Pipeline B Results (Main Branch Regression)
- Workflow `.github/workflows/main-regression.yml` hợp lệ về cú pháp YAML, tách hoàn toàn DB/Redis bằng container theo `github.run_id`, có `AI_EVAL_LIVE=false` và `AI_EVAL_BLOCK_PAID_PROVIDERS=true`. Chạy thực tế end-to-end trên GitHub runner sẽ diễn ra khi PR được merge vào `main` hoặc kích hoạt `workflow_dispatch`.

## 7. Integration Isolation
- `ci.yml` (`backend-qa-offline` & `backend-atomicity`) và `main-regression.yml` đều dùng container MongoDB/Redis riêng cho từng `run_id`, DB name kết thúc bằng `_qa` theo đúng `qaIsolationGuard` và `qa-seed.js`, cleanup container trong `if: always()`, không đụng QA DB local dùng chung và tuyệt đối không nối Atlas/Production.

## 8. Security Audit
- `permissions: contents: read` (least-privilege) cho cả `ci.yml` và `main-regression.yml`.
- Không có secret thật trong workflow hay bundle; các secret test sinh ephemeral bằng `openssl rand -hex 32`.
- Đã kiểm tra `docs/qa/`, `scripts/qa-report.mjs`, `.github/workflows/`: 0 lộ API key/token.

## 9. Artifact Verification
- `ci.yml` cấu hình upload `pr-qa-offline-reports-${{ github.run_id }}` (`docs/qa/ai-eval-report.*`, `docs/qa/latest-qa-summary.*`) và `playwright-test-results` khi lỗi.
- `main-regression.yml` cấu hình upload `main-regression-reports-${{ github.run_id }}` (retention 14 ngày).

## 10. Các Lỗi Còn Tồn Tại (Cần Xử Lý Ở Phase 4B.3 / Cleanup)
1. **`adminNoToolHonesty.node.test.mjs` (`FAIL`):** Test viết từ Phase 3E (giả định 2 lần gọi `executeChatWithFallback` và chưa có tool `get_active_vouchers`), cần cập nhật khớp kiến trúc Function Calling Phase 4A hoặc thay bằng test honesty cho domain không có tool thật.
2. **`check-hardcoded-ports.mjs` (`FAIL`):** 4 file test (`adminOrchestration.node.test.mjs`, `adminVoucherCampaignTools.node.test.mjs`, `providerResilience.node.test.mjs`, `stylistOrchestration.node.test.mjs`) chứa fallback literal `127.0.0.1:27018` / `127.0.0.1:5002`.
3. **`ai-eval-offline-replay` (`stale=26`):** Bản ghi replay cũ chưa khớp version mới (`v4-function-calling` / `v3-gemini-tools`), cần lưu ý khi thiết kế Gate ở Phase 4B.3.

## 11. Git Commits
- Branch: `qa/automated-test-suite`
- Commit Phase 4B.2 sẽ được tạo ngay sau báo cáo này (chỉ stage các file thuộc Phase 4B.2, bảo toàn toàn bộ WIP chưa commit của người dùng).

## 12. Đề Xuất Pha 4B.3 (Quality Gates)
- Thiết lập Quality Gate cứng trong CI theo 5 trạng thái (`PASS / FAIL / BLOCKED / SKIPPED / NOT_APPLICABLE`), xử lý 2 lỗi tồn đọng (`adminNoToolHonesty.node.test.mjs` và fallback port literal trong 4 file test) nếu được phép sửa trong phạm vi test, và bổ sung bước kiểm tra gate tự động không cho silent skip.

---

**Phase 4B.2 hoàn tất. Dừng và chờ phê duyệt trước khi triển khai Phase 4B.3.**
