# 404Studio — Báo Cáo Tổng Kết Triển Khai, Cloudinary & Grafana k6

- **Nhánh Git**: `wip/inventory-receipts`
- **Pull Request**: https://github.com/minhhoanghtm/404Studio-shop/pull/5 (chờ merge vào `main`)
- **Thời gian cập nhật**: 2026-12-08

---

## 1. Tổng hợp công việc đã hoàn thành

### A. Tích hợp Cloudinary Media Storage
- Cài đặt `cloudinary` SDK trong `backend/package.json` và cấu hình đọc `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` từ Backend Environment (`backend/src/configs/cloudinary.config.js`), không hardcode secret.
- Tạo `MediaAsset` (`media_assets`) lưu `secure_url`, `public_id`, `resource_type`, `folder`, `hash`, `variants`, `blurUrl`, đồng thời chặn lưu chuỗi Base64 trên `MediaAsset`, `Product`, `Category`, `Banner`, `Editorial`, `User`, `Review`.
- Phân thư mục Cloudinary theo từng nhóm media (`404studio/products`, `categories`, `banners`, `blog`, `avatars`, `reviews`, `ai/images`, `ai/references`, `ai/videos`, `videos`, `media`).
- Tự động tối ưu `f_auto,q_auto` + responsive `srcSet` trên cả Backend và Frontend (`AtelierImage.tsx`, `cloudinaryUrl.ts`), bổ sung thanh tiến trình upload `%` và upload avatar trong `UserProfileModal.tsx`.
- Kiểm chứng live:
  - `GET /api/upload/health`: `HTTP 200` (`status: "connected"`, `cloudName: "ms3nkh1y"`).
  - Upload thật JPEG & WebP: `HTTP 200` qua CDN `res.cloudinary.com` với `f_auto,q_auto` và bản ghi `MediaAsset` không Base64 (đã dọn asset test sau khi kiểm tra).
- Giữ nguyên toàn bộ `backups/` và `backend/uploads/` local; không chạy migration 387 media cũ.

### B. Tối ưu hiệu năng `cartGet` & Kiểm tra N+1
- `backend/src/modules/carts/cart.service.js` & `cart.repository.js`:
  - Loại bỏ `Cart.findByIdAndUpdate` (`findAndModify:carts`) thừa khi `GET /api/cart` không làm thay đổi `total_items` / `total_price`.
  - Áp dụng `.lean()` và `select` projection cho `Product` & `ProductVariant`.
- Kết quả `perf-harness.mjs` trên staging cô lập (`atelier_verite_perf_staging`):
  - `cartGet`: giảm từ `7` queries xuống `6` queries (bỏ `findAndModify:carts`); ở 300 VUs, `cart p50` giảm từ `2329.10 ms` xuống `1994.33 ms`, throughput tăng `144.23 -> 151.18 req/s`.
  - Không phát hiện N+1 tuyến tính trên `products`, `productDetail`, `categories`, `cartGet`, `campaignBySlug`, `userOrders`, `adminKpi`, `bestForCart` ở quy mô 10 / 100 / 1000 bản ghi.

### C. Tích hợp Grafana k6 (`v0.55.0`)
- Tạo bộ test chuẩn trong `tests/performance/`: `config.js`, `helpers/{http,auth,journey,thresholds,report}.js`, 5 kịch bản `scenarios/{smoke,load,stress,spike,soak}.js`, `README.md` và workflow `.github/workflows/performance-k6.yml`.
- Kết quả chạy **Smoke Test thực tế (`5 VUs`, `15s`)**:
  - `totalRequests = 826`, `failedRequests = 0` (`0%`), `checks = 100%`, `RPS = 52.54 req/s`, `p95 = 350.20 ms` (`< 500ms`).
  - Báo cáo đã lưu tại `tests/performance/reports/smoke-summary.json` và `tests/performance/reports/smoke-report.html` (kèm biểu đồ SVG).

### D. Sửa lỗi CI/CD & Cấu hình Deploy
- Tạo `frontend/vercel.json` cho SPA routing trên Vercel và cập nhật `render.yaml`.
- Sửa các lỗi CI: đồng bộ `backend/package-lock.json` (`npm ci --dry-run` PASS), sửa 5 file test vi phạm `check-hardcoded-ports.mjs` (0 violations), sửa lỗi `tsc -b` và Vitest (`63/63 files, 363/363 tests PASS`), sửa `adminImageGeneration.contract.test.js` và `inventoryHttpRbac.test.js`.

---

## 2. Những hạng mục còn tồn tại / cần thực hiện thủ công
1. **Deploy Production (Render & Vercel)**: Chưa tự deploy vì không có CLI/token Render & Vercel trong môi trường này; đã mở PR #5 (`wip/inventory-receipts -> main`) và chuẩn bị đầy đủ `render.yaml`, `frontend/vercel.json`, `CLOUDINARY_SETUP.md`.
2. **Load / Stress / Spike / Soak (30m) k6 dài hạn**: Chưa chạy full duration trên Staging/Production thật.
3. **Gitleaks Secret Scanner**: Cảnh báo từ các commit lịch sử cũ trước đây trong Git history.

---

## 3. Trạng thái Shutdown An Toàn
- **Điều kiện an toàn**: Không còn tiến trình build/test/server chạy nền; mọi file đã được lưu, commit và push lên `origin/wip/inventory-receipts`.
- **Lệnh thực thi**:
  ```powershell
  shutdown.exe /s /t 60 /c "AI Agent da hoan thanh cong viec. May se tu dong tat sau 60 giay."
  ```
- **Trạng thái**: Chuẩn bị thực thi sau khi commit và push `REPORT.md`.

---

## 4. Cập Nhật Phase 4B, Operational Readiness & Khắc Phục Lỗi (`qa/automated-test-suite`)
- **Nhánh Git**: `qa/automated-test-suite` (baseline commit trước `REPORT.md`: `95ba8ce`)
- **Trạng thái nghiệm thu**: `CONDITIONAL ACCEPTANCE` (đã xử lý toàn bộ lỗi có thể khắc phục `REM-01`..`REM-06`; các blocker ngoài quyền GitHub Admin / external secret vẫn được ghi nhận riêng)
- **Ngân sách AI LIVE**: Giữ nguyên `historicalBaselineRequests = 152`; số lượt gọi LIVE mới trong pha này = `0`
- **Kiểm thử xác minh (commit `95ba8ce`)**:
  - `test:qa:node`: `67/67 PASS`
  - `tests/qa/*.node.test.mjs`: `23/23 PASS`
  - 4 QA Jest suites: `34/34 PASS`
  - Frontend Vitest: `64/64` files (`366/366 PASS`)
  - AI Service tests: `4/4` (`47/47 PASS`)
  - Playwright CI: `8/8 PASS`
  - Grafana k6 smoke: `66 iterations`, `859 reqs` (`p95: 31.75ms`, `0.23%` err)
  - `check-hardcoded-ports`: `1108 files`, `0 violations`
  - `yaml-validate`: `4/4 workflows PASS`

## 5. Quyết Định Shutdown An Toàn (Phase 4B)
- **Lệnh dự kiến**:
  ```powershell
  shutdown.exe /s /t 60 /c "AI Agent da hoan thanh cong viec. May se tu dong tat sau 60 giay."
  ```
- **Trạng thái thực thi**: `SKIPPED_UNVERIFIED_UNSAVED_APPS_AND_WIP` (Bỏ qua lệnh tắt máy để bảo toàn dữ liệu)
- **Lý do**:
  1. Đang có các ứng dụng/tiến trình desktop chạy nền (`Code` / VS Code, `codex`, `node` / `node_repl`) và không thể xác minh bộ đệm chưa lưu trong các ứng dụng này.
  2. Còn các file WIP chưa commit của người dùng trong working tree (`ProductCarouselSection.tsx`, `ai-planning/*`, `frontend/package*.json`, `.impeccable/config.json`).
  3. Theo quy tắc an toàn: *"Không shutdown nếu phát hiện nguy cơ mất dữ liệu chưa lưu"* và *"Nếu không thể xác minh điều kiện an toàn, ghi rõ vào báo cáo và bỏ qua shutdown"*.
