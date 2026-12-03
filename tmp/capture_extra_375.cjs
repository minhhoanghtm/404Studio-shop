const { chromium } = require(require.resolve('playwright', { paths: ['./frontend'] }));
const path = require('path');

const OUT_DIR = path.resolve('C:/Users/apple fix nts/.gemini/antigravity/brain/070eb339-52f5-41e5-89d4-db35763b09bf');

async function run() {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({
    viewport: { width: 375, height: 812 },
    deviceScaleFactor: 2
  });

  await page.addInitScript(() => {
    localStorage.setItem(
      'atelier_privacy_consent',
      JSON.stringify({
        choice: 'ALL_ACCEPTED',
        categories: { necessary: true, analytics: true, personalization: true, marketing: true },
        policyVersion: '2026-11-07',
        timestamp: new Date().toISOString(),
        source: 'banner',
        anonymousId: 'test-anon-id'
      })
    );
    sessionStorage.setItem('promotional_popup_dismissed', 'true');
  });

  await page.goto('http://localhost:5173/', { waitUntil: 'networkidle' });
  await page.waitForTimeout(600);

  // Close promotional popup if visible
  try {
    const promoBtn = page.locator('button:has-text("Bỏ qua"), [data-testid="promotional-popup"] button').first();
    if (await promoBtn.isVisible()) {
      await promoBtn.click({ force: true });
      await page.waitForTimeout(400);
    }
  } catch (_) {}

  // Section 3: Mua theo danh mục
  const catSection = page.locator('#home-category-index-title');
  if (await catSection.count() > 0) {
    await catSection.scrollIntoViewIfNeeded();
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(OUT_DIR, 'responsive_375_categories_detail.png') });
  }

  // Footer
  const footer = page.locator('footer');
  if (await footer.count() > 0) {
    await footer.scrollIntoViewIfNeeded();
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(OUT_DIR, 'responsive_375_footer.png') });
  }

  await browser.close();
  console.log('Extra 375 captures done cleanly');
}

run();
