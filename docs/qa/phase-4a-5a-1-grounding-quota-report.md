# Báo cáo Sửa lỗi Grounding & Quota QA — Pha 4A.5A.1

- **Ngày thực hiện**: 2026-12-11
- **Nhánh Git**: `qa/automated-test-suite`
- **Số request LIVE Gemini API**: **0** (không dùng thêm ngân sách LIVE, không xóa recordings, không sửa production)

---

## 1. Nhiệm vụ 1 — Sửa lỗi `CUS-02` Final Answer Grounding

- **Nguyên nhân gốc**: Rule #2 trong [systemPrompt.js](file:///d:/Project/404Studio/backend/src/modules/communication/aiChat/prompts/systemPrompt.js) từng dặn AI *"CHỈ CẦN viết một câu giới thiệu ngắn gọn"* vì UI có Product Cards, khiến Gemini sau khi nhận `functionResponse` từ `get_product_price` chỉ trả `"Dưới đây là thông tin giá bán của sản phẩm Atelier QA Áo Sơ Mi #13 tại 404Studio:"` mà bỏ sót `1.612.500đ` / `-25%`.
- **Giải pháp đã triển khai**:
  1. Cập nhật Rule #2 trong [systemPrompt.js](file:///d:/Project/404Studio/backend/src/modules/communication/aiChat/prompts/systemPrompt.js): phân biệt rõ danh sách gợi ý (`search_products`) với câu hỏi số liệu trực tiếp (`get_product_price`, `get_product_details`, `get_vouchers`, `get_my_orders`, `check_order_status`), bắt buộc AI nêu đầy đủ giá, % giảm, tồn kho/size và mã voucher trong văn bản.
  2. Tạo [toolResultGrounder.js](file:///d:/Project/404Studio/backend/src/modules/communication/aiChat/utils/toolResultGrounder.js) (`ensureToolResultGrounding`) tích hợp vào [aiChat.service.js](file:///d:/Project/404Studio/backend/src/modules/communication/aiChat/aiChat.service.js): kiểm tra tất định câu trả lời cuối của Gemini so với `collectedToolExecutions`; nếu model bỏ sót giá bán, trạng thái tồn kho/size hoặc mã voucher từ tool result thì tự động bổ sung câu grounded chính xác từ dữ liệu có cấu trúc (không bịa đặt).

---

## 2. Nhiệm vụ 2 — Kiểm tra & Reset Quota tài khoản QA (`CUS-04`)

- **Cơ chế quota** ([aiTokenBudget.service.js](file:///d:/Project/404Studio/backend/src/modules/communication/aiChat/aiTokenBudget.service.js)):
  - Giới hạn mặc định: `50.000` tokens/ngày/user (`AI_CHAT_DAILY_TOKEN_BUDGET`).
  - Redis key: `ai-chat:token-budget:YYYY-MM-DD:<userId>`, TTL tự hết hạn cuối ngày (`secondsUntilTomorrow()`).
- **Sao lưu & Reset chọn lọc** ([reset-qa-token-budget.mjs](file:///d:/Project/404Studio/backend/tests/ai-eval/reset-qa-token-budget.mjs)):
  - Kết nối Redis QA local (`redis://127.0.0.1:6381`), phát hiện tổng `4` token budget keys hôm nay.
  - Sao lưu key của `qa.customer.a@atelier.local` (`ai-chat:token-budget:2026-12-11:6b1bd7d7fc6fad1dda3e01ad`, `previousValue: 54559`, `ttlSeconds: 8709`) vào [qa-token-budget-backup.json](file:///d:/Project/404Studio/backend/tests/ai-eval/qa-token-budget-backup.json).
  - Chỉ xóa duy nhất key của `qa.customer.a@atelier.local` (không `FLUSHALL`, không đụng 3 key còn lại).

---

## 3. Kết quả kiểm thử Offline (Pha 4A.4 + 4A.5A.1)

| Bộ kiểm thử | Kết quả | Ghi chú |
| :--- | :---: | :--- |
| `npm --prefix backend run lint` | **PASS (0 lỗi)** | Toàn bộ `backend/src` |
| `toolResultGrounder.node.test.mjs` *(mới)* | **3/3 PASS** | `CUS-02` intro-only -> bổ sung giá `1.612.500đ` (-25%), `CUS-04` tồn kho, `CUS-07` voucher, giữ nguyên câu đã đủ ý |
| Toàn bộ 14 suite Pha 4A / 4A.2 / 4A.4 | **45/45 PASS** | `geminiFunctionCalling`, `stylistOrchestration`, `adminOrchestration`, security, output guard, routing |
| **Tổng cộng** | **48/48 PASS** | **0 FAIL, 0 LIVE calls** |

---

## 4. Kiểm tra Secret & Git Status

- Không có API key/secret nào trong các file mới hoặc báo cáo.
- Đã commit sạch các thay đổi Pha 4A.5A.1 lên nhánh `qa/automated-test-suite` (không push, không merge).

**Đã DỪNG tại đây chờ bạn nghiệm thu Pha 4A.5A.1 trước khi chạy lại LIVE smoke test hoặc sang Pha 4A.5B.**
