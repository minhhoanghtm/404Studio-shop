# GitHub Operational Setup Status & Remaining Manual Steps

## 1. Đã Hoàn Thành & Xác Minh Trên GitHub (`minhhoanghtm/404Studio-shop`)
- **`qa-live-approval` Environment (`CONFIGURED`):**
  - `prevent_self_review: true`, reviewer `minhhoanghtm` (`id: 193147484`), branch policy: `main`, `qa/*`.
  - Environment secret `AI_EVAL_GEMINI_API_KEY`: **đã nạp** (không nằm ở repository-level secret).
- **`main` Branch Protection (`CONFIGURED`):**
  - Required status check: **`Quality Gate`** (`strict: true`).
  - `enforce_admins: true`, `dismiss_stale_reviews: true`, `required_conversation_resolution: true`, `allow_force_pushes: false`, `allow_deletions: false`.

## 2. Hai Thao Tác Duy Nhất Còn Cần Người Dùng / Admin Thực Hiện
1. **Cấu hình Shared Hosted QA MongoDB (`QA_SHARED_MONGO_URI`):**
   - Tạo/chọn 1 database QA riêng (ví dụ Atlas M0 free tier tách biệt hoàn toàn khỏi Production, tên DB kết thúc bằng `_qa` như `atelier_verite_qa`, user chỉ có quyền readWrite trên DB `_qa`, bật TLS, giới hạn Network Access phù hợp).
   - Vào **GitHub Settings -> Environments -> `qa-live-approval` -> Environment secrets** (và **Repository secrets** nếu chạy `qa-shared-ledger-concurrency.yml`) → thêm secret **`QA_SHARED_MONGO_URI`**.
   - Xác minh: chạy tay workflow **`QA Shared Ledger Cross-Runner Concurrency`** (`.github/workflows/qa-shared-ledger-concurrency.yml`) với `providerRequests = 0`.
2. **Thêm Reviewer Độc Lập Thứ 2 (Khuyến nghị):**
   - Vì `minhhoanghtm` hiện là collaborator duy nhất và `prevent_self_review: true` đang bật, hãy mời thêm 1 reviewer thứ 2 vào repo, thêm vào `qa-live-approval` reviewers, và nâng `required_approving_review_count` trên `main` từ `0` lên `1`.
