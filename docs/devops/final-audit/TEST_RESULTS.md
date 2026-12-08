# TEST RESULTS — 404STUDIO (`main` @ `e397aaf`)

## 1. Local Verification (Sau khi sửa `productDetailSection1.test.tsx`)
| Nhóm kiểm tra | Kết quả | Chi tiết |
|---|---|---|
| Frontend Oxlint (`npm run lint`) | **PASS** | `0` errors (`486` warnings, 454 files) |
| Frontend TypeScript (`npx tsc --noEmit`) | **PASS** | `0` errors |
| Frontend Vitest (`npx vitest run`) | **PASS** | `63/63` files, `363/363` tests passed (22.57s) |
| Frontend Production Build (`npm run build`) | **PASS** | `✓ built in 15.60s` |
| Frontend `npm audit --audit-level=high` | **PASS** | `0` High/Critical |
| Backend `npm audit --audit-level=high` | **FAIL (4 High)** | `nodemailer`, `sharp`, `unzipper` (`exceljs`) cần major bump |
| Backend Local `npm run test:unit` | **TIMEOUT (90s)** | Timeout trên máy local nhưng **PASS** trong CI Linux (`1m3s`) |

## 2. GitHub Actions CI (`main`, Run `48060968352`)
| Job | Kết quả | Thời gian |
|---|---|---:|
| Security & Secret Scan | **PASS** | 16s |
| AI Service Quality Gates | **PASS** | 17s |
| Backend Quality Gates | **PASS** | 1m3s |
| Frontend Quality Gates | **PASS** | 1m3s |
| Backend Checkout Atomicity & RS Transactions | **PASS** | 29s |
| Dev Startup & ESM ENV Smoke | **PASS** | 54s |
| Playwright E2E & Legal Privacy Suite | **PASS** | 1m54s |
| Docker Build & Compose Verification | **PASS** | 1m22s |
