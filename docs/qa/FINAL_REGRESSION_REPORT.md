# Final Regression Report

- **Date:** 2026-12-12
- **Branch:** `qa/automated-test-suite`
- **Historical LIVE Baseline:** `152` preserved (`0` new LIVE requests)
- **Remediated Failures:** `6/6` fixed and re-verified (`REM-01..REM-06`)
- **Final Regression Status:** **`PASS` (all local & CI-compatible suites)**

| Suite | Result | Notes |
| :--- | :---: | :--- |
| Backend ESLint | `PASS` | `0` errors |
| Backend `test:qa:node` (28 files) | `PASS` | `67/67` tests pass (`REM-01..REM-04` fixed) |
| Backend QA Jest (4 previously ignored suites) | `PASS` | `4/4` suites, `34/34` tests pass (`REM-05` fixed & wired into `main-regression.yml`) |
| Backend `tests/qa/*.node.test.mjs` (6 suites) | `PASS` | `23/23` tests pass |
| AI Eval Fixture Replay + Integrity + Governance + Concurrency | `PASS` | `8/8` fixtures (`providerRequests=0`), `35/35` unit/concurrency/governance tests |
| AI Historical Replay (`run-eval.mjs`) | `BLOCKED` | `stale=46, replayed=0` (expected until approved LIVE record) |
| Frontend `oxlint` / Vitest / `tsc -b && vite build` | `PASS` | `0` lint errors, `64/64` files (`366/366` tests, `REM-06` fixed), Vite build `14.44s` |
| AI Service (`tsc` + Vitest) | `PASS` | `4/4` files (`47/47` tests) |
| Playwright CI (`playwright.ci.config.ts`) | `PASS` | `8/8` tests (`27.9s`) |
| k6 Performance Smoke (`smoke.js`) | `PASS` | `66` iterations, `859` reqs, `55.95 rps`, `p95: 31.75ms`, `err: 0.23%` |
| YAML Validate (4 workflows) + `check-hardcoded-ports` + Gate + Report | `PASS` | `4/4` YAML valid, `1108` files / `0` violations, `20/20` gate/report tests |
