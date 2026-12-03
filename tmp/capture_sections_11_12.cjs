const path = require('path');
const { chromium } = require(path.resolve(__dirname, '../frontend/node_modules/@playwright/test'));

(async () => {
  const browser = await chromium.launch();

  // 1. DESKTOP CAPTURES (1440x900)
  console.log('=== Starting Desktop 1440x900 Captures for Sections 11-12 & Footer ===');
  const deskContext = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
  });
  const deskPage = await deskContext.newPage();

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

  await deskPage.evaluate(() => {
    document.querySelectorAll('[data-testid="promotional-popup"], [role="dialog"]').forEach(el => el.remove());
  });
  await deskPage.waitForTimeout(300);

  // Section 11: Marquee & Reverse Brand Strip & 2 Large Grid Boxes
  console.log('Scrolling to Section 11 (Marquee & Brand strip & 2 Boxes)...');
  await deskPage.evaluate(() => {
    const el = document.getElementById('marquee-style-grid') || document.querySelector('[data-testid="section-marquee-style-grid"]');
    if (el) el.scrollIntoView({ behavior: 'instant', block: 'start' });
  });
  await deskPage.waitForTimeout(1000);
  await deskPage.screenshot({ path: path.join(__dirname, 'desktop_sec11_marquee_boxes.png'), fullPage: false });
  console.log('Captured desktop_sec11_marquee_boxes.png');

  // Section 11 Part 2: 4 Style Cards & Quick-Link Chips
  console.log('Scrolling to Section 11 (4 Style Cards & Quick-Link Chips)...');
  await deskPage.evaluate(() => {
    const el = document.getElementById('style-archetypes-grid');
    if (el) {
      const rect = el.getBoundingClientRect();
      window.scrollBy({ top: rect.top - 80, behavior: 'instant' });
    }
  });
  await deskPage.waitForTimeout(1000);
  await deskPage.screenshot({ path: path.join(__dirname, 'desktop_sec11_style_cards_chips.png'), fullPage: false });
  console.log('Captured desktop_sec11_style_cards_chips.png');

  // Section 12 Part 1: Editorial Quote & 6s Reviews Carousel
  console.log('Scrolling to Section 12 (Editorial Quote & Reviews Carousel)...');
  await deskPage.evaluate(() => {
    const el = document.getElementById('editorial-final') || document.querySelector('[data-testid="section-editorial-final"]');
    if (el) el.scrollIntoView({ behavior: 'instant', block: 'start' });
  });
  await deskPage.waitForTimeout(1000);
  await deskPage.screenshot({ path: path.join(__dirname, 'desktop_sec12_quote_reviews.png'), fullPage: false });
  console.log('Captured desktop_sec12_quote_reviews.png');

  // Section 12 Part 2: Personal Styling Consultation Block
  console.log('Scrolling to Section 12 (Styling Consultation Block)...');
  await deskPage.evaluate(() => {
    const el = document.getElementById('personal-styling-concierge');
    if (el) {
      const rect = el.getBoundingClientRect();
      window.scrollBy({ top: rect.top - 60, behavior: 'instant' });
    }
  });
  await deskPage.waitForTimeout(1000);
  await deskPage.screenshot({ path: path.join(__dirname, 'desktop_sec12_styling_concierge.png'), fullPage: false });
  console.log('Captured desktop_sec12_styling_concierge.png');

  // Section 12 Part 3: 3 Large Photo Columns & 4 USPs connecting to Footer
  console.log('Scrolling to Section 12 (3 Photos, 4 USPs & Footer)...');
  await deskPage.evaluate(() => {
    const el = document.getElementById('editorial-visual-columns');
    if (el) {
      const rect = el.getBoundingClientRect();
      window.scrollBy({ top: rect.top - 60, behavior: 'instant' });
    }
  });
  await deskPage.waitForTimeout(1000);
  await deskPage.screenshot({ path: path.join(__dirname, 'desktop_sec12_photos_usps.png'), fullPage: false });
  console.log('Captured desktop_sec12_photos_usps.png');

  // Footer transition view
  console.log('Scrolling to Footer Transition...');
  await deskPage.evaluate(() => {
    const el = document.querySelector('footer');
    if (el) {
      const rect = el.getBoundingClientRect();
      window.scrollBy({ top: rect.top - 120, behavior: 'instant' });
    }
  });
  await deskPage.waitForTimeout(800);
  await deskPage.screenshot({ path: path.join(__dirname, 'desktop_footer_transition.png'), fullPage: false });
  console.log('Captured desktop_footer_transition.png');

  await deskContext.close();

  // 2. MOBILE CAPTURES (390x844)
  console.log('\n=== Starting Mobile 390x844 Captures for Sections 11-12 ===');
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

  // Mobile Section 11: Marquee & Brands
  console.log('Mobile: Scrolling to Section 11 Marquee...');
  await mobPage.evaluate(() => {
    const el = document.getElementById('marquee-style-grid') || document.querySelector('[data-testid="section-marquee-style-grid"]');
    if (el) el.scrollIntoView({ behavior: 'instant', block: 'start' });
  });
  await mobPage.waitForTimeout(1000);
  await mobPage.screenshot({ path: path.join(__dirname, 'mobile_sec11_marquee.png'), fullPage: false });
  console.log('Captured mobile_sec11_marquee.png');

  // Mobile Section 11: 2 Feature Boxes
  console.log('Mobile: Scrolling to Section 11 2 Boxes...');
  await mobPage.evaluate(() => {
    const el = document.getElementById('bespoke-atelier-box');
    if (el) {
      const rect = el.getBoundingClientRect();
      window.scrollBy({ top: rect.top - 60, behavior: 'instant' });
    }
  });
  await mobPage.waitForTimeout(800);
  await mobPage.screenshot({ path: path.join(__dirname, 'mobile_sec11_boxes.png'), fullPage: false });
  console.log('Captured mobile_sec11_boxes.png');

  // Mobile Section 11: Style Cards & Chips
  console.log('Mobile: Scrolling to Section 11 Style Cards...');
  await mobPage.evaluate(() => {
    const el = document.getElementById('style-archetypes-grid');
    if (el) {
      const rect = el.getBoundingClientRect();
      window.scrollBy({ top: rect.top - 60, behavior: 'instant' });
    }
  });
  await mobPage.waitForTimeout(800);
  await mobPage.screenshot({ path: path.join(__dirname, 'mobile_sec11_style_cards.png'), fullPage: false });
  console.log('Captured mobile_sec11_style_cards.png');

  // Mobile Section 12: Quote & Reviews
  console.log('Mobile: Scrolling to Section 12 Quote & Reviews...');
  await mobPage.evaluate(() => {
    const el = document.getElementById('editorial-final') || document.querySelector('[data-testid="section-editorial-final"]');
    if (el) el.scrollIntoView({ behavior: 'instant', block: 'start' });
  });
  await mobPage.waitForTimeout(800);
  await mobPage.screenshot({ path: path.join(__dirname, 'mobile_sec12_quote_reviews.png'), fullPage: false });
  console.log('Captured mobile_sec12_quote_reviews.png');

  // Mobile Section 12: Personal Styling
  console.log('Mobile: Scrolling to Section 12 Styling Block...');
  await mobPage.evaluate(() => {
    const el = document.getElementById('personal-styling-concierge');
    if (el) {
      const rect = el.getBoundingClientRect();
      window.scrollBy({ top: rect.top - 60, behavior: 'instant' });
    }
  });
  await mobPage.waitForTimeout(800);
  await mobPage.screenshot({ path: path.join(__dirname, 'mobile_sec12_styling_concierge.png'), fullPage: false });
  console.log('Captured mobile_sec12_styling_concierge.png');

  // Mobile Section 12: 4 USPs and Footer
  console.log('Mobile: Scrolling to Section 12 USPs & Footer...');
  await mobPage.evaluate(() => {
    const el = document.getElementById('editorial-usps');
    if (el) {
      const rect = el.getBoundingClientRect();
      window.scrollBy({ top: rect.top - 60, behavior: 'instant' });
    }
  });
  await mobPage.waitForTimeout(800);
  await mobPage.screenshot({ path: path.join(__dirname, 'mobile_sec12_usps_footer.png'), fullPage: false });
  console.log('Captured mobile_sec12_usps_footer.png');

  await mobContext.close();
  await browser.close();
  console.log('\n=== All screenshots captured successfully! ===');
})();
