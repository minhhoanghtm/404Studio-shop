# Task Backlog

> Populate IDs and implementation details only after inspecting the repository. Do not assume a feature exists.

| ID | Epic | Task | Priority | Depends on | Acceptance criteria | Status |
|---|---|---|---|---|---|---|
| DISC-001 | E00 | Map repository architecture and runtime | P1 | SAFE-001 | Routes, packages, services, data flows documented | DONE |
| DISC-002 | E00 | Establish baseline build/test/lint | P1 | DISC-001 | Commands and failures recorded | DONE |
| DISC-003 | E00 | Audit storefront/admin journeys | P1 | DISC-001 | Nine-surface audit, findings and fixture limits documented | DONE |
| SAFE-001 | E01 | Check Git baseline and protect local changes | P0 | — | Existing changes preserved | DONE |
| SAFE-002 | E01 | Inventory env variable names safely | P1 | DISC-001 | Names documented; secret values never printed | DONE |
| DS-001 | E02 | Audit existing design tokens/components | P1 | DISC-003 | Reuse plan documented in DESIGN.md | DONE |
| DS-002 | E02 | Define accessible design system | P1 | DS-001 | Tokens, typography, spacing, states documented in DESIGN.md and applied to first fixes | DONE |
| STORE-001 | E03 | Improve navigation and homepage | P2 | DS-002 | Responsive, accessible, real content/assets | TODO |
| STORE-002 | E03 | Improve catalog discovery | P1 | DS-002 | Search/filter/sort work with real data | TODO |
| STORE-003 | E03 | Improve product detail and variants | P1 | DS-002 | Variant/stock/cart behavior verified | TODO |
| STORE-004 | E03 | Review cart and checkout | P0 | DISC-003 | Critical purchase journey passes tests | TODO |
| ADMIN-001 | E04 | Audit admin roles and workflows | P1 | DISC-001 | Routes, permissions, workflows mapped | TODO |
| ADMIN-002 | E04 | Improve admin usability | P2 | ADMIN-001, DS-002 | Existing operations remain functional | TODO |
| AI-001 | E05 | Map AI providers, prompts and RAG | P1 | DISC-001 | Data flow and secret boundaries documented | TODO |
| AI-002 | E05 | Improve AI interaction states and errors | P2 | AI-001 | Loading/error/retry/cancel verified | TODO |
| BE-001 | E06 | Audit API validation and error handling | P1 | DISC-001 | Findings and risk-ranked fixes documented | TODO |
| SEC-001 | E07 | Review auth, authorization and secrets | P0 | DISC-001 | Findings documented; no secrets exposed | IN_PROGRESS |
| PERF-001 | E08 | Baseline frontend performance | P2 | DISC-002 | Baseline and bottlenecks recorded | TODO |
| A11Y-001 | E08 | Audit accessibility and responsive behavior | P1 | DISC-003 | Critical issues logged with reproduction | TODO |
| QA-001 | E09 | Create critical journey regression suite | P1 | DISC-003 | Repeatable tests for key journeys | TODO |
| QA-002 | E09 | Final regression and release-readiness report | P1 | All applicable tasks | Build/tests and blockers documented | TODO |

## Status values
TODO, IN_PROGRESS, BLOCKED, REVIEW, DONE, NOT_APPLICABLE.

## Backlog maintenance
Add granular tasks (ideally 0.5–1 day equivalent, but estimate only when evidence permits). Every task must include file scope, dependencies, acceptance criteria, verification commands, and risk. Keep completed tasks for traceability.

## Granular execution queue — verified 2026-12-04

Existing rows above remain as epic-level work. This table defines the executable slices and their order. `Approval` means no implementation until explicit authorization; audits can proceed.

| ID | Epic / priority | File scope | Depends on | Acceptance criteria | Verification | Risk / status |
|---|---|---|---|---|---|---|
| QA-BASE-01 | E09 / P1 | `frontend/src/test/adminPolicyAndTracking.test.ts`, related tracking module | DISC-002 | Reproduce and resolve the baseline timeout without weakening the assertion | Focused Vitest and full frontend 305/305 | Low / DONE |
| SEC-AI-01 | E07 / P0 | `ai-service/src/routes/chat.route.ts`, `security/HmacAuth.ts`, backend AI proxy, Compose | DISC-001 | Configured reachability, header trust and tool impact evidenced; mitigation specified | Static trace; live exposure unverified | High / DONE |
| SEC-AI-02 | E07 / P0 | Same files plus security tests | SEC-AI-01, Approval | Client cannot claim privileged identity; internal HMAC contract retained | Targeted auth tests + AI suite | Approval / BLOCKED |
| SEC-CFG-01 | E07 / P1 | `compose*.yaml`, `backend/src/configs/validateEnv.js` | SAFE-002 | Dev/production secret defaults and published ports reviewed without values | Static config review | Medium / DONE |
| SEC-API-01 | E07 / P1 | `backend/src/app.js`, middleware, uploads route | DISC-001 | CORS, rate limit, logging and upload risks linked to routes | Focused middleware tests | Medium / DONE (audit; see PROGRESS item 9) |
| SEC-API-02 | E07 / P1 | `backend/src/middlewares/rateLimiter.middleware.js`, `backend/src/modules/uploads/upload.route.js` | SEC-API-01 | Authenticated `/upload` and `/upload/batch` are rate limited (120 req / 15 min per IP); no API contract change | node --check, eslint, rateLimiter + uploads jest 9/9 (limiter is a no-op under NODE_ENV=test) | Low / DONE |
| STORE-PUR-01 | E03 / P0 | Checkout page, order/inventory/payment routes and controllers | DISC-003 | Guest and registered quote→reservation→order→payment outcomes and failures mapped | Existing isolated checkout tests | High / IN_PROGRESS |
| STORE-PUR-02 | E03 / P1 | A single purchase defect identified by STORE-PUR-01 | STORE-PUR-01 | Repro fixed without changing payment/auth/API boundary | Focused test and smoke | Medium / TODO |
| STORE-PUR-03 | E03 / P0 | `backend/src/modules/payments/{payment.route.js,payment.controller.js,payment.service.js}`, frontend Checkout/PaymentResult and API adapter | STORE-PUR-01, Approval | Payment initiation enforces ownership; guest online method is supported securely or removed from guest choices; status verified; existing callbacks retained | Route ownership tests + isolated payment QA | Approval / BLOCKED |
| STORE-CAT-01 | E03 / P1 | `frontend/src/pages/Products`, shared API, backend products route | DISC-003 | Filters, sort, pagination, empty/error states mapped and server-side `subCategory` + tab wrapping added | Mocked browser visual QA & product query hardening tests | Low / DONE |
| STORE-PDP-01 | E03 / P1 | ProductDetail, variants API/model, cart store | DISC-003 | Stock, variants, broken-image `AV` matte fallback and mobile clearance verified | Product detail/cart Vitest + visual QA | Medium / DONE |
| ADMIN-RBAC-01 | E04 / P1 | Admin routes, `routePermissions.ts`, backend RBAC middleware/routes | DISC-001 | Admin sidebar, `ForbiddenPage` 403 UI, and role checks verified | Admin component tests & visual QA | Medium / DONE |
| ADMIN-UX-01 | E04 / P2 | `AdminDashboardPage.tsx`, `AdminLayout.tsx`, `AdminAiWorkspacePage.tsx` | ADMIN-RBAC-01, DS-001 | Truncated sidebar labels removed, `UX-08B` partial error/empty states handled, responsive grids verified | `adminDashboardUx08b.test.tsx`, `creativeStudioLayout.test.tsx`, visual QA | Low / DONE |
| AI-MAP-01 | E05 / P1 | Backend AI provider/router/tools, ai-service RAG/vector/tools | DISC-001 | Request, secret, fallback, RAG retrieval failure, prompt injection and concurrency paths documented & hardened | AI Vitest 40/40 + backend AI Jest pass | Medium / DONE |
| AI-UX-01 | E05 / P2 | `AdminAiWorkspacePage.tsx`, `CreativeStudioEditor.tsx`, `AiAssistantModal.tsx`, `ai-service` | AI-MAP-01 | Studio responsive tabs/canvas verified, long context clipping & RAG/timeout fallbacks verified | Studio canvas QA (`1440/768/390px`) & resilience tests | Low / DONE |
| BE-VALID-01 | E06 / P1 | Order/product queries, validators, upload/rate-limit middleware | DISC-001 | Regex escaping, pagination bounds, `subCategory` validator, upload limiter audited & tested | `orderQueryHardening.test.js` + backend Jest 12 suites | Medium / DONE |
| DB-QUERY-01 | E06 / P1 | Product/order/reservation/tracking models and queries | BE-VALID-01 | Hot queries & indexes audited; additive compound indexes on `Order` schema without destructive live DB changes | `order.model.js` check + Jest | Medium / DONE |
| INFRA-01 | E01 / P1 | Compose, worker entry, CI and Playwright config | DISC-002 | Startup, `compose.yaml` / `compose.prod.yaml` replica-set & resource limits, and Playwright 3-viewport config audited; `BUG-003`/`BUG-004` isolation constraints documented | Config review + Chromium smoke PASS | Medium / DONE |
| DS-TOK-01 | E02 / P1 | CSS tokens, shared components, `DESIGN.md` | DISC-003 | Scanned CSS-var opacity modifiers (`bg-[var(--...)]/...`), aligned `AccountLayout` `/10` & `AdminLayout` solid header background, `DESIGN.md` contrast tokens verified | Static scan + Chromium verification | Low / DONE |
| A11Y-UI-01 | E08 / P1 | Critical storefront/admin components | DISC-003 | Skip-to-content link + `#main-content` landmark, `QuickSearchModal` Tab trap, `CartDrawer` `isTop` trap fix, `AdminLayout` Escape/focus return verified in Vitest & Chromium | `a11yAndSeoMeta.test.tsx` + Playwright `a11y-smoke` PASS | Low / DONE |
| PERF-BND-01 | E08 / P2 | `vite.config.ts`, `App.tsx` route chunks | DISC-002 | Fixed Windows `manualChunks` path normalization & React/Zustand single-chunk grouping (fixing `useCallback` dispatcher crash `BUG-011`) and split `Admin` barrel into <=131 kB route chunks | `vite build` 5.41s + Playwright `pageErrors: []` | Low / DONE |
| SEO-META-01 | E08 / P2 | `frontend/index.html`, `RouteMetaUpdater.tsx` | DISC-003 | Removed stale developer copy from `index.html`; added per-route `document.title`, `description`, `canonical`, OpenGraph, and `noindex` rules on private routes | `a11yAndSeoMeta.test.tsx` + Playwright smoke PASS | Low / DONE |
| QA-REG-01 | E09 / P1 | Test suites and `QA_REPORT.md` | Applicable tasks | Pass/fail matrix and unresolved release gates (`SEC-AI-02`, `STORE-PUR-03`, `BUG-004`) recorded with full post-edit verification | Lint + Build + Vitest + AI + Backend mocked Jest + Chromium PASS | Low / DONE |
| STORE-PUR-04 | E03 / P0 | `backend/src/middlewares/auth.middleware.js`, cart/order/payment routes, `useCartStore.ts`, tests | STORE-PUR-01 | Only guests and customer/user roles can add to cart or order; others get 403 server-side and a toast client-side | customerOnly jest 9/9, order route jest 12/12, cartStore vitest 12/12 | Medium / DONE |
| MS-INT-01 | E02 / P1 | `AGENTS.md`, `.agents/skills/autonomous-development/SKILL.md`, `.agents/skills/motionsites-web-builder/**`, `ai-planning/{MASTER_PLAN,TASK_BACKLOG,PROGRESS,DECISIONS}.md` | SAFE-001, DS-002 | MIT-licensed MotionSites instructions, references, and QA scripts integrated for Antigravity with attribution/license preserved, `agy-fast` verified, 8-stage Atelier Vérité workflow active, zero source-code edits | Skill discovery & reference files verified; `scripts/shoot.mjs --help`; `git status` / `git diff --check` clean | Low / DONE |
| OPS-LOCAL-01 | E01 / P1 | Local Vite proxy, backend and Socket.IO runtime; planning evidence only | SAFE-001 | Reported 502/WS failure checked against live backend and proxy; restart cause identified from dev process logs | Direct/proxied health 200 when running; one later proxied health 502; proxied WebSocket connected; backend and Vite process start times aligned | Low / IN_PROGRESS (capture logs if restart repeats) |
| AI-IMG-CF-01 | E05 / P1 | Cloudflare Workers AI image adapter and focused test | AI-MAP-01 | Cloudflare model path keeps `/` separators; one real image succeeds through backend router without exposing credentials | Focused Jest 4/4, ESLint, `node --check`, live router Cloudflare image 1/1 | Low / DONE |
| AI-IMG-TIMEOUT-01 | E05 / P1 | Frontend AI request wrapper, admin AI API, backend image adapters and routing | AI-IMG-CF-01 | Poster chat/image calls permit 120 s; Cloudflare is first; unconfigured providers are skipped; provider image HTTP requests use 120 s defaults | Frontend API Vitest 8/8, backend provider Jest 5/5, frontend typecheck/lint, backend ESLint/check, live provider probes | Low / DONE (authenticated full poster UI flow not run) |
| ADMIN-PRODUCT-IMG-01 | E04 / P1 | New-product gallery and variant image defaults | SAFE-001 | `/admin/products/new` starts with an empty gallery and never persists an implicit stock photo when no image was supplied | Frontend typecheck, focused Vitest 8/8, targeted oxlint, diff check | Low / DONE |

> Note for overnight UI/UX slices (`UX-08B`, `UX-05`–`UX-07`, `UX-10`, `STORE-001`–`STORE-003`): execute each UI slice via `.agents/skills/motionsites-web-builder/SKILL.md` (`Research -> Design Direction -> Layout -> Implementation -> Browser Screenshot -> Visual Review -> Fix -> Retest`).

## Dependency order

| ID | Epic / priority | Scope | Dependencies | Acceptance and verification | Status |
|---|---|---|---|---|---|
| UX-01 | E03 / P1 | Frontend API client maintenance event | DISC-003 | Generic 503 stays local; explicit maintenance still emits the event. 18 tests and mock browser pass. | DONE |
| UX-02 | E03 / P1 | Catalog fetch and error panel | UX-01 | Errors are distinct from empty results. Retry keeps filters and restores the grid at 390, 768 and 1440px. | DONE |
| UX-03 | E08 / P1 | Header mobile navigation | DISC-003 | Enter opens, focus enters, Tab wraps both ways, Escape closes and returns focus. Chromium at 390px. | DONE |
| UX-04 | E03 / P1 | Account overview loyalty card | DS-002 | Distinguish loading, error, successful no profile and real tier. Loading, failed load and successful retry verified at three widths. | DONE |
| UX-08A | E04 / P2 | Admin revenue period panel | DS-002 | Error retains chosen range and allows retry, hiding zero totals until response succeeds. Chromium with failed and empty responses at three widths. | DONE |
| UX-08B | E04 / P2 | Admin KPI, inventory and order lists | UX-08A | Independent `kpiError`/`orderStatsError`/`inventoryError`/`customersError`/`ordersLoadError`, partial metric preservation, `adminDashboardUx08b.test.tsx` (2/2) + visual QA pass | DONE |
| UX-09 | E05 / P2 | Studio project list loading and retry | DS-002 | Loading and failure visible, active editor stays available on failed refresh, retry restores designs. Mock Chromium at three widths. | DONE |
| UX-05–07, UX-10 | E03/E04/E05 / P2–P3 | Follow-up findings in UI_UX_AUDIT.md | DISC-003 | `UX-05` server `subCategory`, `UX-10` Studio export grouping & responsive poster fit completed; `UX-07` remains blocked on `STORE-PUR-03` payment decision. | IN_PROGRESS (UX-07 blocked) |

`SAFE-001 → DISC-001 → DISC-002 + DISC-003 → SEC-AI-01 + STORE-PUR-01 + QA-BASE-01 → targeted fixes → DS/A11Y/PERF → QA-REG-01`. Tasks with `Approval` remain blocked while independent safe work continues.
