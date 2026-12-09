# GitHub Actions CI/CD Report — 404Studio

**Repository:** `minhhoanghtm/404Studio-shop`  
**Branch:** `main`  
**Latest Commit SHA:** `807977f`  
**Latest CI Run ID:** `48287110182`  
**CI Run URL:** https://github.com/minhhoanghtm/404Studio-shop/actions/runs/48287110182  
**Overall Status:** **SUCCESS (8/8 jobs PASS)**

---

## 1. Trạng thái từng Job (`48287110182`)

| Job | Status | Duration | Chi tiết |
| :--- | :--- | :--- | :--- |
| `Security & Secret Scan` | **PASS** | 10s | Gitleaks secret scan, `check-hardcoded-ports.mjs` (0 violations), `npm audit --audit-level=high` |
| `Frontend Quality Gates` | **PASS** | 1m 12s | `npm ci`, Oxlint (0 errors), `tsc -b`, Vitest (64/64), `vite build`, bundle secret check |
| `Backend Quality Gates` | **PASS** | 55s | Isolated Redis 7, `npm ci`, ESLint, Jest (`71/71` suites / `498/498` tests), 5 Node unit test suites |
| `AI Service Quality Gates` | **PASS** | 11s | `npm ci`, `npm run build`, Vitest (4/47) |
| `Backend Checkout Atomicity & RS Transactions` | **PASS** | 29s | Isolated MongoDB Standalone + Replica Set + Redis, checkout atomicity integration tests |
| `Dev Startup & ESM ENV Smoke` | **PASS** | 49s | Monorepo startup & fail-fast ENV smoke (`SMOKE_WITH_BACKEND=true`) |
| `Playwright E2E & Legal Privacy Suite` | **PASS** | 1m 07s | Chromium Playwright privacy & legal compliance suite |
| `Docker Build & Compose Verification` | **PASS** | 1m 05s | Compose config validation + Buildx dry-run cho Frontend, Backend, Worker, AI Service |

---

## 2. Lịch sử xử lý CI trong phiên

- `48105133235` (`6c13775`): Treo > 1h20m tại `Backend Quality Gates` do open handle từ `queues/index.js` → đã cancel và sửa trong `f802bf7`.
- `48129821376` (`f802bf7`) & `48281447579` (`6456b5a`): Jest chạy xong `71/71` nhưng trả exit code `1` do `orderEmail.service.js` log `Cannot log after tests are done` sau Mongoose buffering timeout 10s → đã sửa trong `8f34c62`.
- `48282566770` (`8f34c62`): **PASS 8/8 jobs**.
- `48287110182` (`807977f`): **PASS 8/8 jobs**.
