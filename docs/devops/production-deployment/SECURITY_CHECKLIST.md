# Security Checklist — 404Studio Production

**Ngày kiểm tra:** 2026-12-09  
**Commit SHA:** `807977f`

| Hạng mục bảo mật | Trạng thái | Ghi chú thực tế |
| :--- | :--- | :--- |
| HTTPS (Frontend & Backend) | **PASS** | Cả `workers.dev` và `onrender.com` đều chạy HTTPS, HSTS bật trên Render (`max-age=31536000; includeSubDomains`). |
| Mixed Content | **PASS** | 0 lỗi mixed content trong kiểm thử trình duyệt. |
| CORS Allowlist | **PASS** | Render chỉ trả `Access-Control-Allow-Origin: https://404studio-shop.minhhoanghtm-2004.workers.dev` kèm `Access-Control-Allow-Credentials: true`. |
| Security Headers (Helmet) | **PASS** | Có `content-security-policy`, `x-content-type-options: nosniff`, `x-frame-options: SAMEORIGIN`, `referrer-policy: no-referrer`. |
| Source Maps Disabled | **PASS** | `build.sourcemap: false` trong `frontend/vite.config.ts`; 0 file `.map` trong `frontend/dist`. |
| Zero Secrets in Git & Client Bundle | **PASS** | Gitleaks PASS + bundle secret scan PASS + không có `sk-or-v1-` hoặc credentials backend trong bundle. |
| Zero `localhost` in Production Build | **PASS** | Kiểm tra Network & bundle không có `localhost` hay `127.0.0.1`. |
| Dependency Audit (`npm audit --audit-level=high`) | **PASS (Frontend)** | Job `Security & Secret Scan` PASS trên CI `48287110182`. |
| Debug/Dev Endpoints Disabled in Production | **ACTION NEEDED** | `GET https://four04studio-shop.onrender.com/api/auth/dev/latest-otp` đang trả `200 OK` (`{"success":true,"otp":null}`) do `NODE_ENV` trên Render chưa đặt là `production`. Cần đặt `NODE_ENV=production` trên Render Dashboard. |
