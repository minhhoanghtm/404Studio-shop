# Render Backend Deployment Report — 404Studio

**Service Name:** `404Studio-shop` (`srv-dcc38s40916s73eh8d9g`)  
**Backend URL:** https://four04studio-shop.onrender.com  
**Active Deploy:** `dep-dccj1hs9v7es73cvqc2g` (commit `8f34c62`, status: **Live**)

---

## 1. Trạng thái Health & Services (Verified Live)

| Endpoint | HTTP Status | Response Summary |
| :--- | :--- | :--- |
| `GET /api/health/liveness` | `200 OK` | `{"status":"UP"}` |
| `GET /api/health` | `200 OK` | `{"status":"OK","services":{"mongodb":"connected","redis":"connected","cloudinary":"connected"}}` |
| `GET /api/products?limit=2` | `200 OK` | Trả danh sách sản phẩm thật kèm ảnh Cloudinary |
| `GET /api/categories` | `200 OK` | Trả 19 danh mục thật kèm ảnh Cloudinary |
| `GET /api/size-charts` | `200 OK` | Trả bảng size chuẩn (Áo nam/nữ, Quần nam/nữ, Váy đầm, Giày, Phụ kiện) |
| `OPTIONS /api/products` (Origin Cloudflare) | `204 No Content` | `Access-Control-Allow-Origin: https://404studio-shop.minhhoanghtm-2004.workers.dev`, `Access-Control-Allow-Credentials: true` |

---

## 2. Cấu hình Environment & Lưu ý bảo mật

- **`FRONTEND_URL`:** `https://404studio-shop.minhhoanghtm-2004.workers.dev` (đã xác nhận trên Render Dashboard).
- **`CORS_ORIGINS`:** `https://404studio-shop.minhhoanghtm-2004.workers.dev` (đã xác nhận trên Render Dashboard & qua `OPTIONS` preflight).
- **MongoDB Atlas, Redis Cloud & Cloudinary:** Đều ở trạng thái `connected` trên `/api/health`.
- **Phát hiện cần lưu ý (`NODE_ENV`):** `GET https://four04studio-shop.onrender.com/api/auth/dev/latest-otp` hiện trả `200 OK` (`{"success":true,"otp":null}`) thay vì `404`. Theo [auth.route.js](file:///d:/Project/404Studio/backend/src/modules/auth/auth.route.js#L76), route dev này chỉ tắt khi `process.env.NODE_ENV === "production"`. Khuyến nghị đặt `NODE_ENV=production` trên Render Dashboard Environment và redeploy.
