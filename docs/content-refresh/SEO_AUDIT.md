# SEO & Google Indexing Audit — 404Studio (Atelier Vérité)

**Ngày kiểm tra:** 2026-12-09  
**Domain Production:** `https://404studio-shop.minhhoanghtm-2004.workers.dev`

---

## 1. Checklist SEO đã triển khai & xác minh

| Hạng mục | Trạng thái | Chi tiết triển khai |
| :--- | :--- | :--- |
| `robots.txt` | **PASS (Mới tạo)** | `frontend/public/robots.txt` — cho phép crawl storefront công khai, chặn `/admin`, `/account`, `/api`, `/cart`, `/checkout`, `/login`, `/register`, `/search`, trỏ `Sitemap`. |
| `sitemap.xml` | **PASS (Mới tạo)** | `frontend/public/sitemap.xml` — khai báo đầy đủ 15 route công khai chuẩn canonical. |
| Meta Title & Description động | **PASS** | `RouteMetaUpdater.tsx` cập nhật `<title>`, `<meta name="description">`, `<meta name="robots">` theo từng route; `JournalDetailPage.tsx` và `ProductDetail` cập nhật meta riêng. |
| Open Graph & Canonical | **PASS** | Đã bổ sung `og:title`, `og:description`, `og:image`, `<link rel="canonical">` trong `frontend/index.html`. |
| Structured Data (JSON-LD) | **PASS** | `JournalDetailPage.tsx` xuất `BlogPosting` & `BreadcrumbList`; không tạo `AggregateRating` hay `Review` schema giả. |
| Image Optimization & Alt Text | **PASS** | Toàn bộ ảnh editorial dùng WebP tự lưu trữ có `width`/`height` cố định và `alt` tiếng Việt mô tả đúng ngữ cảnh. |
| Broken Links / Demo Pages | **PASS** | Đã xóa ~49 file HTML/ảnh demo không liên quan trong `frontend/public/assets/`. |
