# Production Acceptance Report — 404Studio (Atelier Vérité)

**Ngày nghiệm thu:** 2026-12-09  
**Commit SHA mới nhất trên `main`:** `807977f`  
**GitHub Actions CI Run:** `48287110182` (**8/8 jobs PASS**) — https://github.com/minhhoanghtm/404Studio-shop/actions/runs/48287110182  
**Frontend URL (Cloudflare Workers):** https://404studio-shop.minhhoanghtm-2004.workers.dev  
**Backend URL (Render):** https://four04studio-shop.onrender.com (Deploy `dep-dccj1hs9v7es73cvqc2g`)

---

## 1. Trạng thái hạ tầng & dịch vụ

| Thành phần | Trạng thái | Bằng chứng xác minh |
| :--- | :--- | :--- |
| **Cloudflare Workers (`404studio-shop`)** | **LIVE** | HTTP `200 OK` cho `/` và `/products` (SPA fallback), bundle `/assets/index-DMCOn-zy.js`, không sourcemap, đã cấu hình `VITE_API_URL` & `VITE_WS_URL`. |
| **Render Backend (`404Studio-shop`)** | **LIVE** | `/api/health/liveness` (`200 OK`), `/api/health` (`200 OK`), `/api/products` (`200 OK`), `/api/categories` (`200 OK`). |
| **MongoDB Atlas** | **CONNECTED** | `services.mongodb: "connected"` trên `/api/health`. |
| **Redis Cloud** | **CONNECTED** | `services.redis: "connected"` trên `/api/health`. |
| **Cloudinary** | **CONNECTED** | `services.cloudinary: "connected"` trên `/api/health`, ảnh sản phẩm & danh mục tải `200 OK` từ `res.cloudinary.com`. |
| **GitHub Actions CI** | **PASS (8/8)** | `Security`, `Frontend`, `Backend` (`71/71` Jest suites / `498/498` tests), `AI Service` (`4/47`), `Atomicity`, `Dev Startup`, `Playwright E2E`, `Docker Build`. |

---

## 2. Tổng hợp các lỗi đã sửa trong quá trình triển khai

1. **Cloudflare `Code: 100324` (`_redirects` infinite loop):** Xóa `frontend/public/_redirects`, dùng `not_found_handling: "single-page-application"` trong `wrangler.jsonc`, cài `wrangler` vào `devDependencies`, tắt `sourcemap`.
2. **Cloudflare thiếu `VITE_API_URL` & `VITE_WS_URL`:** Cấu hình Build Variables trỏ `https://four04studio-shop.onrender.com` và deploy lại thành công.
3. **CI Backend Jest treo > 1h20m:** Chuyển `backend/src/queues/index.js` sang lazy initialization (`getEmailQueue()`) và mock `orderEmail.service.js` trong `sale.service.test.js`.
4. **CI Backend Jest exit code `1` sau `71/71 passed`:** Thêm guard `Order?.db && Order.db.readyState !== 1` trong `orderEmail.service.js` để tránh Mongoose buffering 10s sau teardown.
5. **7 file Frontend gọi `fetch('/api/...')` tương đối gây lỗi `405` trên Cloudflare:** Sửa toàn bộ sang `getApiBaseUrl()` (`807977f`), đã xác minh lại `PUT https://four04studio-shop.onrender.com/api/privacy/consent` trả `200 OK`.

---

## 3. Các hạng mục còn tồn tại / chưa xác minh đầy đủ

1. **`NODE_ENV` trên Render (`ACTION RECOMMENDED`):** `GET /api/auth/dev/latest-otp` đang trả `200` (`otp: null`) vì `NODE_ENV` chưa đặt là `production` trên Render Dashboard.
2. **Google OAuth:** Chưa bật do chưa cấu hình `VITE_GOOGLE_CLIENT_ID` (và `GOOGLE_CLIENT_ID`).
3. **Luồng tạo tài khoản / đặt đơn thật & Socket.IO có đăng nhập:** Không tạo dữ liệu/đơn hàng giả trên Production nên chưa thực hiện checkout thật hoặc mở phiên Socket.IO đã xác thực.
4. **Smart Size calculator & quy đổi `inch`:** Trang chi tiết sản phẩm hiện có bảng `#size-guide`; bộ chuyển `inch` mới đổi tiêu đề cột, chưa quy đổi số đo từ `cm`.

---

## 4. Kết luận

**CORE PRODUCTION DEPLOYMENT: LIVE & OPERATIONAL (WITH FOLLOW-UP ITEMS)**  
Frontend Cloudflare Workers và Backend Render (MongoDB Atlas, Redis Cloud, Cloudinary) đã kết nối và giao tiếp thành công trên Production; toàn bộ GitHub Actions CI (`48287110182`) đã PASS 8/8 jobs. Để đóng hoàn toàn phần bảo mật và Google Login, bạn chỉ cần đặt `NODE_ENV=production` trên Render Dashboard (và thêm `VITE_GOOGLE_CLIENT_ID` nếu bật Google OAuth).
