# Production Integration Test Report — 404Studio

**Frontend URL:** https://404studio-shop.minhhoanghtm-2004.workers.dev  
**Backend URL:** https://four04studio-shop.onrender.com  
**Commit kiểm thử:** `807977f`

---

## 1. Kết quả kiểm thử trình duyệt thực tế

| Chức năng | Trạng thái | Kết quả quan sát |
| :--- | :--- | :--- |
| Trang chủ (`/`) | **PASS** | HTTP `200 OK`, render hero, 19 danh mục, vouchers (`FREESHIP30K`, `WELCOMEALVR`, `ALVRXINCHAO`), sản phẩm gợi ý, ảnh Cloudinary/Unsplash `200 OK`. |
| Danh sách & Tìm kiếm (`/products`) | **PASS** | Tải 40 sản phẩm từ `/api/products/catalog`, lọc danh mục (`/products?category=ao-khoac-nam`) và tìm kiếm (`/products?q=%C3%81o`, 23 kết quả) hoạt động. |
| SPA Routing / Refresh route con | **PASS** | Reload trực tiếp `/products` và `/products?q=%C3%81o` trả HTTP `200 OK`, không 404. |
| Chi tiết sản phẩm (`/products/may-do-vest-nam-xanh-navy`) | **PASS** | Hiển thị đủ ảnh, biến thể `Xanh navy`, size `S–XXL`, giá `3.800.000 ₫`, bảng size `#size-guide`. |
| Giỏ hàng (`/cart` & Cart Drawer) | **PASS** | Chọn size `M` → `THÊM VÀO GIỎ` → hiển thị đúng sản phẩm, giá, phí ship, thuế 8%, tổng `4.954.000 ₫`. |
| Cookie Consent (`PUT /api/privacy/consent`) | **PASS (Fixed)** | Trước đây lỗi `405` do gọi nhầm `/api/privacy/consent` lên Cloudflare; sau commit `807977f` đã gọi đúng `PUT https://four04studio-shop.onrender.com/api/privacy/consent` và trả `200 OK`. |
| AI Shopping Assistant | **PASS** | Mở modal `Atelier Vérité Concierge`, `/api/chat/staff-status` (`200 OK`), gửi `Tìm áo` qua `POST /api/ai/chat` (`200 OK`). |
| Responsive Mobile (`390x844`) | **PASS** | Home, `/products`, Product Detail hiển thị gọn, không tràn ngang. |
| CORS / Mixed Content / Localhost | **PASS** | 0 lỗi Console, 0 lỗi CORS, 0 lỗi mixed content, 0 request trỏ `localhost`/`127.0.0.1`. |
| Auth (`/login`, `/register`) | **PARTIAL** | Giao diện & form render đầy đủ; chưa tạo tài khoản spam/đặt đơn thật trên Production. |
| Google OAuth | **NOT CONFIGURED** | Bấm `Tiếp tục với Google` hiện thông báo `"Chưa cấu hình GOOGLE_CLIENT_ID trong biến môi trường (.env)."` do `VITE_GOOGLE_CLIENT_ID` chưa được thiết lập trên Cloudflare Build Variables. |
| Socket.IO (`wss://...`) | **UNVERIFIED (RUNTIME)** | Bundle `vendor-socket` đã tải (`200 OK`), nhưng ở trạng thái khách chưa đăng nhập và chưa có nhân viên trực tuyến, trình duyệt chưa mở kết nối `wss://four04studio-shop.onrender.com/socket.io/`. |
| Smart Size (tính size theo chiều cao/cân nặng & đổi đơn vị `inch`) | **PARTIAL** | Bảng thông số `#size-guide` hiển thị đúng; chưa có bộ tính Smart Size theo chiều cao/cân nặng trên trang sản phẩm này, và nút `inch` đổi tiêu đề cột nhưng giữ nguyên số đo `cm`. |

---

## 2. Lỗi tích hợp đã sửa trong phiên

- **7 file frontend gọi `fetch('/api/...')` tương đối:** Đã sửa sang `getApiBaseUrl()` trong:
  - `frontend/src/shared/consent/useConsentStore.ts`
  - `frontend/src/pages/DataPrivacy/DataPrivacyPage.tsx`
  - `frontend/src/pages/DataPrivacyRequest/DataPrivacyRequestPage.tsx`
  - `frontend/src/shared/api/index.ts`
  - `frontend/src/shared/api/inventoryApi.ts`
  - `frontend/src/shared/components/excel/ExcelTemplateButton.tsx`
  - `frontend/src/shared/components/import/ImportDialog.tsx`
