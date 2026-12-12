# Phase 4B.2.1 — CI Stabilization & Test Integrity Report

- **Project:** 404Studio (`atelier-verite-workspace`)
- **Branch:** `qa/automated-test-suite`
- **Baseline Commit:** `58b08b5`
- **Date:** 2026-12-11
- **LIVE Provider Requests Used:** `0` (Cumulative remains `152`)
- **Status:** `PHASE_4B_2_1_COMPLETE — AWAITING ACCEPTANCE`

---

## 1. Root Cause Analysis

1. **FIX 1 — `adminNoToolHonesty.node.test.mjs`:**
   - Test cũ từ Phase 3E kiểm tra câu hỏi `"Hiện tại có những mã voucher nào đang hoạt động?"` và chuỗi `"Tôi chưa có công cụ tra cứu trực tiếp dữ liệu này"`. Sau Phase 4A, `get_active_vouchers` đã tồn tại và `adminAiAgent.service.js` chuyển prompt grounding sang `"do not have a direct lookup tool for that domain"` + `STRICT GROUNDING RULE` + `allowedTools` allowlist lọc bỏ tool không tồn tại trước khi thực thi.
   - Đã cập nhật test để kiểm chứng đúng: (a) `toolCalls: []` cho domain không có tool -> `TOOL_RESULTS: []` và prompt bắt buộc không bịa số liệu; (b) planner yêu cầu `non_existent_lookup_tool` -> bị `allowedTools` chặn (`res.toolCalls.length === 0`) và `executeTool` ném lỗi `Công cụ chưa được hỗ trợ`.
2. **FIX 2 — `check-hardcoded-ports.mjs` (4 file test):**
   - `adminOrchestration.node.test.mjs:12`, `adminVoucherCampaignTools.node.test.mjs:16`, `stylistOrchestration.node.test.mjs:12` chứa fallback literal `mongodb://127.0.0.1:27018/atelier_verite_qa`; `providerResilience.node.test.mjs:22` chứa literal `127.0.0.1:5002`.
   - Đã thay bằng `process.env.MONGO_CONNECTIONSTRING` (fail-fast nếu thiếu) và `process.env.QA_API_HOST || "127.0.0.1"`.
3. **FIX 3 — `stockReceipt.test.js:370` & Redis:**
   - `invalidateStockCaches` gọi Redis thật qua cấu hình `REDIS_PORT`. Khi chạy cục bộ không trỏ tới Redis đang chạy (`6381` của QA Docker), test timeout ở 5000ms. Trong `ci.yml`, container `ci_backend_redis` được khởi chạy sẵn trên `6379` trước khi chạy `npm run test:unit`.
   - Khi chạy với QA Redis (`127.0.0.1:6381`), toàn bộ 71/71 Jest suites (498/498 tests) PASS.
4. **FIX 4 — AI Offline Replay Integrity:**
   - `run-eval.mjs` trước đây không xử lý trường hợp `replayedCount === 0` khi tất cả bản ghi đều `STALE` (`stale=26..46`), nên vẫn trả `exit 0`.
   - Đã thêm `backend/tests/ai-eval/lib/replayIntegrity.mjs` (`classifyReplayExecution`) để tách riêng `REPLAYED`, `STALE`, `SKIPPED`, `FAILED`, không bao giờ tính `STALE` là `PASS`, và trả `overallStatus: "BLOCKED"` + `exitCode: 1` khi `replayedCount === 0` ở chế độ offline.

---

## 2. Các File Đã Tạo / Sửa

| Hành động | Đường dẫn | Mục đích |
| :--- | :--- | :--- |
| **Sửa** | `backend/src/modules/ai/__tests__/adminNoToolHonesty.node.test.mjs` | Cập nhật kiểm thử tính trung thực khi thiếu tool / tool không tồn tại khớp Phase 4A |
| **Sửa** | `backend/src/modules/ai/__tests__/adminOrchestration.node.test.mjs` | Bỏ fallback literal `:27018`, đọc `MONGO_CONNECTIONSTRING` fail-fast |
| **Sửa** | `backend/src/modules/ai/__tests__/adminVoucherCampaignTools.node.test.mjs` | Bỏ fallback literal `:27018`, đọc `MONGO_CONNECTIONSTRING` fail-fast |
| **Sửa** | `backend/src/modules/communication/aiChat/__tests__/stylistOrchestration.node.test.mjs` | Bỏ fallback literal `:27018`, đọc `MONGO_CONNECTIONSTRING` fail-fast |
| **Sửa** | `backend/src/modules/ai/__tests__/providerResilience.node.test.mjs` | Thay `127.0.0.1:5002` bằng `process.env.QA_API_HOST \|\| "127.0.0.1"` |
| **Tạo** | `backend/tests/ai-eval/lib/replayIntegrity.mjs` | Phân loại `PASS / FAILED / BLOCKED`, chặn silent PASS khi 0 valid replays |
| **Tạo** | `backend/tests/ai-eval/replayIntegrity.node.test.mjs` | Unit test kiểm chứng `ZERO_VALID_REPLAYS` (`BLOCKED`, `exitCode: 1`), `FAILED`, `PASS` |
| **Sửa** | `backend/tests/ai-eval/run-eval.mjs` | Tích hợp `classifyReplayExecution` và đặt `process.exitCode = integrity.exitCode` |
| **Sửa** | `.github/workflows/ci.yml` & `docs/qa/test-inventory-manifest.json` | Bổ sung `replayIntegrity.node.test.mjs` vào `CI_SAFE` |

---

## 3. Test Trước và Sau

| Hạng mục | Trước (4B.2) | Sau (4B.2.1) |
| :--- | :--- | :--- |
| `node scripts/check-hardcoded-ports.mjs` | **FAIL** (7 violations trên 4 file test) | **PASS** (1106 files scanned, 0 violations) |
| `backend-qa-offline-8` | **FAIL** (21 pass / 1 fail tại `adminNoToolHonesty`) | **PASS** (23/23 pass, 0 fail) |
| `npm --prefix backend run test:unit` | **TIMEOUT** (chạy không có Redis) | **PASS** với QA Redis `6381` (71/71 suites, 498/498 tests) |
| `node backend/tests/ai-eval/run-eval.mjs` (offline) | **EXIT 0** dù `stale=26, replayed=0` | **EXIT 1 (`BLOCKED`)** `replayed=0, stale=46` + unit test 3/3 PASS |

---

## 4. Kết Quả Backend

- `npm --prefix backend run lint` (ESLint): **PASS** (`0` lỗi).
- `backend-ci-safe-20` (`20` file `CI_SAFE` `*.node.test.mjs`, gồm Function Calling, Model Config, Grounding, Output Guard, Intent Routing, Stock Definitions, Provider Resilience, AI Eval unit tests + `replayIntegrity`, `auth-dev-routes-prod`, `route-auth-allowlist`): **PASS** (`59/59` tests, `0` fail).
- `backend-qa-offline-8` (`8` file orchestration, QA guard, customer order ownership, product search CUS-04/05, indirect injection/hallucination, `adminNoToolHonesty` chạy với `--env-file=.env.qa`): **PASS** (`23/23` tests, `0` fail).
- `npm --prefix backend run test:unit` (với `REDIS_PORT=6381`): **PASS** (`71/71` suites, `498/498` tests, `158.36s`).

---

## 5. Kết Quả Frontend & AI Service

- `npm --prefix frontend run lint` (`oxlint`): **PASS** (`0` errors, 456 files).
- `npm --prefix frontend run test` (Vitest): **PASS** (`64/64` files, `366/366` tests).
- `npm --prefix frontend run build` (`tsc -b && vite build`): **PASS** (`14.06s`).
- `npm --prefix ai-service run build && test`: **PASS** (`4/4` files, `47/47` tests).
- `npx playwright test --config=playwright.ci.config.ts --project="Desktop Viewport"`: **PASS** (`8/8` tests, `24.6s`).

---

## 6. Kết Quả Redis

- Đã xác minh `stockReceipt.test.js:370` (`invalidateStockCaches`) cần Redis thực (không mock), PASS hoàn toàn (`18.062s`) khi `REDIS_HOST=127.0.0.1`, `REDIS_PORT=6381`.
- Trong `.github/workflows/ci.yml`, `ci_backend_redis` được khởi chạy và health-check bằng `redis-cli ping` trước `npm run test:unit`; `backend-qa-offline`, `backend-atomicity`, và `main-regression.yml` đều khởi chạy container Redis cô lập theo `run_id` và dọn dẹp ở `if: always()`.

---

## 7. Kết Quả AI Replay

- `node backend/tests/ai-eval/run-eval.mjs` (offline, `0` LIVE calls):
  - `Status = BLOCKED`, `replayed = 0`, `stale = 46` (`20` `customer-stylist` + `26` `admin-copilot`), `failed = 0`, `callsUsed = 0/60`, `cacheHits = 0`, `exitCode = 1` (`ZERO_VALID_REPLAYS`).
  - Không sửa/xóa recordings cũ; không biến `STALE` thành `PASS`.
- `backend/tests/ai-eval/replayIntegrity.node.test.mjs`: **PASS** (`3/3` tests).

---

## 8. Workflow Verification

- YAML syntax (`ci.yml`, `main-regression.yml`): **PASS** (`js-yaml`).
- Kiểm tra toàn bộ `.github/workflows/`: `0` lần xuất hiện `continue-on-error`; `|| true` chỉ nằm ở lệnh dọn container `docker rm -f ...` trong `if: always()`, không nằm ở bất kỳ test step nào -> test `FAIL` chắc chắn làm workflow `FAIL`.
- `node scripts/check-hardcoded-ports.mjs`: **PASS** (`1106` files, `0` violations).

---

## 9. Các GAP Còn Tồn Tại

1. **`run-eval.mjs` offline replay trả `BLOCKED` (`exitCode=1`) trong `ci.yml` `backend-qa-offline`:** Vì toàn bộ 46 recordings cũ đang ở trạng thái `STALE` so với `SYSTEM_PROMPT_VERSION=v4-function-calling` và `TOOL_SCHEMA_VERSION=v3-gemini-tools`. Đây là hành vi fail-closed đúng thiết kế (không giả lập `PASS`); job `backend-qa-offline` sẽ chỉ chuyển xanh phần `run-eval.mjs` sau khi có đợt record LIVE được duyệt để tạo bộ recordings `v4` hợp lệ.
2. **4 file Jest bị ignore trong `unit-test-runner.mjs`:** `(adminAi|multiProviderAi|productExcel|productAdminForm.service).test.js` vẫn giữ nguyên danh sách ignore của Phase 1–2.

---

## 10. Git Commits

- Branch: `qa/automated-test-suite`
- Baseline trước Phase 4B.2.1: `58b08b5`
- Commit Phase 4B.2.1 được tạo ngay sau báo cáo này (bảo toàn nguyên vẹn WIP chưa commit của người dùng).

---

**Phase 4B.2.1 hoàn tất. Dừng và chờ nghiệm thu trước khi triển khai Phase 4B.3.**
