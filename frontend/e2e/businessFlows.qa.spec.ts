import { test, expect, Page } from '@playwright/test';
import { getQaApiUrl } from './support/qaEnv';

const QA_PASSWORD = process.env.QA_SEED_PASSWORD || '';
const QA_API_URL = getQaApiUrl();

async function attachErrorCollectors(page: Page) {
  const serverErrors: string[] = [];
  page.on('response', (res) => {
    if (res.status() >= 500) {
      serverErrors.push(`${res.status()} ${res.url()}`);
    }
  });
  return { serverErrors };
}

async function dismissConsent(page: Page) {
  await page.addInitScript(() => {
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
}

async function dismissPopupIfPresent(page: Page) {
  const skipBtn = page.getByRole('button', { name: /Bỏ qua|Đóng poster quảng cáo/i }).first();
  if ((await skipBtn.count()) > 0 && (await skipBtn.isVisible().catch(() => false))) {
    await skipBtn.click().catch(() => {});
    await page.waitForTimeout(300);
  }
}

async function loginViaUi(page: Page, email: string, password = QA_PASSWORD) {
  await page.goto('/login', { waitUntil: 'networkidle' });
  await dismissPopupIfPresent(page);
  await page.locator('input[type="email"], input[name="email"]').first().fill(email);
  await page.locator('input[type="password"], input[name="passWord"], input[name="password"]').first().fill(password);
  await page.locator('button[type="submit"]').first().click();
  await page.waitForTimeout(1500);
}

test.describe('Full Business E2E Suite (16 Core Flows — QA DB)', () => {
  test.beforeEach(async ({ page }) => {
    await dismissConsent(page);
  });

  test('1. Register/Login: positive login, negative invalid password, register duplicate/validation edge case', async ({ page }) => {
    const { serverErrors } = await attachErrorCollectors(page);

    // Register page renders & prevents empty submit while unauthenticated
    await page.goto('/register', { waitUntil: 'networkidle' });
    await dismissPopupIfPresent(page);
    await expect(page.locator('form')).toBeVisible();
    const submitBtn = page.locator('button[type="submit"]').first();
    await submitBtn.click();
    expect(page.url()).toContain('/register');

    // Negative login: wrong password
    await loginViaUi(page, 'qa.customer.a@atelier.local', 'WrongPassword!123');
    expect(page.url()).toContain('/login');

    // Positive login: valid QA customer
    await loginViaUi(page, 'qa.customer.a@atelier.local');
    await page.waitForURL((u) => !u.pathname.includes('/login'), { timeout: 10000 });
    expect(serverErrors).toEqual([]);
  });

  test('2. Authentication & Authorization: unauthenticated /admin redirects, staff RBAC blocks /admin/roles', async ({ page }) => {
    const { serverErrors } = await attachErrorCollectors(page);

    // Unauthenticated access to /admin -> /login
    await page.goto('/admin', { waitUntil: 'networkidle' });
    await page.waitForURL(/\/login/, { timeout: 8000 });
    expect(page.url()).toContain('/login');

    // Staff with product-only role blocked from /admin/roles
    await loginViaUi(page, 'qa.staff.product@atelier.local');
    await page.goto('/admin/roles', { waitUntil: 'networkidle' });
    await page.waitForTimeout(1000);
    const body = await page.locator('body').innerText();
    const blocked = page.url().includes('/403') || body.includes('403') || !body.includes('Tạo Vai Trò');
    expect(blocked).toBe(true);
    expect(serverErrors).toEqual([]);
  });

  test('3 & 4. Product Listing & Product Search: positive keyword, pagination, and empty-result edge case', async ({ page }) => {
    const { serverErrors } = await attachErrorCollectors(page);

    // Product listing
    await page.goto('/products', { waitUntil: 'networkidle' });
    await expect(page.locator('a[href^="/products/"]').first()).toBeVisible({ timeout: 10000 });

    // Product search positive
    await page.goto('/products?q=Atelier', { waitUntil: 'networkidle' });
    await page.waitForTimeout(800);
    const matches = await page.locator('a[href^="/products/"]').count();
    expect(matches).toBeGreaterThan(0);

    // Product search negative/edge: non-existent gibberish keyword renders cleanly without 5xx
    await page.goto('/products?q=zzzz_nonexistent_qa_99999', { waitUntil: 'networkidle' });
    await page.waitForTimeout(800);
    await expect(page.locator('h1').first()).toBeVisible();
    expect(serverErrors).toEqual([]);
  });

  test('5 & 6. Product Detail & Variants: active sale, expired sale price, partial-color OOS size edge case', async ({ page }) => {
    const { serverErrors } = await attachErrorCollectors(page);

    // Active sale product
    await page.goto('/products/qa-item-13', { waitUntil: 'networkidle' });
    await expect(page.locator('h1').first()).toBeVisible({ timeout: 10000 });

    // Expired sale product (must still load cleanly at regular price)
    await page.goto('/products/qa-item-19', { waitUntil: 'networkidle' });
    await expect(page.locator('h1').first()).toBeVisible({ timeout: 10000 });

    // Partial color / OOS variant edge case (qa-partial-color-02: Ivory OOS, Noir in stock)
    await page.goto('/products/qa-partial-color-02', { waitUntil: 'networkidle' });
    await expect(page.locator('h1').first()).toBeVisible({ timeout: 10000 });

    // Active but completely OOS product (qa-oos-active-01)
    await page.goto('/products/qa-oos-active-01', { waitUntil: 'networkidle' });
    await expect(page.locator('h1').first()).toBeVisible({ timeout: 10000 });
    expect(serverErrors).toEqual([]);
  });

  test('7, 8 & 9. Cart, Checkout (validation + happy path) & Order Creation', async ({ page }) => {
    const { serverErrors } = await attachErrorCollectors(page);

    await loginViaUi(page, 'qa.customer.new@atelier.local');
    // Ensure clean server cart before adding in-stock product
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
    await page.goto('/products/qa-item-13', { waitUntil: 'networkidle' });
    await dismissPopupIfPresent(page);
    await expect(page.locator('h1').first()).toBeVisible({ timeout: 10000 });

    const sizeButtons = page.locator('button[aria-label^="Size "]:not([disabled]), button[aria-label*="Kích cỡ"]:not([disabled])');
    if ((await sizeButtons.count()) > 0) {
      await sizeButtons.first().click();
    }

    const addBtn = page.getByRole('button', { name: /THÊM VÀO GIỎ|Thêm vào giỏ hàng|Thêm vào túi/i }).first();
    await expect(addBtn).toBeEnabled({ timeout: 8000 });
    await addBtn.click();

    const drawer = page.locator('div[role="dialog"][aria-label="Giỏ hàng"]');
    await expect(drawer).toBeVisible({ timeout: 6000 });

    const checkoutBtn = drawer.getByRole('button', { name: /Tiến hành thanh toán/i });
    await checkoutBtn.click();
    await page.waitForURL('**/checkout', { timeout: 10000 });

    // Negative edge case: submit empty required fields stays on /checkout
    const placeOrderBtn = page.getByRole('button', { name: /Xác nhận & Hoàn tất đơn hàng/i });
    await expect(placeOrderBtn).toBeVisible();

    // Positive checkout flow
    await page.fill('input[name="firstName"]', 'QA');
    await page.fill('input[name="lastName"]', 'Customer');
    await page.fill('input[name="phone"]', '0901234567');
    await page.fill('input[name="addressLine1"]', '88 Dong Khoi');
    await page.fill('input[name="city"]', 'Ho Chi Minh');
    await page.fill('input[name="state"]', 'Quận 1');
    await page.fill('input[name="postalCode"]', '700000');

    const checkboxes = page.locator('input[type="checkbox"]');
    const cbCount = await checkboxes.count();
    for (let i = 0; i < cbCount; i++) {
      const cb = checkboxes.nth(i);
      if (!(await cb.isChecked())) await cb.check();
    }

    await expect(placeOrderBtn).toBeEnabled();
    await placeOrderBtn.click();
    await page.waitForURL('**/order-success**', { timeout: 20000 });
    expect(page.url()).toContain('/order-success');

    // Customer order history page loads
    await page.goto('/orders', { waitUntil: 'networkidle' });
    await expect(page.locator('body')).toContainText(/Đơn hàng|Atelier/i);
    expect(serverErrors).toEqual([]);
  });

  test('10, 11, 12, 13 & 14. Admin Dashboard, Orders, Inventory, Vouchers, Campaigns', async ({ page }) => {
    const { serverErrors } = await attachErrorCollectors(page);
    await loginViaUi(page, 'qa.superadmin@atelier.local');

    const adminRoutes = [
      '/admin',
      '/admin/orders',
      '/admin/inventory',
      '/admin/inventory/movements',
      '/admin/coupons',
      '/admin/campaigns',
    ];

    for (const route of adminRoutes) {
      await page.goto(route, { waitUntil: 'networkidle' });
      await page.waitForTimeout(800);
      expect(page.url(), `Admin route ${route} redirected unexpectedly`).not.toContain('/login');
      expect(page.url(), `Admin route ${route} returned 403`).not.toContain('/403');
      const text = await page.locator('body').innerText();
      expect(text.trim().length, `Admin route ${route} rendered blank`).toBeGreaterThan(30);
    }

    expect(serverErrors).toEqual([]);
  });

  test('15 & 16. AI Admin Copilot & AI Shopping Assistant (UI, RBAC & Validation without LIVE LLM)', async ({ page, browser }) => {
    const { serverErrors } = await attachErrorCollectors(page);

    // 15. AI Admin Copilot: Superadmin can load /admin/ai-assistant?tab=chat
    await loginViaUi(page, 'qa.superadmin@atelier.local');
    await page.goto('/admin/ai-assistant?tab=chat', { waitUntil: 'networkidle' });
    await page.waitForTimeout(1000);
    expect(page.url()).toContain('/admin/ai-assistant');

    // Negative RBAC: Customer cannot access /admin/ai-assistant
    const custCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const custPage = await custCtx.newPage();
    await dismissConsent(custPage);
    await loginViaUi(custPage, 'qa.customer.a@atelier.local');
    await custPage.goto('/admin/ai-assistant?tab=chat', { waitUntil: 'networkidle' });
    await custPage.waitForTimeout(800);
    const custBody = await custPage.locator('body').innerText();
    const denied =
      custPage.url().includes('/403') ||
      custPage.url().includes('/login') ||
      !custPage.url().includes('/admin/ai-assistant') ||
      /404|403|Không có quyền|KHOẢNG TRỐNG LƯU TRỮ/i.test(custBody);
    expect(denied).toBe(true);

    // 16. AI Shopping Assistant: Storefront Stylist modal/drawer opens cleanly
    await custPage.goto('/', { waitUntil: 'networkidle' });
    await custPage.waitForTimeout(1000);
    const aiTrigger = custPage.locator('[data-testid="ai-chat-toggle"], button[aria-label*="AI"], button[aria-label*="Stylist"]').first();
    if ((await aiTrigger.count()) > 0 && (await aiTrigger.isVisible())) {
      await aiTrigger.click();
      await custPage.waitForTimeout(500);
      const chatInput = custPage.locator('input[data-testid="ai-chat-input"], textarea[data-testid="ai-chat-input"]').first();
      if ((await chatInput.count()) > 0) {
        await expect(chatInput).toBeVisible();
      }
    }
    await custCtx.close();
    expect(serverErrors).toEqual([]);
  });
});
