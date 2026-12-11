# Operational Readiness — System State

- **Current Branch:** `qa/automated-test-suite`
- **Baseline Before Commit:** `5e64836`
- **Ledger Backend (Local Verified):** `MongoQaLedgerAdapter` (`mongodb://127.0.0.1:27018/atelier_verite_qa`) + `FileLedgerAdapter` (`backend/tests/ai-eval/budget-ledger.json`)
- **Ledger Persistence Status:** `VERIFIED_LOCAL_QA_DB` / `NOT_CONFIGURED_CROSS_GITHUB_RUNNER`
- **Historical Baseline:** `152` HTTP requests preserved (`budget-ledger.archive-152.json`, SHA-256: `67afad14e56224916adce2f823cfc70d8cb617d3828be270aafd0baeaf838a19`)
- **Actual Request Usage After Baseline:** `0`
- **Default Per-Run Budget / Daily Budget:** `15` / `30` (configurable, fail-closed)
- **GitHub Environment (`qa-live-approval`):** `NOT_CONFIGURED`
- **Required Reviewers:** `NOT_CONFIGURED`
- **Branch Protection (`main` / `Quality Gate`):** `NOT_CONFIGURED`
- **QA Reporting Persistence:** `MongoQaReportStorageAdapter` (`qa_report_runs`) + `FileQaReportStorageAdapter` (`docs/qa/reports/` + 14-day GitHub Artifacts)
- **CI Readiness (PR / Main Offline):** `READY`
- **LIVE Readiness:** `BLOCKED` (pending `OR-GAP-01`, `OR-GAP-02`, `OR-GAP-03`)
