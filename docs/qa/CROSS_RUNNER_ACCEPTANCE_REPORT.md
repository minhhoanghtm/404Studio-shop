# Cross-Runner Acceptance Report

- **Workflow:** `.github/workflows/qa-shared-ledger-concurrency.yml`
- **Probe Script:** `scripts/run-cross-runner-concurrency-probe.mjs`
- **Date:** 2026-12-11
- **Provider Requests Used:** `0` (`providerRequests: 0`)

## 1. Local 3-Process MongoDB Probe (Verified)
- **Setup:** 3 tiến trình Node.js độc lập (`runner-a`, `runner-b`, `runner-c`) chạy song song (`Promise.all` + `spawn`), cùng kết nối MongoDB QA (`127.0.0.1:27018/atelier_verite_qa`), `PROBE_DAILY_CAP=4`, `PROBE_PER_RUN_CAP=2`, mỗi runner gửi 3 yêu cầu (`9` yêu cầu tổng).
- **Observed Result:**
  - `runner-a`: `allowed: 2, blocked: 1, providerRequests: 0`
  - `runner-b`: `allowed: 1, blocked: 2, providerRequests: 0`
  - `runner-c`: `allowed: 1, blocked: 2, providerRequests: 0`
  - **Total:** `totalAllowed = 4`, `totalBlocked = 5`, `0` vượt dailyCap, `0` vượt perRunCap, `0` duplicate, `0` race condition.

## 2. GitHub-Hosted 3-Runner Workflow (`qa-shared-ledger-concurrency.yml`)
- **Status:** **`BLOCKED`** *(chưa chạy trên GitHub Actions vì secret `QA_SHARED_MONGO_URI` chưa được cấu hình trên repository).*
- **Fail-Closed Check:** Job `preflight` kiểm tra `QA_SHARED_MONGO_URI`; nếu rỗng sẽ dừng với `BLOCKED: QA_SHARED_MONGO_URI secret is NOT_CONFIGURED on repository`.
