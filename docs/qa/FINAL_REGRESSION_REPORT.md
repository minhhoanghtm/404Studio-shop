# Final Regression Report

- **Date:** 2026-12-12
- **Branch:** `qa/automated-test-suite`
- **Historical LIVE Baseline:** `152` preserved (`0` new LIVE requests)
- **Remediated Failures:** `8/8` fixed and re-verified (`REM-01..REM-08`) + Performance L1 Caching & Compression Optimization
- **Final Regression Status:** **`PASS` (toàn bộ suite local & CI-compatible đều PASS; các hạng mục phụ thuộc infra/admin GitHub ghi nhận riêng)**

| Suite | Result | Notes |
| :--- | :---: | :--- |
| Backend ESLint | `PASS` | `0` errors |
| Backend `test:qa:node` (29 files) | `PASS` | `68/68` tests pass (re-verified sau tối ưu cache) |
| Backend `productSearchCache.helper.test.js` | `PASS` | `2/2` tests pass |
| Backend `cloudinaryUpload.test.js` | `PASS` | `6/6` tests pass |
| AI Eval Fixture Replay (`run-fixture-replay.mjs`) | `PASS` | `8/8` fixtures (`providerRequests=0`) |
| AI Historical Replay (`run-eval.mjs`) | `BLOCKED` | `stale=46` cases (`101` files `v3-no-tool-honesty`/`v2-stock-sot` vs `v4-function-calling`/`v3-gemini-tools`), không thể dùng adapter giả lập trung thực |
| Frontend `oxlint` / Vitest / `tsc -b && vite build` | `PASS` | `0` lint errors (`456` files), `64/64` Vitest (`366/366` tests in `21.54s`), Vite build `11.73s` |
| AI Service (`Vitest`) | `PASS` | `4/4` files (`47/47` tests) |
| Playwright Business + Checkout + Privacy E2E (`playwright.config.ts`) | `PASS` | `16/16` tests (`businessFlows.qa.spec.ts` 7/7 + `privacyCompliance.spec.ts` 8/8 + `realDataOrderCheckout.spec.ts` 1/1) |
| k6 Performance Suite (5 scenarios sau tối ưu) | `PASS` (Smoke/Spike/Soak); `0%` err | `59,198` total reqs (`0` failed); Load `286.38 req/s` (`p95=911.49ms`), Spike `834.14ms`, Soak `129.60ms` |
| `check-hardcoded-ports` + CI Script Tests | `PASS` | `1110` files / `0` violations, `20/20` CI script tests |
