# SECURITY AUDIT — 404STUDIO (`main`)

## Kết quả kiểm tra thực tế
- **Gitleaks Secret Scan (CI Run `48060968352`):** **PASS** (0 secret rò rỉ).
- **Bundle Secret Check (CI):** **PASS** (không phát hiện key/token trong `frontend/dist`).
- **Frontend `npm audit --audit-level=high`:** **PASS** (`0` lỗ hổng High/Critical).
- **Backend `npm audit --audit-level=high`:** **4 lỗ hổng mức High** trên các gói phụ thuộc (`nodemailer <= 10.1.3`, `sharp <= 0.35.5-rc.1`, `unzipper <= 0.12.3` qua `exceljs`, và nhóm `glob`/dev-deps). Các bản vá đều yêu cầu major breaking upgrade (`npm audit fix --force`) nên chưa tự động nâng cấp để tránh phá vỡ `exceljs` / `nodemailer` / `sharp`.
- **Hardcoded Ports Guard (`check-hardcoded-ports.mjs`):** **PASS**.
- **Runtime Security ([backend/src/app.js](file:///d:/Project/404Studio/backend/src/app.js)):** Bật `cors` theo whitelist `CORS_ORIGINS`, `helmet()`, `express-mongo-sanitize()`, `compression()`, JWT + RBAC (`protectedRoute`, `authenticate`, `authorize`), rate limiters.
- **Docker Security ([backend/Dockerfile](file:///d:/Project/404Studio/backend/Dockerfile)):** Multi-stage build `node:22-alpine`, chạy bằng non-root user `node`, `dumb-init`, healthcheck nội bộ, không đóng gói `.env` hay secrets.
