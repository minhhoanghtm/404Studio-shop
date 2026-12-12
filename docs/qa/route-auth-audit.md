# Kiểm toán Xác thực & Phân quyền Route Backend (`route-auth-audit`)

- Tổng số route phát hiện: **452**
- Số route gắn cờ cần rà soát: **20**

## 1. Các route bị gắn cờ (Public nhạy cảm / Write chưa có auth)

| Mức độ / Cờ | Method | Path | Auth Middleware | RBAC | Rate Limit |
| :--- | :--- | :--- | :--- | :--- | :--- |
| MEDIUM: PUBLIC_WRITE_REVIEW | `POST` | `/api/auth/reset-password/:token` | PUBLIC | - | - |
| MEDIUM: PUBLIC_WRITE_REVIEW | `POST` | `/api/auth/register/send-otp` | PUBLIC | - | - |
| MEDIUM: PUBLIC_WRITE_REVIEW | `POST` | `/api/auth/register/verify` | PUBLIC | - | - |
| HIGH: PUBLIC_WRITE_SENSITIVE | `POST` | `/api/auth/login/otp/send` | PUBLIC | - | - |
| HIGH: PUBLIC_WRITE_SENSITIVE | `POST` | `/api/auth/login/otp/verify` | PUBLIC | - | - |
| MEDIUM: PUBLIC_WRITE_REVIEW | `POST` | `/api/auth/password/forgot` | PUBLIC | - | - |
| MEDIUM: PUBLIC_WRITE_REVIEW | `POST` | `/api/auth/password/reset` | PUBLIC | - | - |
| MEDIUM: PUBLIC_WRITE_REVIEW | `POST` | `/api/auth/otp/resend` | PUBLIC | - | - |
| MEDIUM: PUBLIC_WRITE_REVIEW | `POST` | `/api/auth/dev/reset-rate-limits` | PUBLIC | - | - |
| MEDIUM: PUBLIC_WRITE_REVIEW | `POST` | `/api/auth/signUp` | PUBLIC | - | - |
| MEDIUM: PUBLIC_WRITE_REVIEW | `POST` | `/api/auth/signIn` | PUBLIC | - | - |
| MEDIUM: PUBLIC_WRITE_REVIEW | `POST` | `/api/auth/signOut` | optionalProtectedRoute | - | - |
| MEDIUM: PUBLIC_WRITE_REVIEW | `POST` | `/api/auth/refreshToken` | PUBLIC | - | - |
| MEDIUM: PUBLIC_WRITE_REVIEW | `POST` | `/api/auth/sendOTP` | PUBLIC | - | - |
| MEDIUM: PUBLIC_WRITE_REVIEW | `POST` | `/api/auth/sendResetOTP` | PUBLIC | - | - |
| MEDIUM: PUBLIC_WRITE_REVIEW | `POST` | `/api/auth/resetPassword` | PUBLIC | - | - |
| MEDIUM: PUBLIC_WRITE_REVIEW | `POST` | `/api/auth/google/verify-otp` | PUBLIC | - | - |
| MEDIUM: PUBLIC_WRITE_REVIEW | `POST` | `/api/size-recommendations` | optionalProtectedRoute | - | - |
| MEDIUM: PUBLIC_WRITE_REVIEW | `POST` | `/api/banners/:id/click` | PUBLIC | - | - |
| MEDIUM: PUBLIC_WRITE_REVIEW | `PATCH` | `/api/pages/:slug/view` | PUBLIC | - | - |

## 2. Toàn bộ danh sách route

| Method | Path | Auth | RBAC | Rate Limit | Flag |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/me/vouchers` | protectedRoute | - | - | OK |
| `GET` | `/api/health/liveness` | PUBLIC | - | - | OK |
| `GET` | `/api/health/readiness` | PUBLIC | - | - | OK |
| `GET` | `/api/health` | PUBLIC | - | - | OK |
| `POST` | `/api/auth/register` | PUBLIC | - | - | OK |
| `POST` | `/api/auth/login` | PUBLIC | - | - | OK |
| `POST` | `/api/auth/forgot-password` | PUBLIC | - | - | OK |
| `POST` | `/api/auth/reset-password/:token` | PUBLIC | - | - | MEDIUM: PUBLIC_WRITE_REVIEW |
| `POST` | `/api/auth/register/send-otp` | PUBLIC | - | - | MEDIUM: PUBLIC_WRITE_REVIEW |
| `POST` | `/api/auth/register/verify` | PUBLIC | - | - | MEDIUM: PUBLIC_WRITE_REVIEW |
| `POST` | `/api/auth/login/otp/send` | PUBLIC | - | - | HIGH: PUBLIC_WRITE_SENSITIVE |
| `POST` | `/api/auth/login/otp/verify` | PUBLIC | - | - | HIGH: PUBLIC_WRITE_SENSITIVE |
| `POST` | `/api/auth/password/forgot` | PUBLIC | - | - | MEDIUM: PUBLIC_WRITE_REVIEW |
| `POST` | `/api/auth/password/reset` | PUBLIC | - | - | MEDIUM: PUBLIC_WRITE_REVIEW |
| `POST` | `/api/auth/otp/resend` | PUBLIC | - | - | MEDIUM: PUBLIC_WRITE_REVIEW |
| `GET` | `/api/auth/dev/latest-otp` | PUBLIC | - | - | OK |
| `POST` | `/api/auth/dev/reset-rate-limits` | PUBLIC | - | - | MEDIUM: PUBLIC_WRITE_REVIEW |
| `GET` | `/api/auth/me/permissions` | authenticate | authorize | - | OK |
| `POST` | `/api/auth/refresh` | PUBLIC | - | - | OK |
| `POST` | `/api/auth/logout` | optionalProtectedRoute | - | - | OK |
| `POST` | `/api/auth/signUp` | PUBLIC | - | - | MEDIUM: PUBLIC_WRITE_REVIEW |
| `POST` | `/api/auth/signIn` | PUBLIC | - | - | MEDIUM: PUBLIC_WRITE_REVIEW |
| `POST` | `/api/auth/signOut` | optionalProtectedRoute | - | - | MEDIUM: PUBLIC_WRITE_REVIEW |
| `POST` | `/api/auth/signOutAll` | protectedRoute | - | - | OK |
| `POST` | `/api/auth/refreshToken` | PUBLIC | - | - | MEDIUM: PUBLIC_WRITE_REVIEW |
| `POST` | `/api/auth/sendOTP` | PUBLIC | - | - | MEDIUM: PUBLIC_WRITE_REVIEW |
| `POST` | `/api/auth/sendResetOTP` | PUBLIC | - | - | MEDIUM: PUBLIC_WRITE_REVIEW |
| `POST` | `/api/auth/verify-otp` | PUBLIC | - | - | OK |
| `POST` | `/api/auth/resetPassword` | PUBLIC | - | - | MEDIUM: PUBLIC_WRITE_REVIEW |
| `POST` | `/api/auth/google` | PUBLIC | - | - | OK |
| `POST` | `/api/auth/google/verify-otp` | PUBLIC | - | - | MEDIUM: PUBLIC_WRITE_REVIEW |
| `GET` | `/api/categories` | PUBLIC | - | - | OK |
| `GET` | `/api/categories/:id` | PUBLIC | - | - | OK |
| `POST` | `/api/categories` | authenticate | authorize | - | OK |
| `PUT` | `/api/categories/:id` | authenticate | authorize | - | OK |
| `DELETE` | `/api/categories/:id` | authenticate | authorize | - | OK |
| `GET` | `/api/products/excel/template` | PUBLIC | - | - | OK |
| `GET` | `/api/products/excel/export` | authenticate | authorize | - | OK |
| `POST` | `/api/products/excel/export` | authenticate | authorize | - | OK |
| `POST` | `/api/products/excel/preview` | authenticate | authorize | - | OK |
| `POST` | `/api/products/excel/confirm` | authenticate | authorize | - | OK |
| `GET` | `/api/products/excel/error-report/:previewId` | authenticate | authorize | - | OK |
| `GET` | `/api/products/suggestions` | PUBLIC | - | - | OK |
| `GET` | `/api/products/search` | PUBLIC | - | - | OK |
| `GET` | `/api/products/category/:categoryid` | PUBLIC | - | - | OK |
| `GET` | `/api/products/detail/:id` | PUBLIC | - | - | OK |
| `GET` | `/api/products/:id/outfit` | PUBLIC | - | - | OK |
| `GET` | `/api/products/:id/complete-the-look` | PUBLIC | - | - | OK |
| `GET` | `/api/products/:id/recommendations` | optionalProtectedRoute | - | - | OK |
| `GET` | `/api/products/:id/availability` | PUBLIC | - | - | OK |
| `GET` | `/api/products/:id/reviews` | PUBLIC | - | - | OK |
| `GET` | `/api/products/catalog` | PUBLIC | - | - | OK |
| `GET` | `/api/products/admin` | authenticate | authorize | - | OK |
| `POST` | `/api/products/admin-form` | authenticate | authorize | - | OK |
| `PUT` | `/api/products/admin-form/:id` | authenticate | authorize | - | OK |
| `POST` | `/api/products` | authenticate | authorize | - | OK |
| `GET` | `/api/products` | PUBLIC | - | - | OK |
| `PUT` | `/api/products/:id` | authenticate | authorize | - | OK |
| `DELETE` | `/api/products/:id` | authenticate | authorize | - | OK |
| `GET` | `/api/products/:slug` | PUBLIC | - | - | OK |
| `GET` | `/api/products/slug/:productId` | PUBLIC | - | - | OK |
| `POST` | `/api/product_variants` | authenticate | authorize | - | OK |
| `GET` | `/api/product_variants/:product_id` | PUBLIC | - | - | OK |
| `GET` | `/api/product_variants/item/:id` | PUBLIC | - | - | OK |
| `PUT` | `/api/product_variants/:id` | authenticate | authorize | - | OK |
| `DELETE` | `/api/product_variants/:id` | authenticate | authorize | - | OK |
| `GET` | `/api/size-charts` | PUBLIC | - | - | OK |
| `GET` | `/api/size-charts/:id` | PUBLIC | - | - | OK |
| `POST` | `/api/size-recommendations` | optionalProtectedRoute | - | - | MEDIUM: PUBLIC_WRITE_REVIEW |
| `GET` | `/api/size-recommendations/profile` | protectedRoute | - | - | OK |
| `PUT` | `/api/size-recommendations/profile` | protectedRoute | - | - | OK |
| `DELETE` | `/api/size-recommendations/profile` | protectedRoute | - | - | OK |
| `GET` | `/api/admin/size-charts` | authenticate | authorize | - | OK |
| `POST` | `/api/admin/size-charts` | authenticate | authorize | - | OK |
| `PUT` | `/api/admin/size-charts/:id` | authenticate | authorize | - | OK |
| `DELETE` | `/api/admin/size-charts/:id` | authenticate | authorize | - | OK |
| `GET` | `/api/admin/import/:feature/template` | authenticate | - | - | OK |
| `POST` | `/api/admin/import/:feature` | authenticate | - | - | OK |
| `POST` | `/api/admin/import/:feature/confirm/:previewId` | authenticate | - | - | OK |
| `GET` | `/api/admin/import/jobs/:jobId` | authenticate | - | - | OK |
| `GET` | `/api/admin/import/error-report/:previewId` | authenticate | - | - | OK |
| `GET` | `/api/reviews/featured` | PUBLIC | - | - | OK |
| `GET` | `/api/reviews/product/:productId` | PUBLIC | - | - | OK |
| `GET` | `/api/reviews/:productId` | PUBLIC | - | - | OK |
| `POST` | `/api/reviews` | protectedRoute | - | - | OK |
| `GET` | `/api/reviews/admin/all` | protectedRoute, staffOrAdmin | - | - | OK |
| `GET` | `/api/reviews/admin` | protectedRoute, staffOrAdmin | - | - | OK |
| `PATCH` | `/api/reviews/admin/:id` | protectedRoute, staffOrAdmin | - | - | OK |
| `GET` | `/api/upload/health` | PUBLIC | - | - | OK |
| `POST` | `/api/upload` | protectedRoute | - | - | OK |
| `POST` | `/api/upload/batch` | protectedRoute | - | - | OK |
| `POST` | `/api/upload/video` | protectedRoute, staffOrAdmin | - | - | OK |
| `GET` | `/api/upload/admin/assets` | protectedRoute, adminOnly | - | - | OK |
| `GET` | `/api/upload/admin/orphans` | protectedRoute, adminOnly | - | - | OK |
| `DELETE` | `/api/upload/admin/assets/:id` | protectedRoute, adminOnly | - | - | OK |
| `POST` | `/api/upload/admin/cleanup-orphans` | protectedRoute, adminOnly | - | - | OK |
| `GET` | `/api/settings` | PUBLIC | - | - | OK |
| `PUT` | `/api/settings` | protectedRoute, adminOnly | - | - | OK |
| `GET` | `/api/banners/active` | PUBLIC | - | - | OK |
| `POST` | `/api/banners/:id/click` | PUBLIC | - | - | MEDIUM: PUBLIC_WRITE_REVIEW |
| `GET` | `/api/banners` | protectedRoute, adminOnly | - | - | OK |
| `GET` | `/api/banners/:id` | protectedRoute, adminOnly | - | - | OK |
| `POST` | `/api/banners` | protectedRoute, adminOnly | - | - | OK |
| `PUT` | `/api/banners/:id` | protectedRoute, adminOnly | - | - | OK |
| `DELETE` | `/api/banners/:id` | protectedRoute, adminOnly | - | - | OK |
| `PATCH` | `/api/banners/:id/toggle-status` | protectedRoute, adminOnly | - | - | OK |
| `GET` | `/api/outfits` | protectedRoute, adminOnly | - | - | OK |
| `GET` | `/api/outfits/:id` | protectedRoute, adminOnly | - | - | OK |
| `POST` | `/api/outfits` | protectedRoute, adminOnly | - | - | OK |
| `PUT` | `/api/outfits/:id` | protectedRoute, adminOnly | - | - | OK |
| `PATCH` | `/api/outfits/:id/toggle-status` | protectedRoute, adminOnly | - | - | OK |
| `DELETE` | `/api/outfits/:id` | protectedRoute, adminOnly | - | - | OK |
| `GET` | `/api/campaigns` | PUBLIC | - | - | OK |
| `GET` | `/api/campaigns/active` | PUBLIC | - | - | OK |
| `GET` | `/api/campaigns/:slug` | PUBLIC | - | - | OK |
| `GET` | `/api/sales` | PUBLIC | - | - | OK |
| `GET` | `/api/sales/active` | PUBLIC | - | - | OK |
| `GET` | `/api/sales/catalog` | PUBLIC | - | - | OK |
| `GET` | `/api/sales/reminders` | protectedRoute | - | - | OK |
| `POST` | `/api/sales/:id/reminder` | protectedRoute | - | - | OK |
| `GET` | `/api/pages` | PUBLIC | - | - | OK |
| `GET` | `/api/pages/:slug` | PUBLIC | - | - | OK |
| `PATCH` | `/api/pages/:slug/view` | PUBLIC | - | - | MEDIUM: PUBLIC_WRITE_REVIEW |
| `GET` | `/api/lookbooks` | PUBLIC | - | - | OK |
| `GET` | `/api/lookbooks/featured` | PUBLIC | - | - | OK |
| `GET` | `/api/lookbooks/:slug` | PUBLIC | - | - | OK |
| `GET` | `/api/page-sections/:pageId` | PUBLIC | - | - | OK |
| `GET` | `/api/admin/permissions` | authenticate | authorize | - | OK |
| `GET` | `/api/admin/roles` | authenticate | authorize | - | OK |
| `POST` | `/api/admin/roles` | authenticate | authorize, authorize(role:create) | - | OK |
| `PUT` | `/api/admin/roles/:id` | authenticate | authorize, authorize(role:update) | - | OK |
| `DELETE` | `/api/admin/roles/:id` | authenticate | authorize | - | OK |
| `GET` | `/api/admin/rbac/users` | authenticate | authorize | - | OK |
| `PUT` | `/api/admin/rbac/users/:id/role` | authenticate | authorize | - | OK |
| `PUT` | `/api/admin/rbac/users/:id/status` | authenticate | authorize | - | OK |
| `GET` | `/api/admin/rbac/audit-logs` | authenticate | authorize | - | OK |
| `GET` | `/api/admin/pages` | authenticate | authorize | - | OK |
| `GET` | `/api/admin/pages/:id/detail` | authenticate | authorize | - | OK |
| `GET` | `/api/admin/pages/:id` | authenticate | authorize | - | OK |
| `POST` | `/api/admin/pages` | authenticate | authorize | - | OK |
| `PUT` | `/api/admin/pages/:id` | authenticate | authorize | - | OK |
| `DELETE` | `/api/admin/pages/:id` | authenticate | authorize | - | OK |
| `PUT` | `/api/admin/pages/:id/feature` | authenticate | authorize | - | OK |
| `GET` | `/api/admin/page-sections/:pageId` | authenticate | authorize | - | OK |
| `POST` | `/api/admin/page-sections/:pageId/replace` | authenticate | authorize | - | OK |
| `PUT` | `/api/admin/page-sections/:pageId/replace` | authenticate | authorize | - | OK |
| `PUT` | `/api/admin/page-sections/:pageId/reorder` | authenticate | authorize | - | OK |
| `GET` | `/api/admin/campaigns` | authenticate | authorize | - | OK |
| `POST` | `/api/admin/campaigns` | authenticate | authorize | - | OK |
| `GET` | `/api/admin/campaigns/:id` | authenticate | authorize | - | OK |
| `PUT` | `/api/admin/campaigns/:id` | authenticate | authorize | - | OK |
| `DELETE` | `/api/admin/campaigns/:id` | authenticate | authorize | - | OK |
| `POST` | `/api/admin/campaigns/:id/products` | authenticate | authorize | - | OK |
| `PUT` | `/api/admin/campaigns/:id/products/:productId` | authenticate | authorize | - | OK |
| `DELETE` | `/api/admin/campaigns/:id/products/:productId` | authenticate | authorize | - | OK |
| `GET` | `/api/admin/sales` | authenticate | authorize | - | OK |
| `GET` | `/api/admin/sales/:id` | authenticate | authorize | - | OK |
| `POST` | `/api/admin/sales` | authenticate | authorize | - | OK |
| `PUT` | `/api/admin/sales/:id` | authenticate | authorize | - | OK |
| `PATCH` | `/api/admin/sales/:id` | authenticate | authorize | - | OK |
| `PATCH` | `/api/admin/sales/:id/disable` | authenticate | authorize | - | OK |
| `DELETE` | `/api/admin/sales/:id` | authenticate | authorize | - | OK |
| `GET` | `/api/admin/reviews` | authenticate, protectedRoute, staffOrAdmin | authorize | - | OK |
| `PATCH` | `/api/admin/reviews/:id` | authenticate, protectedRoute, staffOrAdmin | authorize | - | OK |
| `POST` | `/api/events` | authenticate, optionalProtectedRoute | authorize | - | OK |
| `POST` | `/api/events/track` | authenticate, optionalProtectedRoute | authorize | - | OK |
| `POST` | `/api/events/batch` | authenticate, optionalProtectedRoute | authorize | - | OK |
| `GET` | `/api/events/consent` | authenticate, optionalProtectedRoute | authorize | - | OK |
| `POST` | `/api/events/consent` | authenticate, optionalProtectedRoute | authorize | - | OK |
| `PUT` | `/api/events/consent` | authenticate, optionalProtectedRoute | authorize | - | OK |
| `DELETE` | `/api/events/me` | authenticate, optionalProtectedRoute | authorize | - | OK |
| `POST` | `/api/events/presence/heartbeat` | authenticate, optionalProtectedRoute | authorize | - | OK |
| `POST` | `/api/events/presence/leave` | authenticate, optionalProtectedRoute | authorize | - | OK |
| `POST` | `/api/events/presence/disassociate` | authenticate, optionalProtectedRoute | authorize | - | OK |
| `GET` | `/api/events/presence/live` | authenticate, protectedRoute, adminOnly | authorize | - | OK |
| `GET` | `/api/events/presence/stream` | authenticate, protectedRoute, adminOnly | authorize | - | OK |
| `GET` | `/api/events/presence/session/:sessionId` | authenticate, protectedRoute, adminOnly | authorize | - | OK |
| `POST` | `/api/events/presence/terminate-session` | authenticate, protectedRoute, adminOnly | authorize | - | OK |
| `GET` | `/api/events/analytics/activity` | authenticate, protectedRoute, adminOnly | authorize | - | OK |
| `GET` | `/api/events/analytics/overview` | authenticate, protectedRoute, adminOnly | authorize | - | OK |
| `GET` | `/api/events/analytics/funnel` | authenticate, protectedRoute, adminOnly | authorize | - | OK |
| `POST` | `/api/tracking` | authenticate, optionalProtectedRoute | authorize | - | OK |
| `POST` | `/api/tracking/track` | authenticate, optionalProtectedRoute | authorize | - | OK |
| `POST` | `/api/tracking/batch` | authenticate, optionalProtectedRoute | authorize | - | OK |
| `GET` | `/api/tracking/consent` | authenticate, optionalProtectedRoute | authorize | - | OK |
| `POST` | `/api/tracking/consent` | authenticate, optionalProtectedRoute | authorize | - | OK |
| `PUT` | `/api/tracking/consent` | authenticate, optionalProtectedRoute | authorize | - | OK |
| `DELETE` | `/api/tracking/me` | authenticate, optionalProtectedRoute | authorize | - | OK |
| `POST` | `/api/tracking/presence/heartbeat` | authenticate, optionalProtectedRoute | authorize | - | OK |
| `POST` | `/api/tracking/presence/leave` | authenticate, optionalProtectedRoute | authorize | - | OK |
| `POST` | `/api/tracking/presence/disassociate` | authenticate, optionalProtectedRoute | authorize | - | OK |
| `GET` | `/api/tracking/presence/live` | authenticate, protectedRoute, adminOnly | authorize | - | OK |
| `GET` | `/api/tracking/presence/stream` | authenticate, protectedRoute, adminOnly | authorize | - | OK |
| `GET` | `/api/tracking/presence/session/:sessionId` | authenticate, protectedRoute, adminOnly | authorize | - | OK |
| `POST` | `/api/tracking/presence/terminate-session` | authenticate, protectedRoute, adminOnly | authorize | - | OK |
| `GET` | `/api/tracking/analytics/activity` | authenticate, protectedRoute, adminOnly | authorize | - | OK |
| `GET` | `/api/tracking/analytics/overview` | authenticate, protectedRoute, adminOnly | authorize | - | OK |
| `GET` | `/api/tracking/analytics/funnel` | authenticate, protectedRoute, adminOnly | authorize | - | OK |
| `GET` | `/api/privacy/policy` | authenticate | authorize | - | OK |
| `GET` | `/api/privacy/consent` | authenticate, optionalProtectedRoute | authorize | - | OK |
| `PUT` | `/api/privacy/consent` | authenticate, optionalProtectedRoute | authorize | - | OK |
| `POST` | `/api/privacy/consent` | authenticate, optionalProtectedRoute | authorize | - | OK |
| `POST` | `/api/privacy/data-export` | authenticate, protectedRoute | authorize | - | OK |
| `POST` | `/api/privacy/data-requests` | authenticate, protectedRoute | authorize | - | OK |
| `GET` | `/api/privacy/data-requests` | authenticate, protectedRoute | authorize | - | OK |
| `DELETE` | `/api/privacy/data` | authenticate, optionalProtectedRoute | authorize | - | OK |
| `GET` | `/api/search/history` | authenticate, protectedRoute | authorize | - | OK |
| `DELETE` | `/api/search/history` | authenticate, protectedRoute | authorize | - | OK |
| `GET` | `/api/recommendations` | authenticate, optionalProtectedRoute | authorize | - | OK |
| `GET` | `/api/recommendations/personalized` | authenticate, optionalProtectedRoute | authorize | - | OK |
| `GET` | `/api/recommendations/home-feed` | authenticate, optionalProtectedRoute | authorize | - | OK |
| `GET` | `/api/recommendations/frequently-bought-together/:productId` | authenticate, optionalProtectedRoute | authorize | - | OK |
| `GET` | `/api/recommendations/cart` | authenticate, optionalProtectedRoute | authorize | - | OK |
| `POST` | `/api/recommendations/cart` | authenticate, optionalProtectedRoute | authorize | - | OK |
| `POST` | `/api/experiments/exposed` | authenticate, optionalProtectedRoute | authorize | - | OK |
| `GET` | `/api/experiments` | authenticate, protectedRoute, adminOnly | authorize | - | OK |
| `POST` | `/api/experiments` | authenticate, protectedRoute, adminOnly | authorize | - | OK |
| `GET` | `/api/experiments/:id` | authenticate, protectedRoute, adminOnly | authorize | - | OK |
| `PUT` | `/api/experiments/:id` | authenticate, protectedRoute, adminOnly | authorize | - | OK |
| `POST` | `/api/experiments/:id/toggle` | authenticate, protectedRoute, adminOnly | authorize | - | OK |
| `GET` | `/api/experiments/:id/analytics` | authenticate, protectedRoute, adminOnly | authorize | - | OK |
| `GET` | `/api/ai/health` | authenticate, optionalProtectedRoute | authorize | - | OK |
| `POST` | `/api/ai/search` | authenticate, optionalProtectedRoute | authorize | - | OK |
| `GET` | `/api/ai/search` | authenticate, optionalProtectedRoute | authorize | - | OK |
| `POST` | `/api/ai/chat` | authenticate, optionalProtectedRoute | authorize | - | OK |
| `GET` | `/api/ai/reviews/summary/:productId` | authenticate, optionalProtectedRoute | authorize | - | OK |
| `POST` | `/api/ai/compare` | authenticate, optionalProtectedRoute | authorize | - | OK |
| `POST` | `/api/ai/size-consult` | authenticate, optionalProtectedRoute | authorize | - | OK |
| `POST` | `/api/ai/embeddings/sync` | authenticate, protectedRoute, adminOnly | authorize | - | OK |
| `POST` | `/api/customer-ai/chat` | authenticate, optionalProtectedRoute | authorize | - | OK |
| `POST` | `/api/customer-ai/search` | authenticate, optionalProtectedRoute | authorize | - | OK |
| `GET` | `/api/customer-ai/reviews/summary/:productId` | authenticate, optionalProtectedRoute | authorize | - | OK |
| `POST` | `/api/customer-ai/compare` | authenticate, optionalProtectedRoute | authorize | - | OK |
| `POST` | `/api/customer-ai/size-consult` | authenticate, optionalProtectedRoute | authorize | - | OK |
| `GET` | `/api/customer-ai/recommendations/personalized` | authenticate, optionalProtectedRoute | authorize | - | OK |
| `GET` | `/api/customer-ai/recommendations/product/:productId` | authenticate, optionalProtectedRoute | authorize | - | OK |
| `GET` | `/api/customer-ai/recommendations/frequently-bought-together/:productId` | authenticate, optionalProtectedRoute | authorize | - | OK |
| `POST` | `/api/customer-ai/recommendations/cart` | authenticate, optionalProtectedRoute | authorize | - | OK |
| `GET` | `/api/admin/ai/qa-context` | authenticate, protectedRoute, staffOrAdmin | authorize | - | OK |
| `POST` | `/api/admin/ai/chat` | authenticate, protectedRoute, staffOrAdmin | authorize | - | OK |
| `POST` | `/api/admin/ai/confirm-action` | authenticate, protectedRoute, staffOrAdmin | authorize | - | OK |
| `POST` | `/api/admin/ai/cancel-action` | authenticate, protectedRoute, staffOrAdmin | authorize | - | OK |
| `GET` | `/api/admin/ai/conversations` | authenticate, protectedRoute, staffOrAdmin | authorize | - | OK |
| `GET` | `/api/admin/ai/conversations/:id` | authenticate, protectedRoute, staffOrAdmin | authorize | - | OK |
| `DELETE` | `/api/admin/ai/conversations/:id` | authenticate, protectedRoute, staffOrAdmin | authorize | - | OK |
| `GET` | `/api/admin/ai/insights` | authenticate, protectedRoute, staffOrAdmin | authorize | - | OK |
| `GET` | `/api/admin/ai/designs` | authenticate, protectedRoute, staffOrAdmin | authorize | - | OK |
| `POST` | `/api/admin/ai/designs` | authenticate, protectedRoute, staffOrAdmin | authorize | - | OK |
| `POST` | `/api/admin/ai/designs/validate` | authenticate, protectedRoute, staffOrAdmin | authorize | - | OK |
| `POST` | `/api/admin/ai/designs/operations` | authenticate, protectedRoute, staffOrAdmin | authorize | - | OK |
| `GET` | `/api/admin/ai/brand-kit` | authenticate, protectedRoute, staffOrAdmin | authorize | - | OK |
| `GET` | `/api/admin/ai/analytics` | authenticate, protectedRoute, staffOrAdmin | authorize | - | OK |
| `GET` | `/api/admin/ai/export-report` | authenticate, protectedRoute, staffOrAdmin | authorize | - | OK |
| `GET` | `/api/admin/ai/reports/export` | authenticate, protectedRoute, staffOrAdmin | authorize | - | OK |
| `GET` | `/api/admin/ai/settings` | authenticate, protectedRoute, staffOrAdmin, adminOnly | authorize | - | OK |
| `PUT` | `/api/admin/ai/settings` | authenticate, protectedRoute, staffOrAdmin, adminOnly | authorize | - | OK |
| `POST` | `/api/admin/ai/settings/test-connection` | authenticate, protectedRoute, staffOrAdmin, adminOnly | authorize | - | OK |
| `GET` | `/api/admin/ai/usage` | authenticate, protectedRoute, staffOrAdmin, adminOnly | authorize | - | OK |
| `POST` | `/api/admin/ai/images/upload` | authenticate, protectedRoute, staffOrAdmin | authorize | - | OK |
| `POST` | `/api/admin/ai/vision/analyze` | authenticate, protectedRoute, staffOrAdmin | authorize | - | OK |
| `GET` | `/api/admin/ai/intelligence/overview` | authenticate, protectedRoute, staffOrAdmin | authorize | - | OK |
| `POST` | `/api/admin/ai/intelligence/product-content/generate` | authenticate, protectedRoute, staffOrAdmin | authorize | - | OK |
| `POST` | `/api/admin/ai/intelligence/analyst/query` | authenticate, protectedRoute, staffOrAdmin | authorize | - | OK |
| `GET` | `/api/admin/ai/intelligence/analyst/history` | authenticate, protectedRoute, staffOrAdmin | authorize | - | OK |
| `GET` | `/api/admin/ai/intelligence/inventory/forecast` | authenticate, protectedRoute, staffOrAdmin | authorize | - | OK |
| `GET` | `/api/admin/ai/intelligence/support/conversations` | authenticate, protectedRoute, staffOrAdmin | authorize | - | OK |
| `POST` | `/api/admin/ai/intelligence/support/conversations/:id/analyze` | authenticate, protectedRoute, staffOrAdmin | authorize | - | OK |
| `POST` | `/api/admin/ai/intelligence/support/conversations/:id/send-reply` | authenticate, protectedRoute, staffOrAdmin | authorize | - | OK |
| `GET` | `/api/admin/ai/intelligence/fraud/monitor` | authenticate, protectedRoute, staffOrAdmin | authorize | - | OK |
| `POST` | `/api/admin/ai/intelligence/fraud/orders/:id/review` | authenticate, protectedRoute, staffOrAdmin | authorize | - | OK |
| `GET` | `/api/admin/ai/intelligence/moderation/reviews` | authenticate, protectedRoute, staffOrAdmin | authorize | - | OK |
| `POST` | `/api/admin/ai/intelligence/moderation/reviews/:id/analyze` | authenticate, protectedRoute, staffOrAdmin | authorize | - | OK |
| `POST` | `/api/admin/ai/intelligence/moderation/reviews/:id/action` | authenticate, protectedRoute, staffOrAdmin | authorize | - | OK |
| `GET` | `/api/admin/ai/intelligence/pricing/recommendations` | authenticate, protectedRoute, staffOrAdmin | authorize | - | OK |
| `GET` | `/api/ai/admin/qa-context` | authenticate, protectedRoute, staffOrAdmin | authorize | - | OK |
| `POST` | `/api/ai/admin/chat` | authenticate, protectedRoute, staffOrAdmin | authorize | - | OK |
| `POST` | `/api/ai/admin/confirm-action` | authenticate, protectedRoute, staffOrAdmin | authorize | - | OK |
| `POST` | `/api/ai/admin/cancel-action` | authenticate, protectedRoute, staffOrAdmin | authorize | - | OK |
| `GET` | `/api/ai/admin/conversations` | authenticate, protectedRoute, staffOrAdmin | authorize | - | OK |
| `GET` | `/api/ai/admin/conversations/:id` | authenticate, protectedRoute, staffOrAdmin | authorize | - | OK |
| `DELETE` | `/api/ai/admin/conversations/:id` | authenticate, protectedRoute, staffOrAdmin | authorize | - | OK |
| `GET` | `/api/ai/admin/insights` | authenticate, protectedRoute, staffOrAdmin | authorize | - | OK |
| `GET` | `/api/ai/admin/designs` | authenticate, protectedRoute, staffOrAdmin | authorize | - | OK |
| `POST` | `/api/ai/admin/designs` | authenticate, protectedRoute, staffOrAdmin | authorize | - | OK |
| `POST` | `/api/ai/admin/designs/validate` | authenticate, protectedRoute, staffOrAdmin | authorize | - | OK |
| `POST` | `/api/ai/admin/designs/operations` | authenticate, protectedRoute, staffOrAdmin | authorize | - | OK |
| `GET` | `/api/ai/admin/brand-kit` | authenticate, protectedRoute, staffOrAdmin | authorize | - | OK |
| `GET` | `/api/ai/admin/analytics` | authenticate, protectedRoute, staffOrAdmin | authorize | - | OK |
| `GET` | `/api/ai/admin/export-report` | authenticate, protectedRoute, staffOrAdmin | authorize | - | OK |
| `GET` | `/api/ai/admin/reports/export` | authenticate, protectedRoute, staffOrAdmin | authorize | - | OK |
| `GET` | `/api/ai/admin/settings` | authenticate, protectedRoute, staffOrAdmin, adminOnly | authorize | - | OK |
| `PUT` | `/api/ai/admin/settings` | authenticate, protectedRoute, staffOrAdmin, adminOnly | authorize | - | OK |
| `POST` | `/api/ai/admin/settings/test-connection` | authenticate, protectedRoute, staffOrAdmin, adminOnly | authorize | - | OK |
| `GET` | `/api/ai/admin/usage` | authenticate, protectedRoute, staffOrAdmin, adminOnly | authorize | - | OK |
| `POST` | `/api/ai/admin/images/upload` | authenticate, protectedRoute, staffOrAdmin | authorize | - | OK |
| `POST` | `/api/ai/admin/vision/analyze` | authenticate, protectedRoute, staffOrAdmin | authorize | - | OK |
| `GET` | `/api/ai/admin/intelligence/overview` | authenticate, protectedRoute, staffOrAdmin | authorize | - | OK |
| `POST` | `/api/ai/admin/intelligence/product-content/generate` | authenticate, protectedRoute, staffOrAdmin | authorize | - | OK |
| `POST` | `/api/ai/admin/intelligence/analyst/query` | authenticate, protectedRoute, staffOrAdmin | authorize | - | OK |
| `GET` | `/api/ai/admin/intelligence/analyst/history` | authenticate, protectedRoute, staffOrAdmin | authorize | - | OK |
| `GET` | `/api/ai/admin/intelligence/inventory/forecast` | authenticate, protectedRoute, staffOrAdmin | authorize | - | OK |
| `GET` | `/api/ai/admin/intelligence/support/conversations` | authenticate, protectedRoute, staffOrAdmin | authorize | - | OK |
| `POST` | `/api/ai/admin/intelligence/support/conversations/:id/analyze` | authenticate, protectedRoute, staffOrAdmin | authorize | - | OK |
| `POST` | `/api/ai/admin/intelligence/support/conversations/:id/send-reply` | authenticate, protectedRoute, staffOrAdmin | authorize | - | OK |
| `GET` | `/api/ai/admin/intelligence/fraud/monitor` | authenticate, protectedRoute, staffOrAdmin | authorize | - | OK |
| `POST` | `/api/ai/admin/intelligence/fraud/orders/:id/review` | authenticate, protectedRoute, staffOrAdmin | authorize | - | OK |
| `GET` | `/api/ai/admin/intelligence/moderation/reviews` | authenticate, protectedRoute, staffOrAdmin | authorize | - | OK |
| `POST` | `/api/ai/admin/intelligence/moderation/reviews/:id/analyze` | authenticate, protectedRoute, staffOrAdmin | authorize | - | OK |
| `POST` | `/api/ai/admin/intelligence/moderation/reviews/:id/action` | authenticate, protectedRoute, staffOrAdmin | authorize | - | OK |
| `GET` | `/api/ai/admin/intelligence/pricing/recommendations` | authenticate, protectedRoute, staffOrAdmin | authorize | - | OK |
| `POST` | `/api/internal/ai/tools/:tool` | authenticate | authorize | - | OK |
| `GET` | `/api/inventory/availability` | authenticate | authorize | - | OK |
| `POST` | `/api/inventory/reservations` | authenticate, optionalProtectedRoute | authorize | - | OK |
| `GET` | `/api/inventory/reservations/:id` | authenticate, optionalProtectedRoute | authorize | - | OK |
| `POST` | `/api/inventory/reservations/:id/release` | authenticate, optionalProtectedRoute | authorize | - | OK |
| `POST` | `/api/inventory/reservations/:id/cancel` | authenticate, optionalProtectedRoute | authorize | - | OK |
| `GET` | `/api/admin/inventory/config` | authenticate | authorize | - | OK |
| `GET` | `/api/admin/inventory/skus` | authenticate | authorize | - | OK |
| `GET` | `/api/admin/inventory/stock-receipts` | authenticate | authorize | - | OK |
| `GET` | `/api/admin/inventory/stock-receipts/:id` | authenticate | authorize | - | OK |
| `POST` | `/api/admin/inventory/stock-receipts` | authenticate | authorize, authorize(inventory:confirm) | - | OK |
| `POST` | `/api/admin/inventory/stock-receipts/:id/confirm` | authenticate | authorize | - | OK |
| `POST` | `/api/admin/inventory/stock-receipts/:id/cancel` | authenticate | authorize | - | OK |
| `GET` | `/api/admin/inventory/suppliers` | authenticate | authorize | - | OK |
| `POST` | `/api/admin/inventory/suppliers` | authenticate | authorize | - | OK |
| `PUT` | `/api/admin/inventory/suppliers/:id` | authenticate | authorize | - | OK |
| `DELETE` | `/api/admin/inventory/suppliers/:id` | authenticate | authorize | - | OK |
| `GET` | `/api/admin/inventory/stock-movements` | authenticate | authorize | - | OK |
| `GET` | `/api/admin/inventory/stock-movements/export` | authenticate | authorize | - | OK |
| `POST` | `/api/admin/inventory/stock-adjustments` | authenticate | authorize | - | OK |
| `POST` | `/api/checkout/reservations` | authenticate, optionalProtectedRoute | authorize | - | OK |
| `GET` | `/api/checkout/reservations/:id` | authenticate, optionalProtectedRoute | authorize | - | OK |
| `POST` | `/api/checkout/reservations/:id/cancel` | authenticate, optionalProtectedRoute | authorize | - | OK |
| `GET` | `/api/user/me` | authenticate, protectedRoute | authorize | - | OK |
| `PUT` | `/api/user/updatePassword` | authenticate, protectedRoute | authorize | - | OK |
| `PUT` | `/api/user/updateProfile` | authenticate, protectedRoute | authorize | - | OK |
| `PUT` | `/api/user/phone/send-otp` | authenticate, protectedRoute | authorize | - | OK |
| `PUT` | `/api/user/phone/verify` | authenticate, protectedRoute | authorize | - | OK |
| `POST` | `/api/user/addresses` | authenticate, protectedRoute | authorize | - | OK |
| `PUT` | `/api/user/addresses/:addressId/default` | authenticate, protectedRoute | authorize | - | OK |
| `DELETE` | `/api/user/addresses/:addressId` | authenticate, protectedRoute | authorize | - | OK |
| `GET` | `/api/user/admin/users` | authenticate, protectedRoute | authorize | - | OK |
| `GET` | `/api/user/admin/all` | authenticate, protectedRoute | authorize | - | OK |
| `POST` | `/api/user/admin/users` | authenticate, protectedRoute | authorize | - | OK |
| `PUT` | `/api/user/admin/users/:id` | authenticate, protectedRoute | authorize | - | OK |
| `PUT` | `/api/user/admin/:id/status` | authenticate, protectedRoute | authorize | - | OK |
| `DELETE` | `/api/user/admin/users/:id` | authenticate, protectedRoute | authorize | - | OK |
| `POST` | `/api/cart` | authenticate, protectedRoute, customerOnly | authorize | - | OK |
| `GET` | `/api/cart` | authenticate, protectedRoute, customerOnly | authorize | - | OK |
| `PUT` | `/api/cart/:id` | authenticate, protectedRoute, customerOnly | authorize | - | OK |
| `DELETE` | `/api/cart/:id` | authenticate, protectedRoute, customerOnly | authorize | - | OK |
| `POST` | `/api/cart_items` | authenticate, protectedRoute, customerOnly | authorize | - | OK |
| `GET` | `/api/cart_items/:cartId` | authenticate, protectedRoute, customerOnly | authorize | - | OK |
| `PUT` | `/api/cart_items/:id` | authenticate, protectedRoute, customerOnly | authorize | - | OK |
| `DELETE` | `/api/cart_items/:id` | authenticate, protectedRoute, customerOnly | authorize | - | OK |
| `GET` | `/api/favorites` | authenticate, protectedRoute, customerOnly | authorize | - | OK |
| `POST` | `/api/favorites` | authenticate, protectedRoute, customerOnly | authorize | - | OK |
| `POST` | `/api/favorites/toggle` | authenticate, protectedRoute, customerOnly | authorize | - | OK |
| `DELETE` | `/api/favorites` | authenticate, protectedRoute, customerOnly | authorize | - | OK |
| `DELETE` | `/api/favorites/:productId` | authenticate, protectedRoute, customerOnly | authorize | - | OK |
| `GET` | `/api/order/guest-lookup` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute | authorize | - | OK |
| `POST` | `/api/order/guest-lookup` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute | authorize | - | OK |
| `GET` | `/api/order` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute | authorize | - | OK |
| `POST` | `/api/order/quote` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute | authorize | - | OK |
| `POST` | `/api/order` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute | authorize | - | OK |
| `PUT` | `/api/order/guest/:id` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute | authorize | - | OK |
| `DELETE` | `/api/order/guest/:id` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute | authorize | - | OK |
| `POST` | `/api/order/guest/:id/payment` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute | authorize | - | OK |
| `PUT` | `/api/order/:id` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute | authorize | - | OK |
| `DELETE` | `/api/order/:id` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute | authorize | - | OK |
| `POST` | `/api/order/payment` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute | authorize | - | OK |
| `GET` | `/api/order/payment/callback` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute | authorize | - | OK |
| `GET` | `/api/order/:id/payment` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute | authorize | - | OK |
| `GET` | `/api/order/admin/kpi` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute | authorize | - | OK |
| `GET` | `/api/order/admin/revenue` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute | authorize | - | OK |
| `GET` | `/api/order/admin/stats` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute | authorize | - | OK |
| `GET` | `/api/order/admin/orders` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute | authorize | - | OK |
| `PATCH` | `/api/order/admin/orders/:id/status` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute | authorize | - | OK |
| `GET` | `/api/order/user/revenue` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute | authorize | - | OK |
| `GET` | `/api/order/user/purchasing_performance` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute | authorize | - | OK |
| `GET` | `/api/order_items/:order_id` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute | authorize, authorize(order:view) | - | OK |
| `POST` | `/api/order_items` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute | authorize | - | OK |
| `PUT` | `/api/order_items/:id` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute | authorize | - | OK |
| `DELETE` | `/api/order_items/:id` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute | authorize | - | OK |
| `POST` | `/api/payments/vnpay/create/:orderId` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute | authorize | - | OK |
| `GET` | `/api/payments/vnpay/return` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute | authorize | - | OK |
| `GET` | `/api/payments/vnpay/ipn` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute | authorize | - | OK |
| `POST` | `/api/payments/momo/create/:orderId` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute | authorize | - | OK |
| `GET` | `/api/payments/momo/return` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute | authorize | - | OK |
| `POST` | `/api/payments/momo/ipn` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute | authorize | - | OK |
| `GET` | `/api/vouchers` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute | authorize | - | OK |
| `GET` | `/api/vouchers/public` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute | authorize | - | OK |
| `POST` | `/api/vouchers/claim` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute, noAdmin | authorize | claimRateLimiter | OK |
| `GET` | `/api/vouchers/check` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute | authorize | validateVoucherRateLimiter | OK |
| `GET` | `/api/vouchers/best-for-cart` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute | authorize | validateVoucherRateLimiter | OK |
| `GET` | `/api/vouchers/:id/eligible-products` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute | authorize | - | OK |
| `POST` | `/api/vouchers/:id/save` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute, noAdmin | authorize | claimRateLimiter | OK |
| `DELETE` | `/api/vouchers/:id/save` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute, noAdmin | authorize | claimRateLimiter | OK |
| `GET` | `/api/vouchers/wallet` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute | authorize | - | OK |
| `POST` | `/api/vouchers/validate` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute | authorize | validateVoucherRateLimiter | OK |
| `GET` | `/api/vouchers/admin/stats` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute | authorize | - | OK |
| `GET` | `/api/vouchers/admin` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute | authorize | - | OK |
| `POST` | `/api/vouchers/admin` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute | authorize | - | OK |
| `PUT` | `/api/vouchers/admin/:id` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute | authorize | - | OK |
| `DELETE` | `/api/vouchers/admin/:id` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute | authorize | - | OK |
| `PATCH` | `/api/vouchers/admin/:id/status` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute | authorize | - | OK |
| `GET` | `/api/admin/conversations` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute | authorize | - | OK |
| `GET` | `/api/admin/conversations/unassigned` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute | authorize | - | OK |
| `GET` | `/api/admin/conversations/my` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute | authorize | - | OK |
| `POST` | `/api/admin/conversations/:id/assign` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute | authorize | - | OK |
| `POST` | `/api/admin/conversations/:id/transfer` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute | authorize | - | OK |
| `POST` | `/api/admin/conversations/:id/close` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute | authorize | - | OK |
| `POST` | `/api/admin/conversations/:id/reopen` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute | authorize | - | OK |
| `POST` | `/api/admin/conversations/:id/read` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute | authorize | - | OK |
| `GET` | `/api/admin/messages/:conversationId` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute | authorize | - | OK |
| `POST` | `/api/admin/support/send` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute | authorize | - | OK |
| `POST` | `/api/chat/ai/send` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute, noAdmin | authorize | (anonymous) | OK |
| `POST` | `/api/chat/guest/init` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute | authorize | - | OK |
| `POST` | `/api/chat/guest/send` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute | authorize | - | OK |
| `GET` | `/api/chat/guest/messages/:conversationId` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute | authorize | - | OK |
| `GET` | `/api/chat/guest/staff-status` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute | authorize | - | OK |
| `GET` | `/api/chat/staff-status` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute | authorize | - | OK |
| `POST` | `/api/chat/ai/actions/:id/confirm` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute, noAdmin | authorize | - | OK |
| `POST` | `/api/chat/ai/actions/:id/cancel` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute, noAdmin | authorize | - | OK |
| `POST` | `/api/chat/support/send` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute, noAdmin | authorize | - | OK |
| `GET` | `/api/chat/conversations` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute, noAdmin | authorize | - | OK |
| `GET` | `/api/chat/messages/:conversationId` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute, noAdmin | authorize | - | OK |
| `GET` | `/api/shipping/provinces` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute | authorize | - | OK |
| `GET` | `/api/shipping/districts` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute | authorize | - | OK |
| `GET` | `/api/shipping/wards` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute | authorize | - | OK |
| `POST` | `/api/shipping/calculate-fee` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute | authorize | - | OK |
| `GET` | `/api/loyalty/profile` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute | authorize | - | OK |
| `GET` | `/api/loyalty/transactions` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute | authorize | - | OK |
| `GET` | `/api/loyalty/tiers` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute | authorize | - | OK |
| `GET` | `/api/loyalty/admin/stats` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute, staffOrAdmin | authorize | - | OK |
| `GET` | `/api/loyalty/admin/customers` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute, staffOrAdmin | authorize | - | OK |
| `GET` | `/api/loyalty/admin/transactions` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute, staffOrAdmin | authorize | - | OK |
| `PUT` | `/api/loyalty/admin/tiers` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute, adminOnly | authorize | - | OK |
| `GET` | `/api/collections` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute | authorize | - | OK |
| `GET` | `/api/collections/:slug` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute | authorize | - | OK |
| `GET` | `/api/journal` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute | authorize | - | OK |
| `GET` | `/api/journal/bookmarks` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute | authorize | - | OK |
| `POST` | `/api/journal/:id/bookmark` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute | authorize | - | OK |
| `GET` | `/api/journal/admin` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute | authorize | - | OK |
| `POST` | `/api/journal/admin` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute | authorize | - | OK |
| `PUT` | `/api/journal/admin/:id` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute | authorize | - | OK |
| `DELETE` | `/api/journal/admin/:id` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute | authorize | - | OK |
| `GET` | `/api/journal/:slug` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute | authorize | - | OK |
| `GET` | `/api/support/info` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute | authorize | - | OK |
| `POST` | `/api/support/tickets` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute | authorize | - | OK |
| `GET` | `/api/appointments/availability` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute | authorize | - | OK |
| `POST` | `/api/appointments` | authenticate, protectedRoute, customerOnly, optionalProtectedRoute | authorize | - | OK |
