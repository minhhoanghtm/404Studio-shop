# Architecture and Product Decisions

Record significant decisions using this template.

## Decision template
- ID:
- Date:
- Context:
- Options considered:
- Decision:
- Rationale:
- Consequences:
- Risks:
- Reversible:
- Approval required:
- Related tasks:

## Decisions
### DEC-001 — Preserve shared workspace state
- Date: 2026-12-04
- Context: `README.md` is modified and the autonomous kit plus `tmp/` are untracked on `main`.
- Options considered: branch switch, commit/reset, edit in place.
- Decision: Edit only requested planning files and scoped source in place; preserve all pre-existing content and do not commit.
- Rationale: Branch switching or resets risk user changes; no commit authorization.
- Consequences: Final diff contains both the user's earlier changes and this session's changes.
- Risks: Untracked planning files need explicit inclusion in any later commit.
- Reversible: Yes. Approval required: No. Related tasks: SAFE-001.

### DEC-002 — Extract pure presence display logic
- Date: 2026-12-04
- Context: A formatter test imported the entire admin page and timed out in the concurrent suite.
- Options considered: raise timeout, disable parallel testing, extract pure logic.
- Decision: Move the idle threshold and display formatters to `frontend/src/shared/tracking/presenceDisplay.ts`; retain prior exports in the page and tracker.
- Rationale: Tests import only the code they assert, keeping assertions and runtime behavior unchanged.
- Consequences: A small shared module is used by both production code and tests.
- Risks: Import/re-export compatibility must pass build and suite.
- Reversible: Yes. Approval required: No. Related tasks: QA-BASE-01.

### DEC-003 — Gate AI identity-boundary changes
- Date: 2026-12-04
- Context: Static trace found a public chat path forwarding caller-supplied identity to HMAC-signed backend tool calls.
- Options considered: remove public route, restrict bind/network, redesign signed identity, document first.
- Decision: Document reproducible code path and mitigation choices; do not change auth/API boundary in this autonomous run.
- Rationale: User explicitly prohibited autonomous authentication and important API-contract changes.
- Consequences: SEC-AI-02 remains blocked until explicit approval; independent safe tasks continue.
- Risks: If AI service is publicly reachable, spoofed identity may reach user-scoped tools.
- Reversible: Yes. Approval required: Yes. Related tasks: SEC-AI-01, SEC-AI-02.

### DEC-004 — Gate payment and ownership fixes
- Date: 2026-12-04
- Context: Checkout offers guest online methods while payment initiation requires login; initiation service looks up order by ID without owner check.
- Options considered: restrict UI methods for guests, add a guest-token route, enforce owner check at initiation, document and seek approval.
- Decision: Record BUG-005/006 and a testable remediation task; do not change payment/auth/API behavior in this session.
- Rationale: User explicitly excluded autonomous payment, authentication and important API contract changes. Choosing a guest payment design also needs a clear product decision.
- Consequences: STORE-PUR-03 remains blocked; existing purchase behavior is untouched.
- Risks: Guest may create an order and then be unable to initiate the selected online method; authenticated initiation lacks an ownership comparison.
- Reversible: Yes. Approval required: Yes. Related tasks: STORE-PUR-01, STORE-PUR-03.

### DEC-005 — Adopt the current Atelier design system

Keep the existing theme scopes and map Warm Ivory, Deep Ink and Champagne Gold to semantic variables. Use the current shared state panels and modal stack for the first fixes. Storefront and admin retain their appropriate density. This avoids introducing another visual component library. See DESIGN.md and UX-01–04.

### DEC-005 - Block non-customer roles from cart and purchase (user-requested)
- Date: 2026-12-04
- Context: 
oAdmin only rejected role dmin, so manager/staff accounts could add to cart and order. The user explicitly asked to block every role other than customer.
- Options considered: widen 
oAdmin (would also change customer AI chat route), add a dedicated customerOnly middleware, frontend-only guard.
- Decision: Add customerOnly in ackend/src/middlewares/auth.middleware.js (allows anonymous guests and roles customer/user, rejects all others with 403) and apply it to /cart, /cart_items, /order/* and VNPay/MoMo initiation. Mirror with a UX guard in useCartStore.addItem. 
oAdmin is kept for the AI chat route.
- Rationale: Server-side enforcement is authoritative; frontend guard only improves feedback. Guest checkout (BUG-006 context) is unchanged.
- Consequences: Internal accounts cannot place orders (including test orders) with their own login. Custom RBAC roles are treated as non-customers.
- Risks: A customer whose ole is something other than customer/user would be blocked; enum in user.model.js is currently customer|user|staff|manager|admin.
- Reversible: Yes. Approval: explicit user request. Related tasks: STORE-PUR-01, STORE-PUR-04.

### DEC-006 - agy-fast MCP tool routing in the autonomous loop
- Date: 2026-12-04
- Context: gy-fast_fast (batch_search, quick_outline, read_slices, apply_edits, run_checks) was installed and each tool was exercised successfully in a read/dry-run/scratch-file test.
- Decision: Add a routing table, repository-protection protocol and standard verification set to .agents/skills/autonomous-development/SKILL.md. Native tools remain preferred for single commands, known-range reads and new files.
- Rationale: Batching cuts per-call safety-review latency; dry-run edits and dirty-file checks protect uncommitted work.
- Findings: 
px vitest run <file> fails with "failed to find the runner" under un_checks; use 
pm test -- <file> inside rontend. quick_outline lists top-level functions only (not zustand store actions).
- Reversible: Yes. Approval required: No.

### DEC-007 — Integrate MotionSites Web Builder (MIT-only) into Antigravity & Autonomous Development
- Date: 2026-12-04
- Context: User requested integrating `https://github.com/Motionsites-AI/claude-skill` into Atelier Vérité's Autonomous Development system without copying proprietary assets beyond license or installing Claude Code-only components.
- Options considered: Full copy including `examples/`/`media/`, MIT-only verbatim copy, MIT-only adaptation tailored to `DESIGN.md` + `agy-fast` + Node Playwright.
- Decision: Create `.agents/skills/motionsites-web-builder/` containing only MIT-licensed upstream files (`LICENSE`, `references/`, `techniques/`, `scripts/shoot.py`) plus Antigravity/Atelier Vérité adaptations (`SKILL.md`, `ATTRIBUTION.md`, `atelier-design-direction.md`, `animation-guidelines.md`, `layout-guidelines.md`, `qa-guidelines.md`, `scripts/shoot.mjs`). Exclude `examples/`, `media/`, `demo.gif`, `preview-media.jpg`, `.claude-plugin/`, and MotionSites MCP setup.
- Rationale: Complies strictly with upstream `LICENSE`, reconciles MotionSites defaults against `DESIGN.md` (sharp `0px–2px` editorial storefront corners, Warm Ivory/Deep Ink/Champagne Gold WCAG AA tokens, Vietnamese copy), and works out-of-the-box with `frontend`'s Playwright 1.65.1 and `agy-fast`.
- Consequences: Overnight UI/UX tasks follow the 8-stage workflow (`Research -> Design Direction -> Layout -> Implementation -> Browser Screenshot -> Visual Review -> Fix -> Retest`) without external MCP or Python Playwright dependencies.
- Risks: Upstream `shoot.py` requires `pip install playwright` if invoked directly; mitigated via `scripts/shoot.mjs` and Antigravity `browser` subagent.
- Reversible: Yes. Approval required: No. Related tasks: MS-INT-01.

### DEC-008 — Overnight Autonomous Engineering Hardening (UI/UX, Backend, DB, ChatAI)
- Date: 2026-12-04
- Context: Executed overnight autonomous cycle spanning MotionSites-guided UI/UX Look-and-Fix QA (`1440px`/`768px`/`390px`), Backend API & Query hardening, additive Mongoose indexing, and ChatAI/RAG resilience + security testing.
- Decision:
  1. Replace Tailwind CSS-variable opacity modifiers (`bg-[var(--bg-page)]/95`, `bg-[var(--surface)]/95`) with opaque theme surface tokens in `ConsentBanner.tsx` and `App.tsx`, elevate/compact the `Stylist AI` FAB away from `ConsentBanner` and right-hand card arrows, wrap responsive tabs in Catalog/Account/Studio, harden `CheckoutPage.tsx` against non-array/empty quote payloads, and complete `UX-08B` partial-failure / retry isolation on `AdminDashboardPage.tsx`.
  2. Escape regex metacharacters and clamp pagination (`page >= 1`, `limit <= 100`) in `order.query.js` (`getAllOrders`) and `product.query.js` (`searchProducts`), add optional server-side `subCategory` filtering (`UX-05`), and add non-destructive compound indexes on `Order` without altering live production databases or API contracts.
  3. Harden `ai-service` and `backend` AI layers (`SafetyGuardrails.ts` direct prompt-injection blocklist, `ShoppingTools.ts` pre-flight role/auth checks, `ChatClient.ts` & `RagService` retrieval-outage fallbacks, shared `clipHistoryWindow` context budgeting) and keep `SEC-AI-02` & `STORE-PUR-03` strictly blocked pending explicit user approval.
- Rationale: Fixes verified UI/functional defects and high-impact robustness gaps while upholding repository approval boundaries and backward compatibility.
- Reversible: Yes. Approval required: No (approval-gated items `SEC-AI-02` & `STORE-PUR-03` untouched). Related tasks: UX-05, UX-08B, UX-10, BE-VALID-01, DB-QUERY-01, AI-UX-01.

### DEC-009 — Git Commit, Push & Auto-Shutdown Safety Gate
- Date: 2026-12-04
- Context: Section X/XII requested Git commit/push to `main` and system shutdown only when session changes are cleanly separable, verified, and permitted.
- Decision: Withhold `git commit`, `git push origin main`, and `shutdown /s /t 300`.
- Rationale: (1) Several modified files (`App.tsx`, `Header.tsx`, `ProductsPage.tsx`, `usePaginatedProducts.ts`, `AccountDashboardPage.tsx`, `AdminDashboardPage.tsx`, `AdminAiWorkspacePage.tsx`) contain pre-existing uncommitted user changes from before this session that cannot be cleanly split by whole-file staging without risking user edits; (2) `.agents/rules/404studio-project-rules.md` prohibits autonomous pushing without explicit authorization; and (3) withholding destructive/system-halting commands preserves local state safely for user inspection.
- Reversible: Yes. Approval required: User may review diff, stage/commit desired changes, push, and shut down manually.

### DEC-010 — Unify React/Zustand Chunking & Per-Route Admin Splitting (`BUG-011` / `PERF-BND-01`)
- Date: 2026-12-04
- Context: Production bundle smoke testing under Chromium caught `TypeError: Cannot read properties of null (reading 'useCallback')` on `/checkout` because Windows path separators + order-sensitive matching in `vite.config.ts` `manualChunks` caused `vendor-icons` to embed a separate CommonJS React copy while `App.tsx` lazy-loaded all Admin pages via the `pages/Admin` barrel (`529 kB` chunk).
- Decision: Normalize module IDs (`id.replace(/\\/g, '/')`), colocate `/react/`, `/react-dom/`, `/react-router`, `/scheduler/`, `/use-sync-external-store/`, and `/zustand/` inside `vendor-react`, and import lazy Admin routes directly from `./pages/Admin/*` in `App.tsx`.
- Rationale: Guarantees a single React dispatcher across all vendor & route chunks in production builds and cuts every lazy Admin page chunk to `<=131 kB` without changing barrel exports in `pages/Admin/index.ts`.
- Reversible: Yes. Approval required: No. Related tasks: PERF-BND-01, BUG-011.

### DEC-011 — Preserve Cloudflare Model Path Segments (`BUG-013` / `AI-IMG-CF-01`)
- Date: 2026-12-04.
- Context: A live image request from the Cloudflare adapter returned HTTP 400/code 7000 because the entire `@cf/black-forest-labs/flux-1-schnell` model ID was URL-encoded as one segment. Cloudflare's documented REST path contains the model's `/` separators.
- Decision: Encode each model path segment independently. Keep the existing Cloudflare-first auto order and current timeout settings because the measured Cloudflare request completed in under 4 seconds; no >30-second runtime timeout was observed. Keep environment credentials in their current files during this verification task rather than copying secret values.
- Verification: Corrected path returned HTTP 200 with an image; the backend router then generated one image with Cloudflare and no fallback; Jest 4/4 and targeted lint passed.
- Reversible: Yes. Approval required: No for code fix; moving secrets requires separate explicit authorization.

### DEC-012 — Per-Request 120 s AI Timeout and Cloudflare-First Routing
- Date: 2026-12-04.
- Context: The generic frontend HTTP client aborted poster chat/image requests at 15 s while backend/provider requests could run longer; the resulting UI text matched the client abort branch. Backend and proxies already allowed 120 s.
- Decision: Add an optional per-request timeout and use 120 s on the AI Copilot/Creative endpoints without extending ordinary API waits. Set image-provider HTTP defaults to 120 s and put Cloudflare first in image routing. Keep existing exclusion of unconfigured ComfyUI/Pollinations.
- Rationale: Preserves normal API responsiveness while giving the poster workflow the requested window and trying the fastest verified image adapter first.
- Reversible: Yes. Approval required: No. Related tasks: `AI-IMG-TIMEOUT-01`, `BUG-016`.

### DEC-013 — Empty means no product image
- Date: 2026-12-04.
- Context: The new-product form displayed and persisted a hard-coded Unsplash portrait before an administrator selected any media.
- Decision: Initialize product galleries and variant image URLs as empty strings/arrays and propagate only user-supplied product images as variant fallbacks.
- Rationale: Admin previews and saved product data must reflect explicit input; stock photography must not be silently presented as catalog content.
- Reversible: Yes. Approval required: No. Related task: `ADMIN-PRODUCT-IMG-01`.
