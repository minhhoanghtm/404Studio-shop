# 404Studio QA Automation — Operational Runbook

1. **Chạy kiểm thử PR / Local CI_SAFE:**
   - Backend lint + `backend-ci-safe-23` + `check-hardcoded-ports.mjs` + `run-fixture-replay.mjs` + `quality-gate.mjs` + `qa-report.mjs`.
   - Frontend `oxlint`, `vitest`, `tsc -b && vite build`; AI Service `tsc` + `vitest`; Playwright `playwright.ci.config.ts`.
2. **Chạy QA DB Integration Local:**
   - Bật Docker QA (`docker-compose.qa.yaml`), chạy `node scripts/qa-seed.js`, chạy `backend-qa-offline-9` với `--env-file=.env.qa`.
3. **Kiểm tra Ledger & Khôi phục Crash:**
   - Xem `backend/tests/ai-eval/budget-ledger.json` (archive `budget-ledger.archive-152.json`) hoặc collection `qa_governance_ledgers` / `qa_governance_entries` trên QA MongoDB.
   - Chạy `node scripts/migrate-qa-ledger.mjs --dry-run` để đối chiếu SHA-256 và baseline `152`.
4. **Dừng Khẩn Cấp LIVE:** Đặt `AI_EVAL_KILL_SWITCH=true` hoặc gọi `activateKillSwitch(reason)` trên ledger.
5. **Chạy LIVE có kiểm soát:** Chỉ kích hoạt `.github/workflows/live-ai-evaluation.yml` sau khi có `QA_SHARED_MONGO_URI` và reviewer duyệt trên `qa-live-approval`.
