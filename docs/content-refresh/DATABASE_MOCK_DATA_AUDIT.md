# Database & Mock Data Audit — 404Studio

**Ngày kiểm tra:** 2026-12-09  
**Backend Production:** `https://four04studio-shop.onrender.com`

---

## 1. Phân loại dữ liệu trong Database & Seed

| Nguồn | Phân loại | Trạng thái & Bảo vệ |
| :--- | :--- | :--- |
| MongoDB Atlas Production (`products`: 40, `categories`: 19, `size-charts`: 8) | **Production Data** | Giữ nguyên 100%, không chạy `drop`, không chỉnh sửa hàng loạt. Tất cả đều có `isDemo: false` và ảnh Cloudinary thật. |
| `backend/seed/*.js` (`create-test-users-node.js`, `pages.js`, `seed-demo-catalog.js`, `seed_test_data.js`, v.v.) | **Development / QA Seed** | Đều được bảo vệ bởi `verifyQaSuiteTarget()` hoặc kiểm tra DB `atelier_verite_qa`, không bao giờ chạy trên Production. |
| `frontend/src/test/**`, `backend/src/**/__tests__/**` | **Test Fixtures** | Giữ nguyên 100% cho Vitest, Jest và Playwright E2E. |

---

## 2. Xác minh loại bỏ Mock Data khỏi luồng Production & AI

1. **AI Shopping Assistant (`aiChat.service.js`, `intelligentFallback.service.js`, `aiAgent.service.js`):**
   - Truy vấn trực tiếp `Product`, `ProductVariant`, `Order`, `Voucher` trong MongoDB.
   - Kiểm tra tồn kho thực tế trước khi tư vấn, không tự tạo sản phẩm hoặc xác nhận đơn hàng giả.
2. **AI Admin (`adminAiAgent.service.js`, `businessAnalyst.service.js`):**
   - Thống kê doanh thu, tồn kho, sản phẩm bán chạy từ aggregation thực tế trên `Order`, `OrderItem`, `Product`.
   - Hiển thị Empty State khi chưa có dữ liệu phát sinh.
3. **Storefront Reviews & Promotions:**
   - `CustomerReviewsSection.tsx` lấy review thật từ `/api/reviews/featured` (ẩn section nếu chưa có >= 3 review thật).
   - `PatronReviewsSection.tsx` đã xóa toàn bộ 4 testimonial giả.
   - `PromotionalPopup.tsx` đã tắt poster Black Friday 50% giả.
   - `user.model.js` đã đổi default `avatar_url` sang `/assets/atelier/default-avatar.svg`.
