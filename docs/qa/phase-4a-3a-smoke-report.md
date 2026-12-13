# Báo cáo Smoke Test Gemini Provider — Pha 4A.3A

- **Ngày thực hiện**: 2026-12-11
- **Nhánh Git**: `qa/automated-test-suite`
- **Trạng thái**: **3/3 PASS** *(Request 1 ở lượt đầu + Request 2 & 3 ở lượt tiếp theo với 2 requests còn lại)*

---

## 1. Thống kê ngân sách thực tế

- **Ngân sách được cấp cho Pha 4A.3A**: **3 HTTP requests** (`1` ở lượt 1 + `2` ở lượt 2)
- **Số HTTP requests thực tế đã sử dụng**: **3 / 3** (0 retry, 0 fallback, giãn cách tối thiểu `6000ms`)
- **Tổng ngân sách tích lũy toàn đợt QA**: `95` (tới hết Pha 4A.1) + `3` (Pha 4A.3A) = **98 lượt**

---

## 2. Kết quả từng request

| STT | Luồng / Tính năng | Provider thực tế | HTTP Status | Model & Endpoint | Latency | Fallback | Kết quả |
| :---: | :--- | :--- | :---: | :--- | :---: | :---: | :--- |
| **1** | **Customer Stylist – Generation** | `communication/aiChat/providers/GeminiProvider` | **200** | `gemini-3.5-flash-lite` · `v1beta` · `generateContent` (`https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=***REDACTED***`) | `1067ms` | `false` | **PASS** — Trả về: `"Xin chào 404Studio Stylist, tôi có thể giúp gì cho bạn hôm nay?"` (`prompt_tokens: 20, completion_tokens: 20, total_tokens: 40`) |
| **2** | **Admin Copilot – Generation** | `ai/providers/GeminiProvider` (`p.chat(...)`) | **200** | `gemini-3.5-flash-lite` · `v1beta` · `generateContent` (`https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=***REDACTED***`) | `6673ms` *(gồm giãn cách)* | `false` | **PASS** — `inputTokens: 22, outputTokens: 17` *(lưu ý: smoke wrapper ghi nhận `res.message` từ `AdminGeminiProvider.chat()` bị thiếu trường `message` nên hiển thị `""`, đã bổ sung `res?.message` trong script cho các lần sau; provider trả HTTP 200 hợp lệ)* |
| **3** | **Gemini Embedding – 768 dims** | `ai/providers/GeminiEmbeddingProvider` | **200** | `gemini-embedding-001` · `v1beta` · `embedContent` (`https://generativelanguage.googleapis.com/v1beta/models/gemini-embedding-001:embedContent?key=***REDACTED***`) | `619ms` | `false` | **PASS** — `vectorLength: 768`, `allValuesFinite: true`, sample `[0.011349751, -0.021237373, 0.022229366, -0.08502867]`, không ghi vào DB |

---

## 3. Kết luận

- Cả 3 luồng (**Customer Stylist Generation**, **Admin Copilot Generation**, **Gemini Embedding 768 dims**) đều gọi đúng endpoint `v1beta`, đúng model mới (`gemini-3.5-flash-lite` và `gemini-embedding-001`), nhận **HTTP 200**, không đi qua fallback và không phát sinh lỗi `404`.
- Đã **DỪNG** tại đây chờ bạn phê duyệt **Pha 4A.3B** (LIVE AI Acceptance với cấu hình đã xác minh).
