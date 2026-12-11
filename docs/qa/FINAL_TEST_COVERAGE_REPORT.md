# Final Test Coverage Report

| Workspace / Suite | Files / Suites | Tests Executed | Passed | Failed | Skipped | Status |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **Backend ESLint** | `src/` | - | - | 0 | 0 | `PASS` |
| **Backend Jest Unit (`test:unit` + QA Redis `6381`)** | 71 suites | 498 | 498 | 0 | 0 | `PASS` |
| **Backend QA Jest (`adminAi`, `multiProviderAi`, `productExcel`, `productAdminForm`)** | 4 suites | 34 | 34 | 0 | 0 | `PASS` |
| **Backend QA Node Integration (`test:qa:node`)** | 28 files | 67 | 67 | 0 | 0 | `PASS` |
| **Backend QA Security & Consistency (`backend/tests/qa/*.node.test.mjs`)** | 6 files | 23 | 23 | 0 | 0 | `PASS` |
| **AI Eval Unit + Governance + Concurrency (`backend/tests/ai-eval/*.node.test.mjs`)** | 7 files | 35 | 35 | 0 | 0 | `PASS` |
| **AI Deterministic Fixture Replay (`run-fixture-replay.mjs`)** | 1 suite | 8 | 8 | 0 | 0 | `PASS` |
| **AI Historical Replay (`run-eval.mjs`)** | 2 suites | 0 replayed | 0 | 0 | 46 STALE | `BLOCKED` |
| **Frontend `oxlint` + `tsc -b` + `vite build`** | 456 files | - | - | 0 | 0 | `PASS` |
| **Frontend Vitest** | 64 files | 366 | 366 | 0 | 0 | `PASS` |
| **Frontend Playwright CI (`playwright.ci.config.ts`)** | 1 spec | 8 | 8 | 0 | 0 | `PASS` |
| **AI Service (`tsc` + Vitest)** | 4 files | 47 | 47 | 0 | 0 | `PASS` |
| **CI Scripts (`qualityGate` + `qaReport` + `check-hardcoded-ports`)** | 3 suites | 20 | 20 | 0 | 0 | `PASS` |
| **k6 Performance Smoke (`smoke.js`)** | 1 scenario | 66 iter (859 req) | 66 | 0 | 0 | `PASS` |
