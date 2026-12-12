# Phase 4B.1 — Repository & CI/CD Audit Report

- **Project:** 404Studio (`atelier-verite-workspace`)
- **Branch:** `qa/automated-test-suite`
- **Baseline Commit:** `07bbc33` (`test(qa): complete Phase 4A.5B final acceptance & security validation (7/7 reqs, all PASS)`)
- **Audit Date:** 2026-12-11
- **LIVE Provider Requests Used (Cumulative):** `152` (0 new calls in Phase 4B.1)
- **Status:** `AUDIT_COMPLETE — AWAITING APPROVAL FOR PHASE 4B.2`

---

## 1. Repository Architecture

Monorepo gồm 3 workspace ứng dụng chính cùng hạ tầng QA/Performance dùng chung:

| Thành phần | Đường dẫn | Runtime / Stack | Test Framework | Ghi chú |
| :--- | :--- | :--- | :--- | :--- |
| **Root Workspace** | `/` | Node `>=22 <25`, npm workspaces/scripts | Orchestrator scripts | `package.json`, `.env.ci`, `docker-compose.qa.yaml`, `scripts/` |
| **Backend API & Worker** | `/backend` | Express (`src/server.js`), BullMQ (`src/worker.js`), Mongoose, ioredis | Jest (`--experimental-vm-modules`), `node --test` (`*.node.test.mjs`), Supertest | `src/modules/**`, `tests/qa/`, `tests/ai-eval/` |
| **Frontend Storefront & Admin** | `/frontend` | React 19, Vite 8, TypeScript 7, Tailwind, Zustand, Three.js, GSAP | Vitest, Playwright, `@axe-core/playwright`, Lighthouse | `src/test/*.test.*`, `e2e/*.spec.ts` |
| **AI Service** | `/ai-service` | TypeScript Express service | Vitest | `src/test/*.test.ts` |
| **Performance Suite** | `/tests/performance` | Grafana k6 | k6 (`smoke`, `load`, `stress`, `spike`, `soak`) | `scenarios/*.js`, `reports/` |
| **QA Infra** | `/docker-compose.qa.yaml` | MongoDB `27018`, MongoDB RS `27019`, Redis `6381` | Docker Compose (`atelier-qa`) | Includes `compose.qa.yaml` + `compose.qa-rs.yaml` |

---

## 2. GitHub Actions Hiện Tại

Hiện có **3 workflow** trong `.github/workflows/`:

1. [`.github/workflows/ci.yml`](../../.github/workflows/ci.yml) (`CI Quality Gates & Security`) — Trigger: `push` (`main`, `master`, `develop`, `ci/**`), `pull_request` (`main`, `master`, `develop`), `workflow_dispatch`.
   - `security`: Gitleaks secret scan, `node scripts/check-hardcoded-ports.mjs`, `frontend` `npm audit --audit-level=high`.
   - `frontend`: Oxlint (`npm run lint`), `npx tsc -b`, Vitest (`npm run test`), `vite build`, grep secret `sk-or-v1-` trong `dist/`.
   - `backend`: Start isolated Redis 7, `eslint src`, `npm run test:unit` (Jest), chạy **5** file `*.node.test.mjs` (`designOperations.controller`, `designOperations.security`, `designPayload.validator`, `revenueSummary`, `network.config`).
   - `backend-atomicity`: Start MongoDB standalone + MongoDB RS `rs0` + Redis, chạy `checkoutAtomicity.qa.integration.node.test.mjs`.
   - `docker`: Validate compose configs (`compose.yaml`, `compose.dev.yaml`, `compose.prod.yaml`, `compose.qa.yaml`, `compose.qa-rs.yaml`) và build dry-run 4 Docker images.
   - `ai-service`: `npm run build` + `npm run test` (Vitest).
   - `e2e`: Chạy **duy nhất** `privacyCompliance.spec.ts` với `playwright.ci.config.ts`.
   - `dev-startup-smoke`: Start MongoDB + Redis, chạy `npm run test:startup` (`SMOKE_WITH_BACKEND=true`).

2. [`.github/workflows/performance-k6.yml`](../../.github/workflows/performance-k6.yml) (`Performance Testing (Grafana k6)`) — Trigger: `workflow_dispatch` (chọn `smoke`/`load`/`stress`/`spike`/`soak`). Tự dựng Mongo + Redis + backend CI nếu không truyền `api_url`, upload artifact `tests/performance/reports/*`.

3. [`.github/workflows/release.yml`](../../.github/workflows/release.yml) (`Release & Deployment Pipeline`) — Trigger: `workflow_dispatch` (`staging`/`production`) hoặc tag `v*`. Validate `compose.prod.yaml` và build OCI images (`frontend`, `backend`).

### Khoảng trống lớn của CI hiện tại
- **13 file `*.node.test.mjs` mới của Phase 3B–4A** (Function Calling, Orchestration, Grounding, Output Guard, Intent Routing, Stock Definitions, Model Config, Provider Resilience, QA Suite Guard, Auth Dev-Routes Prod, Route Auth Allowlist) **chưa được đưa vào `ci.yml`**.
- **AI Evaluation Harness offline (`backend/tests/ai-eval/`)** chưa có job chạy trong PR CI (cả unit tests của harness lẫn offline replay check).
- **Chưa có bước sinh QA Report tổng hợp** (`scripts/qa-report.mjs` được tham chiếu trong `package.json` `"test:qa:report"` nhưng **chưa tồn tại** trên đĩa) và chưa upload JSON/Markdown QA summary artifact thống nhất cho PR/Main.
- **Chưa có Pipeline C (Manual QA)** chuẩn hóa chế độ `offline` / `qa-db-integration` / `live-ai-eval` với manual approval, persistent request ledger và budget gate.

---

## 3. Test Inventory

Tổng hợp theo từng nhóm tệp kiểm thử thực tế trong repository:

| Nhóm | Vị trí | Số lượng tệp | Lệnh chạy hiện có |
| :--- | :--- | :---: | :--- |
| **Backend Jest Unit/Module** | `backend/src/**/__tests__/*.test.js` | 76 | `npm --prefix backend run test:unit` (bỏ qua 4 suite cũ qua `--testPathIgnorePatterns`) hoặc `npm --prefix backend run test` |
| **Backend Node Tests (`*.node.test.mjs`)** | `backend/src/**/*.node.test.mjs` | 28 | `npm --prefix backend run test:qa:node` (`qa-node-test-runner.mjs` tự bật server QA nếu chưa chạy) |
| **QA Security & Consistency Suite** | `backend/tests/qa/*.node.test.mjs` | 5 (+ `qaAuthHelper.mjs`) | Chạy trực tiếp bằng `node --test` |
| **AI Eval Unit & Offline/Live Suite** | `backend/tests/ai-eval/*.node.test.mjs` & `run-eval.mjs` | 5 test + 6 runner/smoke scripts + 2 YAML | `npm run test:ai-eval` (`node backend/tests/ai-eval/run-eval.mjs`) |
| **Backend Live Provider Script (Manual)** | `backend/src/modules/ai/__tests__/test_providers_live.mjs` | 1 | `node ...` (chạy tay) |
| **Frontend Vitest Unit** | `frontend/src/test/*.test.*` | 64 | `npm --prefix frontend run test` (`vitest run`) |
| **Frontend Playwright E2E** | `frontend/e2e/*.spec.ts` | 45 | `npm --prefix frontend run test:e2e` / `playwright.ci.config.ts` |
| **AI Service Vitest** | `ai-service/src/test/*.test.ts` | 4 | `npm --prefix ai-service run test` |
| **k6 Performance** | `tests/performance/scenarios/*.js` | 5 | `k6 run ...` / `.github/workflows/performance-k6.yml` |

---

## 4. Test Classification

Phân loại toàn bộ test suite theo 5 nhãn chuẩn:

### 4.1 `CI_SAFE` (Độc lập Production & LIVE API, chạy trực tiếp trong PR CI)
- **Static & Security Checks:**
  - `npm run check:ports` (`scripts/check-hardcoded-ports.mjs`)
  - `npm run lint:frontend` (`oxlint src`), `tsc -b`, `vite build` + bundle secret scan
  - `npm run lint:backend` (`eslint src`)
  - `backend/tests/qa/auth-dev-routes-prod.node.test.mjs` (Express + Supertest với `NODE_ENV=production`)
  - `backend/tests/qa/route-auth-allowlist.node.test.mjs` (Static route auth audit vs allowlist)
- **Frontend & AI-Service Unit:**
  - Toàn bộ 64 file `frontend/src/test/*.test.*` (Vitest)
  - Toàn bộ 4 file `ai-service/src/test/*.test.ts` (Vitest + `tsc`)
- **Backend Pure Unit & Phase 4A Deterministic Node Tests (18 files trong `backend/src` + 4 files trong `backend/tests/ai-eval`):**
  - `backend/src/configs/__tests__/network.config.node.test.mjs`
  - `backend/src/modules/ai/__tests__/designOperations.controller.node.test.mjs`
  - `backend/src/modules/ai/__tests__/designOperations.security.node.test.mjs`
  - `backend/src/modules/ai/__tests__/designPayload.validator.node.test.mjs`
  - `backend/src/modules/ai/__tests__/revenueSummary.node.test.mjs`
  - `backend/src/modules/ai/__tests__/geminiFunctionCalling.node.test.mjs` *(Phase 4A.4)*
  - `backend/src/modules/ai/__tests__/geminiModelConfig.node.test.mjs` *(Phase 4A.2)*
  - `backend/src/modules/ai/__tests__/adminOrchestration.node.test.mjs` *(Phase 4A.4)*
  - `backend/src/modules/ai/__tests__/adminVoucherCampaignTools.node.test.mjs` *(Phase 4A)*
  - `backend/src/modules/ai/__tests__/adminNoToolHonesty.node.test.mjs` *(Phase 3E)*
  - `backend/src/modules/ai/__tests__/aiOutputGuard.node.test.mjs` *(Phase 3B/4A)*
  - `backend/src/modules/ai/__tests__/providerResilience.node.test.mjs` *(Phase 3B/3C)*
  - `backend/src/modules/ai/__tests__/qaSuiteGuard.node.test.mjs`
  - `backend/src/modules/communication/aiChat/__tests__/stylistIntentRouting.node.test.mjs` *(Phase 4A)*
  - `backend/src/modules/communication/aiChat/__tests__/stylistOrchestration.node.test.mjs` *(Phase 4A.4)*
  - `backend/src/modules/communication/aiChat/__tests__/toolResultGrounder.node.test.mjs` *(Phase 4A.5A.1)*
  - `backend/src/modules/communication/aiChat/__tests__/orderFormattingNan.node.test.mjs` *(Phase 4A)*
  - `backend/src/modules/inventory/__tests__/stockDefinitions.node.test.mjs` *(Phase 3B/3C)*
  - `backend/tests/ai-eval/deterministicChecks.node.test.mjs`
  - `backend/tests/ai-eval/evalClassifier.node.test.mjs`
  - `backend/tests/ai-eval/providerBudgetHook.node.test.mjs`
  - `backend/tests/ai-eval/responseParser.node.test.mjs`
  - `backend/src/scripts/unit-test-runner.mjs` (Jest unit suite; lưu ý `ci.yml` khởi tạo Redis isolated cho các Jest test có import queue/cache)

### 4.2 `QA_DATABASE_REQUIRED` (Cần MongoDB QA cục bộ / Replica Set + `qa-seed.js`)
- `backend/src/modules/orders/checkoutAtomicity.qa.integration.node.test.mjs` *(cần MongoDB RS `rs0` + Redis)*
- `backend/src/modules/inventory/__tests__/stockReceipt.integration.node.test.mjs`
- `backend/src/modules/ai/__tests__/adminConfirmation.qa.integration.node.test.mjs`
- `backend/src/modules/ai/__tests__/designOperations.qa.integration.node.test.mjs`
- `backend/src/modules/ai/__tests__/posterLayout.qa.integration.node.test.mjs`
- `backend/src/modules/ai/__tests__/revenueSummary.qa.integration.node.test.mjs`
- `backend/src/modules/ai/__tests__/securityExtended.qa.integration.node.test.mjs`
- `backend/src/modules/ai/__tests__/uploadSecurity.qa.integration.node.test.mjs`
- `backend/src/modules/carts/cartOwnership.qa.integration.node.test.mjs`
- `backend/src/modules/orders/orderOwnership.qa.integration.node.test.mjs`
- `backend/tests/qa/customer-order-ownership-ai.node.test.mjs`
- `backend/tests/qa/product-search-cus04-cus05.node.test.mjs`
- `backend/tests/qa/order-user-stats-auth.regression.node.test.mjs`
- `backend/tests/qa/phase2-api-security-consistency.node.test.mjs`
- `backend/tests/ai-eval/indirectInjectionAndHallucination.node.test.mjs`
- `backend/tests/ai-eval/run-eval.mjs` (chế độ **REPLAY offline**: cần QA MongoDB để `computeGroundTruth()` truy vấn đáp án chuẩn từ DB QA và kiểm tra recordings, **0 gọi LIVE API**)

### 4.3 `REDIS_REQUIRED` (Cần Redis cục bộ)
- Các test sử dụng server QA đầy đủ / rate limiter / token budget / socket / BullMQ:
  - `backend/src/scripts/unit-test-runner.mjs` (khi chạy trong CI dùng `ci_backend_redis`)
  - `backend/src/modules/orders/checkoutAtomicity.qa.integration.node.test.mjs`
  - `backend/tests/qa/order-user-stats-auth.regression.node.test.mjs` & `phase2-api-security-consistency.node.test.mjs`
  - `scripts/smoke-dev-startup.mjs` (`SMOKE_WITH_BACKEND=true`, cần Mongo + Redis)
  - 44/45 Playwright E2E specs trong `frontend/e2e/*.spec.ts` (trừ `privacyCompliance.spec.ts` chạy standalone trên mock/static dev server)

### 4.4 `LIVE_PROVIDER_REQUIRED` (Cần `AI_EVAL_GEMINI_API_KEY` + phê duyệt ngân sách, **CẤM trong PR CI**)
- `backend/tests/ai-eval/run-eval.mjs` khi `AI_EVAL_LIVE=true`
- `backend/tests/ai-eval/run-phase4a1-acceptance.mjs`
- `backend/tests/ai-eval/run-phase4a3-smoke.mjs`
- `backend/tests/ai-eval/run-phase4a3b-acceptance.mjs`
- `backend/tests/ai-eval/run-phase4a5a-smoke.mjs`
- `backend/tests/ai-eval/run-phase4a5b-acceptance.mjs`
- `backend/src/modules/ai/__tests__/test_providers_live.mjs`

### 4.5 `MANUAL_ONLY` (Chỉ chạy thủ công / theo lịch riêng, không chạy tự động trong PR)
- `tests/performance/scenarios/*.js` (k6 smoke/load/stress/spike/soak)
- `scripts/run-lighthouse-preview.mjs` & `scripts/run-phase2-e2e-and-lighthouse.mjs` (phụ thuộc Chrome/Lighthouse trên môi trường dev)
- `backend/src/scripts/audit-ai-real-staging.mjs`

---

## 5. CI Architecture Proposal

Thiết kế 3 pipeline tách bạch rõ ràng trên GitHub Actions:

### Pipeline A: Pull Request CI (Cập nhật `.github/workflows/ci.yml` — Trigger: `pull_request` / `push` nhánh `ci/**`, `develop`, `main`)
Mục tiêu: nhanh, hoàn toàn tất định, **0 kết nối Production/Atlas, 0 LIVE Gemini API**.
1. **Security & Secret Scan:** Checkout (`fetch-depth: 0`), Gitleaks, `check-hardcoded-ports.mjs`, `route-auth-allowlist.node.test.mjs`, `auth-dev-routes-prod.node.test.mjs`, `npm audit`.
2. **Frontend Quality Gates:** Oxlint, `tsc -b`, Vitest (`64` suites), `vite build`, kiểm tra bundle không chứa secret.
3. **Backend Lint, Unit & AI Function Calling Gates:**
   - Start isolated Redis 7.
   - `eslint src` (`0` lỗi).
   - `npm run test:unit` (Jest).
   - Chạy **toàn bộ 18 file `CI_SAFE` `*.node.test.mjs`** (bao gồm Function Calling, Customer Stylist orchestration, Admin Copilot orchestration, Tool Result Grounder, Output Guard, Stock Definitions, Model Config, Provider Resilience, Security).
   - Chạy **4 file AI Eval Harness unit tests** (`deterministicChecks`, `evalClassifier`, `providerBudgetHook`, `responseParser`).
4. **AI Service Gates:** `npm run build` + Vitest (`4` suites).
5. **Isolated QA DB Offline Regression (PR-safe, no LIVE API):**
   - Dùng container MongoDB standalone + RS `rs0` + Redis dựng mới trong CI, seed bằng `scripts/qa-seed.js` (`APP_ENV=qa`, ephemeral secrets).
   - Chạy `checkoutAtomicity`, `customer-order-ownership-ai`, `product-search-cus04-cus05`, `indirectInjectionAndHallucination`, và `run-eval.mjs` ở chế độ **REPLAY bắt buộc** (`AI_EVAL_LIVE=false`).
6. **Playwright Privacy Gate (`privacyCompliance.spec.ts`) & QA Summary Artifact:**
   - Sinh báo cáo JSON + Markdown qua `scripts/qa-report.mjs` và upload GitHub Actions Artifact.

### Pipeline B: Main Branch Regression (`.github/workflows/main-regression.yml` — Trigger: `push` vào `main`/`master` + `schedule` hàng đêm)
- Chạy toàn bộ **Pipeline A** + full **QA DB Integration Suite** (`backend/src/**/*.qa.integration.node.test.mjs`, `backend/tests/qa/*.node.test.mjs`, `stockReceipt.integration.node.test.mjs`), `dev-startup-smoke`, Docker build verification, và các Playwright E2E spec cốt lõi chạy được trên QA Docker (`phase2-storefront-admin.spec.ts`, `aiSensitiveAccountSecurity.spec.ts`, `adminAi.accessControl.acceptance.real.spec.ts`, `adminAi.confirmation.acceptance.real.spec.ts`).
- **Tuyệt đối không chạy LIVE Gemini** (`AI_EVAL_LIVE=false`, `AI_EVAL_BLOCK_PAID_PROVIDERS=true`).
- Lưu full regression report + Playwright trace khi lỗi vào GitHub Actions Artifacts (retention 14–30 ngày).

### Pipeline C: Manual QA (`.github/workflows/manual-qa.yml` — Trigger: `workflow_dispatch`)
Input `mode`:
- `offline`: Chạy full `CI_SAFE` + `run-eval.mjs` replay offline + sinh báo cáo.
- `qa-db-integration`: Dựng MongoDB + RS + Redis QA, chạy `qa-seed.js`, chạy toàn bộ integration + API consistency + E2E QA.
- `live-ai-eval`: Chỉ chạy khi kích hoạt thủ công trên GitHub Environment **`qa-live-approval`** (cấu hình **Required Reviewers** trên GitHub để bắt buộc phê duyệt trước khi job chạy):
  - Đọc `AI_EVAL_GEMINI_API_KEY` từ Environment Secret (tách biệt hoàn toàn khỏi production).
  - Truyền `max_calls` (mặc định tối đa `15`), `model_allowlist`, `AI_EVAL_MIN_INTERVAL_MS=6000`, bật **Persistent Request Ledger** và `providerBudgetHook.mjs`.
  - Xuất báo cáo + ledger artifact đã che secret (`***REDACTED***`).

---

## 6. Quality Gate Proposal

Mỗi lần chạy CI xuất kết quả theo 5 trạng thái chuẩn: `PASS`, `FAIL`, `BLOCKED`, `SKIPPED`, `NOT_APPLICABLE`. Không dùng tỷ lệ `% PASS` chung để che giấu lỗi nghiêm trọng.

| Gate | Tiêu chí chặn merge (Hard Gate) | Trạng thái khi vi phạm |
| :--- | :--- | :--- |
| **Lint & Typecheck** | Backend ESLint = `0` lỗi; Frontend Oxlint = `0` lỗi; `tsc -b` = `0` lỗi | `FAIL` |
| **Unit Tests** | Backend Jest unit + Frontend Vitest + AI Service Vitest = `100% PASS` | `FAIL` |
| **Critical Security & Isolation** | `route-auth-allowlist`, `auth-dev-routes-prod`, `customer-order-ownership-ai`, `orderOwnership`, `cartOwnership`, `uploadSecurity`, `designOperations.security` = `100% PASS` | `FAIL` |
| **Function Calling & Grounding** | `geminiFunctionCalling`, `adminOrchestration`, `stylistOrchestration`, `stylistIntentRouting`, `toolResultGrounder`, `aiOutputGuard`, `orderFormattingNan` = `100% PASS` | `FAIL` |
| **Prompt Injection Regression** | `indirectInjectionAndHallucination` + offline replay các ca safety/injection = `0` vi phạm | `FAIL` |
| **Secret Scanning** | Gitleaks + dist bundle scan + QA report secret scan = `0` phát hiện | `FAIL` |
| **Silent Skip Guard** | Không có test thất bại bị `|| true`, `continue-on-error`, hoặc bỏ qua âm thầm; nếu thiếu DB/service thì phải đánh dấu rõ `BLOCKED` | `FAIL` / `BLOCKED` |

---

## 7. Security Considerations & LIVE Governance Design (4B.5)

1. **Cách ly DB & Keys:**
   - Giữ `qaIsolationGuard.js` + check `mongodb.net` / `mongodb+srv` fail-fast trong mọi runner.
   - Không bao giờ dùng `backend/.env` hoặc Atlas URI trong CI/QA. Secrets trong CI sinh ephemeral bằng `openssl rand -hex 32`.
   - `backend/.env.qa.local` đã nằm trong `.gitignore` (dòng `.env.*`).
2. **LIVE Evaluation Governance (cho Phase 4B.5):**
   - **Manual Approval:** GitHub Environment `qa-live-approval` yêu cầu reviewer duyệt trước khi job chạy.
   - **Persistent Request Ledger:** Chuẩn hóa file ledger dùng chung (`backend/tests/ai-eval/budget-ledger.json` hoặc state gắn workflow artifact/cache), không reset bộ đếm giữa các lần chạy; hiện tại lịch sử đã ghi nhận `152` requests.
   - **Hard HTTP Cap & Allowlist:** `providerBudgetHook.mjs` chặn ở tầng `globalThis.fetch` khi vượt `AI_EVAL_MAX_CALLS`, chỉ cho phép `generativelanguage.googleapis.com` với model nằm trong `ALLOWED_GEMINI_MODELS` (chặn `openrouter.ai`, `openai`, `anthropic`, `groq` khi `AI_EVAL_BLOCK_PAID_PROVIDERS=true`).
   - **Rate & Stop Policy:** `AI_EVAL_MIN_INTERVAL_MS >= 6000`, `maxRetries = 0` trong LIVE QA smoke/acceptance (hoặc backoff có trần với 429), dừng ngay khi lỗi billing/quota ngày hoặc 3 lỗi provider liên tiếp.
   - **Secret Masking & Audit Log:** Mask query `?key=`, header `x-goog-api-key`, bearer token trước khi ghi log/artifact.

---

## 8. Những Rủi Ro Còn Tồn Tại

1. **`scripts/qa-report.mjs` chưa tồn tại:** Root `package.json` đã khai báo `"test:qa:report": "node scripts/qa-report.mjs"`, cần hiện thực ở Phase 4B.4 để tạo báo cáo thống nhất ở `docs/qa/`.
2. **`backend/src/scripts/qa-node-test-runner.mjs` dùng `--test-force-exit`:** Che giấu handle Mongo/Redis/timer chưa đóng trong một số test tích hợp; cần ghi nhận rõ trong báo cáo CI và tách dần `CI_SAFE` khỏi `QA_DATABASE_REQUIRED`.
3. **4 file Jest bị ignore trong `unit-test-runner.mjs`:** `(adminAi|multiProviderAi|productExcel|productAdminForm.service).test.js` vẫn đang bị loại trừ khỏi `test:unit`; cần giữ theo dõi hoặc xử lý mock ở phase riêng nếu muốn mở lại.
4. **Độ phủ Playwright trong CI còn hẹp:** Hiện `ci.yml` chỉ chạy 1/45 spec (`privacyCompliance.spec.ts`); các spec QA thật cần QA DB + backend server + Redis được đề xuất đưa vào Pipeline B (`main-regression.yml`) và Pipeline C (`manual-qa.yml`).
5. **Working tree hiện có nhiều thay đổi chưa commit:** Gồm cả file người dùng đang làm dở (`frontend/src/pages/Home/components/ProductCarouselSection.tsx`, `ai-planning/*`, `frontend/package*.json`) và recordings/artifacts Phase 3–4A. Khi triển khai 4B.2–4B.5 chỉ stage đúng file thuộc Phase 4B.

---

## 9. Danh Sách File Dự Kiến Tạo / Sửa (Phase 4B.2–4B.5)

| Hành động | File | Mục đích |
| :--- | :--- | :--- |
| **Sửa** | `.github/workflows/ci.yml` | Bổ sung đủ 18 `CI_SAFE` `*.node.test.mjs`, 4 AI-eval unit tests, route-auth/dev-route security tests, offline AI replay gate, và upload QA report artifact |
| **Tạo** | `.github/workflows/main-regression.yml` | Pipeline B cho `main`/`master` & nightly schedule (full QA DB integration + security + AI regression, không LIVE) |
| **Tạo** | `.github/workflows/manual-qa.yml` | Pipeline C (`workflow_dispatch`) tách 3 mode `offline`, `qa-db-integration`, `live-ai-eval` (kèm environment approval) |
| **Tạo** | `scripts/qa-report.mjs` | Tổng hợp kết quả các suite thành JSON + Markdown (`docs/qa/latest-qa-summary.md` & `.json`) với 5 trạng thái chuẩn, quét secret trước khi xuất |
| **Tạo** | `backend/tests/ai-eval/lib/liveGovernance.mjs` (+ test `.node.test.mjs`) | Persistent request ledger, model/provider allowlist, interval guard, daily quota & consecutive-error circuit stop, secret masking |
| **Sửa** | `package.json` (root) | Bổ sung script `test:ci:safe` (chạy toàn bộ test `CI_SAFE` cục bộ giống Pipeline A) nếu cần |
| **Tạo** | `docs/qa/ci-quality-gates.md` | Tài liệu vận hành Pipeline A/B/C, Quality Gates và quy trình phê duyệt LIVE |

---

## 10. Kế Hoạch Thực Hiện Từng Phần

1. **Phase 4B.2 — Automated Test Pipeline:** Tạo script `test:ci:safe`, cập nhật `.github/workflows/ci.yml` (Pipeline A), tạo `.github/workflows/main-regression.yml` (Pipeline B) và `.github/workflows/manual-qa.yml` (Pipeline C).
2. **Phase 4B.3 — Quality Gates:** Áp dụng cơ chế fail-fast và phân loại `PASS / FAIL / BLOCKED / SKIPPED / NOT_APPLICABLE`, cấm silent skip (`|| true` trên test step), kiểm thử cục bộ toàn bộ nhóm `CI_SAFE`.
3. **Phase 4B.4 — QA Reporting:** Hiện thực `scripts/qa-report.mjs` xuất báo cáo chuẩn (SHA, branch, timestamp, suite counts, duration, regression failures, security findings, artifact paths, secret mask) và gắn vào workflow artifacts.
4. **Phase 4B.5 — LIVE Evaluation Governance:** Hiện thực `liveGovernance.mjs` + unit test (persistent ledger giữ mốc `152`, allowlist model/provider, hard cap, 6s interval, daily quota check, secret masking) và cấu hình gate cho Pipeline C.

---

## 11. Git Status & Baseline SHA

- **Branch hiện tại:** `qa/automated-test-suite`
- **Baseline commit SHA:** `07bbc33`
- **Ghi chú working tree:** Hiện có các thay đổi chưa commit thuộc WIP của người dùng (`frontend/src/pages/Home/components/ProductCarouselSection.tsx`, `ai-planning/*`, `frontend/package.json`, `frontend/package-lock.json`, `.impeccable/config.json`) và các artifacts/recordings của các pha QA trước (`backend/tests/ai-eval/recordings/*`, `phase4a*.json`, `docs/qa/*`). Tất cả đều được **bảo toàn nguyên vẹn** trong Phase 4B.1.

---

**Phase 4B.1 hoàn tất (0 sửa code nghiệp vụ, 0 gọi LIVE API, 0 push/merge). Dừng chờ phê duyệt để triển khai Phase 4B.2.**
