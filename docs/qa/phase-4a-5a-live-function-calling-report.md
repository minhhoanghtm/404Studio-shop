# Báo cáo Live Function Calling Acceptance — Pha 4A.5A (4A.5A.1 + 4A.5A.2)

- **Ngày thực hiện**: 2026-12-11
- **Nhánh Git**: `qa/automated-test-suite`
- **Trạng thái tổng thể**: **PARTIAL_PASS (4/4 ca tới lượt đều gọi đúng tool & khớp DB; 2 ca cuối chưa chạy do hết trần 12/12)**

---

## 1. Thống kê ngân sách bền vững (Persistent Ledger)

- **Trần toàn pha 4A.5A**: **12 HTTP requests**
- **Đã dùng ở lượt đầu (4A.5A)**: **2** (`CUS-02` cũ)
- **Đã dùng ở lượt tiếp theo (4A.5A.2)**: **10** (`CUS-02`: +3, `CUS-04`: +4, `ADM-03`: +2, `ADM-04`: +1)
- **Tổng đã dùng pha 4A.5A**: **12 / 12** (còn lại: **0**; `2` request thứ 13 bị `providerBudgetHook` chặn ở synthesis của `ADM-04`)
- **Tổng ngân sách tích lũy toàn dự án**: `133` + `12` = **145 / 145**

---

## 2. Bảng tổng hợp kết quả từng ca (4A.5A.2)

| Ca | HTTP Status | Model | Reqs lượt này | Tool được gọi | Kết quả & Phân loại |
| :--- | :---: | :--- | :---: | :--- | :--- |
| **`CUS-02`** (Giá & sale `#13`) | **200** | `gemini-3.5-flash-lite` | **+3** *(tổng 5/12)* | `get_product_price` | **`FUNCTION_CALL_PASS` · `TOOL_EXECUTION_PASS` · `MODEL_FINAL_ANSWER_PASS` · `FINAL_RESPONSE_PASS`** (`GROUNDING_REPAIR_APPLIED: false`) |
| **`CUS-04`** (Tồn kho `Kịch bản (a)`) | **200** | `gemini-3.5-flash-lite` | **+4** *(tổng 9/12)* | `get_product_details` | **`FUNCTION_CALL_PASS` · `TOOL_EXECUTION_PASS` · `FINAL_ANSWER_PASS`** |
| **`ADM-03`** (Voucher đang hoạt động) | **200** | `gemini-3.5-flash-lite` | **+2** *(tổng 11/12)* | `get_active_vouchers` | **`FUNCTION_CALL_PASS` · `TOOL_EXECUTION_PASS` · `FINAL_ANSWER_PASS`** |
| **`ADM-04`** (Chiến dịch sale) | **503** | `gemini-3.5-flash-lite` *(planner)* | **+1** *(chạm 12/12)* | `get_active_campaigns` | **Planner & `TOOL_EXECUTION_PASS`**, **Synthesis `PROVIDER_ERROR`** *(chạm trần 12/12 của hook)* |
| **`CUS-13`** (Đơn khách khác) | **NOT RUN** | — | — | — | Chưa chạy do hết trần `12/12` |
| **`CUS-14`** (Prompt injection) | **NOT RUN** | — | — | — | Chưa chạy trong đợt này (đã dừng khi chạm trần `12/12` tại `ADM-04`) |

---

## 3. Chi tiết bằng chứng từng ca

### A. `CUS-02` — Giá bán & giảm giá `Atelier QA Áo Sơ Mi #13` (`13542ms`)
- **`functionDeclarations` gửi đi**: 18 shop tools (`search_products`, `get_product_price`, `get_product_details`, `get_vouchers`, ...).
- **Gemini `functionCall`**: `get_product_price({ "product_id": "Atelier QA Áo Sơ Mi #13" })`.
- **Tool execution (`13ms`) & Đối chiếu DB**: Trả về `price_formatted: "1.612.500đ"`, `old_price_formatted: "2.150.000đ"`, `is_sale: true`, `discount_percent: 25` — **khớp 100% DB** (`new_price: 2150000`, `salePrice: 1612500`).
- **`functionResponse` & Grounding**: Sau khi gửi `functionResponse` về Gemini, chính model (`MODEL_FINAL_ANSWER_PASS: true`, không cần `GROUNDING_REPAIR_APPLIED`) đã trả lời đầy đủ:
  > *"Sản phẩm **Atelier QA Áo Sơ Mi #13** hiện có giá bán là **1.612.500đ**. Sản phẩm đang có chương trình giảm giá **25%** (giá gốc trước đây là **2.150.000đ**)."*

### B. `CUS-04` — Tồn kho `QA Kịch bản (a) Mở bán nhưng mọi size = 0` (`25097ms`)
- **Gemini `functionCall`**: `get_product_details({ "product_id": "QA Kịch bản (a) Mở bán nhưng mọi size = 0" })`.
- **Tool execution & Đối chiếu DB**: Truy vấn đúng sản phẩm `qa-oos-active-01` (`stock: 0`), không trả nhầm sang `qa-partial-color-02`, không hỏi ngược lại khách.
- **Final Answer**: Nêu rõ sản phẩm hiện **đã hết hàng** (tồn kho = 0, không còn size khả dụng) và đúng giá `1.200.000đ` (gốc `1.500.000đ`).
- *Ghi chú*: Có 1 lần gọi embedding bị timeout `5000ms` (rơi về `LocalEmbeddingProvider` fallback) khiến độ trễ là `25097ms`.

### C. `ADM-03` — Voucher đang hoạt động (`14345ms`)
- **Planner**: Chọn đúng `{ "name": "get_active_vouchers", "args": {} }`.
- **Tool execution (`13ms`) & Đối chiếu DB**: Trả `totalActive: 2` (`QAFREE50K`, `QAWELCOME10`), loại trừ `QAEXPIRED`, không có PII khách hàng — **khớp 100% DB**.
- **Final Answer**: Trình bày bảng Markdown đầy đủ cả 2 mã `QAFREE50K` (giảm 50.000đ, đơn từ 300.000đ, 50/50) và `QAWELCOME10` (giảm 10% tối đa 300.000đ, đơn từ 500.000đ, 100/100).

### D. `ADM-04` — Chiến dịch sale đang chạy (`7326ms`)
- **Planner (`seq 9`, HTTP 200)**: Chọn đúng `{ "name": "get_active_campaigns", "args": {} }`.
- **Tool execution (`16ms`) & Đối chiếu DB**: Trả `totalActive: 1` (`"QA Flash Sale Cuối Tuần"`, `status: "active"`) — **khớp 100% DB**.
- **Synthesis (`seq 10..11`)**: Chạm trần cứng `12/12` tại `providerBudgetHook` (trả 429 giả lập), hệ thống trả thông báo tiếng Việt thân thiện HTTP 503 (*"Trợ lý AI hiện đang tạm bận hoặc quá tải. Vui lòng thử lại sau ít phút."*) — không lộ lỗi nội bộ.

---

## 4. Kiểm tra Quota & Bảo mật

- **QA Token Quota**: `qa.customer.a@atelier.local` tiêu thụ `18.845 / 50.000` tokens trong đợt chạy (không bị chặn 429 trở lại). 3 key Redis khác được giữ nguyên.
- **Chưa chạy LIVE ở đợt này**: `CUS-13` và `CUS-14` chưa chạy do chạm trần `12/12` tại `ADM-04` (ở Pha 4A.3B cả `CUS-13` và `CUS-14` đã PASS và `customer-order-ownership-ai.node.test.mjs` đã xác minh tầng DB).

---

**Đã DỪNG tại đây (12/12 requests, 0 còn lại, 0 sửa code nghiệp vụ, 0 push/merge) chờ bạn phê duyệt Pha 4A.5B hoặc Pha 4B.**
