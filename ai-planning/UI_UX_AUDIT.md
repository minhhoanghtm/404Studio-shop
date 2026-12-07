# Atelier Vérité UI/UX audit — 2026-12-04

Reviewed the storefront and admin on Chromium at 390, 768 and 1440 CSS px with reduced motion and synthetic fixtures. The browser read a local build. Network requests were intercepted, external resources were blocked, and no orders, payments, or AI tool calls were made. Screenshots are under `tmp/404studio-ui-audit-1204/`. Source inspection covers failure modes and interactions beyond the rendered fixture states. Actual hero photography, garment media, fonts served externally, physical touch, screen readers, and live purchase/admin data need a separate pass.

| Surface | Hierarchy, typography, color, spacing and consistency | Responsive, accessibility and interaction | Loading, error and conversion or task completion |
|---|---|---|---|
| Homepage | Large serif and Deep Ink hero give the collection a focal point. Small mono labels add density. Warm Ivory bands and editorial imagery establish rhythm. | Mobile header sits over the hero. First-visit consent occupies much of the lower 390px viewport. Image contrast and scroll motion need a real-media pass. | Entry into catalog is direct once consent is handled. Verify failed editorial feeds and whether the primary action stays discoverable on first visit (UX-06). |
| Navigation | Wordmark, shopping utilities and desktop categories form distinct groups. Icons and gold focus treatment follow the existing chrome. | At 390px, keyboard-opened dialog initially leaves focus on its trigger. Shift+Tab reaches the page underneath. Escape and return already work (UX-03). | Search has a dedicated panel. Verify no-match and service failure independently and keep a direct route to catalog. |
| Catalog | Deep Ink banner and serif heading set context. Stacked category and filter rows delay the grid on mobile. Banner uses literal colors for a fixed dark surface. | Grid and filters render at all three widths. Rows allow horizontal navigation. Full pagination and text scaling still need verification. | Catalog rejects requests into an empty grid, while generic 503 can replace the entire site with maintenance (UX-01, UX-02). Subcategory is filtered from one server page only (UX-05). |
| Product detail | Gallery, price, variants and purchase action share the first desktop screen. Mobile prioritizes photography. The fixture verifies layout with placeholders rather than production photography. | Verify swatch/size announcements and sticky CTA reach on touch. Long product titles and zoom need populated image fixtures. | Product page has loading and unavailable branches. Add-to-cart and Buy Now are clear in the desktop fixture. Verify temporary errors and inventory messages separately. |
| Cart | Cart lines, voucher and total use editorial headings and recognisable controls. Desktop keeps total beside line items. | Quantity and removal have named controls in the drawer. Check narrow layouts with multiple items and long variant names. | Fixture shows total and checkout with an item and a catalog action when empty. Verify backend list failure and retry with a signed-in fixture. |
| Checkout | Four ordered steps and a distinct summary communicate progression. Small uppercase copy and technical badges compete with address and payment labels. | At 390px, form and step links stack. Verify invalid-field focus and recovery further down the form. | Quote and reservation failures have panels. Guest online payment can stop after order creation (BUG-006). The payment heading says “Mô phỏng thanh toán an toàn” for methods that redirect to a provider (UX-07). |
| User account | Member identity, section navigation and loyalty form a clear hierarchy. Rounded loyalty cards use a softer shape than the checkout surfaces. | Account navigation consumes the first mobile viewport before detail. Review route indication and keyboard navigation with a populated account. | The overview reads loyalty profile without the hook’s loading/error state and falls back to “Đồng I” (UX-04). A customer should be able to distinguish a real tier from unavailable data. |
| Admin Dashboard | Sidebar, KPIs and operational sections organize the work. Mono numerals fit data. Secondary labels are dense, particularly on mobile. | Desktop sidebar becomes compact chrome. Wide tables have local scroll containers. Check table access by keyboard with populated rows. | Revenue/order loaders exist. Mock data shows zero/empty views. Audit whether failed KPIs and a true zero are reliably distinguished (UX-08). |
| AI Creative Studio | Desktop keeps artwork between tools and layers. On mobile the toolbar wraps and tools stack, pushing the canvas lower. Artwork uses the atelier palette. | Editor toolbar uses text or title on several actions. Verify named controls, canvas scrolling, and touch gestures with an open document. | Save/import/upload have feedback. Project loading can fall back to the starter without a visible list error (UX-09). Group export affordances after workflow testing (UX-10). |

## Priority queue

| ID | Priority | Finding and verification |
|---|---|---|
| BUG-006 | P0 | Guest purchase can reach a dead end with online methods. Static evidence in the checkout matrix. Payment/API decisions are approval gated. |
| UX-01 | P1 | Generic catalog 503 activates sitewide maintenance. Observed at all three widths. Only the existing explicit maintenance response should activate it. |
| UX-02 | P1 | Catalog errors are shown as no products. Provide retry for the same filters and keep successful empty results distinct. |
| UX-03 | P1 | Mobile navigation focus starts outside the dialog and can leave it. Move focus in, keep Tab in the active dialog and retain Escape and trigger return. |
| UX-04 | P1 | Account fallbacks show a tier when loyalty is loading or unavailable. Show the hook’s actual status and offer recovery on a failed request. |
| UX-05 | P2 | Subcategory filtering is local to the current server page in `usePaginatedProducts.ts`. Verify taxonomy/query support before changing behavior. |
| UX-06 | P2 | First-visit consent takes significant mobile space in the captured storefront. Compare with actual hero and preserve consent choices and readability. |
| UX-07 | P2 | Checkout payment heading describes simulation. Review wording alongside the approved guest payment design. |
| UX-08 | P2 | Dashboard can read as real zero when requests are unavailable. Verify each rejected request path against empty data. |
| UX-09 | P2 | Studio project list catch can leave a starter/empty view without error. Distinguish loading, failure and no projects. |
| UX-10 | P3 | Studio export formats share the same emphasis as save. Review grouping with a populated canvas at 390px and 768px. |

## Implemented in this continuation

- UX-01 to UX-04 verified in Chromium. Catalog retry preserves the selected category, query and sorting. The mobile menu keeps focus in the dialog and returns it when dismissed. The account overview shows loading, error with retry, and an actual tier when available.
- UX-09 verified in Chromium. Studio shows project-list failure and retains the open editor when a list refresh fails.
- UX-08A addresses revenue only. A failed response cannot show zero for the chosen period. The same period can be retried, and a successful empty response still shows zero and a distinct empty message. KPI, orders and inventory remain in UX-08B.
