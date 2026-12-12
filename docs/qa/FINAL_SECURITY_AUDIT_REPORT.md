# Final Security Audit Report

- **Hardcoded Ports & Endpoints:** `node scripts/check-hardcoded-ports.mjs` -> `1114` files scanned, **`0` violations** (`PASS`).
- **GitHub Actions Secret Scan (Gitleaks):** `Security & Secret Scan` trên PR `#8` run `48939611928` -> `0` secret leaks (`PASS`, với narrow allowlist `truthKey: policy_return_7days`).
- **QA External Isolation (Cloudinary Guard — `REM-08`):** `backend/src/configs/cloudinary.config.js` chặn hoàn toàn kết nối Cloudinary khi `APP_ENV=qa` (trừ `QA_ALLOW_CLOUDINARY=true`). `cloudinaryUpload.test.js` (`6/6 PASS`).
- **Route Authorization & Production Dev-Route Guard:** `route-auth-allowlist.node.test.mjs`, `auth-dev-routes-prod.node.test.mjs`, `order-user-stats-auth.regression.node.test.mjs`: **ALL PASS**.
- **IDOR, Upload, SSRF, XSS, Excel Formula Injection, AI Write Gate & RBAC:** `test:qa:node` (`68/68 PASS`), Playwright RBAC (`/admin` redirect, staff blocked `/admin/roles`, customer blocked `/admin/ai-assistant`): **ALL PASS**.
- **AI Security & Budget Integrity:** `budget-ledger.json` giữ nguyên `historicalBaselineRequests = 152`, `cumulativeRequests = 152`, `0` new LIVE requests.
- **Secret & PII Redaction:** `0` leaked keys/tokens/URIs/PII; no fake `QA_SHARED_MONGO_URI` fabricated.
- **GitHub Security Controls:** `qa-live-approval` (`prevent_self_review: true`, `AI_EVAL_GEMINI_API_KEY` environment-scoped) and `main` Branch Protection (`Quality Gate`, `strict: true`, `enforce_admins: true`) **CONFIGURED** (còn thiếu collaborator/reviewer thứ 2).
