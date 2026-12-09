# Asset Sources & Licensing Registry — 404Studio (Atelier Vérité)

**Ngày truy cập & tải về:** 2026-12-09  
**Thư mục lưu trữ tự chủ:** `frontend/public/assets/atelier/`  
**Định dạng:** WebP tối ưu kích thước theo từng khung hiển thị (và 1 file SVG nội bộ).

---

## 1. Bộ ảnh Editorial tự lưu trữ (`frontend/public/assets/atelier/`)

Tất cả ảnh dưới đây được tải từ **Unsplash** (giấy phép thương mại **Unsplash License** — miễn phí sử dụng thương mại và phi thương mại, không yêu cầu ghi công bắt buộc, không watermark), chuyển đổi sang `.webp` ở đúng độ phân giải mục tiêu để tối ưu LCP và loại bỏ phụ thuộc hotlink bên thứ ba.

| Tên file local | Kích thước | Dung lượng | Nguồn gốc (Unsplash Photo ID) | Giấy phép | Mục đích sử dụng |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `hero-editorial-1.webp` | 1920x1152 | 183.0 KB | `https://unsplash.com/photos/photo-1490481651871-ab68de25d43d` | Unsplash License | Hero Slide 1 (Desktop), Index SSR Hero, Journal 01 |
| `hero-editorial-1-mobile.webp` | 900x1350 | 134.3 KB | `https://unsplash.com/photos/photo-1490481651871-ab68de25d43d` | Unsplash License | Hero Slide 1 (Mobile) |
| `hero-editorial-2.webp` | 1920x1152 | 506.2 KB | `https://unsplash.com/photos/photo-1445205170230-053b83016050` | Unsplash License | Hero Slide 2 (Desktop), MegaMenu, Journal 04 |
| `hero-editorial-2-mobile.webp` | 900x1350 | 274.5 KB | `https://unsplash.com/photos/photo-1445205170230-053b83016050` | Unsplash License | Hero Slide 2 (Mobile) |
| `hero-editorial-3.webp` | 1920x1152 | 209.5 KB | `https://unsplash.com/photos/photo-1483985988355-763728e1935b` | Unsplash License | Hero Slide 3 (Desktop), Journal 04 |
| `hero-editorial-3-mobile.webp` | 900x1350 | 157.0 KB | `https://unsplash.com/photos/photo-1483985988355-763728e1935b` | Unsplash License | Hero Slide 3 (Mobile) |
| `collage-womens.webp` | 1200x1028 | 202.3 KB | `https://unsplash.com/photos/photo-1539109136881-3be0616acf4b` | Unsplash License | Asymmetric Collage (Trang phục Nữ), Journal 03 |
| `collage-mens.webp` | 1000x800 | 69.3 KB | `https://unsplash.com/photos/photo-1593030761757-71fae45fa0e7` | Unsplash License | Asymmetric Collage (Âu phục Nam), Journal 05 |
| `collage-accessories.webp` | 1000x750 | 239.1 KB | `https://unsplash.com/photos/photo-1594223274512-ad4803739b7c` | Unsplash License | Asymmetric Collage (Đồ da thủ công) |
| `about-salon.webp` | 1600x900 | 368.7 KB | `https://unsplash.com/photos/photo-1558769132-cb1aea458c5e` | Unsplash License | Trang About, MegaMenu Blog, Journal 02 |
| `mega-tailoring.webp` | 800x600 | 43.4 KB | `https://unsplash.com/photos/photo-1507679799987-c73779587ccf` | Unsplash License | MegaMenu Nam, Journal 01 & 05 |
| `mega-womens.webp` | 800x600 | 57.5 KB | `https://unsplash.com/photos/photo-1509631179647-0177331693ae` | Unsplash License | MegaMenu Nữ, Lookbook, Journal 02 |
| `editorial-portrait.webp` | 1000x1250 | 225.7 KB | `https://unsplash.com/photos/photo-1531746020798-e6953c6e8e04` | Unsplash License | Editorial Final Section, Journal 06 |
| `garment-silk.webp` | 800x1000 | 85.3 KB | `https://unsplash.com/photos/photo-1515886657613-9f3515b0c78f` | Unsplash License | CMS Gallery & Product Adapter fallback |
| `garment-leather.webp` | 800x1000 | 87.0 KB | `https://unsplash.com/photos/photo-1548036328-c9fa89d128fa` | Unsplash License | Lookbook Monolith Leatherworks, Journal 07 |
| `garment-shirt.webp` | 800x1000 | 94.6 KB | `https://unsplash.com/photos/photo-1598033129183-c4f50c736f10` | Unsplash License | Bộ ảnh trang phục chuẩn bị |
| `cloth-study.webp` | 1000x1250 | 108.9 KB | `https://unsplash.com/photos/photo-1566174053879-31528523f8ae` | Unsplash License | ThreeClothStudy fallback, Journal 07 |
| `fallback-garment.webp` | 800x1000 | 65.7 KB | `https://unsplash.com/photos/photo-1539571696357-5a69c17a67c6` | Unsplash License | Ảnh dự phòng thống nhất cho ProductCard, Admin, CMS |
| `default-avatar.svg` | 128x128 | 0.3 KB | Tự thiết kế nội bộ (Atelier Vérité) | Copyright Atelier Vérité | Avatar mặc định trong `user.model.js` |

---

## 2. Ảnh sản phẩm & danh mục trên Production DB

- **40/40 sản phẩm** (`ALV-001`..`ALV-040`) và **19/19 danh mục** trong MongoDB Production đều đã sử dụng ảnh Cloudinary chính chủ (`https://res.cloudinary.com/ms3nkh1y/image/upload/f_auto,q_auto/.../404studio/...`), có biến thể responsive (`w_400`, `w_800`, `w_1200`) và `blurDataURL`.
