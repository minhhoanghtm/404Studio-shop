# QA Report

## Poster timeout and provider routing checks — 2026-12-04

### Frontend timeout

| Check | Result |
|---|---|
| Generic API timeout default | 15 s; unchanged for ordinary routes |
| AI Copilot chat, image generation, Creative operations and vision analysis | Per-request 120 s after change; focused Vitest 8/8 and TypeScript check pass |

### Backend timeout and order

| Check | Result |
|---|---|
| Node inbound `requestTimeout`; Vite and Nginx `/api` proxies | Already 120 s; no change |
| Cloudflare/HF/Pollinations/OpenAI/Gemini image HTTP abort | 90 s -> 120 s default (HF can be overridden by `AI_REQUEST_TIMEOUT_MS`) |
| Image auto candidate order in live backend module | Cloudflare -> Hugging Face -> OpenAI -> Gemini (~1.1 s candidate selection); ComfyUI/Pollinations unconfigured and skipped |
| Focused backend and static checks | Jest 5/5; targeted ESLint, syntax checks and `git diff --check` pass |

### Live image probes

| Check | Result |
|---|---|
| Cloudflare first probe | Failed quickly; HTTP status not captured |
| Cloudflare repeat | HTTP 200, one image, ~2.0 s |
| Hugging Face image probe (30 s diagnostic cap) | HTTP 403 in ~0.45 s; no timeout |
| Authenticated full poster UI/HTTP route | Not run; admin session unavailable to tooling |

Recent AdminImageJob data was not read because the configured MongoDB target was not loopback. No credentials, image bytes or customer content were printed. Live probes may consume provider quota.

## AI image provider checks — 2026-12-04

### Environment placement

| Check | Result |
|---|---|
| `backend/.env` requested image and budget names | None present; root `.env` contains each once; backend effective env loads them via fallback |
| Duplicate key names in `backend/.env` | None among 62 keys |

### Routing and timeout

| Check | Result |
|---|---|
| Saved image default / fallback | `auto` / enabled |
| Auto eligible candidates | Cloudflare, Hugging Face; ComfyUI lacks local configuration |
| Image HTTP timeouts | Cloudflare/Hugging Face/Pollinations 90 s; Vite `/api` proxy 120 s; saved request timeout 60 s is not the image adapter abort timer |

### Live provider results

| Check | Result |
|---|---|
| HF `testConnection()` | CONNECTED (token only; image generation unverified) |
| Gemini `testConnection()` and image model metadata | UNAVAILABLE on text ping; configured Imagen model metadata HTTP 404 |
| Cloudflare pre-fix image request | HTTP 400, numeric code 7000 |
| Cloudflare corrected-path image request | HTTP 200, image present (~2.1 s) |
| Backend router post-fix Cloudflare image | Success, 1 image, no fallback (~3.5 s) |
| Targeted verification | Jest 4/4; ESLint, `node --check`, `git diff --check` pass |

No API keys, tokens, account identifiers, or image bytes were printed. The live test generated two Cloudflare images and may use metered quota. No authenticated HTTP admin endpoint was invoked; the same provider registry and image router methods used by the backend route were exercised directly.

## Local API and WebSocket check — 2026-12-04

| Check | Result |
|---|---|
| Backend `/api/health` and Vite proxy `/api/health` | HTTP 200 each |
| Vite `/api/settings` | HTTP 200 on two requests |
| Vite `/api/user/me`, `/api/auth/me/permissions`, `/api/admin/ai/conversations` without a session | Expected HTTP 401 on two requests per route; no 502 |
| Socket.IO WebSocket through Vite at port 5173 | Connected and received socket ID |

One subsequent check reproduced HTTP 502 on three proxied routes. Direct and proxied health then returned 200 on eight consecutive samples, and the backend/Vite process start times differed by one second. A later 26-second monitor saw no additional failure or PID change. Authenticated admin behavior and the cause of the dev-stack restart were not verified. No application code was changed.

## Overnight Autonomous Cycle — 2026-12-04 (Final Verification)

Windows workspace on `main` (`20f4372`). All checks below were re-run **after the final code edits** (`vite build`, `tsc`, `eslint`/`oxlint`, Vitest, Jest, Playwright `1440/768/390`).

| Check | Command / method | Result | Exact observed scope & counts |
|---|---|---|---|
| Workspace lint & port guard | `npm run lint` | PASS | `check:ports` 930 files / 0 violations; `oxlint` 400 files / 0 errors (400 pre-existing warnings); `eslint` 0 errors |
| Frontend typecheck & production build | `npx --prefix frontend tsc --noEmit -p frontend/tsconfig.app.json && npm --prefix frontend run build` | PASS | 0 TypeScript errors; `vite build` completed in `5.41s`; Admin monolithic 529 kB barrel split into `<=131 kB` route chunks |
| Frontend full Vitest suite | `npm --prefix frontend run test -- --maxWorkers=3` | PASS | **49/49 test files, 315/315 tests passed** (`a11yAndSeoMeta.test.tsx` + all existing & new UI/UX suites) |
| AI service Vitest & build | `npm --prefix ai-service test && npm --prefix ai-service run build` | PASS | **3/3 test files, 40/40 tests passed** (includes `chatResilienceSecurity.test.ts` 8/8 covering multi-turn, long context, retrieval failure, timeout, unavailable, prompt injection, unauthorized access, concurrent isolation) |
| Backend mocked Jest unit/route suites | `node --experimental-vm-modules ./node_modules/jest/bin/jest.js --runInBand src/middlewares/__tests__/ src/common/utils/__tests__/ src/modules/ai/__tests__/ragAndChatResilience.test.js src/modules/orders/__tests__/orderQueryHardening.test.js src/modules/orders/__tests__/order.route.test.js src/modules/reviews/__tests__/review.service.test.js src/modules/sales/__tests__/sale.service.test.js src/modules/communication/conversations/__tests__/conversation.assign.test.js` (in `backend/`) | PASS | **12/12 suites, 88/88 tests passed** (mocked DB/Redis scope; Redis-dependent / `APP_ENV=qa`-guarded suites excluded safely) |
| Playwright visual & a11y/SEO smoke | Built `frontend/dist` under Playwright (`1440/768/390` visual + `a11y-smoke.mjs`) | PASS | All 8 surfaces (`overflow: false`), skip link -> `#main-content`, `Ctrl+K` Tab trap & Escape, `noindex` `/checkout`, `index, follow` `/`, and **`pageErrors: []`** after `vite.config.ts` fix (`BUG-011`) |
| Diff hygiene | `git diff --check` | PASS | Exit 0 (CRLF/LF conversion warnings only) |
| Full backend DB/Redis E2E (`npm run test:backend`) | Pre-existing QA isolation & Redis requirement | BLOCKED / NOT_RUN | Requires isolated `APP_ENV=qa` loopback MongoDB + live Redis (`BUG-004`); not bypassed or weakened |

## Continuation verification — 2026-12-04

Windows workspace on `main`. Browser verification used the built frontend with synthetic fixtures and intercepted requests. Widths were 390, 768 and 1440 CSS px. No customer data or running backend was required.

| Check | Result | Evidence |
|---|---|---|
| UX baseline | PASS | Eight routes covering nine surfaces (navigation checked within the homepage) loaded at all three widths with no document horizontal overflow or uncaught page errors in the audited fixtures. |
| UX-01 and UX-02 | PASS | Maintenance/API suites 18/18. Generic 503 stays in catalog; retry uses the same category, query and sorting and restores the product. Explicit maintenance still opens the maintenance page. |
| UX-03 | PASS | Chromium, 390px: Enter opens, focus enters, Tab and Shift+Tab wrap, Escape closes and returns focus. |
| UX-04 | PASS | Loyalty/API suites 32/32. A delayed loyalty response shows loading, a failed fallback shows an alert without a tier, and retry loads the fixture tier at all three widths. |
| UX-09 | PASS | Studio and sidebar suites 9/9. Browser verifies loading, initial failure, successful retry, and that an existing design stays accessible after a failed list refresh. |
| UX-08A | PASS | Browser verifies a failed revenue request hides summary totals. Retrying the same seven-day period after recovery shows the legitimate zero/empty state at all three widths. |
| Backend targeted | PASS | Existing mocked order routes and customer-only middleware, 21/21. These checks do not establish provider initiation ownership. |
| AI service unit tests | PASS | 32/32. No live provider/identity path. |
| Frontend build and lint | PASS | Final scoped build and lint exit 0. Existing CSS, bundle and lint warnings remain. |
| Frontend suite | PASS | Final rerun: 47 files and 310 tests with `npm --prefix frontend run test -- --maxWorkers=3`. |
| Diff hygiene | PASS | `git diff --check` exit 0. Git reported line ending conversion warnings. Backend edits present in the workspace were outside this session's scope. |

One early targeted run passed assertions but emitted unhandled GSAP imports after Vitest teardown from the existing `productCard.test.tsx` suite. The bounded full suite subsequently passed. Real checkout, payment callbacks, live AI and production exposure are still unverified. Full backend/root tests were not rerun because the previous checkpoint already documents the QA service requirements.

## Latest run
- Date: 2026-12-04 (Asia/Bangkok)
- Branch: `main` (initial HEAD `b5ff877`; no commit made)
- Scope: Workspace baseline and QA-BASE-01 presence formatter extraction
- Environment: Windows local workspace; no verified QA services or database used

## Checks
| Check | Command / method | Result | Evidence / notes |
|---|---|---|---|
| Install consistency | Four lockfiles present; no install run | NOT_RUN | Existing `node_modules` used; lockfiles untouched |
| Lint | `npm run lint` | PASS | Port guard 925 files/0 violations; frontend/backend lint exit 0 with existing warnings |
| Typecheck | Frontend `tsc -b`, AI `tsc` through `npm run build` | PASS | Both complete; backend is JavaScript |
| Frontend unit tests | `npm --prefix frontend run test -- src/test/adminPolicyAndTracking.test.ts`; root rerun frontend phase | PASS | Focused 12/12; full frontend 305/305 |
| Backend targeted unit | `npm --prefix backend run test -- --runTestsByPath src/common/utils/__tests__/phone.test.js src/common/utils/__tests__/requireSecret.test.js` | PASS | 12/12 |
| Order route unit | `npm --prefix backend run test -- --runTestsByPath src/modules/orders/__tests__/order.route.test.js` | PASS | 12/12 with mocked facade/auth; expected error-path logs |
| AI unit tests | `npm --prefix ai-service run test` | PASS | 32/32 |
| Root test | `npm run test` | FAIL (pre-existing QA environment) | After frontend passed, backend QA-only suites refused non-QA target; Redis sandbox EACCES. Stopped after clear guard failure; do not weaken guard. |
| Integration tests | Existing QA suites | NOT_RUN | No verified loopback QA database/services; no data mutation performed |
| Build | `npm run build` after edit | PASS | Frontend and AI built; CSS gradient syntax and >500 kB chunk warnings |
| Critical journey smoke tests | Browser/manual | NOT_RUN | Local services and QA isolation not verified |
| Responsive checks | Browser/manual | NOT_RUN | Static CSS review only |
| Security review | Source trace of AI route/HMAC, Compose and route guards | FINDINGS | BUG-001 AI identity trust; BUG-003 Compose release configuration; BUG-005 payment initiation owner check; BUG-006 guest online checkout |
| Diff hygiene | `git diff --check`; `git status --short --branch` | PASS | Existing README and untracked kit preserved; no secret values inspected |

## Regressions
No new regressions observed in focused/frontend/backend-targeted/AI checks. Full QA and browser journeys remain unverified.

## Known pre-existing failures
- Initial frontend suite had one 5 s timeout in admin presence formatter test (304/305); QA-BASE-01 fixed it and full frontend rerun passed 305/305.
- Root backend Jest command includes QA-only tests and fails isolation guard outside `APP_ENV=qa` (BUG-004). Sandbox also denied Redis connection. This is separate from the frontend change.
- Lint and build emit existing warnings, including large Admin/Excel chunks; commands still exit 0.

## Release readiness
NOT READY: BUG-001 needs an approved auth-boundary mitigation if the AI service is exposed; real purchase QA, backend integration and browser checks remain. Production deployment requires explicit approval.

## Update 2026-12-04 - STORE-PUR-04 (non-customer purchase block)
| Check | Command | Result |
|---|---|---|
| New backend middleware test | `jest src/middlewares/__tests__/customerOnly.middleware.test.js` (backend) | PASS 9/9 |
| Existing order routes (mocked auth) | `jest src/modules/orders/__tests__/order.route.test.js` | PASS 12/12 |
| Frontend cart store incl. new role-guard cases | `npm test -- src/test/cartStore.test.ts` (frontend) | PASS 12/12 |
| Admin component suites | `npm test -- adminAiSidebar adminCustomerLock adminProductsPage` | PASS 8/8 (3 files) |
| Typecheck | `tsc --noEmit -p frontend/tsconfig.app.json` | PASS |
| Tooling note | `npx vitest run <file>` via run_checks | FAILS (runner resolution); use `npm test --` |
Not run: browser journey with a staff login, live backend route check with real tokens (needs isolated QA).

## Update 2026-12-04 - ADMIN-PRODUCT-IMG-01
| Check | Result |
|---|---|
| Frontend typecheck | PASS (`npx tsc --noEmit -p tsconfig.app.json`) |
| Focused variant suite | PASS (1 file, 8/8 tests) |
| Targeted oxlint | PASS, exit 0; four existing warnings in touched components |
| Diff hygiene | PASS (`git diff --check`; line-ending notices only) |
| Authenticated visual retest | NOT_RUN; no reusable admin session was available to the screenshot runner |
