Execute the UI/UX workstream for Atelier Vérité within the existing 404Studio architecture.

First inspect actual routes, components, CSS/tokens, assets, data sources and current user journeys. Do not assume the stack or feature inventory from old notes without verification.

Design direction:
- Contemporary luxury fashion / quiet luxury / editorial.
- Warm ivory, deep ink and restrained champagne accents, adjusted to existing brand assets.
- Strong typography, deliberate whitespace, high-quality product imagery, clear hierarchy.
- Motion is subtle, purposeful and respects prefers-reduced-motion.
- Mobile-first responsive behavior.
- Entire customer-facing UI in Vietnamese unless the product requirements specify otherwise.

Prioritize:
1. Navigation and homepage discovery.
2. Catalog search/filter/sort.
3. Product details, variants, stock and add-to-cart.
4. Cart and checkout clarity.
5. Account/order flows if present.
6. Admin dashboard and operational workflows.
7. AI Creative Studio interaction states if present.

Use existing components first. Evaluate shadcn/ui, Motion Primitives, Magic UI, GSAP or other libraries only after checking compatibility and need. Do not install all libraries indiscriminately.

For each page:
- Capture current behavior and baseline.
- Define UX problem and acceptance criteria.
- Implement the smallest cohesive improvement.
- Test real interactions and responsive layouts.
- Check accessibility, loading, empty, error and success states.
- Preserve API contracts and business logic.

Do not use fake testimonials, fake KPIs, fake products or fabricated business claims. Record design decisions and update backlog/progress.
