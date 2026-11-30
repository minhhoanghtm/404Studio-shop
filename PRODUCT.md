# Product — Atelier Vérité

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

1. **Luxury Patrons & Collectors (Storefront Customers)**:
   - Discerning domestic and international clientele seeking contemporary Haute Couture, architectural ready-to-wear, and limited-edition artisanal leather goods.
   - Use cases: Editorial runway discovery, interactive lookbook styling, bespoke sizing & garment provenance inspection, AI Stylist consultation, white-glove checkout, order tracking, and 12-tier **Haute Circle** loyalty progression.
2. **Atelier Operations & Executive Administrators (Admin Portal Users)**:
   - Merchandisers, Operations Managers, Customer Concierges, Policy/Compliance Officers, and Content Editors operating across role-based access controls (RBAC).
   - Use cases: Executive KPI & revenue monitoring, AI Copilot business intelligence, product/category catalog authoring & Excel bulk operations, order fulfillment, customer/loyalty ledger management, promotional campaign orchestration, behavioral analytics, and real-time client chat.

## Product Purpose

**Atelier Vérité** (*Paris • Milan • Tokyo* — *city signature pending owner verification as physical atelier vs. brand motif*) is an independent fullstack luxury fashion e-commerce platform uniting architectural couture storytelling with real-time transactional commerce and AI-assisted retail operations.

Success means:
- Delivering a serene, museum-grade digital flagship where editorial imagery, 3D fabric motion, and verified product specifications drive confident high-consideration purchases.
- Giving Atelier staff an accurate, keyboard-accessible, real-data operational console with zero fabricated metrics and strict security/privacy guardrails.

## Positioning

Atelier Vérité is positioned at the intersection of **architectural discipline and organic human grace**:
- Existing repository copy (`README.md`, `PROJECT_HANDOVER.md`) describes garments as draped on Parisian dress forms, cut on the 45-degree mathematical bias, and tailored in numbered editions using centenary European mills (Biella, Lyon, Florence) and 30-momme Lyon silk. **[REQUIRES OWNER VERIFICATION — see Brand Claim Verification below]**
- Unlike generic fashion marketplaces, the platform combines **procedural WebGL material studies** (`@designcodeio/threeui` + Three.js), a **1536-dimensional Vector RAG AI Stylist** (`ai-service/`) grounded in live catalog inventory, and a **100% Vietnamese (`vi-VN`) luxury interface** backed by an English-engineered React 19 / Express / MongoDB / Redis architecture.

## Brand Claim Verification

The following heritage, provenance, and manufacturing statements appear in pre-existing repository documentation/copy and **require explicit brand-owner verification** before publication in live storefront copy, marketing campaigns, or design deliverables:

| Claim Category | Statement Found in Existing Repo / Canvas Copy | Status |
|---|---|---|
| **Pattern & Cutting** | "45-degree mathematical bias cut" (`cắt xéo 45 độ`) & draping on Parisian dress forms | `[REQUIRES OWNER VERIFICATION]` |
| **Textile & Mill Provenance** | Centenary European mills in Biella (virgin wool), Lyon (30-momme organic mulberry silk), and Florence (French box calf / Goodyear leather) | `[REQUIRES OWNER VERIFICATION]` |
| **Atelier & Salon Locations** | *Paris • Milan • Tokyo* sub-mark; Place Vendôme (18 Rue de la Paix, Paris) and Ginza flagship addresses | `[REQUIRES OWNER VERIFICATION]` |
| **Manufacturing & Edition Scope** | Strictly limited numbered editions (`NO. 04/25`), handcrafted Como horn buttons / pick-stitching | `[REQUIRES OWNER VERIFICATION]` |

**Binding Rule:** Do not invent, expand, or publish unsupported fabric provenance, mill certifications, physical salon addresses, or manufacturing guarantees. Unverified product claims must remain clearly marked as pending owner approval or replaced with verified catalog fields from the backend database.

## Operating Context

- **Dual-Surface Architecture**:
  - **Storefront (`Persuade` / `Experience`)**: Editorial flagship defaulting to **Warm Ivory (`#FAF8F3`)** with **Champagne Gold (`#7B5F13`)** accents and **Deep Ink (`#1A1A17`)** typography, with an optional Luxury Dark fallback.
  - **Admin Portal (`Operate`)**: Fixed-viewport operational shell (`html.admin-active`) supporting Light Mode (`#F7F5EF`) and Dark Atelier Mode (`#0D0D12` / `#D4AF37`).
- **Localization & Formatting**:
  - User-facing copy is 100% Vietnamese (`lang="vi"`, `vi-VN`), prices format in VND (e.g., `58.500.000 ₫`), and dates follow `dd/MM/yyyy`.
  - Source code, symbols, routes, and technical schemas remain strictly English.

## Workflows

### Storefront Workflows
1. **Editorial Discovery & 3D Immersion**: Sticky announcement marquee (`36px`), dual-tone transparent-to-solid header (`76px`), WebGL hero (`ThreeUIHero` / `LiquidFormBackground`), interactive runway lookbook hotspots (`Lookbooks`), and 3D silk cloth physics (`ThreeClothStudy`).
2. **Catalog & Product Inspection**: Multi-facet filtering (`Products`, `Collections`, `QuickSearchModal`), 3:4 editorial product cards with hover secondary look and quick-size selection, and `ProductDetail` with variant swatches, sizing guides, and verified reviews.
3. **Stylist AI Consultation**: Floating concierge trigger (`AiAssistantModal`) connected to the Vector RAG + ToolRegistry backend, rendering real candidate product cards, variant pills, and one-click cart synchronization (`useCartStore`).
4. **Bag, Checkout & Post-Purchase**: Slide-over `CartDrawer` & `CartPage`, voucher application, `CheckoutPage` (shipping address, GHN delivery, MoMo / VNPay / card gateways), `PaymentResult`, `OrderSuccess`, and `OrderLookup`.
5. **Patron Account & Loyalty**: Auth flows (`Login`, `Register`, `VerifyOtp`, `ForgotPassword`, `ResetPassword`), `AccountDashboard`, order history, saved addresses, `MyCoupons`, and `AccountLoyalty` (12 tiers from Đồng I to Kim Cương III at `10.000 ₫ = 1 point`).
6. **Compliance & Consent**: Consent-first telemetry banner (`ConsentProvider`), dedicated legal pages (`PrivacyPolicy`, `TermsOfService`, `CookiePolicy`, `ReturnsRefunds`, `DataPrivacy`, `DataPrivacyRequest`), and `PromotionalPopup` (suppressed until consent is resolved).

### Admin Workflows
1. **Executive Overview & AI Copilot**: KPI cards, revenue/order charts, and contextual `AdminAiSidebar` / `AdminAiWorkspace` with confirmation gates for sensitive actions.
2. **Catalog & Bulk Excel Operations**: `AdminProducts`, `AdminProductCreate`/`Edit`, `AdminCategories` (`CategoryImageUploader`), and `ExcelJS` multi-variant import/export templates with CWE-1236 formula injection sanitization.
3. **Orders & Financial Reporting**: `AdminOrders` with search, status filters, sorting, pagination, status transitions, and 4-scope `.xlsx` exports (`filtered_all`, `current_page`, `selected`, `single`) plus 6-sheet Executive Analytics workbooks.
4. **Patron, Loyalty & Live Concierge**: `AdminCustomers`, `AdminLoyalty` (customers, idempotent `TX-LP-` transaction ledger, tier settings), and `AdminChat` (locked viewport with dual independent scroll regions and Socket.IO real-time messaging).
5. **Growth, Governance & CMS**: `AdminCampaigns` (smart redirects with CWE-79/937 URL validation), `AdminPolicies` (versioned rich-text policies synced with storefront legal routes), `AdminTracking` (events, users, products, consent audits), `AdminPageBuilder` (visual CMS), `AdminRoles` (RBAC), and `AdminSettings` (maintenance mode).

## Capabilities and Constraints

- **Frontend Stack**: React `19.3.1`, TypeScript `~7.0.2`, Vite `8.3.6`, Tailwind CSS `3.4.19`, React Router `7.18.5`, Zustand `5.1.0`, Motion `14.14.0`, Three.js `0.187.0`, `@designcodeio/threeui` `1.2.0`, `lucide-react` `1.73.0`, `exceljs` `4.4.0`.
- **Backend & AI Boundaries**: Express (`backend/`) with MongoDB/Mongoose, Redis, BullMQ, Socket.IO, and pure Node.js/TypeScript RAG service (`ai-service/`). No mock APIs or fabricated analytics; every metric must trace to persisted backend records or be clearly labeled in design mockups.
- **Security & Privacy**: Decree 13/2023/NĐ-CP & Law 91/2025/QH15 data minimization, XSS HTML sanitization (`sanitizeHtml.ts`), HMAC/OTP guards (`aiSecurityGuard.ts`), and Excel formula-injection sanitization.

## Brand Commitments

- **Preserved Storefront Identity**: Warm Ivory (`#FAF8F3`), pure White (`#FFFFFF`), Warm Secondary (`#F1EDE4`), Hairline (`#E3DED2`), Champagne Gold (`#7B5F13`), and Deep Ink (`#1A1A17`).
- **Preserved Admin Dual-Theme Identity**: Warm Light (`#F7F5EF` / `#8A6D1A`) and Nocturnal Dark (`#0D0D12` / `#181820` / `#D4AF37`).
- **Preserved Editorial Voice**: Quiet, unhurried, architectural precision. Never invent metrics, testimonials, or unverified provenance claims.
- **Typography Commitments**: `Cormorant Garamond`, `Italiana`, `Cinzel` for display/serif editorial hierarchy; `Plus Jakarta Sans` and `Syne` for UI/body clarity; monospace for tabular currency, SKUs, and archival metadata.

## Product Principles

1. **Material Honesty First**: Lead with textile texture, architectural silhouette, and provenance before promotional badges or chrome.
2. **Restrained Gold Economy**: Champagne Gold marks deliberate focal actions, active states, and artisanal provenance—never flooding backgrounds or competing with photography.
3. **Dual-Mode Operational Clarity**: Storefront surfaces prioritize editorial pacing and storytelling; Admin surfaces prioritize scanability, high-contrast density, and zero-leak viewport stability.
4. **Authentic Data & Safe Automation**: AI recommendations, loyalty ledgers, and analytics never fabricate business figures and always enforce human confirmation on state-changing operations.

## Accessibility & Inclusion

- **Contrast Standard**: WCAG 2.1/2.2 AA (`>= 4.5:1` for normal text and placeholders; `>= 3:1` for large text, icons, and control boundaries) across both Light and Dark themes.
- **Keyboard & Focus**: Visible `2px` Champagne Gold focus ring (`outline-offset: 2px`) across all interactive elements; sticky headers offset so focused controls remain unobscured.
- **Touch & Motion**: Minimum `44×44px` touch targets for primary controls on touch devices; full `prefers-reduced-motion: reduce` support across CSS transitions, `motion/react` (`useReducedMotion`), and ThreeUI WebGL fallbacks.
