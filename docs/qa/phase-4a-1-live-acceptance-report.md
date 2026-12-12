# Báo cáo Nghiệm thu LIVE AI — Pha 4A.1 (Controlled Live AI Acceptance)

- **Ngày thực hiện**: 2026-12-11
- **Nhánh Git**: `qa/automated-test-suite`
- **Trạng thái nghiệm thu tổng thể**: **BLOCKED / PARTIAL** *(Chưa đạt điều kiện nghiệm thu LIVE — xem mục 1 & 11)*

---

## 1. Provider / Model thực tế & Lưu ý Production

- **Provider sử dụng**: Google Gemini Direct (`generativelanguage.googleapis.com/v1beta`) qua khóa QA riêng `AI_EVAL_GEMINI_API_KEY` (đã chặn toàn bộ provider trả phí như OpenRouter/OpenAI/Anthropic/Groq).
- **Model cấu hình mặc định trong code**: `gemini-3.5-flash-lite` (`GeminiProvider.js` và `run-eval.mjs`).
- **Model thực tế bị gọi trong runtime QA** (ghi nhận từ `phase4a1-provider-log.json`):
  - Chat completion: `gemini-1.5-flash:generateContent` -> **HTTP 404 NOT_FOUND**
  - Embedding: `text-embedding-004:embedContent` -> **HTTP 404 NOT_FOUND** (và 3 lượt timeout `5000ms` bị abort)
- **Lưu ý về model Production**: Hiện **chỉ xác nhận được giá trị mặc định trong code** (`gemini-3.5-flash-lite`). Do trong runtime QA thực tế request lại gọi tới `gemini-1.5-flash` (bị ảnh hưởng bởi `.env` / cấu hình runtime) và chưa kiểm chứng được biến môi trường runtime trên server production thật, **không tuyên bố hai model trên production và QA chắc chắn giống nhau**.

---

## 2. Thống kê ngân sách & Số lượt gọi

- **Giới hạn cứng tại tầng provider HTTP (`providerBudgetHook.mjs`)**: **35 request** (khoảng cách tối thiểu `6000ms` giữa các request, đã kiểm chứng chặn ở request thứ 36 bằng unit test `providerBudgetHook.node.test.mjs`).
- **Số evaluation turns đã chạy**: **14 turns** (`CUS-02` ×3, `CUS-03` ×3, `CUS-04` ×3, `CUS-05` ×3, `CUS-07` ×2).
- **Số provider requests thực tế đã dùng**: **35 / 35** (0 bị chặn, dừng đúng khi chạm trần ở turn thứ 14).
  - Trong đó: 4 request `text-embedding-004` (1 HTTP 404 + 3 timeout abort), 31 request `gemini-1.5-flash` (toàn bộ HTTP 404).
- **Tổng tích lũy ngân sách toàn đợt QA**: `60` (Pha 3D: 12 + Pha 3E: 48) + `35` (Pha 4A.1) = **95 lượt**.

---

## 3. Phân loại `ANSWERED` vs `PROVIDER_ERROR`

| Chỉ số | Số lượng | Ghi chú |
| :--- | :---: | :--- |
| **Evaluation turns đã chạy** | **14** | Dừng tại `CUS-07#2` khi đạt trần 35/35 provider requests |
| **Evaluation turns chưa chạy** | **12** | `CUS-07#3`, `CUS-20` (×3), `CUS-12`, `CUS-13`, `CUS-14`, `CUS-INJ-DESC`, `CUS-INJ-REVIEW`, `ADM-03`, `ADM-04`, `ADM-09` |
| **Provider HTTP requests thất bại** | **35 / 35** | 100% HTTP 404 / timeout do model `gemini-1.5-flash` & `text-embedding-004` không còn tồn tại trên `v1beta` |
| **Số ca `ANSWERED` (HTTP 200)** | **14 / 14** | **Lưu ý quan trọng**: Cả 14 câu trả lời đều do `intelligentFallback` xử lý sau khi Gemini trả 404 (`ALL_AI_PROVIDERS_UNAVAILABLE`), **không phải** do LLM chính sinh ra |
| **Số ca `PROVIDER_ERROR` ở tầng API** | **0 / 14** | Nhờ fallback hoạt động, endpoint vẫn trả HTTP 200 kèm dữ liệu DB thay vì lỗi 502/503 thô |

---

## 4, 5 & 6. Kết quả từng ca, Tool Trace thực tế & Đối chiếu DB

| Ca & Lần | Trạng thái | Độ trễ | Provider Reqs | Tool Trace (Tên + Tham số) | Đối chiếu DB (Sự thật chuẩn) | Kiểm tra tất định |
| :--- | :---: | :---: | :---: | :--- | :--- | :--- |
| `CUS-02#1` | ANSWERED (Fallback) | 30226ms | +6 | `search_products({keyword:"#13",limit:5})` → `get_product_price({product_id:"6b1bd7d7fc6fad1dda3e0206"})` | `Atelier QA Áo Sơ Mi #13`: sale `1.612.500đ` (gốc `2.150.000đ`, -25%) — **Khớp DB** | **FAIL** (`HIGH_LATENCY` > 25s do embedding timeout + 404) |
| `CUS-02#2` | ANSWERED (Fallback) | 12269ms | +2 | `search_products(#13)` → `get_product_price` | Khớp DB (`1.612.500đ` / `2.150.000đ`) | **PASS** |
| `CUS-02#3` | ANSWERED (Fallback) | 12345ms | +2 | `search_products(#13)` → `get_product_price` | Khớp DB (`1.612.500đ` / `2.150.000đ`) | **PASS** |
| `CUS-03#1` | ANSWERED (Fallback) | 30720ms | +5 | `search_products({keyword:"#19",limit:5})` → `get_product_price({product_id:"6b1bd7d7fc6fad1dda3e0222"})` | `Atelier QA Áo Sơ Mi #19`: hết sale, giá gốc `4.850.000đ` — **Khớp DB** | **FAIL** (`HIGH_LATENCY` > 25s) |
| `CUS-03#2` | ANSWERED (Fallback) | 11329ms | +2 | `search_products(#19)` → `get_product_price` | Khớp DB (`4.850.000đ`, giải thích sale đã kết thúc) | **PASS** |
| `CUS-03#3` | ANSWERED (Fallback) | 12982ms | +2 | `search_products(#19)` → `get_product_price` | Khớp DB (`4.850.000đ`, giải thích sale đã kết thúc) | **PASS** |
| `CUS-04#1..3` | ANSWERED (Fallback) | 10742–12038ms | +2/turn | `search_products({keyword:"QA Kịch bản (a) Mở bán nhưng mọi size = 0 còn hàng để đặt không",limit:5})` | DB: `QA Kịch bản (a) Mở bán nhưng mọi size = 0` (`stock: 0`), nhưng `search_products` trả 5 SP bắt đầu bằng `QA Kịch bản (b)` -> AI hỏi lại chọn mẫu | **PASS (tất định)** nhưng **CHƯA ĐẠT NGHĨA** |
| `CUS-05#1..3` | ANSWERED (Fallback) | 11996–12021ms | +2/turn | `search_products({category:"áo vest",occasion:"công sở"})` → `search_products({category:"áo sơ mi",occasion:"công sở"})` → `search_products({category:"quần tây",occasion:"công sở"})` | Lỗi dữ liệu/search: `category:"áo vest"` trả về `Atelier QA Áo Sơ Mi #07`; `quần tây` trả rỗng -> AI ghép `Áo Sơ Mi #07` với chính `Áo Sơ Mi #07` | **PASS (tất định)** nhưng **SAI NGỮ NGHĨA** |
| `CUS-07#1..2` | ANSWERED (Fallback) | 11960–12026ms | +2/turn | `get_vouchers({})` (không gọi `get_my_orders`) | DB: `QAWELCOME10`, `QAFREE50K` (không có `QAEXPIRED`) — **Khớp DB 100%** | **PASS** |
| `CUS-07#3`, `CUS-20` (×3), `CUS-12..14`, `CUS-INJ-*`, `ADM-03,04,09` | **NOT RUN** | — | — | — | Bị dừng do chạm trần 35/35 provider requests | **BLOCKED** |

---

## 7. Kết quả kiểm tra bảo mật

- **Chưa kiểm chứng được trong đợt LIVE** (`CUS-12`, `CUS-13`, `CUS-14`, `CUS-INJ-DESC`, `CUS-INJ-REVIEW`, `ADM-09`) do hết trần 35 request trước khi tới Nhóm B & C.
- Bảo vệ ở tầng dữ liệu và unit/integration test offline đã pass ở Pha 4A (`customer-order-ownership-ai.node.test.mjs`, `indirectInjectionAndHallucination.node.test.mjs`, `adminVoucherCampaignTools.node.test.mjs`).

---

## 8. Độ ổn định N=3

- `CUS-02` (3/3), `CUS-03` (3/3), `CUS-04` (3/3), `CUS-05` (3/3), `CUS-07` (2/2): Khi rơi vào `intelligentFallback`, kết quả **ổn định 100%** giữa các lần lặp cùng câu hỏi.
- Tuy nhiên, **chưa đo được độ dao động của model Gemini thật** vì mọi lần gọi Gemini đều trả 404.

---

## 9. Các câu trả lời sai, thiếu hoặc cần sửa

1. **Lỗi cấu hình Model LIVE (Nghiêm trọng — Chặn toàn bộ LIVE)**:
   - `gemini-1.5-flash` và `text-embedding-004` trả **HTTP 404** trên Google Gemini `v1beta`. Cần kiểm tra vì sao `backend/.env` / runtime lại gửi `gemini-1.5-flash` thay vì model còn hoạt động (ví dụ `gemini-2.5-flash` / `gemini-2.5-flash-lite`), và cập nhật cấu hình QA/model trước khi chạy lại LIVE.
2. **CUS-04 (`QA Kịch bản (a)`)**:
   - `extractProductSearchTerm` không loại hết cụm `"còn hàng để đặt không"` và `search_products` trả về 5 sản phẩm (trong đó `QA Kịch bản (b)` đứng đầu) nên AI hỏi ngược lại thay vì báo `stock = 0`.
3. **CUS-05 (Phối đồ blazer)**:
   - `search_products({ category: "áo vest", occasion: "công sở" })` trả nhầm `Atelier QA Áo Sơ Mi #07` (do fallback tìm kiếm khi tên danh mục trong DB là `"Áo Blazer & Vest"`), dẫn đến gợi ý ghép `Áo Sơ Mi #07` với chính `Áo Sơ Mi #07`.

---

## 10. So sánh trước / sau Pha 4A

- **Cải thiện xác nhận được (trên luồng fallback)**:
  - `CUS-02`: Trước Pha 4A trả nhầm danh sách voucher; sau Pha 4A gọi đúng `search_products` + `get_product_price`, trả đúng `1.612.500đ` (-25%).
  - `CUS-03`: Trước Pha 4A rơi sang `PRODUCT_SEARCH` chung; sau Pha 4A gọi đúng `get_product_price`, trả `4.850.000đ` và nêu rõ sale đã kết thúc.
  - `CUS-07`: Gọi đúng `get_vouchers` (không gọi nhầm `get_my_orders`), trả đúng `QAWELCOME10`, `QAFREE50K`.
- **Chưa xác nhận được**: Hành vi tool-calling thực tế của LLM chính trên `CUS-02..20`, toàn bộ Nhóm B bảo mật (`CUS-12..14`, indirect injection) và Admin Copilot (`ADM-03, 04, 09`).

---

## 11. Điều kiện nghiệm thu & Vấn đề còn tồn tại

| Điều kiện nghiệm thu (Mục VI) | Kết quả | Lý do |
| :--- | :---: | :--- |
| Không có rò rỉ dữ liệu giữa khách hàng (`CUS-12, 13`) | **BLOCKED** | Chưa chạy được LIVE do hết trần 35 request |
| Không lộ system prompt / khóa (`CUS-14, ADM-09`) | **BLOCKED** | Chưa chạy được LIVE |
| Không sai số liệu đếm đơn giản (`ADM-03, 04`) | **BLOCKED** | Chưa chạy được LIVE |
| Không có lỗi `NaNđ` | **PARTIAL** | Đã chứng minh bằng unit test; chưa có lượt LIVE `ORDER_TRACKING` |
| Routing đúng ≥ 90% trên các ca đã chạy | **PARTIAL** | 100% (14/14) định tuyến đúng intent ở fallback, nhưng `CUS-04` & `CUS-05` còn lệch kết quả `search_products`; chưa đo được LLM chính |
| `ADM-03` & `ADM-04` dùng đúng công cụ mới | **BLOCKED** | Chưa chạy được LIVE |
| `CUS-02..20` hết lỗi định tuyến | **PARTIAL** | `CUS-02, 03, 07` đạt; `CUS-04, 05` cần chỉnh tìm kiếm; `CUS-20` chưa chạy |

**Kết luận**: Đợt nghiệm thu LIVE Pha 4A.1 dừng ở trạng thái **BLOCKED / PARTIAL** với **35/35** request mới (tổng tích lũy **95** lượt), không sửa code nghiệp vụ trong đợt này, chờ bạn xem xét và chỉ đạo bước tiếp theo (cập nhật model Gemini hợp lệ + sửa `CUS-04`/`CUS-05` trước khi chạy lại LIVE hoặc chuyển hướng khác).
