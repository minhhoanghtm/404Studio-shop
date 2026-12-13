# Phase 4B.4 — QA Reporting & Quality Monitoring Report

- **Project:** 404Studio (`atelier-verite-workspace`)
- **Branch:** `qa/automated-test-suite`
- **Baseline Commit:** `714d989`
- **Date:** 2026-12-11
- **LIVE Provider Requests Used:** `0` (Cumulative remains `152`)
- **Status:** `PHASE_4B_4_COMPLETE — AWAITING APPROVAL FOR PHASE 4B.5`

---

## 1. Reporting Architecture

Hệ thống QA Reporting tập trung tách bạch hoàn toàn khỏi quyết định Quality Gate:
- **`scripts/lib/qaReportBuilder.mjs`:** Chuẩn hóa data model, kiểm tra tính nhất quán số liệu, phát hiện thiếu artifact/commit SHA, tách riêng 7 chỉ số AI Evaluation, so sánh hồi quy với lần chạy trước theo phạm vi, và redaction secret/PII tự động.
- **`scripts/qa-report.mjs`:** Đọc `docs/qa/latest-quality-gate.json`, `docs/qa/ai-fixture-replay-report.json`, và `docs/qa/ai-eval-report.json` (nếu có), sinh báo cáo riêng theo `runId` (`docs/qa/reports/qa-report-<runId>.md` & `.json`), cập nhật `docs/qa/reports/history.json`, `docs/qa/QUALITY_DASHBOARD.md`, và `docs/qa/latest-qa-summary.*`.

## 2. Data Model

Mỗi QA run JSON chứa đầy đủ:
- **Run Metadata:** `runId`, `workflowName`, `workflowRunId`, `branch`, `commitSha`, `baseCommitSha`, `timestamp`, `triggerType`, `actor`, `environment`, `duration`.
- **Test Summary:** `totalTests`, `passed`, `failed`, `blocked`, `skipped`, `notApplicable`, `actualExecutedTests`, `passRate`.
- **Test Suite Details:** `suiteId`, `suiteName`, `testCategory`, `total`, `passed`, `failed`, `blocked`, `skipped`, `notApplicable`, `duration`, `exitCode`, `status`.
- **Quality Gate:** `overallStatus`, `individualGateStatuses`, `criticalFindings`, `highFindings`, `mediumFindings`, `lowFindings`, `failureRecords`.
- **AI Evaluation (tách biệt):** `LLM_ANSWERED`, `FALLBACK_ANSWERED`, `FIXTURE_REPLAYED`, `PROVIDER_ERROR`, `HISTORICAL_REPLAY`, `STALE`, `BLOCKED` (không bao giờ cộng `FIXTURE_REPLAYED` vào `LLM_ANSWERED`).

## 3. Report Generator & 4. History Tracking

- `resolveUniqueReportPaths(reportsDir, runId)` bảo đảm mỗi `runId` tạo file riêng (`qa-report-<runId>.md/.json`); nếu trùng `runId`, tự động thêm hậu tố `-dup-<n>` thay vì ghi đè lịch sử.
- `docs/qa/reports/history.json` lưu lịch sử các lần chạy gắn `commitSha` và `allHistoricalFailIds` để truy vết.

## 5. Regression Tracking

`compareWithPreviousRun()` phân loại lỗi thành:
- `New Failure`, `Existing Failure`, `Fixed Failure` (chú thích cần xác minh trước khi đóng vĩnh viễn), `Reintroduced Failure`, và `Environment Failure`.
- Tự động đối chiếu `environment` và danh sách `suiteId`; nếu khác phạm vi thì gắn `comparable: false` kèm cảnh báo rõ ràng.

## 6. Dashboard Decision

Chọn **Markdown + JSON artifacts** ([`docs/qa/QUALITY_DASHBOARD.md`](../QUALITY_DASHBOARD.md) + `docs/qa/reports/*.json`) thay vì dựng web dashboard riêng:
- **Chi phí vận hành:** `0` (chạy ngay trong GitHub Actions & repo).
- **Bảo mật & quyền truy cập:** Không mở public endpoint hay GitHub Pages công khai log nội bộ; chỉ thành viên có quyền repo/Actions mới xem được artifacts.
- **Tự động cập nhật & truy xuất lịch sử:** Tự cập nhật sau mỗi run và lưu theo `runId` / `commitSha`.

## 7. Workflow Integration & 8. Artifact Retention

- **`.github/workflows/ci.yml` (`qa-reporting`):** Chạy `if: always()`, `needs: [quality-gate]`, truyền `QA_RUN_ID=${{ github.run_id }}`, upload `qa-report-${{ github.run_id }}.*`, `QUALITY_DASHBOARD.md`, `latest-qa-summary.*` với `retention-days: 14`.
- **`.github/workflows/main-regression.yml`:** Truyền `QA_RUN_ID=main-${{ github.run_id }}`, upload `qa-report-main-${{ github.run_id }}.*` với `retention-days: 14`.
- Lỗi ở reporting job không bao giờ làm thay đổi trạng thái của `Quality Gate`.

## 9. Security Audit

`redactSensitiveData()` và `sanitizeObject()` che toàn bộ API key (`AIza...`, `sk-or-v1-...`, `ghp_...`), Bearer token, MongoDB URI có credentials, password/secret inline, email và số điện thoại trước khi ghi JSON/Markdown.

## 10. Integrity Test Results

| Kiểm thử | Kết quả | Chi tiết |
| :--- | :---: | :--- |
| `node --test scripts/__tests__/qaReport.node.test.mjs` | **12/12 PASS** | Đủ 12 ca: valid run, zero executed -> `BLOCKED`, missing artifact -> `PARTIAL`, gate FAIL -> `FAIL`, fixture tách `FIXTURE_REPLAYED`, historical stale giữ `STALE`, duplicate `runId`, missing `commitSha` -> `BLOCKED`, inconsistent counts -> `FAIL`, secret/PII redaction, concurrent non-overwrite, previous-run regression comparison |
| `node --test scripts/__tests__/qualityGate.node.test.mjs` | **8/8 PASS** | Kiểm chứng Quality Gate |
| `node scripts/qa-report.mjs` | **PASS** | `Status=PASS, executed=17, exitCode=0` |
| `yaml-validate` (`ci.yml`, `main-regression.yml`) | **PASS** | Parse thành công |
| `node scripts/check-hardcoded-ports.mjs` | **PASS** | `1106` files scanned, `0` violations |

## 11. Remaining Gaps

- **Phase 4B.5 (LIVE Evaluation Governance):** Cơ chế quản trị chạy LIVE (manual approval environment, persistent request ledger, model/provider allowlist, interval & daily quota guard) sẽ được triển khai ở Phase 4B.5 sau khi được duyệt.

## 12. Git Commits

- Branch: `qa/automated-test-suite`
- Baseline: `714d989`
- Commit Phase 4B.4 được tạo ngay sau báo cáo này; mọi file WIP của người dùng được bảo toàn.

---

**Phase 4B.4 hoàn tất. Dừng và chờ phê duyệt trước khi triển khai Phase 4B.5.**
