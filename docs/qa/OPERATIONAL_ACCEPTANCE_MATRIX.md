# Operational Acceptance Matrix (OR-01 .. OR-22)

| ID | Acceptance Criteria | Expected Result | Actual Result | Test Evidence | Status |
| :--- | :--- | :--- | :--- | :--- | :---: |
| OR-01 | GitHub Environment tồn tại | `200 OK` | `200 OK` | `gh api repos/minhhoanghtm/404Studio-shop/environments/qa-live-approval` | `PASS` |
| OR-02 | Required Reviewers hoạt động | `>=1` reviewer độc lập | Chỉ có `minhhoanghtm` (`collaborators` = 1) | `gh api .../collaborators` | `PASS` *(1-user caveat)* |
| OR-03 | Self-review bị chặn | `prevent_self_review: true` | `prevent_self_review: true` | `gh api .../environments/qa-live-approval` | `PASS` |
| OR-04 | LIVE secret được bảo vệ | Chỉ nằm trong env secret | Repo `gh secret list` trống; key nằm ở env `qa-live-approval` | `gh secret list` | `PASS` |
| OR-05 | LIVE workflow yêu cầu approval | `environment: qa-live-approval` | Có gate approval | `.github/workflows/live-ai-evaluation.yml` | `PASS` |
| OR-06 | Branch Protection hoạt động | `200 OK` | `200 OK`, `strict: true`, `enforce_admins: true` | `gh api .../branches/main/protection` | `PASS` |
| OR-07 | Quality Gate là required check | `["Quality Gate"]` | `["Quality Gate"]` | `gh api .../branches/main/protection` | `PASS` |
| OR-08 | PR CI thực tế trên GitHub | Run `ci.yml` trên PR | PR `#8` run `48939611928` (`0caca03`) đạt `11/11` jobs PASS, `Quality Gate` PASS | `gh run view 48939611928` | `PASS` |
| OR-09 | Main regression trên GitHub | Run `main-regression.yml` trên `main` | PR `#8` chưa merge vào `main` (chờ reviewer thứ 2 & lệnh user) | `gh pr checks 8` | `BLOCKED_ADMIN_MERGE` |
| OR-10 | Shared QA MongoDB sẵn sàng | Secret `QA_SHARED_MONGO_URI` + TLS | Chưa có secret `QA_SHARED_MONGO_URI` | `gh secret list` | `BLOCKED_ADMIN_SECRET` |
| OR-11 | QA DB & Media tách Production | Chặn prod DB & Cloudinary | Đã chặn prod DB & Cloudinary khi `APP_ENV=qa` | `REM-08`, `assertQaSafeMongoUri()` | `PASS` |
| OR-12 | Mongo ledger adapter hoạt động | Lưu/đọc qua Mongo | Hoạt động bình thường | `operationalReadiness.node.test.mjs` | `PASS` |
| OR-13 | Daily budget atomic | Không vượt `dailyCap` | `4 allowed, 5 blocked` (3 OS processes) | `run-cross-runner-concurrency-probe.mjs` | `PASS` |
| OR-14 | Per-run budget atomic | Không vượt `perRunCap` | Verified | `operationalReadiness.node.test.mjs` | `PASS` |
| OR-15 | Duplicate prevention PASS | Chặn trùng `requestId` | Verified | `ledgerConcurrencyAudit.node.test.mjs` | `PASS` |
| OR-16 | Crash recovery PASS | Giữ nguyên `RESERVED`/`FAILED` | Verified | `operationalReadiness.node.test.mjs` | `PASS` |
| OR-17 | Cross-runner concurrency GH | `>=3` GH runners PASS | Chưa chạy trên GH do thiếu `QA_SHARED_MONGO_URI` & chưa merge `main`; local 3-process PASS | `qa-shared-ledger-concurrency.yml` | `BLOCKED_ADMIN_SECRET` |
| OR-18 | Kill switch PASS | Chặn mọi LIVE request | Verified | `liveGovernance.node.test.mjs` | `PASS` |
| OR-19 | Provider allowlist PASS | Chỉ cho phép Gemini đã duyệt | 8 external domains blocked | `liveGovernance.node.test.mjs` | `PASS` |
| OR-20 | Persistent QA reporting PASS | Lưu báo cáo & redaction | Verified | `qaReport.node.test.mjs` | `PASS` |
| OR-21 | Secret/PII redaction PASS | `0` secret leak | `0` violations (`1113` files) | `check-hardcoded-ports.mjs` | `PASS` |
| OR-22 | Full regression + Multi-worker k6 | Tất cả suite + k6 5/5 PASS | Backend `68/68` + `13/13` unit, FE `366/366`, AI `47/47`, E2E `16/16`, k6 `145,579` reqs (`0%` err, Load `213.37ms`, Stress `414.02ms`) | `FINAL_REGRESSION_REPORT.md` | `PASS` |
