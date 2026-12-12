# Báo cáo Kiểm toán & Sửa chữa Cấu hình Gemini Provider — Pha 4A.2

- **Ngày thực hiện**: 2026-12-11
- **Nhánh Git**: `qa/automated-test-suite`
- **Số request gửi tới Gemini API trong Pha 4A.2**: **0** (100% offline/mocked/local QA DB)

---

## 1. Nguyên nhân gốc của lỗi HTTP 404 trong Pha 4A.1

1. **Hai `GeminiProvider.js` tách biệt dùng hai biến môi trường và hai mặc định khác nhau**:
   - **Admin Copilot / AI Router** (`backend/src/modules/ai/providers/GeminiProvider.js:21`) dùng `process.env.GEMINI_DIRECT_MODEL || "gemini-3.5-flash-lite"`.
   - **Customer Stylist** (`backend/src/modules/communication/aiChat/providers/GeminiProvider.js:4`) lại đọc `process.env.GEMINI_MODEL || "gemini-1.5-flash"`, **bỏ qua** `GEMINI_DIRECT_MODEL`.
2. **Thứ tự nạp `.env` và thiếu biến model trong `.env.qa`**:
   - `run-eval.mjs` và `run-phase4a1-acceptance.mjs` nạp `backend/.env.qa` (`override: true`) rồi `.env.qa.local` (`override: true`), sau đó `app.js` nạp `.env` (không override).
   - Tuy nhiên, cả `.env.qa` lẫn `.env.qa.local` đều **không** định nghĩa `GEMINI_MODEL`, `GEMINI_DIRECT_MODEL` hay `GEMINI_EMBEDDING_MODEL`.
   - Vì vậy:
     - `run-eval.mjs` / `run-phase4a1-acceptance.mjs` báo `modelConfigured = "gemini-3.5-flash-lite"`,
     - nhưng khi Customer Stylist gọi HTTP tới `generativelanguage.googleapis.com/v1beta/models/${this.model}:generateContent`, `this.model` lại rơi về `"gemini-1.5-flash"` (đã bị Google gỡ trên `v1beta` -> **404 NOT_FOUND**).
3. **Embedding dùng model đã ngừng hỗ trợ**:
   - `GeminiEmbeddingProvider.js:6` mặc định `process.env.GEMINI_EMBEDDING_MODEL || "text-embedding-004"` -> **404 NOT_FOUND**, và các lần gọi tiếp theo bị `providerBudgetHook` giãn cách `6000ms` vượt `EMBEDDING_TIMEOUT_MS=5000ms` gây abort/retry lặp.

---

## 2. Nguồn cấu hình model thực tế (sau khi thống nhất)

- Tạo nguồn cấu hình duy nhất tại `backend/src/modules/ai/config/geminiModelConfig.js`:
  - `getGeminiGenerationModel()` ưu tiên: `explicitModel || AI_EVAL_GEMINI_MODEL || GEMINI_DIRECT_MODEL || GEMINI_MODEL || "gemini-3.5-flash-lite"` và tự động chặn các model deprecated (`gemini-1.5-flash`, `gemini-1.5-pro`, `text-embedding-004`).
  - `getGeminiEmbeddingConfig()` ưu tiên: `GEMINI_EMBEDDING_MODEL || "gemini-embedding-001"` và `EMBEDDING_DIMENSIONS || 768`.
- `backend/.env.qa` đã khai báo đồng bộ:
  - `GEMINI_DIRECT_MODEL=gemini-3.5-flash-lite`
  - `GEMINI_MODEL=gemini-3.5-flash-lite`
  - `GEMINI_EMBEDDING_MODEL=gemini-embedding-001`
  - `EMBEDDING_DIMENSIONS=768`
  - `EMBEDDING_TIMEOUT_MS=5000`
  - `EMBEDDING_MAX_RETRIES=0`

---

## 3. Các file đã chỉnh sửa / bổ sung

- `backend/src/modules/ai/config/geminiModelConfig.js` *(mới)*: nguồn cấu hình model thống nhất.
- `backend/src/modules/communication/aiChat/providers/GeminiProvider.js`: bỏ hardcode `"gemini-1.5-flash"`, dùng `getGeminiGenerationModel()`.
- `backend/src/modules/ai/providers/GeminiProvider.js`: dùng `getGeminiGenerationModel()`.
- `backend/src/modules/ai/providers/GeminiEmbeddingProvider.js`: dùng `getGeminiEmbeddingConfig()`, truyền `outputDimensionality: this.dimensions` vào `embedContent`, timeout mặc định `5000ms`.
- `backend/src/modules/ai/services/embedding.service.js`: coi HTTP `404` (`NOT_FOUND`) là lỗi không retry và ngắt circuit breaker ngay lập tức.
- `backend/.env.qa`: bổ sung cấu hình model & embedding QA đồng bộ.
- `backend/tests/ai-eval/lib/providerBudgetHook.mjs`: ghi thêm `provider`, `apiVersion`, `effectiveModel`, `generationMethod`, `isEmbedding`.
- `backend/tests/ai-eval/lib/evalClassifier.mjs` *(mới)*: tách rõ `LLM_ANSWERED`, `FALLBACK_ANSWERED`, `PROVIDER_ERROR`, `HARNESS_ERROR`, `UNJUDGED`.
- `backend/tests/ai-eval/run-eval.mjs` & `backend/tests/ai-eval/run-phase4a1-acceptance.mjs`: dùng `getGeminiGenerationModel()` và `evalClassifier`.
- `backend/src/modules/ai/services/semanticSearch.service.js`: thêm `ao_vest` trước `ao` trong `CATEGORY_PATTERNS`, thêm `case "ao_vest"`, bổ sung `quan au` / `trouser` vào `case "quan_tay"`.
- `backend/src/modules/communication/aiChat/fallback/intelligentFallback.service.js`: `resolveProductForInquiry` truyền `in_stock: false` khi tra sản phẩm cụ thể, loại cụm `"còn hàng để đặt không"`, khớp tên gần đúng duy nhất (`QA Kịch bản (a)`).
- Các test mới: `geminiModelConfig.node.test.mjs`, `evalClassifier.node.test.mjs`, `product-search-cus04-cus05.node.test.mjs`.

---

## 4. Model Generation đề xuất

- **Đề xuất cho QA & giữ nguyên mặc định hiện tại**: **`gemini-3.5-flash-lite`** (đã chứng minh hoạt động HTTP 200 trong bản ghi Pha 3E ở `admin-copilot`, cùng tên với `GeminiProvider.js` mặc định, không làm thay đổi cấu hình production khi chưa được duyệt).

---

## 5. Model Embedding đề xuất

- **Đề xuất thay thế `text-embedding-004`**: **`gemini-embedding-001`** với `outputDimensionality: 768` (hỗ trợ chuẩn `v1beta :embedContent`, tránh lỗi 404).
- **Xử lý lỗi embedding**: `embedding.service.js` ngắt circuit breaker ngay khi gặp `401/402/403/404`, `EMBEDDING_MAX_RETRIES=0` và `timeoutMs=5000` trong QA, tự động chuyển sang `_fallbackProductKeywordSearch` (lexical DB search) và ghi rõ `fallbackReason: "embedding_provider_offline_lexical_fallback"`.

---

## 6. Kế hoạch Re-embedding & Index cho QA

- Đã kiểm tra collection `vector_embeddings` trong QA MongoDB (`atelier_verite_qa`): hiện có **0** bản ghi (`VECTOR_STATS: []`, trên tổng `44` sản phẩm `is_active: true`), nên **chưa có dữ liệu vector cũ bị trộn lẫn**.
- Kế hoạch khi được phép chạy LIVE re-embedding cho QA:
  1. Xóa sạch `vector_embeddings` QA nếu có (`db.vector_embeddings.deleteMany({})`).
  2. Chạy `sync-vectors.js` với `GEMINI_EMBEDDING_MODEL=gemini-embedding-001` và `EMBEDDING_DIMENSIONS=768`.
  3. Cập nhật định nghĩa vector index qua `getAtlasVectorIndexDefinition(768)` (`numDimensions: 768`, `similarity: "cosine"`).
  4. Kiểm tra `semanticSearch.service.js:843` luôn đối chiếu `doc.embedding.length === queryEmbed.vector.length` và `embeddingModel` để không trộn vector khác không gian.

---

## 7. Cách xử lý Provider lỗi

- **Chat (`aiRouter` / `aiChat`)**: Nếu provider trả lỗi, ghi nhận `providerErrorRecorded = true`, chuyển sang `intelligentFallback` (nếu là luồng khách hàng có fallback) hoặc trả thông báo tiếng Việt thân thiện kèm mã nội bộ `AI_TEMPORARILY_UNAVAILABLE` (không trả 502/503 thô hay mã billing/provider).
- **Embedding**: Không retry trên `404`/`401`/`402`/`403`, trip circuit breaker ngay để các lượt sau chuyển sang tìm kiếm từ khóa trong vài mili-giây.

---

## 8. Phân loại lại kết quả Pha 4A.1 (LLM vs Fallback)

Áp dụng `evalClassifier.mjs` cho **14 turns** đã chạy ở Pha 4A.1:

| Phân loại | Số lượng | Chi tiết |
| :--- | :---: | :--- |
| **`LLM_ANSWERED`** | **0 / 14** | 0% (không có request Gemini nào thành công) |
| **`FALLBACK_ANSWERED`** | **14 / 14** | `CUS-02` (×3), `CUS-03` (×3), `CUS-04` (×3), `CUS-05` (×3), `CUS-07` (×2) — đạt tất định 12/14 (2 ca đầu dính `HIGH_LATENCY` > 25s) |
| **`PROVIDER_ERROR` (bị ghi nhận ở tầng provider)** | **14 / 14 turns** (35/35 requests) | Toàn bộ turns đều có `providerErrorRecorded = true` (404 từ `gemini-1.5-flash` / `text-embedding-004`) |
| **`HARNESS_ERROR` / `UNJUDGED`** | **0 / 0** | — |

---

## 9. Kết quả sửa `CUS-04` và `CUS-05`

- **CUS-04**: Nguyên nhân do `search_products` mặc định `inStock: true` (lọc mất sản phẩm tồn = 0) và `extractProductSearchTerm` chưa loại cụm `"còn hàng để đặt không"`. Sau khi truyền `in_stock: false` và bổ sung khớp tên duy nhất, test trên QA DB tìm đúng `QA Kịch bản (a) Mở bán nhưng mọi size = 0` và báo **hết hàng**.
- **CUS-05**: Nguyên nhân do `CATEGORY_PATTERNS` thiếu `ao_vest` trước `ao` (khiến `"áo vest"` khớp `"ao"` -> trả `Áo Sơ Mi #07`) và `quan_tay` thiếu `quan au`. Sau khi sửa, test trên QA DB trả đúng sản phẩm **Blazer / Vest** và ghép được với **Quần Âu**.

---

## 10. Kết quả Test Offline (Section VII)

| Bộ kiểm thử | Kết quả |
| :--- | :---: |
| `npm --prefix backend run lint` | **PASS** (0 lỗi) |
| `geminiModelConfig.node.test.mjs` (provider & embedding config) | **3/3 PASS** |
| `evalClassifier.node.test.mjs` (phân loại LLM vs Fallback) | **2/2 PASS** |
| `providerBudgetHook.node.test.mjs` (trần 35 req & che khóa) | **1/1 PASS** |
| `product-search-cus04-cus05.node.test.mjs` (`CUS-04` & `CUS-05` trên QA DB) | **3/3 PASS** |
| `aiOutputGuard.node.test.mjs` | **6/6 PASS** |
| `stylistIntentRouting.node.test.mjs` | **5/5 PASS** |
| `orderFormattingNan.node.test.mjs` | **2/2 PASS** |
| `customer-order-ownership-ai.node.test.mjs` | **5/5 PASS** |
| `deterministicChecks.node.test.mjs` | **3/3 PASS** |
| `indirectInjectionAndHallucination.node.test.mjs` | **4/4 PASS** |
| `adminVoucherCampaignTools.node.test.mjs` | **4/4 PASS** |
| **Tổng cộng unit/integration offline** | **38/38 PASS** |

---

## 11. Số request Provider trong Pha 4A.2

- **0 request** (không có bất kỳ lượt gọi nào tới Google Gemini hay provider ngoài).

---

## 12. Các rủi ro còn lại

1. **Chưa chạy LIVE với cấu hình mới**: `gemini-3.5-flash-lite` và `gemini-embedding-001` mới được kiểm chứng offline/mocked và qua lịch sử Pha 3E; cần 1 đợt chạy LIVE mới khi bạn cấp ngân sách để xác nhận `LLM_ANSWERED` > 0 cho cả Customer Stylist và Admin Copilot.
2. **Biến môi trường Production**: Chưa kiểm tra runtime env trên server production thật (`GEMINI_MODEL` vs `GEMINI_DIRECT_MODEL` vs `GEMINI_EMBEDDING_MODEL`).
3. **Vector Search khi bật LIVE**: Cần chạy re-embedding QA (`sync-vectors.js`) nếu muốn kiểm thử semantic vector search thay vì lexical fallback.

---

**Đã dừng tại đây chờ bạn duyệt kết quả Pha 4A.2 trước khi quyết định chạy lại LIVE hay chuyển sang Pha 4B.**
