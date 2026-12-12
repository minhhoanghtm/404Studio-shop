# Final Security Audit Report

- **Hardcoded Ports & Endpoints:** `node scripts/check-hardcoded-ports.mjs` -> `1110` files scanned, **`0` violations** (`PASS`).
- **QA External Isolation (Cloudinary Guard — `REM-08`):** `backend/src/configs/cloudinary.config.js` chặn hoàn toàn kết nối Cloudinary khi `APP_ENV=qa` (trừ `QA_ALLOW_CLOUDINARY=true`), ngăn rò rỉ file kiểm thử ra hạ tầng media bên ngoài. `cloudinaryUpload.test.js` (`6/6 PASS`).
- **Route Authorization & Production Dev-Route Guard:**
  - `route-auth-allowlist.node.test.mjs`: `PASS` (`0` unapproved public sensitive routes).
  - `auth-dev-routes-prod.node.test.mjs`: `PASS` (`/api/auth/dev/reset-rate-limits` & `/dev/latest-otp` return `404` under `NODE_ENV=production`).
  - `order-user-stats-auth.regression.node.test.mjs`: `PASS` (`/api/order/user/revenue` & `purchasing_performance`: `401` anonymous, `403` customer, `200` admin).
- **IDOR, Upload, SSRF, XSS, Excel Formula Injection, AI Write Gate & RBAC:**
  - `test:qa:node` (`68/68 PASS`), `uploadSecurity.qa.integration.node.test.mjs`, `designOperations.qa.integration.node.test.mjs`, `orderOwnership.qa.integration.node.test.mjs`, `cartOwnership.qa.integration.node.test.mjs`, Playwright RBAC (`/admin` redirect, staff blocked `/admin/roles`, customer blocked `/admin/ai-assistant`): **ALL PASS**.
- **AI Security & Provider Allowlist:**
  - Customer A isolation, Indirect/Direct Prompt Injection, Tool Allowlist, `liveGovernance.node.test.mjs`, `ledgerConcurrencyAudit.node.test.mjs`: **ALL PASS**.
  - `budget-ledger.json`: `historicalBaselineRequests = 152`, `cumulativeRequests = 152`, `0` new LIVE requests.
- **Secret & PII Redaction:** `0` leaked keys/tokens/URIs/PII; no repo-level `QA_SHARED_MONGO_URI` fabricated.
- **GitHub Security Controls:** `qa-live-approval` (`prevent_self_review: true`, `AI_EVAL_GEMINI_API_KEY` environment-scoped) and `main` Branch Protection (`Quality Gate`, `strict: true`, `enforce_admins: true`) **CONFIGURED** (còn thiếu collaborator/reviewer thứ 2).
