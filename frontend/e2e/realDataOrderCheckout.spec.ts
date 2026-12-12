import { test, expect } from '@playwright/test';
import { getQaApiUrl } from './support/qaEnv';

const QA_API_URL = getQaApiUrl();

test.describe('Real Data Shopping & Safe Order Creation Suite (Non-Mock)', () => {
  test('E2E Flow: Clear storage, view real products from API, add from detail page, and checkout successfully', async ({
    page,
  }) => {
    // 1. Clear localStorage to ensure fresh session without legacy mock items
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => {
      localStorage.clear();
      localStorage.setItem(
        'atelier_privacy_consent',
        JSON.stringify({
          choice: 'ESSENTIAL_ONLY',
          categories: { necessary: true, analytics: true, personalization: true, marketing: false },
          timestamp: new Date().toISOString(),
          policyVersion: '2026-11-07',
          source: 'banner',
        })
      );
    });
    await page.reload({ waitUntil: 'domcontentloaded' });

    // 2. Login as QA customer (checkout requires authenticated session)
    const qaPassword = process.env.QA_SEED_PASSWORD || '';
    await page.goto('/login', { waitUntil: 'networkidle' });
    await page.locator('input[type="email"], input[name="email"]').first().fill('qa.customer.new@atelier.local');
    await page.locator('input[type="password"], input[name="passWord"], input[name="password"]').first().fill(qaPassword);
    await page.locator('button[type="submit"]').first().click();
    await page.waitForURL((u) => !u.pathname.includes('/login'), { timeout: 10000 });

    // Clear any leftover cart items on server
    await page.evaluate(async (apiUrl) => {
      const raw = localStorage.getItem('atelier_patron_auth');
      const token = raw ? JSON.parse(raw)?.state?.accessToken : '';
      if (token) {
        const c = await fetch(`${apiUrl}/cart`, { headers: { Authorization: `Bearer ${token}` } }).then((r) => r.json()).catch(() => null);
        const cartId = c?.data?._id;
        if (cartId) {
          const itemsRes = await fetch(`${apiUrl}/cart_items/${cartId}`, { headers: { Authorization: `Bearer ${token}` } }).then((r) => r.json()).catch(() => null);
          for (const it of itemsRes?.data || []) {
            await fetch(`${apiUrl}/cart_items/${it._id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } }).catch(() => {});
          }
        }
      }
      localStorage.removeItem('atelier_cart_items');
    }, QA_API_URL);

    // 3. Navigate to Catalog (/products) and verify real products from Backend API
    await page.goto('/products', { waitUntil: 'networkidle' });

    // Expect real products to be visible
    const productLinks = page.locator('a[href^="/products/"]');
    await expect(productLinks.first()).toBeVisible({ timeout: 10000 });

    // Check that real products from DB are loaded, and pick an in-stock seeded product
    const productSlugs = await productLinks.evaluateAll((links) =>
      links.map((el) => el.getAttribute('href')?.replace('/products/', '')).filter(Boolean)
    );
    expect(productSlugs.length).toBeGreaterThan(0);
    const targetSlug = (productSlugs.find((s) => s && /qa-item-(1[3-8]|2[1-9])/.test(s)) || 'qa-item-14') as string;

    // 4. Navigate to product detail page (/products/:slug)
    await page.goto(`/products/${targetSlug}`, { waitUntil: 'networkidle' });

    // Verify product stage and heading
    const productHeading = page.locator('h1').first();
    await expect(productHeading).toBeVisible({ timeout: 10000 });

    // Verify it is NOT the mock fallback "Sản phẩm không khả dụng"
    await expect(page.getByText('Sản phẩm không khả dụng')).not.toBeVisible();

    // Select available size if multiple exist
    const sizeButtons = page.locator('button[aria-label^="Size "]:not([disabled]), button[aria-label*="Kích cỡ"]:not([disabled])');
    if ((await sizeButtons.count()) > 0) {
      await sizeButtons.first().click();
    }

    // Click Add to Cart
    const addToCartBtn = page.getByRole('button', { name: /THÊM VÀO GIỎ|Thêm vào giỏ hàng|Thêm vào túi/i }).first();
    await expect(addToCartBtn).toBeEnabled();
    await addToCartBtn.click();

    // Verify Cart Drawer opens and item is present
    const drawer = page.locator('div[role="dialog"][aria-label="Giỏ hàng"]');
    await expect(drawer).toBeVisible({ timeout: 5000 });

    // Check that no mock error banner exists in Drawer
    await expect(drawer.getByText(/sản phẩm mẫu chưa có mã Backend/i)).not.toBeVisible();

    // Click checkout from drawer directly
    const drawerCheckoutBtn = drawer.getByRole('button', { name: /Tiến hành thanh toán/i });
    await expect(drawerCheckoutBtn).toBeEnabled();
    await drawerCheckoutBtn.click();

    // 4. On Checkout Page (/checkout)
    await page.waitForURL('**/checkout', { timeout: 10000 });

    // Verify no mock error banner exists on Checkout page
    await expect(page.getByText(/sản phẩm dữ liệu mẫu chưa có mã Backend/i)).not.toBeVisible();

    // Fill in shipping information
    await page.fill('input[name="firstName"]', 'Minh');
    await page.fill('input[name="lastName"]', 'Hoàng');
    const emailInput = page.locator('input[name="email"]');
    if ((await emailInput.count()) > 0 && !(await emailInput.inputValue())) {
      await emailInput.fill('qa.guest.e2e@atelier.local');
    }
    await page.fill('input[name="phone"]', '0901234567');
    await page.fill('input[name="addressLine1"]', '88 Đồng Khởi');
    await page.fill('input[name="city"]', 'TP. Hồ Chí Minh');
    await page.fill('input[name="state"]', 'Quận 1');
    await page.fill('input[name="postalCode"]', '700000');

    // Agree to all required policy & delivery checkboxes in CheckoutSummary
    const checkboxes = page.locator('input[type="checkbox"]');
    const cbCount = await checkboxes.count();
    for (let i = 0; i < cbCount; i++) {
      const cb = checkboxes.nth(i);
      if (!(await cb.isChecked())) {
        await cb.check();
      }
    }

    // Place order
    const placeOrderBtn = page.getByRole('button', { name: /Xác nhận & Hoàn tất đơn hàng/i });
    await expect(placeOrderBtn).toBeEnabled();
    await placeOrderBtn.click();

    // Verify order completed and navigated to /order-success
    await page.waitForURL('**/order-success**', { timeout: 20000 });
    expect(page.url()).toContain('/order-success');
    await expect(page.getByRole('heading', { name: /Đơn hàng của quý khách đã được xác nhận/i })).toBeVisible();
  });
});
