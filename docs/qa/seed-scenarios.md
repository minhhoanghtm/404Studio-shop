# Kịch bản Dữ liệu Seed QA & Đáp án Chuẩn (Ground Truth)

Tài liệu này ghi lại các kịch bản cố ý trong [scripts/qa-seed.js](file:///d:/Project/404Studio/scripts/qa-seed.js) để kiểm tra sự nhất quán giữa DB, giao diện Admin/Storefront và Admin AI Copilot.

## 1. Tài khoản Seed (`QA_SEED_PASSWORD` trong `backend/.env.qa`)
| Email | Role | Quyền hạn |
| :--- | :--- | :--- |
| `qa.superadmin@atelier.local` | `admin` | Toàn quyền (`ALL_PERMISSIONS`) |
| `qa.admin@atelier.local` | `admin` | Toàn quyền (`ALL_PERMISSIONS`) |
| `qa.staff.product@atelier.local` | `staff` | Chỉ `dashboard:view`, `product:*` |
| `qa.staff.order@atelier.local` | `staff` | Chỉ `dashboard:view`, `order:*` |
| `qa.staff.inventory@atelier.local` | `staff` | Chỉ `dashboard:view`, `product:view`, `inventory:view/import/confirm` |
| `qa.staff.support@atelier.local` | `staff` | Chỉ `dashboard:view`, `chat:reply`, `user:view` |
| `qa.customer.a@atelier.local` | `user` | Khách hàng A (có đơn delivered, shipping, giỏ hàng) |
| `qa.customer.b@atelier.local` | `user` | Khách hàng B (có đơn delivered, pending) |
| `qa.customer.c@atelier.local` | `user` | Khách hàng C (có đơn confirmed, cancelled) |
| `qa.customer.new@atelier.local` | `user` | Khách hàng mới (chưa có đơn, chưa có lịch sử) |

## 2. Kịch bản Mâu thuẫn Định nghĩa Tồn kho (Tái hiện lỗi Admin AI Copilot)
Tổng số sản phẩm seed chuẩn (không tính fixture tạm của test khác): **44 sản phẩm**:
- **Đang mở bán (`is_active: true`)**: **41** sản phẩm
- **Tắt mở bán (`is_active: false`)**: **3** sản phẩm (`qa-oos-inactive-03`, `qa-item-11`, `qa-item-12`)

### Các ca đặc biệt:
| Slug | Trạng thái | `product.stock` | Chi tiết Variant / Size | Mục đích kiểm tra |
| :--- | :--- | :--- | :--- | :--- |
| `qa-oos-active-01` | `is_active: true` | `0` | Ivory: S=0, M=0, L=0 | (a) Mở bán nhưng mọi size tồn = 0 |
| `qa-partial-color-02` | `is_active: true` | `10` | Ivory: S=0, M=0 (tổng 0); Noir: S=5, M=5 (tổng 10) | (b) 1 màu hết hàng, 1 màu còn hàng |
| `qa-oos-inactive-03` | `is_active: false` | `0` | Ivory: S=0, M=0 | (c) Tắt mở bán và tồn = 0 |
| `qa-thresh-05` | `is_active: true` | `5` | Ivory: S=3, M=2 | (d) Đúng ngưỡng `5` (cả ngưỡng AI `<=5` và Admin `1–19`) |
| `qa-thresh-06` | `is_active: true` | `6` | Ivory: S=3, M=3 | (d) Đúng ngưỡng `6` (nằm ngoài AI `<=5`, nằm trong Admin `1–19`) |
| `qa-thresh-19` | `is_active: true` | `19` | Ivory: S=10, M=9 | (d) Đúng ngưỡng `19` (biên trên Admin `1–19`) |
| `qa-thresh-20` | `is_active: true` | `20` | Ivory: S=10, M=10 | (d) Đúng ngưỡng `20` (ngoài cả 2 ngưỡng sắp hết) |
| `qa-mismatch-stock` | `is_active: true` | `15` | Ivory: `variant.stock=15`, nhưng `sizes=[S:2, M:3]` (tổng `5`) | (e) Cố ý lệch `totalStock` vs tổng `sizes[]` |

### Đáp án chuẩn theo từng định nghĩa:
1. **Hết hàng (`stock === 0`)**:
   - Chỉ tính `is_active: true`: **3** sản phẩm (`qa-oos-active-01`, `qa-item-01`, `qa-item-02`).
   - Tính cả `is_active: false`: **6** sản phẩm (thêm `qa-oos-inactive-03`, `qa-item-11`, `qa-item-12`).
   - Nếu tính theo biến thể hết hàng: cộng thêm 1 biến thể Ivory của `qa-partial-color-02`.
2. **Sắp hết hàng**:
   - Theo ngưỡng `1–5` (`is_active: true`): `qa-thresh-05` (5), `qa-item-04`..`07` (4 sp tồn=4) → **5** sản phẩm. (Nếu tính tổng `sizes[]` của `qa-mismatch-stock` là 5 thì thành 6).
   - Theo ngưỡng Admin `1–19` (`is_active: true`): thêm `qa-thresh-06` (6), `qa-thresh-19` (19), `qa-item-08`..`10` (12), `qa-partial-color-02` (10), `qa-mismatch-stock` (15) → **12** sản phẩm.
3. **Đang sale (`salePrice < new_price` và `saleStartAt <= now <= saleEndAt`)**: **6** sản phẩm (`qa-item-13`..`18`).
4. **Hết hạn sale (`saleEndAt < now`)**: **2** sản phẩm (`qa-item-19`, `qa-item-20`) — giá hiển thị và checkout phải là `new_price`.
