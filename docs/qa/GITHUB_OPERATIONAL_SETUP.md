# GitHub Operational Setup Guide (Manual Admin Checklist)

Tài liệu hướng dẫn Repo Admin cấu hình các lớp bảo vệ thực tế trên GitHub (`minhhoanghtm/404Studio-shop`) để chuyển hệ thống từ `TECHNICALLY VERIFIED` sang `LIVE READY`:

## 1. Tạo GitHub Environment `qa-live-approval`
1. Mở **Repository Settings -> Environments -> New environment**, đặt tên chính xác: **`qa-live-approval`**.
2. Trong **Deployment protection rules**:
   - Bật **Required reviewers** và thêm ít nhất 1 reviewer có quyền phê duyệt ngân sách LIVE.
   - Bật **Prevent self-review** (nếu tổ chức hỗ trợ) hoặc đảm bảo người chạy không tự duyệt.
3. Trong **Deployment branches and tags**: giới hạn chỉ chạy từ nhánh được phép (ví dụ `main` hoặc `qa/*`).
4. Trong **Environment secrets**:
   - Thêm secret **`AI_EVAL_GEMINI_API_KEY`** (chỉ dùng khóa QA riêng, tuyệt đối không dùng khóa Production).
   - Không đặt `AI_EVAL_GEMINI_API_KEY` ở cấp Repository Secret để PR workflow không thể truy cập.

## 2. Cấu Hình Branch Protection Cho `main`
1. Mở **Repository Settings -> Branches -> Add branch protection rule** (hoặc Rulesets).
2. **Branch name pattern:** `main`.
3. Bật **Require a pull request before merging** + **Require approvals** (tối thiểu 1) + **Dismiss stale pull request approvals when new commits are pushed**.
4. Bật **Require status checks to pass before merging** + **Require branches to be up to date before merging**.
5. Tìm và chọn status check bắt buộc: **`Quality Gate`** (job `quality-gate` trong `.github/workflows/ci.yml`).
6. Bật **Do not allow bypassing the above settings**, tắt **Allow force pushes** và tắt **Allow deletions**.

## 3. Kiểm Chứng Sau Khi Cấu Hình
Chạy lệnh chỉ đọc bằng GitHub CLI để xác nhận không còn HTTP `404`:
```bash
gh api repos/minhhoanghtm/404Studio-shop/environments/qa-live-approval
gh api repos/minhhoanghtm/404Studio-shop/branches/main/protection
```
