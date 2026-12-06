---
name: Atelier Vérité
description: Contemporary Haute Couture & Architectural Ready-to-Wear master design system uniting Warm Ivory editorial surfaces with dual-theme Champagne Gold precision.
colors:
  ivory-ground: "#faf8f3"
  ivory-surface: "#ffffff"
  ivory-warm-alt: "#f1ede4"
  ivory-hairline: "#e3ded2"
  champagne-gold: "#7b5f13"
  champagne-hover: "#634b0d"
  champagne-light: "#a17e1e"
  champagne-dark: "#543f0a"
  deep-ink: "#1a1a17"
  ink-secondary: "#555555"
  ink-muted: "#666666"
  admin-ivory: "#f7f5ef"
  admin-sidebar-light: "#f2efe7"
  admin-border-light: "#e7e1d3"
  admin-gold-light: "#8a6d1a"
  noir-ground: "#0d0d12"
  noir-sidebar: "#121217"
  noir-surface: "#181820"
  noir-surface-muted: "#14141a"
  noir-ink: "#f5eeeb"
  noir-ink-secondary: "#c5beba"
  noir-ink-muted: "#a39b95"
  champagne-radiant: "#d4af37"
  champagne-radiant-hover: "#e5c158"
  status-success: "#15803d"
  status-error: "#b91c1c"
  status-warning: "#a16207"
typography:
  display:
    fontFamily: "\"Cormorant Garamond\", \"Italiana\", \"Cinzel\", Georgia, serif"
    fontSize: "3.875rem"
    fontWeight: 400
    lineHeight: 1.04
    letterSpacing: "-0.01em"
  headline:
    fontFamily: "\"Cormorant Garamond\", \"Italiana\", \"Cinzel\", Georgia, serif"
    fontSize: "2.5rem"
    fontWeight: 400
    lineHeight: 1.15
    letterSpacing: "0em"
  title:
    fontFamily: "\"Plus Jakarta Sans\", \"Syne\", sans-serif"
    fontSize: "1.25rem"
    fontWeight: 600
    lineHeight: 1.3
    letterSpacing: "0.01em"
  body:
    fontFamily: "\"Plus Jakarta Sans\", -apple-system, BlinkMacSystemFont, \"Segoe UI\", sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: 1.65
    letterSpacing: "0em"
  label:
    fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace"
    fontSize: "0.6875rem"
    fontWeight: 500
    lineHeight: 1.2
    letterSpacing: "0.14em"
rounded:
  none: "0px"
  sm: "4px"
  md: "8px"
  lg: "12px"
  full: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  base: "16px"
  lg: "20px"
  xl: "24px"
  2xl: "32px"
  3xl: "48px"
  4xl: "72px"
components:
  button-primary:
    backgroundColor: "{colors.deep-ink}"
    textColor: "{colors.ivory-ground}"
    typography: "{typography.label}"
    rounded: "{rounded.none}"
    padding: "14px 28px"
    height: "48px"
  button-primary-hover:
    backgroundColor: "{colors.champagne-gold}"
    textColor: "{colors.ivory-surface}"
  button-gold-admin:
    backgroundColor: "{colors.champagne-gold}"
    textColor: "{colors.ivory-surface}"
    typography: "{typography.label}"
    rounded: "{rounded.sm}"
    padding: "10px 16px"
    height: "38px"
  card-editorial:
    backgroundColor: "{colors.ivory-surface}"
    rounded: "{rounded.none}"
    padding: "24px"
  input-field:
    backgroundColor: "{colors.ivory-surface}"
    textColor: "{colors.deep-ink}"
    typography: "{typography.body}"
    rounded: "{rounded.sm}"
    padding: "10px 12px"
    height: "40px"
---

# Design System: Atelier Vérité

## Overview

**Creative North Star: "The Sunlit Parisian Limestone Salon"**

Atelier Vérité balances architectural rigor with tactile warmth. Rather than defaulting to generic dark-mode SaaS patterns, the Storefront opens in sunlit **Warm Ivory (`#FAF8F3`)** anchored by **Deep Ink (`#1A1A17`)** typography, crisp **1px limestone hairlines (`#E3DED2`)**, and disciplined **Champagne Gold (`#7B5F13`)** accents calibrated for WCAG AA legibility. When transitioning to the back-office **Admin Portal**, the system adapts seamlessly across both a structured **Warm Light (`#F7F5EF` / `#8A6D1A`)** workspace and an evening **Nocturnal Atelier (`#0D0D12` / `#181820` / `#D4AF37`)** mode.

**Key Characteristics:**
- **Hairline-First Structure**: Editorial sections, lookbook frames, and admin panels separate cleanly with 1px hairline borders rather than heavy drop shadows.
- **Dual-Mode Theme Parity**: Every color token maps semantically (`--bg-page`, `--bg-card`, `--text-primary`, `--accent`, `--border`) so Light and Dark modes preserve identical contrast floors.
- **Editorial-to-Operational Continuum**: Persuasive storefront surfaces favor generous negative space, serif display headlines, and square/near-square framing; operational admin surfaces tighten density, elevate clickable actions, and guarantee tabular alignment.

## Colors

The palette pairs warm mineral neutrals with a single precious metallic accent family, shifting lightness between Light Mode (deep antique gold calibrated for WCAG AA contrast on ivory and white grounds) and Dark Mode (radiant champagne gold on obsidian).

### Primary & Accent Contrast Pairs
- **Champagne Gold — Storefront Light** (`#7B5F13`): Primary brand accent, active navigation links, inline editorial emphasis, and solid interactive fills.
  - **Gold-on-Ivory / Light Grounds**: `#7B5F13` text/icons measure **5.67:1** on Warm Ivory (`#FAF8F3`), **6.02:1** on Pure White (`#FFFFFF`), and **5.15:1** on Warm Secondary (`#F1EDE4`) — all passing WCAG AA normal text (`>= 4.5:1`).
  - **Text-on-Gold Fills**: `#FFFFFF` labels on `#7B5F13` solid fills measure **6.02:1** (hover `#634B0D` measures **8.26:1** with `#FFFFFF` text, and **7.78:1** as text on `#FAF8F3`).
  - **Gold Sub-Tokens**: `#A17E1E` (`champagne-light`) measures **3.59:1** on `#FAF8F3` — restricted to **large text (`>= 24px` or `>= 18.66px` bold), decorative rules, and non-text borders/icons (`>= 3:1`)**, never small body copy. `#543F0A` (`champagne-dark`) is used for pressed states.
- **Admin Antique Gold — Admin Light** (`#8A6D1A`): Primary Admin Light Mode accent for active tabs, pagination buttons, and interactive highlights.
  - **Gold-on-Admin-Light**: `#8A6D1A` measures **4.50:1** on `#F7F5EF` and **4.90:1** on `#FFFFFF` (WCAG AA compliant).
  - **Text-on-Admin-Gold**: `#FFFFFF` labels on `#8A6D1A` fills measure **4.90:1** (active `.admin-tab-active` pairs `#8A6D1A` fill with `#FFFFFF` text and `#5C470F` border).
- **Radiant Champagne Gold — Dark Mode** (`#D4AF37`): Primary accent on Nocturnal Dark surfaces (`#0D0D12`, `#181820`).
  - **Gold-on-Dark Grounds**: `#D4AF37` measures **9.22:1** on `#0D0D12` and **8.39:1** on `#181820`.
  - **Text-on-Gold Fills**: Solid `#D4AF37` fills must pair with `#121217` dark ink (**8.88:1** contrast), **never** `#FFFFFF` text. Hover brightens to `#E5C158`; light highlight uses `#F0D478`; deep tone uses `#B8921F`.

### Neutral
- **Warm Ivory Ground** (`#FAF8F3`): Storefront default canvas (`--bg-page`), chosen over sterile `#FFFFFF` to evoke fine cotton rag paper.
- **Pure Porcelain Surface** (`#FFFFFF`): Elevated storefront cards (`--bg-card`), form fields (`--input-bg`), and admin data containers.
- **Warm Secondary Surface** (`#F1EDE4`): Storefront ticker background (`--bg-alt`), image mattes, and quiet feature bands.
- **Limestone Hairline** (`#E3DED2`): 1px structural dividers (`--border`), card outlines, and input strokes.
- **Deep Ink** (`#1A1A17`): Primary body and display copy (`16.43:1` on `#FAF8F3`), plus primary editorial CTA fill (`--inverse-bg`) with Warm Ivory text.
- **Charcoal Secondary & Muted** (`#555555` at **7.02:1** on `#FAF8F3`; `#666666` at **5.41:1** on `#FAF8F3` and **4.91:1** on `#F1EDE4`): Supporting descriptions and metadata on light surfaces.
- **Admin Light Surfaces**: Page ground `#F7F5EF`, Sidebar `#F2EFE7`, Card Muted `#FBF9F4`, Hairline `#E7E1D3`.
- **Nocturnal Dark Surfaces**: Page ground `#0D0D12`, Sidebar `#121217`, Elevated Card `#181820`, Card Muted `#14141A`, Border `rgba(245, 238, 235, 0.14)`, Primary Ink `#F5EEEB` (**16.90:1** on `#0D0D12`), Secondary `#C5BEBA` (**10.57:1**), Muted `#A39B95` (**7.09:1**; Admin `#948C87` **5.34:1** on `#181820`).

### Semantic Status
- **Success**: `#15803d` (**4.73:1** on `#FAF8F3`) / `#4ade80` (Dark) — order completion, verified stock, positive trends.
- **Error / Danger**: `#b91c1c` (**6.10:1** on `#FAF8F3`) / `#f87171` (Dark) — validation errors, destructive confirmations, cancellations.
- **Warning**: `#a16207` (**4.64:1** on `#FAF8F3`, **4.92:1** on `#FFFFFF`) / `#facc15` (Dark) — low inventory alerts, pending review states.

### Named Rules
- **The Gold Scarcity Rule.** Champagne Gold occupies <= 10% of any viewport. Never flood large backgrounds with gold; reserve it for focal CTAs, active indicators, hairline highlights, and key pricing/provenance callouts.
- **The Dual-Gold Contrast Rule.** Never render `#D4AF37` as small text or thin icons on `#FAF8F3` or `#FFFFFF`, and never place `#FFFFFF` text on `#D4AF37` fills. Light mode resolves text/fill gold tokens to `#7B5F13` / `#8A6D1A` (paired with `#FFFFFF` on fills); dark mode uses `#D4AF37` on `#0D0D12`/`#181820` (paired with `#121217` ink on fills).

## Typography

**Editorial Serif & Brand Voices:**
- **`Cormorant Garamond`** *(Primary Editorial Display)*: Hero H1 statements, major section headlines, editorial pull-quotes, and product card titles. Chosen for classical proportion and clean Vietnamese diacritic rendering.
- **`Italiana`** *(Selective Editorial Accent)*: Used sparingly for signature seasonal chapter marks, numeral callouts, or standalone runway display accents—never for multi-sentence Vietnamese body copy or dense UI.
- **`Cinzel`** *(Restrained Branding & Archival Details)*: Reserved exclusively for maison wordmarks, archival edition stamps, salon addresses, and heritage provenance plates.

**UI, Body & Monospace Voices:**
- **`Plus Jakarta Sans`** *(Primary UI & Body)*: Default font for editorial body copy, form inputs, buttons, modals, navigation drawers, Admin data tables, and AI Copilot conversation threads.
- **`Syne`** *(Selective Secondary UI Headings)*: Reserved for modern architectural subheadings or campaign banner headings where geometric tension is intentional—never combined alongside `Cormorant Garamond` inside the same heading lockup.
- **`ui-monospace, SFMono-Regular, Menlo, monospace`** *(Archival & Tabular Metadata)*: Navigation links (`11px`), announcement marquee (`12px`), VND pricing, SKUs, "dd/MM/yyyy" timestamps, and table column headers.

**Character:** A disciplined two-voice-per-region pairing—`Cormorant Garamond` carries editorial emotion while `Plus Jakarta Sans` grounds functional clarity, avoiding arbitrary mixing of the five loaded families within the same screen cluster.

### Hierarchy
- **Display** (`Cormorant Garamond`, `400`–`500`, `clamp(2.5rem, 4.5vw, 3.875rem)` / `62px`, `line-height: 1.04`, `letter-spacing: -0.01em`): Editorial hero theses and lookbook titles (`text-wrap: balance`).
- **Headline** (`Cormorant Garamond`, `400`–`600`, `1.75rem`–`2.5rem` / `28px`–`40px`, `line-height: 1.15`): Section titles (`Tuyển Tập Ấn Phẩm Mới`, `Tổng Quan Vận Hành`).
- **Title** (`Plus Jakarta Sans` default or `Syne` selective campaign subhead, `500`–`600`, `1.125rem`–`1.375rem` / `18px`–`22px`, `line-height: 1.25`): Product names, modal headers, analytics card titles.
- **Body** (`Plus Jakarta Sans`, `300`–`400`, `0.875rem`–`0.9375rem` / `14px`–`15px`, `line-height: 1.6`–`1.7`, max measure `65ch`): Editorial descriptions (`text-wrap: pretty`), checkout instructions, and AI responses.
- **Label / Mono** (`ui-monospace`, `500`–`600`, `10px`–`12px`, `letter-spacing: 0.11em`–`0.22em`, uppercase): Navigation links, announcement marquee (`12px`), SKUs, VND prices, timestamps ("dd/MM/yyyy"), and table column headers. Tailwind extends editorial tracking with `tracking-editorial` (`0.22em`), `tracking-widest` (`0.25em`), and `tracking-ultra` (`0.35em`).

### Named Rules
- **The Two-Family Region Rule.** Never mix `Cormorant Garamond`, `Italiana`, `Cinzel`, and `Syne` inside the same heading group or card. Pair at most one display/brand family with `Plus Jakarta Sans` (plus `ui-monospace` strictly for tabular numbers/micro-labels).
- **The Editorial Balance Rule.** Apply `text-wrap: balance` to `h1`–`h3` and `text-wrap: pretty` to paragraphs so Vietnamese multi-syllable headlines never leave single-word orphans.
- **The Tabular Currency Rule.** Always render VND figures (`58.500.000 ₫`) and "dd/MM/yyyy" dates in monospace or `tabular-nums` so prices and ledger columns align vertically.

## Layout

- **Spacing Scale**: Built on a `4px` base grid (`4px`, `8px`, `12px`, `16px`, `20px`, `24px`, `32px`, `48px`, `72px`). Compact admin controls use `4px`–`12px` internal gaps; storefront sections separate generously at `48px`–`72px`.
- **Container & Grid**:
  - Storefront navbar inner max width `1440px` (`padding: 0 3.6vw` desktop, `0 18px` mobile); primary editorial content container `1360px` (`padding: 0 32px`).
  - Product catalog grid (`.product-card-grid`): **2 columns** (`12px` gap) at `<640px`, **3 columns** (`16px` gap) at `640px`–`1023px`, and **4 columns** (`20px` gap) at `>=1024px`.
- **Responsive Breakpoints**:
  - `375px` / `390px`: Mobile portrait — 2-column product cards, `64px` navbar height, `100px` standard top offset, `40×40px`–`44×44px` tap targets, stacked checkout/hero splits.
  - `600px`: Header height transitions from `64px` to `76px` (`site-main-standard` `100px` → `112px`).
  - `640px` (`sm`): 3-column product grid.
  - `768px` (`md`): Tablet split forms and side-by-side summary panels.
  - `900px`–`1000px`: Desktop inline nav links appear (`1fr auto 1fr` grid); split hero & lookbook grids engage.
  - `1024px` (`lg`): 4-column product grid; full Admin sidebar visible.
  - `1120px`: Admin AI Copilot panel docks side-by-side (`420px`–`520px`) instead of stacking.
  - `1440px+`: Capped editorial container; outer Warm Ivory margins expand cleanly.
- **Viewport & Z-Index Contract**:
  - Storefront prevents horizontal overflow via `overflow-x: hidden` (migrating to `clip` for sticky reliability) and respects sticky chrome height via `.site-main-standard` (`padding-top: 112px`).
  - Admin Portal locks document scroll (`html.admin-active`, `body.admin-active` `overflow: hidden`) and isolates independent scroll containers (`.admin-sidebar-scrollbar`, `.admin-content-scrollbar`, `/admin/chats` dual scroll panes) with `overscroll-behavior: contain`.
  - Z-index scale: `--z-base: 0`, `--z-sticky: 50`, `--z-dropdown/tooltip: 60`, `--z-drawer-overlay: 90`, `--z-drawer: 100`, `--z-modal-overlay: 110`, `--z-modal: 120`, `--z-chat: 130`, `--z-toast: 200`, `--z-page-transition: 300`.

## Elevation & Depth

Atelier Vérité is **flat and hairline-layered by default**, introducing elevation only as tactile state feedback or floating overlay separation:
- **Resting Surfaces**: `1px solid var(--border)` (`#E3DED2` light / `rgba(245, 238, 235, 0.14)` dark) with zero drop shadow.
- **Subtle Surface Elevation (`--shadow-subtle`)**: `0 8px 24px rgba(0, 0, 0, 0.06)` (Light) / `0 8px 24px rgba(0, 0, 0, 0.35)` (Dark) for elevated popovers, dropdowns, and sticky overlays.
- **Glassmorphism Chrome**: `.glass-nav` (`rgba(250, 248, 243, 0.92)` + `blur(20px)`) and `.glass-panel` (`rgba(255, 255, 255, 0.90)` + `blur(16px)`), shifting to `rgba(18, 18, 23, 0.88)` / `0.72` in Dark Mode.
- **Interactive Tactile Elevation**:
  - Borderless Admin buttons carry an explicit lift shadow (`0 4px 14px -1px rgba(0, 0, 0, 0.14)` light / `0 4px 16px -1px rgba(0, 0, 0, 0.55), 0 0 14px rgba(212, 175, 55, 0.22)` dark) so they never blend flatly into cards.
  - Hover lifts interactive cards (`.task-card`, `.admin-card-interactive`, `.metric-card-interactive`) by `translateY(-2px)` with accented border tint; `:active` presses down (`translateY(1px) scale(0.985)`) with crisp inset shadow.

## Shapes

- **Storefront Editorial Geometry**: Architectural, crisp corners (`0px`–`2px` radius) on editorial hero frames, product cards, lookbook plates, and primary storefront CTAs, echoing folded archival paper and tailored lapels.
- **Admin & Operational Geometry**: Subtle precision softening (`4px`–`8px` / `0.5rem` `.studio-button`) on admin inputs, tabs, filters, and action buttons for clear affordance separation from data tables.
- **Pills & Circular Controls**: `9999px` (`rounded-full`) strictly reserved for status badges (`StatusBadge`), icon-only nav triggers, cart count superscripts, lookbook hotspot pins (`38×38px`), and the floating AI Stylist concierge pill (`min-h-[44px]`).
- **Brand Monogram**: Square `20px`-radius shield (`frontend/public/brand-icon.svg`) pairing Noir `#0B0B0E` with Champagne `#D4AF37`/`#E6C875` chevron geometry.

## Components

### Buttons
- **Storefront Primary CTA**: Sharp corners (`0px`), Deep Ink (`#1A1A17`) fill with Warm Ivory (`#FAF8F3`) uppercase monospace label (`11px`, `0.14em` tracking, `min-height: 48px`), transitioning to Champagne Gold (`#7B5F13`) with `#FFFFFF` text on hover (`cubic-bezier(0.16, 1, 0.3, 1)`).
- **Storefront Secondary / Outline CTA**: Transparent fill, `1px solid #1A1A17` (or `var(--border)`), hovering to `#F1EDE4` (`--bg-alt`).
- **Admin Primary & Action Buttons (`AdminActionButton`)**: Rounded (`4px`–`8px`), borderless primaries carry mandatory elevation shadow; semantic variants (`edit`, `delete`, `view`, `history`, `terminate`, `lock`, `unlock`) pair `lucide-react` icons (`14px`–`18px`) with hover accent/rose/emerald tinting and spinner states.
- **Admin Tabs & Pagination**: `.admin-tab-active` and `.pagination-btn-active` switch decisively from white/card ground to `#8A6D1A` + `#FFFFFF` (Light) or `#D4AF37` + `#121217` (Dark) with bold weight and high-contrast border.

### Forms
- **Unified Control Contract (`index.css`)**: Native `input`, `textarea`, and `select` elements bind to `--input-background` (`#FFFFFF` / `#14141B`), `--input-foreground`, `--input-border`, and `--input-placeholder` (`opacity: 1`).
- **States**: Hover shifts border to `--input-focus`; `:focus-visible` renders a `2px solid var(--accent)` outline (`outline-offset: 2px`) plus a `2px` 35% accent glow ring; `:disabled` shifts to `#ECE7DB` (Light) / `#2B2428` (Dark) with `cursor: not-allowed`; `[aria-invalid='true']` / `:user-invalid` highlights `--input-error` (`#b91c1c` / `#F27A8C`); `-webkit-autofill` preserves token background and text color.
- **Labels & Validation**: Every input requires an associated `<label>` (never placeholder-only), blur/inline validation, and linked error feedback for multi-error checkout or auth forms.

### Cards
- **Product Card (`ProductCard`)**: `3:4` editorial aspect ratio on `#F1EDE4` ground with `1px solid var(--border)`, single corner provenance badge (e.g., `Runway FW26`), hover swap to secondary runway angle, top-right `lucide-react` wishlist heart, quick-size pill selector (`36 FR`–`42 FR`) with stock distinction, and concise 3-line metadata (category uppercase mono, `Cormorant Garamond` title, monospace VND price).
- **Admin Metric & Task Cards**: `.metric-card-interactive` / `.task-card` (`#FFFFFF` / `#181820`), `1px` border, optional inline SVG sparkline, and explicit numeric trend + percentage badge.

### Navigation
- **Announcement Marquee**: `36px` height on `#F1EDE4` (`--bg-alt`), `12px` uppercase mono, Champagne Gold diamond separators, pauses on hover and stops under `prefers-reduced-motion`.
- **Dual-Tone Header (`.atelier-nav`)**: `76px` desktop / `64px` mobile, 3-column grid (`1fr auto 1fr`), `.atelier-nav-over-hero` (transparent + `#FFFFFF` links + `#D4AF37` hover / `#F0D478` sub-mark) transitioning smoothly on scroll to `.atelier-nav-solid` (`var(--bg)` + `blur(16px)` + `1px` bottom border). Collapses links into full-screen `.atelier-mobile-menu` at `<=1000px`.
- **Hero Navigation Contrast Strategy**: Keep `.atelier-nav-over-hero` transparent and preserve the scroll-triggered transition to `.atelier-nav-solid`. Whenever the hero uses bright or Warm Ivory photography beneath the header band, apply a **restrained top-edge gradient scrim** on the hero container (only behind the top ~120px–160px, e.g. `linear-gradient(180deg, rgba(18, 18, 23, 0.56) 0%, rgba(18, 18, 23, 0.22) 65%, rgba(18, 18, 23, 0) 100%)`) or pair white links with an editorial split-layout where the header sits on solid Warm Ivory (`#FAF8F3` with `#1A1A17` ink). Never dim an entire hero photograph with a full-frame dark overlay just to make nav links readable.
- **Admin Sidebar**: `228px` fixed rail on `#F2EFE7` / `#121217` with categorized navigation groups, theme switcher, and storefront return link.

### Data Tables
- **Sticky Scrolled Tables (`.admin-table-container`)**: Horizontal overflow wrapper with `overscroll-behavior: contain` and sticky `thead th` (`z-index: 10`, `background: var(--surface)`).
- **Row & Action Ergonomics**: `12.5px` body cells, `10px`–`11px` uppercase mono headers, `var(--table-row-hover)` (`#F5F2E9` / `#22222E`), monospace order codes (`#7B5F13`/`#D4AF37`), `StatusBadge` pills, inline detail drawers, and multi-scope `.xlsx` export triggers.

### Charts
- **Brand-Aligned Data Visualization**: Use Champagne Gold (`#7B5F13` light / `#D4AF37` dark) for primary/peak series, muted warm stone (`#D6C9A6` / `rgba(212,175,55,0.38)`) for baseline bars, and high-contrast semantic colors (`#15803d`, `#1d4ed8`, `#b45309`, `#b91c1c`) with lightness separation.
- **Accessibility Fallback**: Pair every sparkline, bar chart, and stacked status bar with explicit numeric labels, threshold/legend chips (never color alone), and a corresponding tabular or text summary.

### Accessibility & Reduced Motion
- **Focus & Scroll Safety**: Global `:focus-visible` (`outline: 2px solid var(--accent) !important; outline-offset: 2px !important`), modal height bounded to `calc(100dvh - 32px)` with internal `.modal-dialog-body` scrolling, and sticky header offsets so focused inputs/buttons are never obscured.
- **Reduced Motion**: Global `@media (prefers-reduced-motion: reduce)` reduces CSS animation/transition durations to `0.01ms` and resets `scroll-behavior: auto`. React components respect `useReducedMotion()` (Motion package), GSAP workflows wrap responsive/reduced states in `gsap.matchMedia()`, and WebGL heroes (`ThreeUIHero`, `ThreeClothStudy`) degrade gracefully to static Warm Ivory / Champagne radial gradients.

## Adoption in the storefront and workspace

Use the existing theme scopes in `frontend/src/index.css` and `frontend/src/admin-theme.css`. Warm Ivory and Deep Ink are the storefront defaults. The admin inherits the same semantic roles at a denser rhythm. Reserve Champagne Gold for a primary action, a selected state, or focus. Use the paired `--accent-contrast` on gold fills.

| Need | Existing pattern | Adoption rule |
|---|---|---|
| Surfaces, text and status | `--bg-page`, `--bg-card`, `--bg-alt`, `--border`, `--text-primary`, `--text-secondary`, `--text-muted`, `--status-*` | Use semantic variables in both themes. Audit every normal text pairing against 4.5:1. Treat fixed Ink editorial surfaces as intentional and verify foreground contrast in both theme settings. |
| Hierarchy | Cormorant Garamond and Plus Jakarta Sans | Use the serif for the editorial headline and the sans for actions, forms and descriptive text. Keep mono for short metadata and tabular data. |
| Rhythm | Existing 4, 8, 12, 16, 24, 32, 48 and 72px steps | Use 16px mobile gutters and increase with existing breakpoints. Group form labels and fields closely. Reserve larger breaks for separate tasks or editorial sections. |
| Actions and status | `AdminActionButton`, `StatusBadge`, `AtelierPrimitives`, existing storefront actions | Reuse the matching component by intent. Use visible focus, a 44px touch target where practical, and a textual label or accessible name. |
| Loading, empty, error | `LoadingState`, `EmptyState`, `ErrorState` in `StatePanel.tsx` | Reserve an empty state for a successful request with no data. Show a contextual error and retry where recovery can be repeated safely, preserving filters and user input. |
| Overlays | `ModalProvider`, `useModal`, `ModalPortal` | For a modal dialog, move focus into it, keep keyboard focus in the active panel, support Escape, and return focus on close. Use a non-modal region for disclosures that do not need protected focus. |
| Motion | Existing compositor transforms and reduced-motion rules | Use short feedback on actions and reserve larger movement for editorial moments. Keep state understandable with motion reduced and verify focus and content before animation completes. |

Apply this contract first to catalog recovery and mobile navigation. Next migrate verified account and dashboard state gaps. For creative controls, review actual editor actions at 390, 768 and 1440px before extracting shared primitives. The design system remains in the current CSS and component library.

## Do's and Don'ts

### Do:
- **Do** route every color, border, surface, and focus state through CSS custom properties (`--bg-page`, `--bg-card`, `--bg-alt`, `--border`, `--text-primary`, `--accent`) so Light and Dark modes stay synchronized.
- **Do** preserve `Cormorant Garamond` as the primary editorial display face and `#FAF8F3` + `#7B5F13` as the Storefront's daytime signature, keeping `Italiana`, `Cinzel`, and `Syne` selective.
- **Do** protect `.atelier-nav-over-hero` white links over bright photography using a restrained top-edge scrim only when needed, while preserving the transparent-to-solid scroll transition.
- **Do** keep `44×44px` minimum hit areas on touch controls and `>= 4.5:1` text contrast across every badge, placeholder, and dark-card whitelist.
- **Do** label every chart series and order status with text/numbers alongside color.

### Don't:
- **Don't** introduce generic purple/indigo SaaS gradients, neon glow halos on light backgrounds, hard-coded `#D4AF37` small text on `#FAF8F3`/`#FFFFFF`, or `#FFFFFF` text on `#D4AF37` fills.
- **Don't** mix `Cormorant Garamond`, `Italiana`, `Cinzel`, and `Syne` together inside a single component or heading cluster.
- **Don't** apply a full-frame dark overlay across hero photography when only the top navigation band needs contrast support.
- **Don't** place unanchored emojis as UI icons; use `lucide-react` or crisp inline stroke SVGs matching `1.45`–`1.8` stroke weight.
- **Don't** animate layout properties (`width`, `height`, `top`, `left`) or use `transition: all` on new editorial animations; stick to compositor `transform`, `opacity`, and `autoAlpha` with `prefers-reduced-motion` fallbacks.
- **Don't** fabricate KPI counts, testimonials, stock numbers, or unverified mill/manufacturing provenance in storefronts, admin dashboards, or design boards.
