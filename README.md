# 404Studio — Atelier Vérité E-Commerce Platform

Nền tảng thương mại điện tử thời trang **Atelier Vérité** (React 19 + TypeScript + Vite, Node.js/Express + MongoDB + Redis, và dịch vụ AI).

## Website Production (Live)

- **Storefront Production (Cloudflare Workers):** https://404studio-shop.minhhoanghtm-2004.workers.dev
- **Backend Production API (Render):** https://four04studio-shop.onrender.com/api/health

---

## 1. Khởi chạy nhanh bằng Docker (Đã đóng gói sẵn toàn bộ dữ liệu)

Khi pull repository về, bạn **không cần seed thủ công**. Service `mongo-seed` trong `compose.yaml` sẽ tự động nạp toàn bộ dữ liệu từ `docker/mongo-seed/seed-data.ejson.gz` vào MongoDB ngay lần đầu khởi động (nếu database trống).

### Yêu cầu
- Docker & Docker Compose v2+

### Các bước chạy
```bash
# 1. Clone hoặc pull nhánh main
git clone https://github.com/minhhoanghtm/404Studio-shop.git
cd 404Studio-shop

# 2. Tạo file biến môi trường từ template
cp .env.example .env

# 3. Build và khởi chạy toàn bộ stack (Frontend, Backend, Worker, MongoDB, Mongo Seed, Redis)
docker compose up -d --build
```

Sau khi các container ở trạng thái `healthy` / `completed`:
- **Storefront (Web):** http://localhost:8080
- **Admin Portal:** http://localhost:8080/admin
- **Backend API:** http://localhost:5000/api/health

*(Tùy chọn) Nếu muốn chạy thêm `ai-service`:*
```bash
docker compose --profile ai up -d --build
```

### Reset & nạp lại dữ liệu từ đầu
```bash
docker compose down -v
docker compose up -d --build
```

---

## 2. Tài khoản test theo từng Role (Có sẵn trong Docker DB)

Mỗi role trong hệ thống đều có sẵn 1 tài khoản để bạn đăng nhập và kiểm thử ngay:

| Role | Email | Mật khẩu | Phạm vi kiểm thử |
| :--- | :--- | :--- | :--- |
| **`admin`** | `admin@atelierverite.local` | `TestRole.2026!` | Toàn quyền quản trị (`/admin`, cấu hình hệ thống, phân quyền, sản phẩm, đơn hàng, kho) |
| **`manager`** | `manager@atelierverite.local` | `TestRole.2026!` | Quản lý sản phẩm, danh mục, chiến dịch, đơn hàng, tồn kho và nội dung |
| **`staff`** | `staff@atelierverite.local` | `TestRole.2026!` | Xử lý đơn hàng, hỗ trợ khách hàng và lịch hẹn tư vấn |
| **`customer`** | `customer@atelierverite.local` | `TestRole.2026!` | Mua sắm, giỏ hàng, lịch sử đơn hàng, đánh giá, voucher, yêu thích |

Ngoài ra, dataset còn đi kèm **100 tài khoản khách hàng** (`*.001@atelier-patron.vn` … `*.100@atelier-patron.vn`, mật khẩu chung: `Minhhoang.2004`) gắn đầy đủ lịch sử mua hàng và đánh giá.

---

## 3. Dữ liệu đã đóng gói sẵn trong Docker (`docker/mongo-seed/seed-data.ejson.gz`)

- **Catalog & Media:** `40` sản phẩm, `40` biến thể (`SKU` & tồn kho đồng bộ), `19` danh mục, `8` bảng size, `4` banner, `6` bộ phối đồ (`outfits`), toàn bộ ảnh lưu trên Cloudinary.
- **Nội dung & Khuyến mãi:** `5` bộ sưu tập (`/collections`), `6` bài viết tạp chí (`/journal`), `1` chiến dịch sale đang chạy (`/sale`) với `8` sản phẩm ưu đãi, `3` voucher, `1` bộ FAQ & bảng size hỗ trợ (`/support`).
- **Giao dịch & Đánh giá:** `2,242` đơn hàng, `20,245` chi tiết đơn hàng, `20,241` đánh giá 1–5 sao liên kết đầy đủ `User -> Order -> Product -> Review` (bao gồm 10 sản phẩm ~10,000 lượt bán & ~2,000 đánh giá).
- **Vận hành kho & RBAC:** `3` nhà cung cấp, `3` phiếu nhập kho đã duyệt, `12` biến động kho, `4` vai trò RBAC (`roles`), `4` lịch hẹn salon, `60` yêu thích, `45` user vouchers.

---

## 4. Chạy Local không dùng Docker (Dev Mode)

```bash
npm install
npm --prefix frontend install
npm --prefix backend install
npm run dev
```

*(Cần có MongoDB và Redis đang chạy cục bộ theo cấu hình trong `.env` / `backend/.env`.)*
