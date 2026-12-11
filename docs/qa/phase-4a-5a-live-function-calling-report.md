# Báo cáo Live Function Calling Smoke Test — Pha 4A.5A

- **Ngày thực hiện**: 2026-12-11
- **Nhánh Git**: `qa/automated-test-suite`
- **Trạng thái tổng thể**: **PARTIAL / STOPPED EARLY** *(Chứng minh được chu trình Function Calling ở `CUS-02`, nhưng dừng sớm tại `CUS-04` do chạm hạn mức token ngày `AI_DAILY_TOKEN_BUDGET_EXCEEDED` của tài khoản QA)*

---

## 1. Thống kê ngân sách thực tế

- **Ngân sách cấp cho Pha 4A.5A**: tối đa **12 HTTP requests**
- **Số HTTP requests thực tế đã gửi tới Google Gemini**: **2 / 12** (dừng sớm ở ca thứ 2, còn dư **10** requests)
- **Tổng ngân sách tích lũy toàn đợt QA**: `133` + `2` = **135 lượt**

---

## 2. Kết quả & Phân loại từng ca

| Ca | HTTP Status | Model | Provider Reqs | Fallback | Phân loại chi tiết |
| :--- | :---: | :--- | :---: | :---: | :--- |
| **`CUS-02`** (Giá & sale `#13`) | **200** | `gemini-3.5-flash-lite` | **2** | `false` | **`FUNCTION_CALL_PASS` · `TOOL_EXECUTION_PASS` · `FINAL_ANSWER_FAIL`** |
| **`CUS-04`** (Tồn kho `Kịch bản (a)`) | **429** | `none` *(bị chặn bởi `aiTokenBudget`)* | **0** | `false` *(429 envelope)* | **`PROVIDER_ERROR` (Internal QA User Daily Token Limit)** — `AI_DAILY_TOKEN_BUDGET_EXCEEDED` (`usedToday: 54559`) |
| **`ADM-03`, `ADM-04`, `CUS-13`, `CUS-14`** | **NOT RUN** | — | — | — | Dừng ngay sau `CUS-04` theo điều kiện dừng |

---

## 3. Bằng chứng đầy đủ chu trình Function Calling (`CUS-02`)

1. **User question**: `"Sản phẩm Atelier QA Áo Sơ Mi #13 hiện giá bao nhiêu, có đang giảm giá không?"`
2. **Effective model**: `gemini-3.5-flash-lite` (`v1beta`, `generateContent`)
3. **Function declarations đã gửi (`seq 1`)**: 18 tools (`search_products`, `get_product_details`, `get_product_summary`, `get_product_review_summary`, `start_checkout`, `cancel_checkout`, `add_to_cart`, `get_my_cart`, `check_order_status`, `get_my_orders`, `get_vouchers`, `get_categories`, `get_product_reviews`, `search_knowledge_base`, `get_product_price`, `get_shipping_info`, `get_return_policy`, `consult_size`).
4. **Gemini trả `functionCall` (`seq 1`)**: Có — `name: "get_product_price"`, `args: { "product_id": "Atelier QA Áo Sơ Mi #13" }`.
5. **Validation & Backend tool execution (`16ms`)**: Hợp lệ, `aiAgentService.executeTool("get_product_price", ...)` trả về:
   `{ success: true, product_id: "6b1bd7d7fc6fad1dda3e0206", product_name: "Atelier QA Áo Sơ Mi #13", price_number: 1612500, price_formatted: "1.612.500đ", old_price_number: 2150000, old_price_formatted: "2.150.000đ", is_sale: true, discount_percent: 25 }`
6. **Đối chiếu DB chuẩn**: DB có `Atelier QA Áo Sơ Mi #13`, `new_price: 2150000`, `salePrice: 1612500` — **khớp 100%**.
7. **`functionResponse` gửi lại Gemini (`seq 2`)**: `name: "get_product_price"`, payload đầy đủ `1.612.500đ` / `2.150.000đ` / `-25%`.
8. **Gemini final answer (`seq 2`, `11402ms` tổng)**:
   `"Dưới đây là thông tin giá bán của sản phẩm Atelier QA Áo Sơ Mi #13 tại 404Studio:"`
   - **Phát hiện quan trọng (`FINAL_ANSWER_FAIL`)**: Dù Gemini đã gọi đúng tool và nhận đủ giá `1.612.500đ` qua `functionResponse`, câu trả lời text cuối cùng chỉ dài 1 câu mở đầu (28 completion tokens) và **không nêu số giá cụ thể** (do `buildSystemPrompt` trong `aiChat.service.js` hoặc thói quen sinh câu dẫn ngắn khi không ép nhắc lại số liệu).

---

## 4. Nguyên nhân dừng ở `CUS-04` & Đề xuất cho Pha 4A.5B

1. **Nguyên nhân `CUS-04` 429 (`AI_DAILY_TOKEN_BUDGET_EXCEEDED`)**:
   - Tài khoản test `qa.customer.a@atelier.local` đã tích lũy `54.559` token trong ngày (từ Pha 4A.3B + `CUS-02` = `9.131` tokens), vượt ngưỡng giới hạn token/ngày/user trong `aiTokenBudget.service.js`.
   - Đề xuất: Trong script QA (hoặc reset token QA user trong Redis/DB QA trước khi chạy), dùng tài khoản QA riêng hoặc reset quota QA local trước khi chạy Pha 4A.5B.
2. **Nguyên nhân `CUS-02` `FINAL_ANSWER_FAIL`**:
   - Prompt hệ thống của Customer Stylist cần nhắc rõ: *"Khi trả lời về giá, khuyến mãi, tồn kho, size hoặc voucher từ tool, BẮT BUỘC nêu rõ các con số và mã cụ thể trực tiếp trong câu trả lời bằng văn bản, không chỉ viết câu mở đầu."*

---

**Đã DỪNG tại đây (2/12 requests, 0 sửa code nghiệp vụ, 0 push/merge) chờ bạn duyệt chỉnh prompt nhắc nêu số liệu + reset quota QA user trước khi chạy Pha 4A.5B.**
