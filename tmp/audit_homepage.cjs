const path = require('path');
const { chromium } = require(path.resolve(__dirname, '../frontend/node_modules/@playwright/test'));

(async () => {
  console.log('=== 1. AUDITING HOMEPAGE NORMAL SCROLL & KEYBOARD TAB FOCUS ===');
  const browser = await chromium.launch();
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
  });
  const page = await context.newPage();

  await page.addInitScript(() => {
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

  await page.goto('http://localhost:5173/', { waitUntil: 'networkidle' });
  await page.waitForTimeout(1000);

  await page.evaluate(() => {
    document.querySelectorAll('[data-testid="promotional-popup"], [role="dialog"]').forEach(el => el.remove());
  });

  // Verify Tab key focus rings on Hero CTA
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  const focusedTag = await page.evaluate(() => document.activeElement ? document.activeElement.tagName + ' ' + (document.activeElement.textContent || '').slice(0, 30) : null);
  console.log('Focused element after tabs:', focusedTag);

  // Check section background alternating rhythm
  const sectionThemes = await page.evaluate(() => {
    const sections = [
      { id: 'hero-stack', selector: '.av-hero-stack' },
      { id: 'sec-3-categories', selector: 'section[aria-labelledby="home-category-index-title"]' },
      { id: 'sec-4-collage', selector: '[data-testid="section-asymmetric-collage"]' },
      { id: 'sec-5-new-arrivals', selector: '#new-arrivals' },
      { id: 'sec-6-sale', selector: '[data-testid="section-parallax-sale-banner"]' },
      { id: 'sec-7-bestsellers', selector: '#bestsellers' },
      { id: 'sec-8-story', selector: '[data-testid="section-iconic-story"]' },
      { id: 'sec-9-lookbook', selector: '#video-lookbook' },
      { id: 'sec-10-shop-look', selector: '#shop-the-look' },
      { id: 'sec-11-marquee-grid', selector: '#marquee-style-grid' },
      { id: 'sec-12-editorial-final', selector: '#editorial-final' },
      { id: 'footer', selector: 'footer' },
    ];
    return sections.map(s => {
      const el = document.querySelector(s.selector);
      if (!el) return { id: s.id, found: false };
      const bg = window.getComputedStyle(el).backgroundColor;
      return { id: s.id, found: true, bg };
    });
  });
  console.log('\n--- Section Background Color Audit ---');
  sectionThemes.forEach(s => console.log(`${s.id}: ${s.bg}`));

  await context.close();

  // === 2. AUDIT PREFERS-REDUCED-MOTION ===
  console.log('\n=== 2. AUDITING PREFERS-REDUCED-MOTION ===');
  const reducedContext = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    reducedMotion: 'reduce',
  });
  const redPage = await reducedContext.newPage();

  await redPage.addInitScript(() => {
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

  await redPage.goto('http://localhost:5173/', { waitUntil: 'networkidle' });
  await redPage.waitForTimeout(1000);

  // Check that marquee animation is none or paused
  const marqueeAnimation = await redPage.evaluate(() => {
    const el = document.querySelector('.av-marquee-left');
    return el ? window.getComputedStyle(el).animationName : 'not found';
  });
  console.log('Marquee animation with reduced-motion:', marqueeAnimation);

  // Check that parallax transform is none
  const parallaxTransform = await redPage.evaluate(() => {
    const el = document.querySelector('[data-testid="section-parallax-sale-banner"] img');
    return el ? el.style.transform : 'not found';
  });
  console.log('Parallax image transform with reduced-motion:', parallaxTransform);

  // Check that hotspot radar ping is not rendered
  const radarPingCount = await redPage.evaluate(() => {
    return document.querySelectorAll('.animate-ping').length;
  });
  console.log('Number of animate-ping elements in ShopTheLook with reduced-motion:', radarPingCount);

  await reducedContext.close();
  await browser.close();
  console.log('\n=== AUDIT FINISHED SUCCESSFULLY ===');
})();
