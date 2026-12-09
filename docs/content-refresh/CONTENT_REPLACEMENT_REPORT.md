# Content Replacement Report — 404Studio (Atelier Vérité)

**Ngày thực hiện:** 2026-12-09  
**Commit:** `2187ef0`

---

## 1. Tổng hợp số liệu thay thế

- **Số file ảnh WebP tự lưu trữ mới:** 18 file `.webp` + 1 file `default-avatar.svg` tại `frontend/public/assets/atelier/`.
- **Số URL placeholder / hotlink bên ngoài đã xóa khỏi luồng Production:** 35+ tham chiếu (`images.unsplash.com`, `via.placeholder.com`, `cdn.sforum.vn`, `youtube.com/watch?v=dQw4w9WgXcQ`).
- **Số file demo HTML/ảnh không liên quan đã dọn dẹp:** 49 file trong `frontend/public/assets/` (`japanese-tower.html`, `landscape.html`, `spark-badge.html`, `synthralos-halftone.html`, `landing-pages/`, `sketchbook/`, `manus-routes.json`).
- **Số bài viết Journal nguyên bản đã bổ sung:** 7 bài viết chuyên sâu tại `frontend/src/pages/Journal/data/curatedArticles.ts`.
- **Số sản phẩm có thông tin đầy đủ trong Production DB:** 40/40 sản phẩm (`ALV-001`..`ALV-040`) đều có tên, mã SKU, danh mục, mô tả ngắn, mô tả chi tiết, chất liệu, hướng dẫn bảo quản, bảng size, SEO title, meta description và ảnh Cloudinary.

---

## 2. Nội dung đã làm mới theo khu vực

1. **Trang chủ (`HomePage`, `HeroHorizontalSlider`, `AsymmetricBannerCollage`, `EditorialFinalSection`, `SaleCountdownSection`):**
   - Toàn bộ ảnh chuyển sang `/assets/atelier/*.webp` với `width`/`height` cố định và bản riêng cho mobile (`900x1350`).
   - Loại bỏ popup khuyến mãi giả `"Black Friday Sale - Giảm đến 50%"` trong `PromotionalPopup.tsx`.
2. **Tạp chí thời trang (`/journal` & `/journal/:slug`):**
   - Bổ sung 7 bài viết nguyên bản:
     1. *Cách Xây Dựng Tủ Đồ Tối Giản Bền Vững Theo Thời Gian* (`xay-dung-tu-do-toi-gian`)
     2. *Nghệ Thuật Quiet Luxury: Khi Đường Cắt Lên Tiếng Thay Logo* (`nghe-thuat-quiet-luxury`)
     3. *Bí Quyết Phối Màu Trung Tính: Kem, Beige Và Xanh Xô Thơm* (`phoi-mau-trung-tinh-sang-trong`)
     4. *Những Món Đồ Cốt Lõi Cho Tủ Đồ Đương Đại Linh Hoạt* (`nhung-mon-do-cot-loi-tu-do-hien-dai`)
     5. *Hướng Dẫn Phối Đồ Smart Casual Nam: Chuẩn Mực Nhưng Tự Do* (`huong-dan-smart-casual-nam`)
     6. *Cách Chọn Phom Dáng Và Kích Cỡ Chuẩn Khi Mua Sắm Trực Tuyến* (`cach-chon-phom-dang-chuan`)
     7. *Cách Bảo Quản Chất Liệu Cao Cấp Để Trang Phục Bền Đẹp Lâu Dài* (`bao-quan-chat-lieu-cao-cap`)
3. **CMS Page Builder (`BlockRenderer`, `blockLibrary`, `templates`):**
   - Xóa link Rickroll, xóa lưới 4 sản phẩm giả (`18,500,000 ₫`) và mô tả giả `"Giới hạn 20 chiếc trên toàn quốc"`.
4. **Lookbooks (`/lookbooks`):**
   - Xóa danh sách `featuredProducts` giả với giá bịa đặt (`58.5M`, `49.5M`, `68M`) và slug không tồn tại.
5. **Dữ liệu còn thiếu nguồn xác minh:**
   - Trong Production DB, trường `composition` (tỷ lệ phần trăm sợi vải) và `origin` (xuất xứ cụ thể) của một số sản phẩm hiện đang để trống (`""`); chúng tôi **giữ nguyên trống** theo nguyên tắc không tự bịa thông số.
