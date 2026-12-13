# Production Data Population & E-Commerce Ecosystem Report — 404Studio

- **Date:** 2026-12-13 (Asia/Bangkok)
- **Status:** **`BLOCKED_EXTERNAL` (for live Staging execution — `STAGING_MONGO_URI` held by owner only)** / **`GENERATOR & DRY-RUN PASS`**
- **Production Integrity:** **PRESERVED (`0` fake orders, `0` fake sales, `0` fake reviews, `0` Production mutations)**

## 1. Schema & Business Logic Audit

- **User (`backend/src/modules/users/user.model.js`):** Unique sparse `email`, `passWord` (bcrypt), `role: "customer"`, `status: "active"`, `addresses`, `legal_consents.policy_version: "seed-ecosystem-v1"` provenance.
- **Order & OrderItem (`backend/src/modules/orders/order.model.js`):** `user_id`, `status: "delivered"`, `payment_status: "paid"`, `transaction_id: /^seed-ord-/`, `shipping_address`.
- **Review (`backend/src/modules/reviews/review.model.js`):** Requires `user`, `product`, AND `order` (`required: true`), unique index `{ order: 1, product: 1 }`, `consentToDisplay: true`, `status: "approved"`, `staffNote: "seed-ecosystem-v1"`.
- **Rating Aggregation (`backend/src/modules/products/productStats.service.js`):** `recalculateProductReviewStats(productId)` computes `rating` and `reviewCount` from approved reviews.

## 2. Implemented Generator & Safety Controls

- `scripts/lib/ecosystemSeedData.mjs` — deterministic generator for `300–1,000` `@example.com` customer profiles, category-specific Vietnamese reviews (bag, blazer, shirt, trouser, dress, coat, accessory), and 1–5 star rating sampling (~58% 5★, ~24% 4★, ~10% 3★, ~5% 2★, ~3% 1★).
- `scripts/seed-ecosystem.mjs` — idempotent CLI with `--command=users|orders|reviews|recalculate|validate|rollback|all`, `--dry-run`, `--users`, `--batch-size`, `--limit`. Refuses `APP_ENV=production` or any non-`_staging`/`_qa`/`localhost` database.
- `scripts/__tests__/seedEcosystem.node.test.mjs` — unit & integrity test suite.

## 3. Verification Evidence (Local Dry-Run & Tests)

- `node --test scripts/__tests__/seedEcosystem.node.test.mjs`: **3/3 PASS** (Production guard, `Minhhoang.2004` bcrypt hash verification, category-specific review & rating distribution).
- `node scripts/seed-ecosystem.mjs --dry-run --users=400`: **PASS** (`plannedUsers: 400`, `sampleEmail: seed.cust.0001@example.com`, `ratingDistribution400: {"1": 8, "2": 17, "3": 42, "4": 82, "5": 251}`).

## 4. Live Staging Execution (Owner Command — Zero Credentials in Git/Chat)

Production DB is intentionally untouched (synthetic orders/sales/reviews are forbidden on Production). To populate **Staging (`atelier_verite_staging`)** after seeding Staging catalog products:

```powershell
$env:APP_ENV="staging"
$env:STAGING_MONGO_URI="mongodb+srv://atelier_verite_staging:<ENCODED_PASSWORD>@cluster0.i4catzj.mongodb.net/atelier_verite_staging?retryWrites=true&w=majority"
node scripts/seed-ecosystem.mjs --command=all --users=400 --batch-size=100
node scripts/seed-ecosystem.mjs --command=validate
```

Rollback seed data only:

```powershell
node scripts/seed-ecosystem.mjs --command=rollback
```
