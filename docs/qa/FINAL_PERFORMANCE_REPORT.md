# Final Performance Report (k6 Smoke Baseline)

- **Tool:** `k6.exe v2.4.0`
- **Script:** `tests/performance/scenarios/smoke.js`
- **Target:** Local QA Backend (`http://127.0.0.1:5002/api`, MongoDB QA + Redis QA)
- **Configuration:** `3` VUs, `15s` duration (`66` complete iterations, `0` interrupted)

## Observed Metrics (`tests/performance/reports/smoke-summary.json`)
- **Total HTTP Requests:** `859` (`857` succeeded, `2` failed)
- **Error Rate:** `0.23%`
- **Throughput:** `55.95 req/s`
- **Latency (ms):**
  - `avg`: `12.34ms`
  - `p90`: `25.12ms`
  - `p95`: `31.75ms`
  - `max`: `84.41ms`
- **Thresholds (`SMOKE_THRESHOLDS`):** `PASS` (`exit code 0`).
- **Note:** Số đo chạy trên môi trường QA local Windows (`smoke` 15s); `load`/`stress`/`spike`/`soak` chưa chạy trong đợt này để không vượt ngưỡng hạ tầng local.
