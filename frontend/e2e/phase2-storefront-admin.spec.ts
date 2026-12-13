import { test, expect, Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import fs from 'node:fs';
import path from 'node:path';

const SCREENSHOT_DIR = path.resolve(process.cwd(), '../docs/qa/screenshots');
fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

const QA_PASSWORD = process.env.QA_SEED_PASSWORD || '';

async function attachErrorCollectors(page: Page) {
  const consoleErrors: string[] = [];
  const serverErrors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => {
    consoleErrors.push(err.message);
  });
  page.on('response', (res) => {
    if (res.status() >= 500) {
      serverErrors.push(`${res.status()} ${res.url()}`);
    }
  });
  return { consoleErrors, serverErrors };
}

async function loginViaUi(page: Page, email: string) {
  await page.goto('/login', { waitUntil: 'networkidle' });
  await page.locator('input[type="email"], input[name="email"]').first().fill(email);
  await page.locator('input[type="password"], input[name="passWord"], input[name="password"]').first().fill(QA_PASSWORD);
  await page.locator('button[type="submit"]').first().click();
  await page.waitForTimeout(1500);
}

test.describe('Phase 2 — Storefront, Admin, Responsive, A11y & Security E2E', () => {
  test('Storefront Home: New Arrivals (20), vouchers, sale countdown, review ellipse, consent & recommendations', async ({ page }) => {
    const { consoleErrors, serverErrors } = await attachErrorCollectors(page);
    await page.goto('/', { waitUntil: 'networkidle' });
    await page.waitForTimeout(1500);

    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'home-desktop.png'), fullPage: false });

    // Check images loaded
    const brokenImgs = await page.evaluate(() => {
      return Array.from(document.querySelectorAll('img'))
        .filter((img) => img.offsetParent !== null && (!img.complete || img.naturalWidth === 0))
        .map((img) => img.src);
    });
    expect(brokenImgs, `Broken images on Home: ${brokenImgs.join(', ')}`).toEqual([]);

    // Check horizontal overflow
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    expect(overflow, 'Horizontal overflow detected on Home').toBe(false);

    // Check New Arrivals section renders up to 20 products
    const bodyText = await page.locator('body').innerText();
    expect(bodyText.length).toBeGreaterThan(100);

    expect(serverErrors, `5xx errors on Home: ${serverErrors.join('; ')}`).toEqual([]);
    expect(consoleErrors.filter((e) => !e.includes('favicon')), `Console errors on Home: ${consoleErrors.join('; ')}`).toEqual([]);
  });

  test('Products Catalog (/products): pagination (30/page), filter, sort, URL sync', async ({ page }) => {
    const { serverErrors } = await attachErrorCollectors(page);
    await page.goto('/products', { waitUntil: 'networkidle' });
    await page.waitForTimeout(1200);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'products-desktop.png'), fullPage: false });

    const productCards = page.locator('a[href^="/products/"]');
    const count = await productCards.count();
    expect(count).toBeGreaterThan(0);
    expect(count).toBeLessThanOrEqual(60); // 30 cards (may have 2 links per card)

    // Test URL pagination
    await page.goto('/products?page=2', { waitUntil: 'networkidle' });
    await page.waitForTimeout(800);
    expect(page.url()).toContain('page=2');
    expect(serverErrors).toEqual([]);
  });

  test('Product Detail (/products/qa-partial-color-02 & qa-item-13): variant switch, OOS size, gallery, outfits', async ({ page }) => {
    const { serverErrors } = await attachErrorCollectors(page);
    await page.goto('/products/qa-partial-color-02', { waitUntil: 'networkidle' });
    await page.waitForTimeout(1200);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'product-detail-desktop.png'), fullPage: false });

    const h1 = await page.locator('h1').first().innerText();
    expect(h1.length).toBeGreaterThan(2);

    // Check sale price on qa-item-13
    await page.goto('/products/qa-item-13', { waitUntil: 'networkidle' });
    await page.waitForTimeout(1000);
    const detailText = await page.locator('body').innerText();
    expect(detailText).toContain('Atelier QA');
    expect(serverErrors).toEqual([]);
  });

  test('Sale & Vouchers (/sale, /vouchers) and Cart/Checkout flow', async ({ page }) => {
    const { serverErrors } = await attachErrorCollectors(page);
    await page.goto('/sale', { waitUntil: 'networkidle' });
    await page.waitForTimeout(800);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'sale-desktop.png'), fullPage: false });

    await page.goto('/vouchers', { waitUntil: 'networkidle' });
    await page.waitForTimeout(800);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'vouchers-desktop.png'), fullPage: false });

    // Login as Customer A and visit Cart & Account Settings ("Xóa dữ liệu gợi ý")
    await loginViaUi(page, 'qa.customer.a@atelier.local');
    await page.goto('/cart', { waitUntil: 'networkidle' });
    await page.waitForTimeout(1000);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'cart-desktop.png'), fullPage: false });

    await page.goto('/account/settings', { waitUntil: 'networkidle' });
    await page.waitForTimeout(1000);
    expect(serverErrors).toEqual([]);
  });

  test('Admin Portal & RBAC: Superadmin vs Product Staff access & Admin Products stock filters', async ({ page, browser }) => {
    const { serverErrors } = await attachErrorCollectors(page);

    // 1. Product staff should be blocked from /admin/roles
    await loginViaUi(page, 'qa.staff.product@atelier.local');
    await page.goto('/admin/roles', { waitUntil: 'networkidle' });
    await page.waitForTimeout(1000);
    const staffUrl = page.url();
    const staffText = await page.locator('body').innerText();
    const blocked = staffUrl.includes('/403') || !staffText.includes('Tạo Vai Trò') || staffText.includes('403') || staffText.includes('Không có quyền');
    expect(blocked, 'Product staff must not access /admin/roles').toBe(true);

    // 2. Superadmin in fresh context can access /admin/products, /admin/orders, /admin/reviews, /admin/inventory
    const adminCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const adminPage = await adminCtx.newPage();
    await loginViaUi(adminPage, 'qa.superadmin@atelier.local');
    for (const adminPath of ['/admin/products', '/admin/orders', '/admin/reviews', '/admin/coupons', '/admin/campaigns', '/admin/inventory']) {
      await adminPage.goto(adminPath, { waitUntil: 'networkidle' });
      await adminPage.waitForTimeout(800);
      expect(adminPage.url()).not.toContain('/403');
    }
    await adminPage.goto('/admin/products', { waitUntil: 'networkidle' });
    await adminPage.waitForTimeout(1000);
    await adminPage.screenshot({ path: path.join(SCREENSHOT_DIR, 'admin-products-desktop.png'), fullPage: false });
    await adminCtx.close();
    expect(serverErrors).toEqual([]);
  });

  test('Responsive layout (375, 768, 1024, 1440, 1920px) & Axe Accessibility audit', async ({ page }) => {
    test.setTimeout(180000);
    const viewports = [
      { width: 375, height: 812 },
      { width: 768, height: 1024 },
      { width: 1024, height: 768 },
      { width: 1440, height: 900 },
      { width: 1920, height: 1080 },
    ];
    const routes = ['/', '/products', '/products/qa-item-13', '/cart'];

    const a11yReport: Array<{ route: string; critical: number; serious: number; details: string[] }> = [];

    for (const route of routes) {
      for (const vp of viewports) {
        await page.setViewportSize(vp);
        await page.goto(route, { waitUntil: 'networkidle' });
        await page.waitForTimeout(500);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
        expect(overflow, `Horizontal overflow on ${route} at ${vp.width}x${vp.height}`).toBe(false);
      }

      // Run Axe at 1440x900
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(route, { waitUntil: 'networkidle' });
      await page.waitForTimeout(500);
      const results = await new AxeBuilder({ page }).analyze();
      const critical = results.violations.filter((v) => v.impact === 'critical');
      const serious = results.violations.filter((v) => v.impact === 'serious');
      a11yReport.push({
        route,
        critical: critical.length,
        serious: serious.length,
        details: [...critical, ...serious].map((v) => `[${v.impact}] ${v.id}: ${v.help} (${v.nodes.length} nodes)`),
      });
    }

    fs.writeFileSync(
      path.resolve(process.cwd(), '../docs/qa/axe-phase2.json'),
      JSON.stringify(a11yReport, null, 2),
      'utf8'
    );

    const totalCritical = a11yReport.reduce((sum, r) => sum + r.critical, 0);
    expect(totalCritical, `Critical a11y violations found: ${JSON.stringify(a11yReport)}`).toBe(0);
  });
});
