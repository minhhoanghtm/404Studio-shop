# Operational Acceptance Matrix (OR-01 .. OR-22)

| ID | Acceptance Criteria | Status | Evidence / Command / Path |
| :--- | :--- | :---: | :--- |
| OR-01 | GitHub Environment tồn tại | `PASS` | `gh api repos/minhhoanghtm/404Studio-shop/environments/qa-live-approval` -> `200 OK` |
| OR-02 | Required Reviewers hoạt động | `PASS` *(1-user caveat)* | `reviewers: [minhhoanghtm]`, `prevent_self_review: true`; `collaborators` chỉ có `minhhoanghtm` |
| OR-03 | Self-review bị chặn | `PASS` | `prevent_self_review: true` verified via `gh api` |
| OR-04 | LIVE secret được bảo vệ | `PASS` | `AI_EVAL_GEMINI_API_KEY` chỉ nằm trong `qa-live-approval` environment secrets (`gh secret list` trống ở repo level) |
| OR-05 | LIVE workflow yêu cầu approval | `PASS` | `.github/workflows/live-ai-evaluation.yml` (`workflow_dispatch`, `environment: qa-live-approval`) |
| OR-06 | Branch Protection hoạt động | `PASS` | `gh api repos/minhhoanghtm/404Studio-shop/branches/main/protection` -> `200 OK` |
| OR-07 | Quality Gate là required check | `PASS` | `required_status_checks.contexts: ["Quality Gate"]`, `strict: true` |
| OR-08 | PR CI hoạt động | `PENDING_PR` | `.github/workflows/ci.yml` sẵn sàng trên nhánh QA; chưa mở PR/push lên `main` theo quy tắc không tự push/merge |
| OR-09 | Main regression hoạt động | `PENDING_MERGE` | `.github/workflows/main-regression.yml` chưa được GitHub đăng ký vì chưa merge vào `main` |
| OR-10 | Shared QA MongoDB sẵn sàng | `BLOCKED` | Code `assertQaSafeMongoUri({ allowHostedQaAtlas })` sẵn sàng; secret `QA_SHARED_MONGO_URI` chưa có trên GitHub |
| OR-11 | QA database được tách khỏi Production | `PASS` | `assertQaSafeMongoUri()` + `cloudinary.config.js` QA guard (`REM-08`) |
| OR-12 | Mongo ledger adapter được sử dụng thực tế | `PASS` | `MongoQaLedgerAdapter` verified via `migrate-qa-ledger.mjs` & `operationalReadiness.node.test.mjs` |
| OR-13 | Daily budget atomic | `PASS` | `findOneAndUpdate` `$lt: dailyCap` verified across 3 OS processes (`4 allowed, 5 blocked`) |
| OR-14 | Per-run budget atomic | `PASS` | `findOneAndUpdate` `$lt: perRunCap` verified in `operationalReadiness.node.test.mjs` |
| OR-15 | Duplicate prevention PASS | `PASS` | Unique index `requestId` + rollback guard (`ledgerConcurrencyAudit.node.test.mjs`) |
| OR-16 | Crash recovery PASS | `PASS` | `RESERVED` & `FAILED` preserved across reload (`operationalReadiness.node.test.mjs`) |
| OR-17 | Cross-runner concurrency PASS | `BLOCKED` *(GH)* / `PASS` *(3-proc local)* | `.github/workflows/qa-shared-ledger-concurrency.yml` chờ `QA_SHARED_MONGO_URI` + merge vào `main`; 3-process local probe PASS |
| OR-18 | Kill switch PASS | `PASS` | `activateKillSwitch()` & `AI_EVAL_KILL_SWITCH=true` block all new requests |
| OR-19 | Provider allowlist PASS | `PASS` | Only `gemini` (`gemini-3.5-flash-lite`, `gemini-embedding-001` 768 dims) allowed; 8 external domains blocked |
| OR-20 | Persistent QA reporting PASS | `PASS` | `MongoQaReportStorageAdapter` + `FileQaReportStorageAdapter` + 14-day GH artifacts |
| OR-21 | Secret/PII redaction PASS | `PASS` | `redactSensitiveData()` & `redactSensitiveText()` verified (`qaReport.node.test.mjs`, `liveGovernance.node.test.mjs`) |
| OR-22 | Full regression PASS | `PASS` | Backend `68/68` + `6/6` Cloudinary, Frontend `366/366` + build, AI Service `47/47`, Playwright Business E2E `16/16`, k6 5 scenarios `49,966` reqs (`0` err) |
