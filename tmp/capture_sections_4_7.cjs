const path = require('path');
const { chromium } = require(path.resolve(__dirname, '../frontend/node_modules/@playwright/test'));

(async () => {
  const browser = await chromium.launch();

  // 1. DESKTOP CAPTURES (1440x900)
  console.log('=== Starting Desktop 1440x900 Captures ===');
  const deskContext = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
  });
  const deskPage = await deskContext.newPage();

  // Set privacy consent to suppress banners cleanly
  await deskPage.addInitScript(() => {
    const consentRecord = {
      choice: 'ACCEPTED_ALL',
      categories: { necessary: true, analytics: true, personalization: true, marketing: true },
      policyVersion: '2026-11-07',
      timestamp: new Date().toISOString(),
      source: 'banner',
      anonymousId: '00000000-0000-4000-a000-000000000001',
    };
    localStorage.setItem('atelier_privacy_consent', JSON.stringify(consentRecord));
    localStorage.setItem('atelier_privacy_preferences', JSON.stringify(consentRecord));
    localStorage.setItem('atelier_anon_id', '00000000-0000-4000-a000-000000000001');
    localStorage.setItem('atelier_anon_token', 'tok_verified');
    sessionStorage.setItem('campaign_popup_dismissed_banner-popup', 'true');
    sessionStorage.setItem('campaign_popup_dismissed_default-black-friday', 'true');
  });

  await deskPage.goto('http://localhost:5173/', { waitUntil: 'networkidle' });
  await deskPage.waitForTimeout(1000);

  // Close any modal or consent banner if visible
  const acceptBtn = deskPage.locator('button:has-text("CHẤP NHẬN TẤT CẢ"), button:has-text("Bỏ qua"), button[aria-label*="Đóng"]').first();
  if (await acceptBtn.count() > 0 && await acceptBtn.isVisible()) {
    await acceptBtn.click();
    await deskPage.waitForTimeout(400);
  }

  // Realistic Scroll to Section 4: Collage
  console.log('Scrolling to Section 4...');
  await deskPage.evaluate(() => {
    const el = document.querySelector('[data-testid="section-asymmetric-collage"]');
    if (el) el.scrollIntoView({ behavior: 'instant', block: 'start' });
  });
  await deskPage.waitForTimeout(1500);
  await deskPage.screenshot({ path: path.join(__dirname, 'desktop_sec4_collage.png'), fullPage: false });
  console.log('Captured desktop_sec4_collage.png');

  // Realistic Scroll to Section 5: Carousel Mới về
  console.log('Scrolling to Section 5...');
  await deskPage.evaluate(() => {
    const el = document.getElementById('new-arrivals');
    if (el) el.scrollIntoView({ behavior: 'instant', block: 'start' });
  });
  await deskPage.waitForTimeout(1200);
  await deskPage.screenshot({ path: path.join(__dirname, 'desktop_sec5_new_arrivals.png'), fullPage: false });
  console.log('Captured desktop_sec5_new_arrivals.png');

  // Test Hover on 1st card in Section 5 to verify hover secondary image switch + Quick Add button
  const firstCard = deskPage.locator('#new-arrivals article').first();
  if (await firstCard.count() > 0) {
    await firstCard.hover();
    await deskPage.waitForTimeout(500);
    await deskPage.screenshot({ path: path.join(__dirname, 'desktop_sec5_hover_state.png'), fullPage: false });
    console.log('Captured desktop_sec5_hover_state.png (hover image switch & Quick Add)');
  }

  // Realistic Scroll to Section 6: Parallax Sale Banner
  console.log('Scrolling to Section 6...');
  await deskPage.evaluate(() => {
    const el = document.querySelector('[data-testid="section-parallax-sale-banner"]');
    if (el) el.scrollIntoView({ behavior: 'instant', block: 'center' });
  });
  await deskPage.waitForTimeout(1000);
  await deskPage.screenshot({ path: path.join(__dirname, 'desktop_sec6_sale_banner.png'), fullPage: false });
  console.log('Captured desktop_sec6_sale_banner.png');

  // Realistic Scroll to Section 7: Carousel Bán chạy
  console.log('Scrolling to Section 7...');
  await deskPage.evaluate(() => {
    const el = document.getElementById('bestsellers');
    if (el) el.scrollIntoView({ behavior: 'instant', block: 'start' });
  });
  await deskPage.waitForTimeout(1200);
  await deskPage.screenshot({ path: path.join(__dirname, 'desktop_sec7_bestsellers.png'), fullPage: false });
  console.log('Captured desktop_sec7_bestsellers.png');

  // 2. MOBILE CAPTURES (390x844)
  console.log('\n=== Starting Mobile 390x844 Captures ===');
  const mobContext = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });
  const mobPage = await mobContext.newPage();

  await mobPage.addInitScript(() => {
    const consentRecord = {
      choice: 'ACCEPTED_ALL',
      categories: { necessary: true, analytics: true, personalization: true, marketing: true },
      policyVersion: '2026-11-07',
      timestamp: new Date().toISOString(),
      source: 'banner',
      anonymousId: '00000000-0000-4000-a000-000000000001',
    };
    localStorage.setItem('atelier_privacy_consent', JSON.stringify(consentRecord));
    localStorage.setItem('atelier_privacy_preferences', JSON.stringify(consentRecord));
    localStorage.setItem('atelier_anon_id', '00000000-0000-4000-a000-000000000001');
    localStorage.setItem('atelier_anon_token', 'tok_verified');
    sessionStorage.setItem('campaign_popup_dismissed_banner-popup', 'true');
    sessionStorage.setItem('campaign_popup_dismissed_default-black-friday', 'true');
  });

  await mobPage.goto('http://localhost:5173/', { waitUntil: 'networkidle' });
  await mobPage.waitForTimeout(1000);

  // Close any modal if visible
  const mobAcceptBtn = mobPage.locator('button:has-text("CHẤP NHẬN TẤT CẢ"), button:has-text("Bỏ qua"), button[aria-label*="Đóng"]').first();
  if (await mobAcceptBtn.count() > 0 && await mobAcceptBtn.isVisible()) {
    await mobAcceptBtn.click();
    await mobPage.waitForTimeout(400);
  }

  // Mobile Section 4
  await mobPage.evaluate(() => {
    const el = document.querySelector('[data-testid="section-asymmetric-collage"]');
    if (el) el.scrollIntoView({ behavior: 'instant', block: 'start' });
  });
  await mobPage.waitForTimeout(1200);
  await mobPage.screenshot({ path: path.join(__dirname, 'mobile_sec4_collage.png'), fullPage: false });
  console.log('Captured mobile_sec4_collage.png');

  // Mobile Section 5
  await mobPage.evaluate(() => {
    const el = document.getElementById('new-arrivals');
    if (el) el.scrollIntoView({ behavior: 'instant', block: 'start' });
  });
  await mobPage.waitForTimeout(1200);
  await mobPage.screenshot({ path: path.join(__dirname, 'mobile_sec5_new_arrivals.png'), fullPage: false });
  console.log('Captured mobile_sec5_new_arrivals.png');

  // Mobile Section 6
  await mobPage.evaluate(() => {
    const el = document.querySelector('[data-testid="section-parallax-sale-banner"]');
    if (el) el.scrollIntoView({ behavior: 'instant', block: 'center' });
  });
  await mobPage.waitForTimeout(1000);
  await mobPage.screenshot({ path: path.join(__dirname, 'mobile_sec6_sale_banner.png'), fullPage: false });
  console.log('Captured mobile_sec6_sale_banner.png');

  // Mobile Section 7
  await mobPage.evaluate(() => {
    const el = document.getElementById('bestsellers');
    if (el) el.scrollIntoView({ behavior: 'instant', block: 'start' });
  });
  await mobPage.waitForTimeout(1200);
  await mobPage.screenshot({ path: path.join(__dirname, 'mobile_sec7_bestsellers.png'), fullPage: false });
  console.log('Captured mobile_sec7_bestsellers.png');

  await browser.close();
  console.log('\nAll desktop and mobile captures finished successfully.');
})();
