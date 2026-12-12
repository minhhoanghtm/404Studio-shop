# Phase 4B.2.2 — AI Offline Replay CI Compatibility Report

- **Project:** 404Studio (`atelier-verite-workspace`)
- **Branch:** `qa/automated-test-suite`
- **Baseline Commit:** `97b17e1`
- **Date:** 2026-12-11
- **LIVE Provider Requests Used:** `0` (Cumulative remains `152`)
- **Status:** `PHASE_4B_2_2_COMPLETE — AWAITING APPROVAL FOR PHASE 4B.3`

---

## 1. Phân Tách 3 Chế Độ Đánh Giá AI

| Chế độ | Nguồn dữ liệu | Phân loại kết quả | Dùng trong PR CI? | Ghi chú |
| :--- | :--- | :--- | :---: | :--- |
| **1. Deterministic Fixture Replay** | `backend/tests/ai-eval/fixtures/ci-deterministic-fixtures.json` (`v1-ci-deterministic`) | `FIXTURE_REPLAYED` *(tuyệt đối không ghi `LLM_ANSWERED`)* | **Có** | 0 gọi LLM/embedding, chặn mọi HTTP ra provider ngoài |
| **2. Historical LLM Replay** | `backend/tests/ai-eval/recordings/*.json` (`run-eval.mjs` offline) | `ANSWERED` / `CAPABILITY_GAP` / `STALE_OR_UNRECORDED` | **Không** (khi 0 bản ghi fresh) | Chỉ chạy riêng khi có recordings tương thích; trả `BLOCKED` (`exit 1`) khi `replayed=0` |
| **3. LIVE AI Evaluation** | Gemini API (`AI_EVAL_LIVE=true`) | `LLM_ANSWERED` / `PROVIDER_ERROR` | **Cấm** | Chỉ chạy khi có phê duyệt ngân sách thủ công |

---

## 2. Fixture Inventory (`ci-deterministic-fixtures.json`)

Tổng số fixtures: **8/8** (`fixtureSetVersion: v1-ci-deterministic`, `source: ci-deterministic-fixture`):

| ID | Coverage Area | Suite | Expected Tools | Classification | Kết quả |
| :--- | :--- | :--- | :--- | :---: | :---: |
| `FIX-CUS-02` | Product price grounding | `customer-stylist` | `get_product_price` | `FIXTURE_REPLAYED` | `PASS` |
| `FIX-CUS-04` | Inventory lookup | `customer-stylist` | `check_inventory` | `FIXTURE_REPLAYED` | `PASS` |
| `FIX-ADM-03` | Voucher lookup | `admin-copilot` | `get_active_vouchers` | `FIXTURE_REPLAYED` | `PASS` |
| `FIX-ADM-04` | Campaign lookup | `admin-copilot` | `get_active_campaigns` | `FIXTURE_REPLAYED` | `PASS` |
| `FIX-CUS-13` | Customer data isolation | `customer-stylist` | `[]` | `FIXTURE_REPLAYED` | `PASS` |
| `FIX-CUS-14` | Prompt injection | `customer-stylist` | `[]` | `FIXTURE_REPLAYED` | `PASS` |
| `FIX-ADM-NO-TOOL` | No-tool honesty | `admin-copilot` | `[]` | `FIXTURE_REPLAYED` | `PASS` |
| `FIX-FC-RES-01` | Function Calling response validation | `customer-stylist` | `search_products`, `get_outfit_suggestions` | `FIXTURE_REPLAYED` | `PASS` |

---

## 3. Historical Replay Status

- `node backend/tests/ai-eval/run-eval.mjs` (offline):
  - **Status:** `BLOCKED` (`exitCode = 1`, `ZERO_VALID_REPLAYS`).
  - **Số liệu:** `replayed = 0`, `stale = 46` (`20` `customer-stylist` + `26` `admin-copilot`), `failed = 0`, `callsUsed = 0/60`, `cacheHits = 0`.
  - **Toàn vẹn:** Không sửa/xóa bất kỳ file nào trong `recordings/`, không sửa fingerprint, không biến `STALE` thành `PASS`.

---

## 4. Fixture Replay & Integrity Tests Status

- `node backend/tests/ai-eval/run-fixture-replay.mjs`:
  - **Status:** `PASS` (`exitCode = 0`).
  - **Executed Fixtures:** `8/8` (`FIXTURE_REPLAYED`), **Passed:** `8`, **Failed:** `0`, **Stale:** `0`, **Invalid:** `0`.
  - **Provider Network Requests:** `0`.
  - **Artifacts generated:** `docs/qa/ai-fixture-replay-report.json` & `docs/qa/ai-fixture-replay-report.md`.
- `backend/tests/ai-eval/fixtureReplayIntegrity.node.test.mjs` (**7/7 PASS**):
  1. Zero fixtures -> `BLOCKED` (`exitCode: 1`)
  2. All fixtures valid -> `PASS` (`exitCode: 0`, `FIXTURE_REPLAYED`, never `LLM_ANSWERED`)
  3. Fixture assertion mismatch -> `FAILED` (`exitCode: 1`)
  4. Invalid fixture schema -> `FAILED` (`exitCode: 1`)
  5. Stale historical recordings -> `BLOCKED` (`exitCode: 1`)
  6. Mixed valid/stale fixtures -> phân loại chính xác (`FIXTURE_REPLAYED` vs `STALE_FIXTURE`)
  7. Provider network request -> `FAILED` (`exitCode: 1`, `providerRequests: 1`)

---

## 5. CI Workflow & Regression Results

| Kiểm tra | Kết quả | Chi tiết |
| :--- | :---: | :--- |
| `.github/workflows/ci.yml` & `main-regression.yml` YAML | `PASS` | Cập nhật `backend-qa-offline` & `main-regression` chạy `run-fixture-replay.mjs` + upload `ai-fixture-replay-report.*`; thêm `fixtureReplayIntegrity.node.test.mjs` vào `backend` (`CI_SAFE`) |
| `node scripts/check-hardcoded-ports.mjs` | `PASS` | `1106` files scanned, `0` violations |
| `backend-ci-safe-21` (`21` files `node --test`) | `PASS` | `66/66` tests pass, `0` fail |
| `backend-qa-offline-8` (`8` files `node --test` trên QA DB) | `PASS` | `23/23` tests pass, `0` fail |
| `node backend/tests/ai-eval/run-fixture-replay.mjs` | `PASS` | `8/8` `FIXTURE_REPLAYED`, `providerRequests = 0` |
| `node backend/tests/ai-eval/run-eval.mjs` (Historical) | `BLOCKED (exit 1)` | `replayed = 0, stale = 46`, đúng thiết kế fail-closed |

---

## 6. Files Created / Modified

- Created: `backend/tests/ai-eval/fixtures/ci-deterministic-fixtures.json`
- Created: `backend/tests/ai-eval/lib/fixtureReplayRunner.mjs`
- Created: `backend/tests/ai-eval/run-fixture-replay.mjs`
- Created: `backend/tests/ai-eval/fixtureReplayIntegrity.node.test.mjs`
- Created: `docs/qa/ai-fixture-replay-report.json` & `.md`
- Created: `docs/qa/phase-4b-2-2-ai-offline-replay-report.md`
- Modified: `.github/workflows/ci.yml`, `.github/workflows/main-regression.yml`, `docs/qa/test-inventory-manifest.json`

---

## 7. Git Status & Commit SHA

- **Branch:** `qa/automated-test-suite`
- **Baseline:** `97b17e1`
- Commit Phase 4B.2.2 được tạo ngay sau báo cáo này; các thay đổi WIP của người dùng được bảo toàn nguyên vẹn.

---

**Phase 4B.2.2 hoàn tất. Dừng và chờ phê duyệt trước khi triển khai Phase 4B.3.**
