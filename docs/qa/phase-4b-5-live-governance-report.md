# Phase 4B.5 — LIVE Evaluation Governance & Budget Control Report

- **Project:** 404Studio (`atelier-verite-workspace`)
- **Branch:** `qa/automated-test-suite`
- **Baseline Commit:** `55d1dcd`
- **Date:** 2026-12-11
- **LIVE Provider Requests Used:** `0` (Cumulative remains `152`)
- **Status:** `PHASE_4B_5_COMPLETE — AWAITING FINAL ACCEPTANCE`

---

## 1. Phase 4B.5.1 Governance Audit Findings

Kiểm toán `providerBudgetHook.mjs`, `geminiModelConfig.js`, `phase4a5a/b-provider-log.json`, `run-eval.mjs`, và workflows trước khi nâng cấp:
1. `providerBudgetHook.mjs` cũ đã chặn được các provider trả phí (`openrouter.ai`, `openai`, `anthropic`, `groq`) và che `?key=`, nhưng **chưa** kiểm tra model allowlist tại tầng HTTP, **chưa** có atomic lock chống race condition khi gọi song song, và chỉ dùng file log theo từng lần chạy (`requestsUsed` reset về `0` nếu đổi tên file).
2. `geminiModelConfig.js` đã thống nhất `gemini-3.5-flash-lite` và `gemini-embedding-001` (`768` dims), nhưng chưa có lớp thực thi kiểm tra URL thực tế tại `fetch`.
3. Chưa có workflow `live-ai-evaluation.yml` tách biệt gắn Environment `qa-live-approval`.

---

## 2. Những Thành Phần Đã Triển Khai

| Hành động | Đường dẫn | Mô tả |
| :--- | :--- | :--- |
| **Tạo** | `backend/tests/ai-eval/lib/liveGovernance.mjs` | `PersistentRequestLedger` (append-only, atomic `.lock`, crash-safe `RESERVED` -> `COMPLETED`/`FAILED`, baseline `152`), allowlist provider/model/768-dim, per-run + daily cap, duplicate `requestId` guard, emergency stop/kill switch, secret redactor |
| **Nâng cấp** | `backend/tests/ai-eval/lib/providerBudgetHook.mjs` | Tích hợp `attachGovernanceLedger`, kiểm tra `parseGeminiRequestMeta` + allowlist + budget + redaction ngay tại `globalThis.fetch` |
| **Tạo** | `.github/workflows/live-ai-evaluation.yml` | Workflow `workflow_dispatch` riêng cho LIVE, `environment: qa-live-approval`, input allowlist (`maximum_requests <= 20`, `gemini-3.5-flash-lite`), `evaluation_reason` & `approval_reference`, QA DB cô lập, upload redacted artifacts |
| **Tạo** | `backend/tests/ai-eval/liveGovernance.node.test.mjs` | **18** security & governance tests (0 gọi LIVE Gemini) |
| **Tạo** | `docs/qa/LIVE_EVALUATION_GOVERNANCE.md` | Tài liệu vận hành 10 mục (xin duyệt, chạy LIVE, ledger, emergency stop, crash recovery, audit) |
| **Sửa** | `.github/workflows/ci.yml` & `docs/qa/test-inventory-manifest.json` | Đưa `liveGovernance.node.test.mjs` vào `CI_SAFE` |

---

## 3. GitHub Environment Status

- Workflow `.github/workflows/live-ai-evaluation.yml` đã khai báo `environment: qa-live-approval`.
- **Trạng thái cấu hình thực tế trên GitHub Repository:** **`NOT_CONFIGURED`** (chưa tự ý thay đổi settings GitHub; admin repo cần bật *Required Reviewers* và thêm secret `AI_EVAL_GEMINI_API_KEY` trong `qa-live-approval` trước khi chạy LIVE trên GitHub Actions).

---

## 4. Kết Quả 18 Security & Governance Tests

Chạy `node --test tests/ai-eval/liveGovernance.node.test.mjs tests/ai-eval/providerBudgetHook.node.test.mjs`: **19/19 PASS (`0` fail, `0` LIVE calls)**:

1. Request trong budget -> `PASS`
2. Request `N+1` vượt per-run cap -> `BLOCKED` (không tiêu ngân sách)
3. Model ngoài allowlist (`gemini-1.5-pro`) -> `BLOCKED`
4. Provider ngoài allowlist (`openrouter`) -> `BLOCKED`
5. Missing API key -> `BLOCKED`
6. Ledger unavailable / corrupted -> `BLOCKED` (fail-closed)
7. Parallel requests (`Promise.all`) -> không vượt cap
8. Function calling nhiều vòng (`GENERATION` + `FUNCTION_CALL_CONTINUATION` + `SYNTHESIS`) -> đếm chính xác
9. Embedding request (`gemini-embedding-001`, `768` dims) -> được tính; sai dims -> `BLOCKED`
10. Daily budget exhausted qua nhiều `runId` -> `BLOCKED` (đổi `runId` không vượt được)
11. Retry -> không bypass budget
12. Crash recovery (`RESERVED`) -> bảo toàn lịch sử & số đếm
13. Duplicate `requestId` -> không double count
14. Invalid approval -> `BLOCKED`
15. Emergency stop / kill switch -> chặn request mới, giữ ledger
16. GitHub PR workflow (`ci.yml`) -> `AI_EVAL_LIVE=false`, `0` key LIVE
17. Secret redaction -> `PASS`
18. Concurrent workflow runs dùng chung ledger -> không vượt daily cap

Cùng với:
- `yaml-validate` (`ci.yml`, `main-regression.yml`, `live-ai-evaluation.yml`): **3/3 PASS**
- `node scripts/check-hardcoded-ports.mjs`: **1107 files scanned, 0 violations (PASS)**
- `node --test scripts/__tests__/qualityGate.node.test.mjs scripts/__tests__/qaReport.node.test.mjs`: **20/20 PASS**

---

## 5. Git Commits

- Branch: `qa/automated-test-suite`
- Baseline: `55d1dcd`
- Commit Phase 4B.5 được tạo ngay sau báo cáo này; mọi file WIP của người dùng được bảo toàn nguyên vẹn.

---

**Phase 4B.5 hoàn tất. Toàn bộ Phase 4B (4B.1 -> 4B.5) đã xong. Dừng và chờ nghiệm thu cuối cùng.**
