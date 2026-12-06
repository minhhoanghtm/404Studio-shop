# 404Studio source audit — 2026-12-04

Method: static inspection of repository tree, manifests, route entries, representative critical paths, test/config files, plus local lint/test/build. This is a broad architecture and risk audit, not a claim that every controller, page, or browser flow was manually exercised. No live service, database, secret value, or production environment was accessed.

## Frontend and customer experience

- `frontend/src/App.tsx` defines public storefront/catalog/product/search/cart/checkout/account and admin routes. Secondary pages are lazy loaded; `HomePage` is eager. `ProtectedRoute.tsx` performs client routing checks; backend guards must remain authoritative.
- `frontend/src/shared/api/client.ts` centralizes token refresh, error mapping and API base URL. `frontend/src/pages/Checkout/CheckoutPage.tsx` connects reservations, quotes, orders and payment; it supports guest paths, which need isolated QA before claims about end-to-end purchase success.
- `frontend/src/index.css` and `admin-theme.css` contain light/dark tokens, focus-visible and reduced-motion rules. Existing design system should be reused. Browser-based keyboard and responsive audit remains A11Y-UI-01.
- Initial Vitest: 304/305 passed; one admin presence formatter test timed out when loading a full page. The formatter extraction passed 12/12 focused and 305/305 on full frontend rerun.

## Backend, API and database

- `backend/src/app.js` applies CORS, Helmet, Mongo sanitize, body limits, trace and maintenance middleware; `src/routes/index.js` mounts APIs at `/api` and a legacy root alias. Route-level guards vary by domain and need endpoint-level review (BE-VALID-01, ADMIN-RBAC-01).
- Commerce modules include products/variants, carts, orders, inventory reservations and payments. `order.route.js` has guest lookup/checkout and protected customer/admin operations; `payment.route.js` exposes callback endpoints. Verification of ownership and callback signatures is pending and must not alter payment contracts without approval.
- Mongoose models are colocated with modules. Product/order/reservation models declare indexes, but query/index alignment has not been measured. No schema or migration was run. MongoDB is required for readiness; Redis supports queues/cache/realtime.
- `backend/src/configs/validateEnv.js` and network config validate startup settings. Production backend secret presence is enforced, while weak lengths currently warn. Deployment config requires separate review.

### Checkout path matrix (static trace; no live payment)

| Path | Current source behavior | Evidence / gap |
|---|---|---|
| Quote | UI sends items/voucher/reservation to `/api/order/quote`; server validates IDs, quantities, duplicates, active products/variants and recomputes prices | `CheckoutPage.tsx`, `checkoutQuote.service.js`; isolated QA pending |
| Reservation | Optional user, 5-minute reservation; guest only when feature flag permits; detail checks account ownership | `inventory.controller.js`; existing real QA covers registered variant reservation |
| Order | UI creates order and retains ID for payment retry; backend generates guest access token and supports idempotency key | `CheckoutPage.tsx`, `createOrder.command.js`, `order.controller.js`; guest COD E2E test exists but not run here |
| COD | UI clears cart and navigates to success after successful order response | No live journey run in this session |
| MoMo/VNPay | UI offers methods to guests and calls `/api/payments/.../create/:orderId`; routes require login and service does not check order owner | BUG-005, BUG-006; auth/payment/API changes need approval |
| Return/IPN | Browser return redirects read-only; signed IPNs check signature/amount and update status | `payment.controller.js`; callback integration not run here |
| Payment result | UI asks `/api/order/:id/payment`; route requires login | Guest online status verification gap, BUG-006 |

## AI services and security

- Backend AI routes/providers coexist with standalone `ai-service/`; its internal chat endpoint is HMAC guarded. Tool calls from `NodeBackendClient.ts` sign path, timestamp and body digest, and forward identity in headers to backend `internalAi.route.js`.
- **High, conditional exposure (BUG-001):** standalone `/api/v1/chat` accepts `X-AI-End-User-Id` and `X-AI-End-User-Role` directly. The service can then send signed backend tool calls with that identity. Backend tool HMAC does not bind those identity headers to the signature. Reachability depends on deployment; base Compose publishes AI service when the optional `ai` profile is enabled. No live exploit test was performed. SEC-AI-02 needs explicit approval because it changes auth/API boundaries.
- Provider credentials exist as environment variable names in source and examples. Only names were inventoried; no values were opened or copied. Full provider/RAG/prompt mapping remains AI-MAP-01.
- A names-only static search found 166 environment identifiers in application source and 178 identifiers across seven `*env*.example` files. Critical names sampled (`AI_SERVICE_SHARED_SECRET`, token secrets, Mongo connection, CORS, provider key, frontend API URL and QA flag) are represented. Counts include aliases and development/test identifiers; this does not prove every deployment has a valid value.

## Infrastructure and QA

- Root npm scripts orchestrate lint, tests and builds across packages. CI includes gitleaks, frontend dependency audit and quality gates. `release.yml` can deploy through explicit workflow/tag; no release workflow was run.
- Base `compose.yaml` publishes frontend/backend/optional AI/Mongo/Redis ports and supplies development fallback secrets. `compose.prod.yaml` requires backend token/action/OTP secrets but inherits other base behavior. Review AI secret and public port policy before release (BUG-003); do not change infrastructure autonomously.
- Playwright has real-data QA specs and a QA setup guard. Do not run them against unverified databases. Local source checks used no services. Browser smoke, DB integration and live provider tests remain unverified in this checkpoint.
- Root `npm run test` invokes all backend Jest files, including QA-only suites; without isolated QA it fails the guard as designed (BUG-004). `backend/src/scripts/unit-test-runner.mjs` excludes known QA-only suites for local unit verification; it still needs an isolated run recorded in QA report.
- Build succeeds with warnings about outdated CSS gradient syntax, ineffective dynamic import of the profile index, and chunks above 500 kB (`Admin` about 524 kB, `excelSecurity` about 930 kB). PERF-BND-01 should measure an actual route before changing chunking.

## Priority and evidence limits

1. Resolve the approval-gated AI identity boundary before exposing the standalone AI service.
2. Verify guest and registered purchase flows in isolated QA before changing checkout/payment behavior.
3. Complete input/ownership/admin route audit and test coverage, then design/accessibility/performance slices.

Source evidence: `frontend/src/App.tsx`, `frontend/src/pages/Checkout/CheckoutPage.tsx`, `frontend/src/shared/api/client.ts`, `backend/src/app.js`, `backend/src/routes/index.js`, `backend/src/modules/orders/order.route.js`, `backend/src/modules/payments/payment.route.js`, `backend/src/modules/ai/internalAi.route.js`, `ai-service/src/routes/chat.route.ts`, `ai-service/src/tools/NodeBackendClient.ts`, `compose.yaml`, `compose.prod.yaml`, `.github/workflows/ci.yml`, package manifests.

## Continued review — 2026-12-04

The nine-surface frontend audit and priority queue are in [UI_UX_AUDIT.md](UI_UX_AUDIT.md). Chromium reviewed local build output using synthetic account, cart, catalog, order-quote and admin fixtures. This establishes UI behavior and layout under controlled conditions. It does not establish service or live checkout health.

| Finding | Defensive source review | Approval and verification gap |
|---|---|---|
| BUG-001 | `ai-service/src/index.ts` mounts the chat router. The public/dev handler has a different trust boundary from the signed internal handler. Internal shopping tools include order and profile reads, so an incorrect principal can affect personal data. | SEC-AI-02 remains blocked. Deployment exposure and actual impact remain unverified. Acceptance should require authenticated identity derived at the trusted entry point and end-to-end identity binding. |
| BUG-005 | Provider-specific initiation in `payment.service.js` finds an order without an owner comparison. The separate order payment command and payment-result read implement distinct owner checks. | STORE-PUR-03 remains blocked. Acceptance should cover the authorized owner path and rejection before any provider call. |
| BUG-006 | Checkout displays online methods in the guest form, sends order creation first, then uses the account-only provider initiation and result routes. The backend’s separate guest token path is not used by this frontend sequence. | STORE-PUR-03 remains blocked. Decide supported guest methods before changing behavior. Validate status and recovery with synthetic fixtures and provider stubs after approval. |

These three findings were checked through source and existing mocked guard tests. No identity spoofing, unauthorized payment initiation, live customer-data test, or provider call was attempted.
