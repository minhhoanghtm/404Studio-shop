# Final Regression Report

- **Date:** 2026-12-12
- **Branch:** `qa/automated-test-suite`
- **Historical LIVE Baseline:** `152` preserved (`0` new LIVE requests)
- **Remediated Failures:** `12/12` fixed and re-verified (`REM-01..REM-12`)
- **Final Regression Status:** **`PASS` (toàn bộ suite kỹ thuật local, multi-worker QA cluster, và GitHub PR CI `11/11` jobs đều PASS 100%)**

| Suite | Expected Result | Actual Result | Evidence | Status |
| :--- | :--- | :--- | :--- | :---: |
| Backend ESLint | 0 errors | `0` errors | `npm --prefix backend run lint` | `PASS` |
| Backend `test:qa:node` (29 files) | 68/68 pass | `68/68` pass | `npm --prefix backend run test:qa:node` | `PASS` |
| Backend Cluster/Cache/Cart/Cloudinary Unit | 13/13 pass | `13/13` pass | `qa-cluster` 2/2, `cartColorVariant` 1/1, `productSearchCache` 4/4, `cloudinaryUpload` 6/6 | `PASS` |
| AI Deterministic Fixture Replay | 8/8 pass, 0 LIVE | `8/8` pass, `providerRequests=0` | `node backend/tests/ai-eval/run-fixture-replay.mjs` | `PASS` |
| AI Historical Replay (`run-eval.mjs`) | 0 fake PASS on STALE | `stale=46` (`48` `v3/v2` + `53` legacy), `replayed=0` | `node backend/tests/ai-eval/run-eval.mjs --verify-fresh` | `EXPECTED_BLOCKED` |
| Frontend `oxlint` / Vitest / `tsc -b && vite build` | 0 errors, 366/366 pass | `0` errors (`456` files), `366/366` pass (`23.48s`), build `7.46s` | `npm --prefix frontend run lint/test/build` | `PASS` |
| Playwright Business + Checkout + Privacy E2E | 16/16 pass | `16/16` pass | `businessFlows.qa.spec.ts` + `realDataOrderCheckout` + `privacyCompliance` | `PASS` |
| AI Service (`build` + `Vitest`) | Build + 47/47 pass | Build OK + `47/47` pass | `npm --prefix ai-service run build && test` | `PASS` |
| k6 Multi-Worker QA Cluster (5 scenarios) | Load `p95<=500ms`, Stress `p95<=2000ms`, `0%` err | `145,579` reqs, `0%` err; Load `213.37ms`, Stress `414.02ms`, Soak `23.33ms` | `tests/performance/reports/*-summary.json` | `PASS` |
| `check-hardcoded-ports` + CI Scripts + YAML | 0 violations, 20/20 pass, 6/6 YAML OK | `1114` files / `0` violations, `20/20` pass, `6/6` YAML OK | `check-hardcoded-ports.mjs`, `scripts/__tests__/*.test.mjs`, `js-yaml` | `PASS` |
| GitHub PR CI (`ci.yml` — Run `48939611928`) | 11/11 jobs & Quality Gate pass | `11/11` jobs pass (`Quality Gate` PASS) | `https://github.com/minhhoanghtm/404Studio-shop/actions/runs/48939611928` | `PASS` |
