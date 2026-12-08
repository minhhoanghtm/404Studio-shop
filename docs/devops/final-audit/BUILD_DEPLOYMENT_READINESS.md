# BUILD & DEPLOYMENT READINESS — 404STUDIO (`main`)

## Kết luận chính thức: **READY WITH CONDITIONS**

### 1. Docker & Build Pipeline (Verified via CI Run `48060968352`)
- **Docker Compose Config:** `docker-compose.yml` → `compose.yaml` hợp lệ (**PASS**).
- **Docker Images (Dry-Run Buildx):** Frontend, Backend, Worker, AI Service đều build thành công (**PASS** in 1m22s).
- **Backend Dockerfile:** Multi-stage `node:22-alpine`, non-root `node`, `dumb-init` forward signal (`SIGINT`/`SIGTERM`), `HEALTHCHECK` tới `/api/health/liveness`.

### 2. Render Configuration ([render.yaml](file:///d:/Project/404Studio/render.yaml))
- **Backend (`atelier-verite-backend`):** `rootDir: backend`, `buildCommand: npm ci`, `startCommand: npm start`, `healthCheckPath: /api/health/liveness`, biến môi trường nhạy cảm đều đặt `sync: false` (khai báo trên Render Dashboard).
- **Frontend (`atelier-verite-frontend`):** `rootDir: frontend`, `buildCommand: npm ci && npm run build`, `staticPublishPath: dist`, SPA rewrite `/* -> /index.html`, `VITE_API_URL` (`sync: false`).

### 3. Vercel Configuration ([frontend/vercel.json](file:///d:/Project/404Studio/frontend/vercel.json))
- SPA routing rewrite `"/(.*)" -> "/index.html"` đã cấu hình đúng.

### 4. Điều kiện trước khi bấm Deploy Production
1. Lên kế hoạch nâng cấp có kiểm soát 4 dependency High ở Backend (`nodemailer`, `sharp`, `exceljs/unzipper`).
2. Nếu merge nhánh `wip/inventory-receipts` (đang lưu trong `git stash`) vào `main` sau này, cần chạy lại toàn bộ CI trước khi deploy.
3. Đảm bảo `DISABLE_RATE_LIMIT_FOR_TESTS=false` và giữ nguyên cấu hình secrets trên Render/Vercel.
