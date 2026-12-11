# Báo cáo Smoke Test Gemini Provider — Pha 4A.3A

- **Ngày thực hiện**: 2026-12-11
- **Nhánh Git**: `qa/automated-test-suite`
- **Trạng thái**: **1/3 PASS, 1/3 FAIL (lỗi script test), 1/3 SKIPPED** *(dừng ngay theo quy tắc, không tự chạy lại LIVE)*

---

## 1. Thống kê ngân sách thực tế

- **Ngân sách cấp cho Pha 4A.3A**: tối đa **3 HTTP requests**
- **Số HTTP request thực tế đã gửi tới Google Gemini**: **1 / 3** (còn dư **2** requests trong đợt này)
- **Tổng tích lũy toàn đợt QA**: `95` + `1` = **96 lượt**

---

## 2. Kết quả từng request

| STT | Luồng / Tính năng | Provider thực tế | HTTP Status | Model & Endpoint | Latency | Fallback | Kết quả |
| :---: | :--- | :--- | :---: | :--- | :---: | :---: | :--- |
| **1** | **Customer Stylist – Generation** | `communication/aiChat/providers/GeminiProvider` | **200** | `gemini-3.5-flash-lite` · `v1beta` · `generateContent` (`https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=***REDACTED***`) | `1067ms` | `false` | **PASS** — Trả về: `"Xin chào 404Studio Stylist, tôi có thể giúp gì cho bạn hôm nay?"` (`total_tokens: 40`) |
| **2** | **Admin Copilot – Generation** | `ai/providers/GeminiProvider` | `null` *(chưa gửi HTTP)* | — | `2ms` | `false` | **FAIL (lỗi harness)** — `p.generateText is not a function` |
| **3** | **Gemini Embedding – 768 dims** | `GeminiEmbeddingProvider` | — | — | — | — | **SKIPPED_AFTER_FAILURE** *(dừng ngay sau lỗi bước 2)* |

---

## 3. Phân tích nguyên nhân & Đề xuất sửa chữa

- **Bước 1 (Customer Stylist)**: Xác nhận sửa chữa Pha 4A.2 thành công hoàn toàn. `communication/aiChat/providers/GeminiProvider.js` gọi đúng `gemini-3.5-flash-lite:generateContent` trên `v1beta` và nhận **HTTP 200** trong `1067ms`, không đi vào fallback.
- **Bước 2 (Admin Copilot)**: Không phải lỗi provider hay lỗi code nghiệp vụ. Trong [backend/src/modules/ai/providers/GeminiProvider.js](file:///d:/Project/404Studio/backend/src/modules/ai/providers/GeminiProvider.js#L99), phương thức chat tên là `async chat({ messages, tools, model, ... })`, nhưng script smoke test `run-phase4a3-smoke.mjs` lại gọi nhầm `p.generateText(...)`. Vì vậy bước 2 ném `TypeError` trước khi gửi HTTP request nào (`0` request bị tiêu tốn ở bước 2 và 3).
- **Đề xuất sửa chữa**: Đã cập nhật [run-phase4a3-smoke.mjs](file:///d:/Project/404Studio/backend/tests/ai-eval/run-phase4a3-smoke.mjs) dùng đúng `p.chat(...)` (không sửa code nghiệp vụ, chưa chạy lại LIVE). Khi bạn duyệt, có thể chạy lại bước 2 & 3 (hoặc cả 3) với tối đa **2–3 HTTP requests** để hoàn tất xác minh Admin Copilot + Embedding `768` dims trước khi sang Pha 4A.3B.
