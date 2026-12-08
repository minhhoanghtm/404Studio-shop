# BACKEND SECURITY HARDENING — 404STUDIO / ALVÉR

- **Branch:** `main`
- **Date:** 2026-12-08

## 1. Lỗ hổng trước khi sửa (`npm audit --omit=dev --json`)

| Package | Installed | Patched / Target | Severity | Loại | CVE / GHSA chính | Phạm vi chức năng |
|---|---|---|---|---|---|---|
| `nodemailer` | `8.0.11` | `^10.6.4` | **HIGH** | Trực tiếp | 15 advisories (`GHSA-p6gq-j5cr-w38f`, `GHSA-8m3c-c648-2xjj`, `GHSA-wmmp-3585-3rmp`, `GHSA-6vj9-mwq6-2f5v`, `GHSA-8vvx-rff5-p5rq`, `GHSA-39m8-27wv-hr27`, `GHSA-4ffr-jq9g-5ffx`, v.v.) | Gửi OTP & reset password (`email.provider.js`) |
| `sharp` | `0.34.5` | `^0.35.6` | **HIGH** | Trực tiếp | `GHSA-f88m-g3jw-g9cj` (CVE-2026-33327/33328/35590/35591), `GHSA-rgj7-g3m4-5g8c`, `GHSA-wq5f-xc86-pv6w` (CVE-2026-96889) | Resize, WebP, thumbnail, upload ảnh |
| `exceljs` | `4.4.0` | `4.4.0` (giữ nguyên) | **HIGH** (gián tiếp) | Trực tiếp (kéo `unzipper`) | Kế thừa từ `unzipper` | Import/Export XLSX |
| `unzipper` | `0.10.14` | `^0.12.5` (via `overrides`) | **HIGH** | Gián tiếp (`exceljs`) | `GHSA-2756-j7rr-9464` (Zip Slip Arbitrary File Write) | Giải nén file ZIP bên trong XLSX |

## 2. Cách khắc phục
- Nâng cấp `nodemailer` từ `^8.0.5` (`8.0.11`) lên `^10.6.4` trong [backend/package.json](file:///d:/Project/404Studio/backend/package.json).
- Nâng cấp `sharp` từ `^0.34.5` lên `^0.35.6` trong [backend/package.json](file:///d:/Project/404Studio/backend/package.json).
- Giữ nguyên `exceljs@4.4.0` (tránh downgrade breaking về `1.7.0`) và thêm `"overrides": { "exceljs": { "unzipper": "^0.12.5" } }` để vá `GHSA-2756-j7rr-9464`.
- Chạy `npm install` cập nhật `backend/package-lock.json` mà không dùng `npm audit fix --force`.

## 3. Kết quả `npm audit` sau khi vá
- `npm audit --omit=dev --audit-level=high`: **PASS (`0` HIGH, `0` CRITICAL)** — còn `6` moderate (`archiver` → `glob <= 14.0.5`, `uuid < 11.1.1` từ `exceljs`, yêu cầu breaking change).
- `npm audit --audit-level=high`: **PASS (`0` HIGH, `0` CRITICAL)** — còn `24` moderate (chủ yếu từ `jest` / `nodemon` devDependencies).

## 4. Regression Tests & Functional Smoke Tests
- **Backend Lint (`npm run lint`):** **PASS** (0 errors).
- **Functional Smoke Test (`nodemailer@10.6.4` + `sharp@0.35.6` + `exceljs@4.4.0`/`unzipper@0.12.5`):** **PASS** (`{"mailOk":true,"webpBytes":54,"xlsxRow2":["AV-01","Vest"]}`).
- **Backend Jest (`imageProcessor.service.test.js`, `cloudinaryUpload.test.js`, `importFramework.test.js`):** **PASS**. *(Lưu ý: `productExcel.test.js` yêu cầu `APP_ENV=qa` theo QA suite guard; `npm ci` trên Windows gặp khóa file `EPERM` từ tiến trình Node đang chạy nền trước đó và sẽ được xác minh sạch trên Linux Node 22 qua GitHub Actions).*
- **Frontend Regression (`npm run lint`, `npx tsc --noEmit`, `npx vitest run`, `npm run build`):** **PASS** (`63/63` files, `363/363` tests, `✓ built in 6.65s`).

## 5. Rủi ro còn tồn tại
- `6` lỗ hổng mức `moderate` trong production dependencies (`glob`, `uuid`, `archiver`, `zip-stream` từ `exceljs@4.4.0`) — không có bản vá non-breaking; theo dõi bản phát hành mới của `exceljs`.
