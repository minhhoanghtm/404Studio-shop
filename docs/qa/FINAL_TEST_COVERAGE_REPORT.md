# Final Test Coverage Report

| Workspace / Suite | Files / Suites | Tests Executed | Passed | Failed | Skipped | Status |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **Backend ESLint** | `src/` | - | - | 0 | 0 | `PASS` |
| **Backend QA Node Integration (`test:qa:node`)** | 29 files | 68 | 68 | 0 | 0 | `PASS` |
| **Backend Cloudinary Unit (`cloudinaryUpload.test.js`)** | 1 suite | 6 | 6 | 0 | 0 | `PASS` |
| **Backend Cart Color Variant Unit (`cartColorVariant.node.test.mjs`)** | 1 suite | 1 | 1 | 0 | 0 | `PASS` |
| **AI Deterministic Fixture Replay (`run-fixture-replay.mjs`)** | 1 suite | 8 | 8 | 0 | 0 | `PASS` |
| **AI Historical Replay (`run-eval.mjs`)** | 2 suites | 0 replayed | 0 | 0 | 46 STALE | `BLOCKED` |
| **Frontend `oxlint` + `tsc -b` + `vite build`** | 456 files | - | - | 0 | 0 | `PASS` |
| **Frontend Vitest** | 64 files | 366 | 366 | 0 | 0 | `PASS` |
| **Frontend Playwright Business + Checkout + Privacy E2E (`playwright.config.ts`)** | 3 specs (16 flows) | 16 | 16 | 0 | 0 | `PASS` |
| **AI Service (`Vitest`)** | 4 files | 47 | 47 | 0 | 0 | `PASS` |
| **CI Scripts (`scripts/__tests__/*.test.mjs` + `check-hardcoded-ports`)** | 3 suites (1110 files) | 20 | 20 | 0 | 0 | `PASS` |
| **k6 Performance Suite (`smoke`, `load`, `spike`, `stress`, `soak`)** | 5 scenarios | 49,966 reqs | 49,966 | 0 | 0 | `PASS (Smoke/Spike/Soak); Threshold Note (Load/Stress)` |
