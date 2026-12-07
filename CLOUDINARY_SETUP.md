# Hướng Dẫn Cấu Hình Cloudinary Cho 404 Studio / Atelier Vérité

Tài liệu này hướng dẫn Admin lấy thông tin xác thực Cloudinary, cấu hình cho môi trường Local (`backend/.env`) và Production (**Render**), kiểm tra kết nối và kiểm thử upload ảnh/video.

> **Lưu ý bảo mật:**
> - **Tuyệt đối không** chia sẻ `CLOUDINARY_API_SECRET` lên chat, GitHub, hoặc đưa vào biến `VITE_*` của Frontend.
> - Backend đọc biến môi trường theo thứ tự ưu tiên: `process.env` > `backend/.env` > `.env` (file `backend/src/configs/env.bootstrap.js`).

---

## 1. Cách lấy Cloud Name
1. Đăng nhập vào [Cloudinary Console](https://console.cloudinary.com/).
2. Tại trang **Dashboard** (hoặc **Programmable Media -> Dashboard**), nhìn mục **Product Environment Credentials**.
3. Sao chép giá trị **Cloud Name** (ví dụ: `dxyz123abc`).

## 2. Cách lấy API Key
1. Trong cùng mục **Product Environment Credentials** (hoặc vào **Settings -> Access Keys**).
2. Sao chép giá trị **API Key** (chuỗi số, ví dụ: `123456789012345`).

## 3. Cách lấy API Secret
1. Ngay bên dưới **API Key**, nhấn biểu tượng **con mắt (Reveal)** hoặc nút **Copy** tại dòng **API Secret**.
2. Lưu giữ cẩn thận và chỉ dán trực tiếp vào file `.env` của Backend hoặc Environment Variables trên Render.

---

## 4. Vị trí điền trong `backend/.env`
Mở file `backend/.env`, tìm 3 dòng cuối đã được chuẩn bị sẵn và điền giá trị thật vào sau dấu `=`:

```env
# Cloudinary Media Storage
CLOUDINARY_CLOUD_NAME=your_cloud_name
CLOUDINARY_API_KEY=your_api_key
CLOUDINARY_API_SECRET=your_api_secret
```

*(Không thêm dấu ngoặc kép hay khoảng trắng thừa; sau khi lưu, khởi động lại server Backend).*

---

## 5. Cách cấu hình trên Render
File `render.yaml` đã khai báo sẵn 3 biến với `sync: false` cho service `atelier-verite-backend`. Trên **Render Dashboard**:
1. Chọn service **`atelier-verite-backend`**.
2. Vào tab **Environment** -> **Environment Variables**.
3. Thêm/cập nhật 3 biến:
   - `CLOUDINARY_CLOUD_NAME` = `<Cloud Name của bạn>`
   - `CLOUDINARY_API_KEY` = `<API Key của bạn>`
   - `CLOUDINARY_API_SECRET` = `<API Secret của bạn>`
4. Nhấn **Save Changes** (Render sẽ tự redeploy service Backend).

---

## 6. Cách kiểm tra kết nối
Sau khi khởi động lại Backend (local hoặc Render), gọi endpoint Health Check:

- `GET /api/upload/health` (hoặc `http://127.0.0.1:5000/api/upload/health`)

Kết quả theo từng trạng thái:
- **Chưa cấu hình credentials**:
  ```json
  { "success": true, "data": { "configured": false, "status": "not_configured", "message": "..." } }
  ```
- **Credentials hợp lệ**:
  ```json
  { "success": true, "data": { "configured": true, "status": "connected", "cloudName": "<cloud_name>" } }
  ```
- **Credentials sai / lỗi kết nối (HTTP 503)**:
  ```json
  { "success": false, "data": { "configured": true, "status": "error", "cloudName": "<cloud_name>", "message": "..." } }
  ```

*(Ngoài ra `GET /api/health` cũng hiển thị `services.cloudinary`.)*

---

## 7. Cách kiểm thử upload ảnh & video
1. Đăng nhập tài khoản Admin trên Frontend (ví dụ: `khongcotien.2023@gmail.com`).
2. Thực hiện upload thử nghiệm qua giao diện Admin:
   - **Sản phẩm**: Trang Tạo/Sửa Sản Phẩm -> tải lên 1 ảnh JPEG/WebP (`type=product`, thư mục `404studio/products`).
   - **Danh mục**: Trang Quản Lý Danh Mục -> tải lên ảnh (`type=category`, thư mục `404studio/categories`).
   - **Banner / Chiến dịch**: Trang Quản Lý Chiến Dịch / Page Builder -> tải lên ảnh (`type=banner`, thư mục `404studio/banners`).
   - **Avatar**: Modal Hồ Sơ Cá Nhân -> nhấn icon camera để đổi avatar (`type=avatar`, thư mục `404studio/avatars`).
   - **Video**: Gọi `POST /api/upload/video` (field `video`, file MP4 <= 50MB, thư mục `404studio/videos`).
3. Xác minh:
   - URL trả về bắt đầu bằng `https://res.cloudinary.com/<cloud_name>/.../f_auto,q_auto/...`
   - Ảnh/video mở được trực tiếp trên trình duyệt qua CDN.
   - Collection `media_assets` trong MongoDB có bản ghi chứa `secure_url`, `public_id`, `folder`, `width`, `height`, `bytes` và **không chứa chuỗi Base64**.
