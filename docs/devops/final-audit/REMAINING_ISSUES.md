# REMAINING ISSUES — 404STUDIO (`main`)

1. **HIGH — 4 Backend npm audit vulnerabilities:**
   - `nodemailer <= 10.1.3`, `sharp <= 0.35.5-rc.1`, `unzipper <= 0.12.3` (qua `exceljs`) có lỗ hổng High. Chưa chạy `npm audit fix --force` vì là breaking change (`exceljs@1.7.0`, `nodemailer@10.6.4`, `sharp@0.35.6`). Cần tách nhánh riêng để nâng cấp và kiểm thử hồi quy upload/email/excel.
2. **LOW — Node.js 20 action deprecation warnings trên GitHub Actions:**
   - `actions/checkout@v4`, `actions/setup-node@v4`, `gitleaks/gitleaks-action@v2`, `docker/*` hiển thị cảnh báo deprecation Node 20 (đang tự chạy trên Node 24 runner).
3. **LOW — Oxlint warnings trên Frontend:**
   - `0` errors nhưng còn `486` warnings (ví dụ unused `ShieldAlert` trong `src/App.tsx`, `react-hooks/exhaustive-deps` trong `ModalContext.tsx` và `CartPage.tsx`).
4. **INFO — Thay đổi đang nằm ở `wip/inventory-receipts` stash:**
   - Các cập nhật Performance Phase 2 (`cluster.js`, Redis slug cache), Final Performance Audit, và một số tính năng mới chưa commit trên `wip/inventory-receipts` hiện được bảo toàn nguyên vẹn trong `git stash` (`wip-inventory-receipts-backup-before-main-audit`), chưa đưa vào `main`.
