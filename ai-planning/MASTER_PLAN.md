# 404Studio — Master Plan

## Mission
Improve Atelier Vérité end-to-end: premium customer experience, reliable commerce workflows, useful admin tools, dependable AI capabilities, secure backend, responsive UI, performance, observability, and maintainable architecture.

## Product principles
1. Premium editorial fashion identity; product imagery and content lead.
2. Shopping flows are clear, fast, accessible, and trustworthy.
3. Admin workflows optimize real operational work, not decorative dashboards.
4. AI features are transparent, permission-aware, observable, and safe.
5. Preserve current business logic and data unless a change is approved.
6. Mobile is a first-class experience.
7. Every feature is measurable and testable.

## Planning rule
This is a living plan. Phase ordering and tasks must be validated against the actual repository. Do not assume every listed feature exists. Mark irrelevant items `NOT_APPLICABLE` with evidence rather than implementing imaginary scope.

## Epics
### E00 — Discovery and baseline
- Map architecture, routes, modules, data flows, integrations, deployment assumptions.
- Record current build/test/lint status.
- Identify critical user journeys and existing regressions.
- Create UI/UX and technical audit.

### E01 — Safety and engineering foundation
- Confirm Git baseline and recovery strategy.
- Map secrets and environment variable names without revealing values.
- Review dependency health and scripts.
- Establish smoke tests and local run instructions.

### E02 — Product design system
- Audit existing tokens/components.
- Define typography, color, spacing, surfaces, controls, states, responsive rules.
- Establish accessibility and motion standards.
- Implement incrementally; avoid parallel component systems.

### E03 — Storefront experience
- Homepage/editorial storytelling.
- Navigation, search, category and collection discovery.
- Catalog filters/sort/pagination.
- Product detail, gallery, variants, stock and add-to-cart.
- Cart and checkout.
- Account, order history and support if present.

### E04 — Admin and operations
- Admin information architecture.
- Products, orders, customers, inventory and content workflows if present.
- Analytics based only on real data.
- Roles/permissions and auditability.
- Responsive admin usability.

### E05 — AI and creative capabilities
- Inventory current AI services, providers, prompts, RAG and workflows.
- Verify server-side key handling and permission boundaries.
- Improve loading, error, retry, cancellation and usage feedback.
- Add evaluation tests and traceability.
- Preserve existing provider integrations and contracts unless approved.

### E06 — Backend and data reliability
- API validation and error consistency.
- Authorization and tenant/data isolation where applicable.
- Database query and indexing review.
- Cache and queue reliability where applicable.
- Realtime event correctness where applicable.
- Backward-compatible changes first.

### E07 — Security and privacy
- Threat model critical flows.
- Review authentication, authorization, input validation, upload handling, CORS, rate limiting, logging and secrets.
- Address dependency vulnerabilities proportionately.
- Never run destructive production tests.

### E08 — Performance, SEO and accessibility
- Core Web Vitals and bundle analysis.
- Image optimization and lazy loading.
- Route-level loading and caching.
- Metadata, canonical URLs and structured data where applicable.
- Keyboard, screen-reader, contrast and reduced-motion checks.

### E09 — QA and release readiness
- Unit, integration, end-to-end and regression coverage based on available stack.
- Critical journey smoke tests.
- Cross-browser and responsive checks.
- Deployment checklist and rollback plan.
- No production release without explicit approval.

## Priority model
- P0: security/data loss/payment/auth outage or core commerce broken.
- P1: critical journey blocked, severe usability/accessibility issue.
- P2: high-value UX, admin, AI or performance improvement.
- P3: polish, minor visual refinement, low-risk enhancements.

## Definition of Done
A task is done only when:
- Acceptance criteria are met.
- Relevant tests/checks pass, or pre-existing failures are documented.
- Diff is reviewed.
- No secrets or unrelated changes are included.
- Docs and planning state are updated.
- User-visible behavior and limitations are accurately described.

## Milestones
M0 Baseline and audits.
M1 Safety foundation and design system.
M2 Storefront critical journeys.
M3 Admin and AI workflows.
M4 Backend reliability and security.
M5 Performance, accessibility and SEO.
M6 Regression and release readiness.

Milestones are not calendar promises. Estimate only after repository inspection.

## Verified repository baseline — 2026-12-04

Detailed area-by-area evidence and remaining verification are in `ai-planning/AUDIT.md`.

The storefront and workspace UX matrix and P0–P3 queue are in `ai-planning/UI_UX_AUDIT.md`. Implement shared recovery and keyboard fixes first, then improve account and operational data states. `DESIGN.md` defines how to adopt the current tokens, primitives and overlays.

- Workspace: npm root orchestrates `frontend/` (React 19, TypeScript, Vite 8, Zustand, Vitest, Playwright), `backend/` (Express 4, Mongoose 9, Redis/BullMQ, Jest and Node tests), and `ai-service/` (Express/TypeScript, Vitest). Four independent lockfiles exist. Node 22–24 and npm 10+ are declared.
- Frontend entry and routes: `frontend/src/App.tsx`; public catalog, product, cart, guest checkout, account, legal pages, and a guarded admin portal. Shared HTTP client is `frontend/src/shared/api/client.ts`; page code is under `frontend/src/pages/`. Client guards improve UX but backend authorization is authoritative.
- Backend: `backend/src/app.js` mounts `backend/src/routes/index.js` under `/api` and a legacy root alias. Modules include auth, products/variants, orders, payments, inventory reservations, campaigns, CMS pages, tracking, uploads, communication, and AI. Mongoose models and indexes are colocated with modules; MongoDB is primary storage. Redis supports cache, rate limiting, queues, and realtime features.
- AI: backend AI routes/providers and `ai-service/src/routes/chat.route.ts` coexist. Backend calls the standalone service using HMAC (`ai-service/src/security/HmacAuth.ts`); vector/RAG and shopping tools reach backend APIs. Provider use and prompts require further targeted tracing before behavioral changes.
- Infrastructure: Compose files cover frontend, backend, worker, optional AI service, MongoDB, and Redis. `.github/workflows/ci.yml` runs secret scan, dependency audit, frontend and backend gates. Production Compose and deployment workflow are present but must not be executed autonomously.
- Existing automated coverage includes frontend unit/Playwright, backend Jest/Node integration, and AI Vitest. Real-data Playwright suites require QA isolation and running services; they are not part of an automatic local smoke run.
- Initial Git state: `main` tracks user modification to `README.md`; `AGENTS.md`, `ai-planning/`, `prompts/`, and `tmp/` were untracked. Preserve them. No branch switch, reset, clean, commit, or deployment in this session.

## Audit findings and follow-up order

1. **P0 security review:** `ai-service/src/routes/chat.route.ts` exposes `/api/v1/chat` and accepts `X-AI-End-User-Role` from the request. Determine reachable deployment surface and tool authorization impact. Any route/auth boundary change requires approval. `compose.yaml` uses local development secret defaults and published service ports; verify production separation before release. Do not inspect secret values.
2. **P0 purchase reliability:** `frontend/src/pages/Checkout/CheckoutPage.tsx` calls quote, reservation, order and payment APIs; backend routes reside in orders, inventory, and payments modules. Existing real QA tests cover these but must run only against isolated QA. Map guest and registered outcomes before changing checkout.
3. **P1 baseline reliability:** run root lint, tests, build; isolate any failing test. Keep baseline failures separate from new regressions. Prioritize a scoped, reversible fix.
4. **P1 access and data review:** inspect route middleware/controller ownership, API input validation, upload policy, and Mongo indexes in critical flows. No schema, auth, payment, or breaking contract edits without approval.
5. **P1 experience:** audit navigation, catalog/product/cart/checkout, admin workflows, keyboard and responsive behavior against real UI. Improve existing components and tokens in small slices.
6. **P2 performance/observability:** inspect bundle sizes, images, API trace and queue behavior after critical risks are understood. Build currently warns about large chunks, notably Excel/admin assets; measure a target route before optimization.

## Dependency sequence

`SAFE-001 → DISC-001 → DISC-002/DISC-003 → SEC-001 + STORE-004 + QA-001 → BE/AI/ADMIN audits → scoped fixes → design/accessibility/performance → QA-002`. Parallel audit branches can proceed only after their listed discovery dependency. Approval-gated findings remain blocked while independent local tasks continue.

## Approval boundary

This plan authorizes local, reversible source/tests/docs work only. Production deployment, database schema or data mutations, authentication/authorization or payment changes, breaking API contracts, credentials, and cloud/infrastructure changes remain outside this autonomous run.

## Tooling and execution protocol (added 2026-12-04)
All five agy-fast MCP tools are verified and routed by phase in `.agents/skills/autonomous-development/SKILL.md`: `batch_search` (Recover/Select, git + code search), `quick_outline` and `read_slices` (Inspect), `apply_edits` with `dryRun` first (Execute), `run_checks` (Verify). Dirty-file protection: record `git status` at session start, never overwrite/reset/stash, edit dirty files only with additive hunks.

### Domain coverage map
| Domain | Epics | Next executable tasks |
|---|---|---|
| UI/UX | E02, E03, E04 | DS-TOK-01, A11Y-UI-01, ADMIN-UX-01 |
| Frontend | E03, E04 | STORE-CAT-01, STORE-PDP-01 |
| Backend | E06 | BE-VALID-01, SEC-API-01 |
| Database | E06 | DB-QUERY-01 |
| AI services | E05 | AI-MAP-01, AI-UX-01 |
| Security | E07 | SEC-API-01 (safe); SEC-AI-02, STORE-PUR-03 need approval |
| Performance | E08 | PERF-BND-01, SEO-META-01 |
| Testing | E09 | QA-REG-01, STORE-PUR-01 isolated QA |
| DevOps | E01 | INFRA-01 |

### Editorial Web Builder & Visual QA Integration (added 2026-12-04)
- Integrated MIT-licensed craft, animation, layout, and Look-and-Fix QA guidelines from `Motionsites-AI/claude-skill` into `.agents/skills/motionsites-web-builder/` (excluding proprietary `examples/` and `media/` collections and Claude Code plugin manifests).
- All E02/E03/E04/E08 UI/UX slices follow the 8-stage workflow (`Research -> Design Direction -> Layout -> Implementation -> Browser Screenshot -> Visual Review -> Fix -> Retest`) anchored to `DESIGN.md` (Warm Ivory, Deep Ink, Champagne Gold, Contemporary/Quiet Luxury, Editorial Fashion) and verified via `agy-fast` + `scripts/shoot.mjs` / `browser` subagent.
