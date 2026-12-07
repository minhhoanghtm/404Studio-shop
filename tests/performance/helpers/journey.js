import { group, sleep } from "k6";
import { ENV } from "../config.js";
import { getJson } from "./http.js";
import { resolveTestToken } from "./auth.js";

export function setupJourneyContext() {
  const token = resolveTestToken();
  const { res } = getJson(`${ENV.API_URL}/products/catalog?limit=8`, {
    tag: "setup_catalog",
    expectedStatuses: [200],
  });

  let sampleSlug = "";
  let sampleId = "";
  try {
    const parsed = JSON.parse(res.body);
    const items = parsed?.data?.products || parsed?.data || [];
    if (Array.isArray(items) && items.length > 0) {
      sampleSlug = items[0].slug || "";
      sampleId = items[0]._id || items[0].id || "";
    }
  } catch {
    // Ignore parse errors during setup; checks in main VU loop will capture failures
  }

  return { token, sampleSlug, sampleId };
}

/**
 * Realistic read-only customer storefront journey:
 * 1. Health / Homepage settings & banners
 * 2. Categories
 * 3. Product catalog & list
 * 4. Search & suggestions
 * 5. Filter by category / catalog params
 * 6. Product detail & reviews
 * 7. Public vouchers & journal
 * 8. Optional authenticated customer cart & profile (when TEST_TOKEN / TEST_EMAIL is provided)
 */
export function runCustomerJourney(ctx, { includeAuth = true } = {}) {
  group("1. Storefront Home & Navigation", () => {
    getJson(`${ENV.API_URL}/health/liveness`, { tag: "health_liveness" });
    getJson(`${ENV.API_URL}/banners/active`, { tag: "banners" });
    getJson(`${ENV.API_URL}/settings`, { tag: "settings" });
    getJson(`${ENV.API_URL}/collections`, { tag: "collections" });
  });

  group("2. Categories & Product Catalog", () => {
    getJson(`${ENV.API_URL}/categories`, { tag: "categories" });
    getJson(`${ENV.API_URL}/products/catalog?limit=12`, { tag: "products_catalog" });
  });

  group("3. Search & Filter Products", () => {
    getJson(`${ENV.API_URL}/products/search?keyword=ao`, { tag: "products_search" });
    getJson(`${ENV.API_URL}/products/suggestions?keyword=ao`, { tag: "products_suggestions" });
    getJson(`${ENV.API_URL}/products/catalog?page=1&limit=12&sort=newest`, { tag: "products_filter" });
  });

  if (ctx?.sampleSlug) {
    group("4. Product Detail & Reviews", () => {
      getJson(`${ENV.API_URL}/products/${encodeURIComponent(ctx.sampleSlug)}`, {
        tag: "product_detail",
      });
      if (ctx?.sampleId) {
        getJson(`${ENV.API_URL}/products/${encodeURIComponent(ctx.sampleId)}/reviews`, {
          tag: "product_reviews",
        });
      }
    });
  }

  group("5. Vouchers & Journal", () => {
    getJson(`${ENV.API_URL}/vouchers/public`, { tag: "vouchers_public" });
    getJson(`${ENV.API_URL}/journal`, { tag: "journal" });
  });

  if (includeAuth && ctx?.token) {
    group("6. Authenticated Customer Profile & Cart (Read-Only)", () => {
      getJson(`${ENV.API_URL}/user/me`, { tag: "user_me", token: ctx.token });
      getJson(`${ENV.API_URL}/cart`, { tag: "cart_get", token: ctx.token });
      getJson(`${ENV.API_URL}/me/vouchers`, { tag: "user_vouchers", token: ctx.token });
    });
  }

  sleep(0.5);
}
