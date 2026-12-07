---
name: Atelier Vérité
description: Contemporary Haute Couture & Architectural Ready-to-Wear master design system uniting Light Sage Luxury botanical elegance with sunlit porcelain neutrals and Deep Forest typographic authority.
colors:
  bg-primary: "#fdfcf9"
  bg-secondary: "#f7f5ef"
  card-surface: "#ffffff"
  sage-light: "#dce8dc"
  sage-fresh: "#a8bfa9"
  sage-soft: "#eef4ee"
  btn-primary: "#536b5b"
  btn-primary-hover: "#34483b"
  heading-forest: "#34483b"
  body-moss: "#343b35"
  text-secondary: "#515b53"
  text-muted: "#5f6a61"
  border-hairline: "#eae5db"
  admin-sidebar-light: "#f3f6f1"
  dark-ground: "#121714"
  dark-sidebar: "#161e19"
  dark-surface: "#1c2520"
  dark-surface-muted: "#17201b"
  dark-heading: "#eef3ee"
  dark-ink: "#e4ebe5"
  dark-ink-secondary: "#b7c4b9"
  dark-ink-muted: "#93a396"
  dark-accent: "#a8bfa9"
  dark-accent-hover: "#c2d6c3"
  status-success: "#2f6f4e"
  status-error: "#b43232"
  status-warning: "#9a6414"
typography:
  display:
    fontFamily: "\"Cormorant Garamond\", Georgia, serif"
    fontSize: "3.75rem"
    fontWeight: 400
    lineHeight: 1.06
    letterSpacing: "-0.02em"
  headline:
    fontFamily: "\"Cormorant Garamond\", Georgia, serif"
    fontSize: "2.5rem"
    fontWeight: 400
    lineHeight: 1.12
    letterSpacing: "-0.015em"
  title:
    fontFamily: "\"Manrope\", Arial, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 600
    lineHeight: 1.35
    letterSpacing: "-0.01em"
  body:
    fontFamily: "\"Manrope\", Arial, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: 1.65
    letterSpacing: "0em"
  label:
    fontFamily: "\"Manrope\", Arial, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: "0.1em"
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
    backgroundColor: "{colors.btn-primary}"
    textColor: "{colors.card-surface}"
    typography: "{typography.label}"
    rounded: "{rounded.none}"
    padding: "14px 28px"
    height: "48px"
  button-primary-hover:
    backgroundColor: "{colors.btn-primary-hover}"
    textColor: "{colors.card-surface}"
  button-admin-primary:
    backgroundColor: "{colors.btn-primary}"
    textColor: "{colors.card-surface}"
    typography: "{typography.label}"
    rounded: "{rounded.sm}"
    padding: "10px 16px"
    height: "38px"
  card-editorial:
    backgroundColor: "{colors.card-surface}"
    rounded: "{rounded.none}"
    padding: "24px"
  input-field:
    backgroundColor: "{colors.card-surface}"
    textColor: "{colors.body-moss}"
    typography: "{typography.body}"
    rounded: "{rounded.sm}"
    padding: "10px 12px"
    height: "40px"
---

# Design System: Atelier Vérité — Light Sage Luxury

## Overview

**Creative North Star: "The Sunlit Botanical Atelier"**

Atelier Vérité pairs architectural tailoring rigor with fresh, natural serenity. Across the **Customer Storefront**, **Admin Dashboard**, **AI Copilot**, **Stylist Chatbot**, **Cart**, and **Checkout**, the interface opens on sunlit porcelain (`#FDFCF9`) and soft linen (`#F7F5EF`) canvases—keeping at least **65% of every viewport bright and airy**—elevated with pure white cards (`#FFFFFF`), 1px sand hairlines (`#EAE5DB`), delicate **Light Sage (`#DCE8DC`)** and **Fresh Sage (`#A8BFA9`)** accents, **Sage Pine (`#536B5B`)** primary actions, and **Deep Forest (`#34483B`)** reserved primarily for headings, primary button hover states, and key focal accents.

**Key Characteristics:**
- **Light-First Proportion (>= 65% Light Area)**: Bright porcelain, cream, white, and whispered sage grounds dominate across both storefront and admin surfaces. Avoid dark green blocks over large areas.
- **Hairline-First & Restrained Depth**: Separate editorial sections and operational panels with crisp `1px solid #EAE5DB` borders and restrained micro-shadows rather than heavy drop shadows, neon glows, or saturated gradients.
- **Dual-Mode Theme Parity**: Every color routes through shared CSS custom properties (`--bg-page`, `--bg-alt`, `--bg-card`, `--text-heading`, `--text-primary`, `--accent`, `--accent-hover`, `--sage-light`, `--sage-fresh`, `--border`) with WCAG AA verified contrast in both Light and Dark modes.

## Colors

### Light Sage Luxury Palette (Light Default)
- **Background (`--bg-page`)**: `#FDFCF9` — primary bright porcelain canvas.
- **Secondary Background (`--bg-alt`)**: `#F7F5EF` — quiet cream sections, voucher bands, footer ground, and muted admin surfaces.
- **Card Surface (`--bg-card`)**: `#FFFFFF` — crisp product/admin cards, modals, drawers, and form inputs.
- **Admin Sidebar (`--bg-sidebar`)**: `#F3F6F1` — whisper-light botanical cream-sage rail (never dark green on large surfaces).
- **Light Sage (`--color-sage-light` / `--accent-soft`)**: `#DCE8DC` — soft botanical tints, active subtle surfaces, voucher stubs, progress tracks, and hover washes.
- **Fresh Sage (`--color-sage-fresh` / `--accent-fresh`)**: `#A8BFA9` — subtle borders, decorative rules, dividers, and Dark Mode primary accent.
- **Primary Button (`--accent` / `--color-btn-primary`)**: `#536B5B`
  - `#FFFFFF` on `#536B5B` measures **5.80:1** (WCAG AA).
  - `#536B5B` text on `#FFFFFF` measures **5.80:1**, on `#FDFCF9` **5.65:1**, on `#F7F5EF` **5.33:1**, and on `#DCE8DC` **4.61:1** (all >= 4.5:1 AA).
- **Primary Button Hover & Heading (`--color-accent-hover` / `--text-heading`)**: `#34483B` (Deep Forest)
  - `#FFFFFF` on `#34483B` measures **9.83:1** (AAA).
  - `#34483B` on `#FDFCF9` measures **9.59:1**, on `#F7F5EF` **9.04:1**, on `#DCE8DC` **7.82:1** (all AAA).
- **Body Text (`--text-primary`)**: `#343B35`
  - Measures **11.23:1** on `#FDFCF9`, **11.51:1** on `#FFFFFF`, **10.59:1** on `#F7F5EF` (AAA).
- **Secondary & Muted Text**: `#515B53` (**6.83:1** on `#FDFCF9`) and `#5F6A61` (**5.45:1** on `#FDFCF9`, **5.14:1** on `#F7F5EF`, **5.59:1** on `#FFFFFF` — all AA).
- **Border (`--border`)**: `#EAE5DB` — clean 1px architectural hairline.

### Nocturnal Botanical Dark Mode (`html.dark`, `[data-theme="dark"]`)
- **Surfaces**: Page `#121714`, Sidebar `#161E19`, Card `#1C2520`, Muted `#17201B`, Alt `#1A231E`, Hover `#222E26`, Border `rgba(220, 232, 220, 0.14)`.
- **Typography**: Heading `#EEF3EE`, Body `#E4EBE5`, Secondary `#B7C4B9`, Muted `#93A396` (all >= 5.9:1 on `#1C2520`).
- **Accent**: Fresh Sage `#A8BFA9` (**8.1:1** on `#1C2520`, **9.3:1** on `#121714`) with `--accent-contrast: #121714` (**9.3:1** on `#A8BFA9`) and hover `#C2D6C3`.

### Semantic Status
- **Success**: `#2F6F4E` (**5.79:1** on `#FFFFFF`) / `#4ade80` (Dark).
- **Error / Danger**: `#B43232` (**5.85:1** on `#FFFFFF`) / `#f87171` (Dark).
- **Warning**: `#9A6414` (**4.91:1** on `#FFFFFF`) / `#fbbf24` (Dark).

### Named Rules
- **The 65% Light Canvas Rule.** At least 65% of every viewport remains bright (`#FDFCF9`, `#F7F5EF`, `#FFFFFF`, or whispered `#EEF4EE`/`#F3F6F1`).
- **The Deep Forest Discipline Rule.** Reserve `#34483B` for headings, primary button hover states, active indicators, and high-priority focal elements—never flood sidebars or full-width sections with heavy dark green.
- **The Restrained Surface Rule.** Prefer flat surfaces with `1px solid #EAE5DB` borders and light elevation (`<= 0 8px 20px rgba(52, 72, 59, 0.08)`) over gradients, heavy shadows, or saturated glows.

## Typography

**Two-Voice Light Sage Luxury System (`display=swap`, Full Vietnamese Support):**
- **Display Font (`--font-display`)**: `"Cormorant Garamond", Georgia, serif` (weights `400`, `500`, `600`, italic `400`). Reserved strictly for text logos (`ATELIER VÉRITÉ`), hero display headings, collection titles, and large fashion editorial headlines.
- **UI & Body Font (`--font-sans`)**: `"Manrope", Arial, sans-serif` (weights `400`, `500`, `600`, `700`). Used consistently across the navbar, product cards, pricing (`av-num-tabular`), forms, buttons, data tables, Admin Dashboard, AI Copilot, and Customer Chatbot.
- **Technical Mono (`--font-mono`)**: `ui-monospace, SFMono-Regular, Menlo, monospace`. Reserved exclusively for SKUs, voucher/order codes, and technical logs—never replacing Manrope on UI labels, buttons, or storefront pricing.

**Typography CSS Variable Tokens (`frontend/src/index.css`):**
- Families: `--font-display`, `--font-sans`, `--font-mono`.
- Type Scale:
  - Hero (`--text-hero-size: clamp(2.5rem, 5.4vw, 4.5rem)`, `--text-hero-lh: 1.06`, `--text-hero-tracking: -0.02em`, `--text-hero-weight: 400`)
  - Editorial Display (`--text-display-size: clamp(1.75rem, 3.4vw, 3.25rem)`, `--text-display-lh: 1.12`, `--text-display-tracking: -0.015em`, `--text-display-weight: 400`)
  - UI Heading (`--text-heading-size: clamp(1.25rem, 2vw, 1.75rem)`, `--text-heading-lh: 1.25`, `--text-heading-tracking: -0.01em`, `--text-heading-weight: 600`)
  - Card/Item Title (`--text-title-size: 1rem`, `--text-title-lh: 1.35`, `--text-title-weight: 600`)
  - Body (`--text-body-size: 0.9375rem`, `--text-body-lh: 1.65`, `--text-body-weight: 400`)
  - Caption (`--text-caption-size: 0.8125rem`, `--text-caption-lh: 1.5`)
  - Button / Micro Label (`--text-label-size: 0.75rem`, `--text-label-lh: 1.25`, `--text-label-tracking: 0.1em`, `--text-label-weight: 600`)

**Strict Enforcement Rule:** Never use Serif (`Cormorant Garamond`) inside data tables (`<table>`), forms (`<form>`, `<input>`, `<select>`, `<label>`), product cards, pricing, Admin operational screens, AI Copilot, or Chatbot interfaces.

## Components & Adoption

Use the shared tokens in `frontend/src/index.css`, `frontend/src/admin-theme.css`, and `frontend/tailwind.config.js`:
- **Primary Actions**: `bg-[var(--accent)] hover:bg-[var(--color-accent-hover)] text-[var(--accent-contrast)]`.
- **Headings**: `text-[var(--text-heading)]`.
- **Admin Sidebar**: `bg-[var(--bg-sidebar)]` (`#F3F6F1` light / `#161E19` dark), active link `.admin-tab-active` (`#536B5B` fill + `#FFFFFF` text in light; `#A8BFA9` + `#121714` in dark).
- **Forms**: Unified base styles in `index.css` with `#FFFFFF` fill, `#EAE5DB` border, `#536B5B` focus border + Sage focus ring (`--form-focus-ring`), `150ms` transition, `#F1EFE8` disabled fill, and `#B43232` validation border.
- **Modals & Overlays (`AtelierModal`, `ConfirmDialog`, `AtelierDrawer`)**:
  - Backdrop: `--modal-backdrop` (`rgba(18, 22, 20, 0.40)` light / `rgba(8, 12, 10, 0.56)` dark) + `--modal-blur` (`3.5px`).
  - Container: `--modal-surface` (`#FFFFFF` / `#1C2520`), `1px solid var(--modal-border)`, `--modal-radius: 20px`, `--modal-shadow`, `--modal-max-h: 90dvh`, fixed Header & Footer with independent scrolling body.
  - Sizes: `sm` (`400px`), `md` (`560px`), `lg` (`720px`), `xl` (`900px`). Mobile adapts to bottom sheet or full-screen dialog with safe-area padding (`env(safe-area-inset-bottom)`).
  - Motion: Open `220ms cubic-bezier(0.22, 1, 0.36, 1)` (`opacity 0->1, scale 0.97->1, translateY 8px->0`), Close `160ms`, Backdrop `180ms`, Tab crossfade `165ms`. Full `prefers-reduced-motion` disablement.
- **Buttons (`AtelierButton`, `AdminActionButton`)**:
  - Variants: `primary` (`#536B5B` -> hover `#34483B`, white text, `active:scale-[0.98]`), `secondary` (`#DCE8DC` -> `#C8DAC9`, Deep Forest text), `outline` (transparent, Sage border, hover `#F7F5EF`), `ghost` (transparent, hover `#DCE8DC`), `destructive` (dedicated status red `#B43232` -> `#942525`, never brand green), `icon` (`>=40x40px`, `44x44px` on touch, `aria-label`).
  - Zero layout-shifting hover transforms; supports `loading`, `success`, `disabled`, and `focus-visible`.
- **Accessibility & Motion**: Global `:focus-visible` (`2px solid var(--accent)`), `role="dialog"` / `role="alertdialog"`, `aria-modal="true"`, `aria-labelledby`, focus trap with focus restoration, `Escape` handling with busy-state guard, `44×44px` touch targets, and full `prefers-reduced-motion` support.
