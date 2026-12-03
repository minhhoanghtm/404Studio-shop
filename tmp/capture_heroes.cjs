const path = require('path');
const { chromium } = require(path.resolve(__dirname, '../frontend/node_modules/@playwright/test'));

(async () => {
  const browser = await chromium.launch();
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
  });
  const page = await context.newPage();

  // Set consent without marketing to disable promotional popup modal cleanly
  await page.addInitScript(() => {
    const consentRecord = {
      choice: 'CUSTOM',
      categories: {
        necessary: true,
        analytics: true,
        personalization: true,
        marketing: false,
      },
      policyVersion: '2026-11-07',
      timestamp: new Date().toISOString(),
      source: 'banner',
      anonymousId: '00000000-0000-4000-a000-000000000001',
    };
    localStorage.setItem('atelier_privacy_consent', JSON.stringify(consentRecord));
    localStorage.setItem('atelier_anon_id', '00000000-0000-4000-a000-000000000001');
    localStorage.setItem('atelier_anon_token', 'tok_verified');
    sessionStorage.setItem('campaign_popup_dismissed_banner-popup', 'true');
    sessionStorage.setItem('campaign_popup_dismissed_default-black-friday', 'true');
  });

  await page.goto('http://localhost:5173/', { waitUntil: 'networkidle' });
  await page.waitForTimeout(1000);

  // Close any lingering modal or popup if still visible
  const skipBtn = page.locator('button:has-text("Bỏ qua"), button[aria-label*="Đóng"]').first();
  if (await skipBtn.count() > 0 && await skipBtn.isVisible()) {
    await skipBtn.click();
    await page.waitForTimeout(400);
  }

  // Viewport 1: Hero 1 (scrollY = 0)
  await page.screenshot({ path: path.join(__dirname, 'hero_1_clean.png'), fullPage: false });
  console.log('Hero 1 captured at scroll 0');

  // Realistic scroll to Hero 2:
  // Scroll exactly 1 viewport height (900px)
  await page.mouse.wheel(0, 900);
  await page.waitForTimeout(600);
  await page.evaluate(() => window.scrollTo(0, window.innerHeight));
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(__dirname, 'hero_2_clean.png'), fullPage: false });
  console.log('Hero 2 captured at scroll 1 vh');

  // Realistic scroll to Hero 3:
  // Scroll another viewport height (900px -> 1800px)
  await page.mouse.wheel(0, 900);
  await page.waitForTimeout(600);
  await page.evaluate(() => window.scrollTo(0, window.innerHeight * 2));
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(__dirname, 'hero_3_clean.png'), fullPage: false });
  console.log('Hero 3 captured at scroll 2 vh');

  // Realistic scroll to Section 3: Categories
  await page.evaluate(() => {
    const cat = document.getElementById('home-category-index-title')?.closest('section');
    if (cat) cat.scrollIntoView({ behavior: 'instant', block: 'start' });
  });
  await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(__dirname, 'category_section_clean.png'), fullPage: false });
  console.log('Categories captured');

  // Scroll to Footer
  await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
  await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(__dirname, 'footer_clean.png'), fullPage: false });
  console.log('Footer captured');

  await browser.close();
  console.log('All captures complete.');
})();
