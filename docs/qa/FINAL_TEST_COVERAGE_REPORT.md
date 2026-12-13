# Final Test Coverage Report

| Workspace / Suite | Files / Suites | Tests Executed | Passed | Failed | Skipped | Status |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **Backend ESLint** | `src/` | - | - | 0 | 0 | `PASS` |
| **Backend QA Node Integration (`test:qa:node`)** | 29 files | 68 | 68 | 0 | 0 | `PASS` |
| **Backend Cluster & Cache Unit (`qa-cluster`, `cartColorVariant`, `productSearchCache`)** | 3 suites | 7 | 7 | 0 | 0 | `PASS` |
| **Backend Cloudinary Unit (`cloudinaryUpload.test.js`)** | 1 suite | 6 | 6 | 0 | 0 | `PASS` |
| **AI Deterministic Fixture Replay (`run-fixture-replay.mjs`)** | 1 suite | 8 | 8 | 0 | 0 | `PASS` |
| **AI Historical Replay (`run-eval.mjs`)** | 2 suites (101 files) | 0 replayed | 0 | 0 | 46 STALE | `EXPECTED_BLOCKED` |
| **Frontend `oxlint` + `tsc -b` + `vite build`** | 456 files | - | - | 0 | 0 | `PASS` |
| **Frontend Vitest** | 64 files | 366 | 366 | 0 | 0 | `PASS` |
| **Frontend Playwright Business + Checkout + Privacy E2E** | 3 specs (16 flows) | 16 | 16 | 0 | 0 | `PASS` |
| **AI Service (`build` + `Vitest`)** | 4 files | 47 | 47 | 0 | 0 | `PASS` |
| **CI Scripts (`scripts/__tests__/*.test.mjs` + `check-hardcoded-ports`)** | 3 suites (1114 files) | 20 | 20 | 0 | 0 | `PASS` |
| **GitHub Actions PR CI (`ci.yml` — Run `48939611928`, commit `0caca03`)** | 11 jobs | 11 | 11 | 0 | 0 | `PASS` |
| **k6 Multi-Worker QA Cluster (`smoke`, `load`, `spike`, `stress`, `soak`)** | 5 scenarios | 145,579 reqs | 145,579 | 0 | 0 | `PASS` |
