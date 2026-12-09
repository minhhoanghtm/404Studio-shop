# Deployment Report — Content & Asset Refresh (404Studio)

**Ngày hoàn tất:** 2026-12-09  
**Frontend Production URL:** https://404studio-shop.minhhoanghtm-2004.workers.dev  
**Backend Production URL:** https://four04studio-shop.onrender.com  
**Commit code & assets mới nhất:** `2187ef0`  
**GitHub Actions CI Run:** `48344821755` (**8/8 jobs PASS**)

---

## 1. Trạng thái triển khai

- **Cloudflare Workers (`404studio-shop`):** Đã tự động build & deploy từ `main` (`2187ef0`), phục vụ 173 file tĩnh trong `frontend/dist` (bao gồm 18 ảnh `.webp` + 1 `default-avatar.svg` tại `/assets/atelier/`, `robots.txt`, `sitemap.xml`), không sourcemap, không trang demo HTML dư thừa.
- **Render Backend (`404Studio-shop`):** Đang chạy ổn định (`mongodb: connected`, `redis: connected`, `cloudinary: connected`).
- **Dữ liệu Production:** Không xóa, không drop, không ghi đè dữ liệu khách hàng/sản phẩm/đơn hàng thật.

---

## 2. Tóm tắt thay đổi chính

1. **Tài sản hình ảnh tự chủ:** Tải, chuẩn hóa `.webp` và lưu 18 ảnh editorial + `default-avatar.svg` tại `frontend/public/assets/atelier/`; thay thế toàn bộ URL placeholder/hotlink (`images.unsplash.com`, `via.placeholder.com`, `cdn.sforum.vn`) trong code Production.
2. **Dọn dẹp nội dung mock & demo:** Xóa 49 file demo HTML/ảnh không liên quan trong `frontend/public/assets/`; xóa link Rickroll trong `blockLibrary.ts`, xóa review giả trong `PatronReviewsSection.tsx`, xóa popup Black Friday giả trong `PromotionalPopup.tsx`, xóa `featuredProducts` giả trong `LookbooksPage.tsx` và `BlockRenderer.tsx`.
3. **Nội dung Journal nguyên bản:** Bổ sung 7 bài viết thời trang chuyên sâu tại `frontend/src/pages/Journal/data/curatedArticles.ts`.
4. **SEO cơ bản:** Bổ sung `robots.txt`, `sitemap.xml`, `og:title`/`og:description`/`og:image` và `<link rel="canonical">`.

---

## 3. Khuyến nghị tiếp theo (không chặn phát hành)

- Đặt `NODE_ENV=production` trên Render Dashboard để đóng route `/api/auth/dev/latest-otp`.
- Bổ sung `VITE_GOOGLE_CLIENT_ID` (Cloudflare) và `GOOGLE_CLIENT_ID` (Render) nếu muốn bật Google Login.
- Bổ sung trường `composition` / `origin` cho sản phẩm trong Admin khi có thông số xác thực từ nhà cung cấp.
