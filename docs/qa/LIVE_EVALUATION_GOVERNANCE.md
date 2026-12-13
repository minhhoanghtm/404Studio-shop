# LIVE AI Evaluation Governance & Operations Runbook

- **Branch / Baseline:** `qa/automated-test-suite` (Phase 4B.5)
- **Historical Cumulative Baseline:** `152` HTTP requests preserved
- **Approved Provider:** Google Generative Language API (`gemini`)
- **Approved Models:** Generation `gemini-3.5-flash-lite` | Embedding `gemini-embedding-001` (`768` dimensions)

---

## 1. Cách Xin Phê Duyệt (Manual Approval)

1. Mở GitHub Actions -> workflow **`Controlled LIVE AI Evaluation (Manual Approval Required)`** (`.github/workflows/live-ai-evaluation.yml`).
2. Điền đầy đủ:
   - `evaluation_suite` (`smoke-fc`, `customer-stylist`, hoặc `admin-copilot`),
   - `maximum_requests` (số nguyên `1..20`),
   - `model` (`gemini-3.5-flash-lite`),
   - `evaluation_reason` (mã ticket/PR/mục đích),
   - `approval_reference` (tên người duyệt / biên bản).
3. GitHub Environment **`qa-live-approval`** yêu cầu Required Reviewer bấm **Approve** trước khi job chạy.
   - **Lưu ý trạng thái hiện tại:** `NOT_CONFIGURED` cho tới khi repository admin bật *Required Reviewers* và thêm secret `AI_EVAL_GEMINI_API_KEY` trong Settings -> Environments -> `qa-live-approval` trên GitHub.

## 2. Cách Chạy LIVE Evaluation

- **Trên GitHub Actions:** Dùng `workflow_dispatch` trên `live-ai-evaluation.yml` sau khi đã được reviewer duyệt.
- **Trên local QA (chỉ khi có phê duyệt ngân sách):**
  - Chỉ dùng khóa QA riêng trong `backend/.env.qa.local` (`AI_EVAL_GEMINI_API_KEY`), `APP_ENV=qa`, MongoDB/Redis QA local.
  - Không dùng khóa production, không bỏ `providerBudgetHook.mjs` hoặc `PersistentRequestLedger`.

## 3. Cách Kiểm Tra Budget & 4. Cách Xem Ledger

- Ledger append-only mặc định lưu tại `backend/tests/ai-eval/budget-ledger.json` (hoặc `AI_EVAL_LEDGER_FILE`).
- Có hai lớp giới hạn:
  1. **Per-run cap (`perRunCap`):** Chặn request thứ `N+1` trong cùng `runId`.
  2. **Daily cumulative cap (`dailyCap`):** Cộng dồn theo `dayKey` (`YYYY-MM-DD`) xuyên suốt nhiều `runId`; đổi `runId` không vượt được giới hạn ngày.
- Lịch sử cơ sở `historicalBaselineRequests = 152` được bảo toàn, không reset giữa các lần chạy.

## 5. Cách Dừng Khẩn Cấp (Emergency Stop / Kill Switch)

- **Manual Kill Switch:** Đặt `AI_EVAL_KILL_SWITCH=true` hoặc gọi `ledger.triggerEmergencyStop("<reason>")`.
- **Auto Emergency Stop:** Kích hoạt khi hết ngân sách ngày/lượt, provider/model ngoài allowlist, thiếu API key, ledger hỏng/không đọc được, lỗi auth/billing/quota, hoặc 3 lỗi provider liên tiếp.
- Khi kích hoạt: chặn mọi request mới, giữ nguyên ledger, không tự retry.

## 6. Cách Xử Lý Quota & Billing Errors

- Nếu gặp `GEMINI_BILLING_REQUIRED`, `RESOURCE_EXHAUSTED`, hoặc `401`/`403`: dừng ngay, không retry, kiểm tra quota khóa QA trên Google AI Studio; **không** tự nâng hạn mức hay reset quota tài khoản QA ngoài quy trình.

## 7. Cách Kiểm Tra Provider & Model Allowlist

- `backend/tests/ai-eval/lib/liveGovernance.mjs` (`parseGeminiRequestMeta` + `validateProviderAndModel`) kiểm tra trực tiếp URL endpoint và `outputDimensionality` trước khi gửi HTTP:
  - Chặn OpenAI, Anthropic, Groq, OpenRouter (`PROVIDER_NOT_ALLOWED` / HTTP 403).
  - Chặn mọi model ngoài `gemini-3.5-flash-lite` và `gemini-embedding-001` (`768` dims).

## 8. Cách Phục Hồi Sau Crash

- Mỗi request được ghi `outcome: "RESERVED"` (kèm atomic file lock `.lock`, tự thu hồi stale lock > 10s) **trước** khi gửi HTTP và cập nhật `COMPLETED`/`FAILED` sau khi có phản hồi. Nếu process crash giữa chừng, entry `RESERVED` vẫn được giữ lại và tính vào ngân sách đã tiêu (fail-closed).

## 9. Quy Trình Audit

- Kiểm tra `entries[]` trong ledger (`requestId`, `runId`, `user`, `approver`, `commitSha`, `model`, `requestType`, `budgetBefore/After`, `responseStatus`, `blockedReason`), xác nhận `0` secret lộ qua `redactSensitiveText()`, và đối chiếu `docs/qa/reports/qa-report-live-*.json`.

## 10. Các Giới Hạn Hiện Tại

- GitHub Actions workspace không phải kho lưu trữ bền vững mặc định giữa các runner độc lập; khi vận hành LIVE trên GitHub Actions, cần gắn ledger với protected storage hoặc artifact/database QA riêng (hiện tại `qa-live-approval` ở trạng thái `NOT_CONFIGURED` chờ cấu hình trên GitHub).
- PR CI (`.github/workflows/ci.yml`) luôn khóa `AI_EVAL_LIVE=false` và không gắn `AI_EVAL_GEMINI_API_KEY`.
