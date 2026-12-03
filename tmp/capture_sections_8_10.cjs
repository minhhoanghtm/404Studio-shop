const path = require('path');
const { chromium } = require(path.resolve(__dirname, '../frontend/node_modules/@playwright/test'));

(async () => {
  const browser = await chromium.launch();

  // 1. DESKTOP CAPTURES (1440x900)
  console.log('=== Starting Desktop 1440x900 Captures for Sections 8-10 ===');
  const deskContext = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
  });
  const deskPage = await deskContext.newPage();

  // Set privacy consent with marketing: false so promotional popup is disabled
  await deskPage.addInitScript(() => {
    const consentRecord = {
      choice: 'CUSTOM',
      categories: { necessary: true, analytics: true, personalization: true, marketing: false },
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

  // Remove any modal or popup elements if present
  await deskPage.evaluate(() => {
    document.querySelectorAll('[data-testid="promotional-popup"], [role="dialog"]').forEach(el => el.remove());
  });
  await deskPage.waitForTimeout(300);

  // Realistic Scroll to Section 8: Iconic Story
  console.log('Scrolling to Section 8: Câu chuyện sản phẩm icon...');
  await deskPage.evaluate(() => {
    const el = document.querySelector('[data-testid="section-iconic-story"]');
    if (el) el.scrollIntoView({ behavior: 'instant', block: 'start' });
  });
  await deskPage.waitForTimeout(1200);
  await deskPage.screenshot({ path: path.join(__dirname, 'desktop_sec8_iconic_story.png'), fullPage: false });
  console.log('Captured desktop_sec8_iconic_story.png');

  // Realistic Scroll to Section 9: Video Lookbook Carousel
  console.log('Scrolling to Section 9: Carousel video lookbook...');
  await deskPage.evaluate(() => {
    const el = document.getElementById('video-lookbook');
    if (el) el.scrollIntoView({ behavior: 'instant', block: 'start' });
  });
  await deskPage.waitForTimeout(1200);
  await deskPage.screenshot({ path: path.join(__dirname, 'desktop_sec9_video_lookbook.png'), fullPage: false });
  console.log('Captured desktop_sec9_video_lookbook.png');

  // Realistic Scroll to Section 10: Shop The Look
  console.log('Scrolling to Section 10: Shop the look...');
  await deskPage.evaluate(() => {
    const el = document.getElementById('shop-the-look');
    if (el) el.scrollIntoView({ behavior: 'instant', block: 'start' });
  });
  await deskPage.waitForTimeout(1200);
  await deskPage.screenshot({ path: path.join(__dirname, 'desktop_sec10_shop_the_look.png'), fullPage: false });
  console.log('Captured desktop_sec10_shop_the_look.png');

  // Click Hotspot 1 to capture interactive popover card state
  console.log('Testing interactive hotspot popover click...');
  const firstHotspot = deskPage.locator('#shop-the-look button[aria-label*="Xem sản phẩm"]').first();
  if (await firstHotspot.count() > 0) {
    await firstHotspot.click();
    await deskPage.waitForTimeout(500);
    await deskPage.screenshot({ path: path.join(__dirname, 'desktop_sec10_popover_active.png'), fullPage: false });
    console.log('Captured desktop_sec10_popover_active.png');
  }

  // 2. MOBILE CAPTURES (390x844)
  console.log('\n=== Starting Mobile 390x844 Captures for Sections 8-10 ===');
  const mobContext = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });
  const mobPage = await mobContext.newPage();

  await mobPage.addInitScript(() => {
    const consentRecord = {
      choice: 'CUSTOM',
      categories: { necessary: true, analytics: true, personalization: true, marketing: false },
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

  await mobPage.evaluate(() => {
    document.querySelectorAll('[data-testid="promotional-popup"], [role="dialog"]').forEach(el => el.remove());
  });
  await mobPage.waitForTimeout(300);

  // Mobile Section 8
  await mobPage.evaluate(() => {
    const el = document.querySelector('[data-testid="section-iconic-story"]');
    if (el) el.scrollIntoView({ behavior: 'instant', block: 'start' });
  });
  await mobPage.waitForTimeout(1200);
  await mobPage.screenshot({ path: path.join(__dirname, 'mobile_sec8_iconic_story.png'), fullPage: false });
  console.log('Captured mobile_sec8_iconic_story.png');

  // Mobile Section 9
  await mobPage.evaluate(() => {
    const el = document.getElementById('video-lookbook');
    if (el) el.scrollIntoView({ behavior: 'instant', block: 'start' });
  });
  await mobPage.waitForTimeout(1200);
  await mobPage.screenshot({ path: path.join(__dirname, 'mobile_sec9_video_lookbook.png'), fullPage: false });
  console.log('Captured mobile_sec9_video_lookbook.png');

  // Mobile Section 10
  await mobPage.evaluate(() => {
    const el = document.getElementById('shop-the-look');
    if (el) el.scrollIntoView({ behavior: 'instant', block: 'start' });
  });
  await mobPage.waitForTimeout(1200);
  await mobPage.screenshot({ path: path.join(__dirname, 'mobile_sec10_shop_the_look.png'), fullPage: false });
  console.log('Captured mobile_sec10_shop_the_look.png');

  await browser.close();
  console.log('\nAll Sections 8-10 captures completed successfully.');
})();
