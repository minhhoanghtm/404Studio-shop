# Operational Storage Migration Report

- **Migration Script:** `scripts/migrate-qa-ledger.mjs`
- **Old Storage:** Local JSON (`backend/tests/ai-eval/budget-ledger.json`)
- **New Durable Storage (Local QA):** MongoDB QA (`mongodb://127.0.0.1:27018/atelier_verite_qa`, collections `qa_governance_ledgers` & `qa_governance_entries`)
- **Archival Backup:** `backend/tests/ai-eval/budget-ledger.archive-152.json`
- **SHA-256 Checksum (Source & Archive):** `67afad14e56224916adce2f823cfc70d8cb617d3828be270aafd0baeaf838a19` (`checksumMatch: true`)
- **Dry-Run Verification:** `PASS` (`historicalBaselineRequests: 152`, `cumulativeRequests: 152`, `actualEntriesCount: 0`)
- **Post-Migration Verification:** `PASS` (`backend: mongodb-qa`, `historicalBaselineRequests: 152`, `cumulativeRequests: 152`, `actualRecordedAfterBaseline: 0`, `0` fake entries created)
- **Concurrency & Recovery Verification:** Verified via `operationalReadiness.node.test.mjs` (atomic `findOneAndUpdate`, unique `requestId`, `RESERVED` -> `COMPLETED`/`FAILED` crash recovery, runner replacement Scenario G).
- **Cross-Runner Limitation:** Shared hosted QA MongoDB for external GitHub Actions runners is `NOT_CONFIGURED` (no paid cloud service created).
