# Báo cáo Sửa lỗi Function Calling & Tool Orchestration — Pha 4A.4

- **Ngày thực hiện**: 2026-12-11
- **Nhánh Git**: `qa/automated-test-suite`
- **Số request LIVE Gemini API**: **0** (toàn bộ kiểm thử dùng mock provider + QA MongoDB local)

---

## 1. Nguyên nhân gốc

1. **Customer Stylist (`communication/aiChat/providers/GeminiProvider.js`)**:
   - Hàm `chat({ messages })` không nhận và không truyền `tools` (`functionDeclarations`) sang Google Gemini `v1beta`.
   - Không serialize `system` thành `systemInstruction`, không serialize `assistant.tool_calls` thành `functionCall`, không serialize `role: "tool"` thành `functionResponse`, và không parse `functionCall` từ phản hồi Gemini.
   - Do đó ở Pha 4A.3B, model trả câu mở đầu (~22 tokens) với `toolCalls = []` thay vì gọi tool DB.
2. **Admin Copilot (`adminAiAgent.service.js`)**:
   - `allowedTools` ở dòng `890` chưa liệt kê `get_active_vouchers` và `get_active_campaigns` nên dù planner có chọn vẫn bị lọc bỏ.
   - `createLivePlan` chưa có `RULE 1C` định tuyến rõ câu hỏi voucher/chiến dịch sang `get_active_vouchers` / `get_active_campaigns`.
   - `finalPrompt` (dòng `926`) vẫn còn hướng dẫn cũ của Pha 3E nói rằng AI chưa có công cụ tra voucher/chiến dịch.

---

## 2. Kiến trúc Trước và Sau

- **Trước**:
  - Customer Stylist: `aiChat.service` truyền `tools: shopTools` -> `GeminiProvider.chat` bỏ qua `tools` -> Gemini chỉ trả text mở đầu -> `toolCalls = []`.
  - Admin Copilot: `createLivePlan` -> `allowedTools` (thiếu 2 tool mới) -> `finalPrompt` (còn nhắc thiếu tool voucher/campaign).
- **Sau**:
  - Tạo [geminiFunctionCalling.js](file:///d:/Project/404Studio/backend/src/modules/ai/providers/geminiFunctionCalling.js) chuẩn hóa `toGeminiFunctionDeclarations`, `serializeMessagesToGemini` (`systemInstruction`, `functionCall`, gộp các `functionResponse` liên tiếp), và `parseGeminiResponse`.
  - Customer Stylist `GeminiProvider.chat({ messages, tools })` gửi đủ `functionDeclarations`, parse `functionCall`, nhận `functionResponse` và tiếp tục vòng lặp sinh câu trả lời grounded từ dữ liệu thật.
  - Admin Copilot bổ sung `get_active_vouchers` và `get_active_campaigns` vào `allowedTools`, `STAGE_TOOL_LABELS`, `RULE 1C` và cập nhật `finalPrompt`.

---

## 3. Các file đã chỉnh sửa / bổ sung

- `backend/src/modules/ai/providers/geminiFunctionCalling.js` *(mới)*
- `backend/src/modules/communication/aiChat/providers/GeminiProvider.js`
- `backend/src/modules/communication/aiChat/aiChat.service.js`
- `backend/src/modules/ai/services/adminAiAgent.service.js`
- `backend/tests/ai-eval/run-eval.mjs` & `backend/tests/ai-eval/lib/evalClassifier.mjs`
- Test mới: `geminiFunctionCalling.node.test.mjs`, `stylistOrchestration.node.test.mjs`, `adminOrchestration.node.test.mjs`

---

## 4. Các tool được tích hợp

- **Customer Stylist (`aiAgentService.getToolDefinitions()`)**: `search_products`, `get_product_price`, `get_product_details`, `get_product_summary`, `get_product_review_summary`, `get_vouchers`, `check_order_status`, `get_my_orders`, `consult_size`, `get_shipping_info`, `get_cart` / `get_my_cart`, `add_to_cart`, `start_checkout` / `cancel_checkout`.
- **Admin Copilot (`adminAiAgentService`)**: toàn bộ 12 tool phân tích hiện có + `get_active_vouchers` và `get_active_campaigns` (có RBAC `admin`/`manager` + `coupon:manage`).

---

## 5. Cơ chế Tool Orchestration & Giới hạn vòng lặp

- **Customer Stylist (`aiChat.service.js`)**:
  - Giới hạn tối đa **3 vòng** (`MAX_TOOL_ITERATIONS = 3`).
  - Kiểm tra **allowlist** (`allowedToolNames`): chặn mọi tool không hợp lệ hoặc tool admin (ví dụ `get_inventory_summary`), trả `{ error: "TOOL_NOT_ALLOWED" }` cho model.
  - **Chống lặp vô hạn** (`seenToolSignatures`): chặn gọi lặp cùng tool + cùng tham số (`DUPLICATE_TOOL_CALL_PREVENTED`).
  - **Cô lập lỗi tool**: bọc `try/catch`, trả `{ error: "TOOL_EXECUTION_FAILED" }` thay vì treo request.
  - **Thoát an toàn**: vượt 3 vòng chưa có `finalResponse` thì thoát sang fallback.
  - **Ghi log có cấu trúc**: `conversationId`, `effectiveModel`, `toolName`, `iteration`, `latencyMs`, `status` (không ghi API key / PII).
- **Admin Copilot (`adminAiAgent.service.js`)**:
  - `allowedTools` + `slice(0, 3)` + `seenSignatures` chống trùng + bọc `try/catch` quanh `executeTool`.

---

## 6. Kiểm soát bảo mật

- `userId` và `role` luôn lấy từ `authContext` đã xác thực, không tin tham số do model truyền (`check_order_status` và `get_my_orders` lọc cứng `user_id: userId` và từ chối `FORBIDDEN_CROSS_USER_ACCESS` nếu `args.user_id !== userId`).
- Customer Stylist không thể gọi tool admin (bị chặn bởi `allowedToolNames`).
- Admin Copilot kiểm tra `role` (`admin`/`manager`) và quyền `coupon:manage` cho `get_active_vouchers` / `get_active_campaigns`.
- `aiOutputGuard` và `deterministicChecks` chặn rò tên tool nội bộ và prompt injection.

---

## 7. Kết quả Test PASS / FAIL (Offline / Mocked, 0 LIVE calls)

| Bộ kiểm thử | Kết quả | Nội dung kiểm chứng |
| :--- | :---: | :--- |
| `npm --prefix backend run lint` | **PASS (0 lỗi)** | Toàn bộ `backend/src` |
| `geminiFunctionCalling.node.test.mjs` | **4/4 PASS** | `functionDeclarations`, single/multi `functionCall`, missing args, `functionResponse` roundtrip |
| `stylistOrchestration.node.test.mjs` | **2/2 PASS** | `CUS-02, 07, 14`, disallow admin tool, cross-user IDOR, duplicate loop, max 3 iterations, timeout fallback |
| `adminOrchestration.node.test.mjs` | **1/1 PASS** | `ADM-03, ADM-04, ADM-09`, RBAC `coupon:manage` denial, bad/nonexistent tool filtering |
| Các bộ regression Pha 4A & 4A.2 (`11` file) | **38/38 PASS** | `geminiModelConfig`, `evalClassifier`, `providerBudgetHook`, `aiOutputGuard`, `stylistIntentRouting`, `orderFormattingNan`, `product-search-cus04-cus05`, `customer-order-ownership-ai`, `deterministicChecks`, `indirectInjectionAndHallucination`, `adminVoucherCampaignTools` |
| **Tổng cộng** | **45/45 PASS** | **0 FAIL, 0 LIVE calls** |

---

## 8. Kết quả Replay & Eval Harness

- Đã cập nhật `SYSTEM_PROMPT_VERSION = "v4-function-calling"` và `TOOL_SCHEMA_VERSION = "v3-gemini-tools"` trong `run-eval.mjs`, bổ sung `TOOL_ERROR` trong `evalClassifier.mjs`.
- Chạy `node backend/tests/ai-eval/run-eval.mjs --verify-fresh`: toàn bộ **101** bản ghi cũ (Pha 3D, 3E, 4A.1, 4A.3B) được giữ nguyên trên đĩa và đánh dấu `STALE` (`fresh: 0, staleCount: 101`), không bị dùng nhầm làm bản ghi mới.

---

## 9. Rủi ro còn tồn tại

- Chưa chạy LIVE Gemini `gemini-3.5-flash-lite` sau khi bật `functionDeclarations` để xác nhận model thật thực sự chọn gọi tool ổn định trên 26 ca (chỉ mới xác minh qua mocked `fetch` và QA DB).

---

## 10. Git Commits (nhánh `qa/automated-test-suite`)

- Sẽ được liệt kê ngay sau khi commit hoàn tất các nhóm thay đổi của Pha 4A.4 (không push, không merge).

---

**Đã DỪNG tại đây chờ bạn duyệt Pha 4A.4 (và cho biết có chạy lại LIVE xác minh function calling hay không) trước khi sang Pha 4B.**
