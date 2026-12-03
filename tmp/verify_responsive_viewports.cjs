const { chromium } = require(require.resolve('playwright', { paths: ['./frontend'] }));
const path = require('path');
const fs = require('fs');

const OUT_DIR = path.resolve('C:/Users/apple fix nts/.gemini/antigravity/brain/070eb339-52f5-41e5-89d4-db35763b09bf');

async function run() {
  const browser = await chromium.launch({ headless: true });
  const results = {
    overflows: {},
    hamburgerWorked: false,
    carouselSwiped: false,
    screenshots: []
  };

  const viewports = [
    { width: 375, height: 812, name: '375' },
    { width: 768, height: 1024, name: '768' },
    { width: 1024, height: 768, name: '1024' },
    { width: 1440, height: 900, name: '1440' }
  ];

  for (const vp of viewports) {
    const page = await browser.newPage({
      viewport: { width: vp.width, height: vp.height },
      deviceScaleFactor: 2
    });

    // Preset consent in localStorage so cookie banner does not block
    await page.addInitScript(() => {
      localStorage.setItem('consent-preferences', JSON.stringify({
        necessary: true,
        analytics: true,
        marketing: true,
        preferences: true,
        timestamp: Date.now()
      }));
      sessionStorage.setItem('promotional_popup_dismissed', 'true');
    });

    await page.goto('http://localhost:5173/', { waitUntil: 'networkidle', timeout: 30000 });
    await page.waitForTimeout(1000);

    // Dismiss any popups if still mounted
    try {
      const cookieBtn = page.locator('button:has-text("CHẤP NHẬN TẤT CẢ")');
      if (await cookieBtn.isVisible()) {
        await cookieBtn.click();
        await page.waitForTimeout(300);
      }
    } catch (_) {}

    try {
      const promoPopup = page.locator('[data-testid="promotional-popup"]');
      if (await promoPopup.isVisible()) {
        const closeBtn = promoPopup.locator('button').first();
        await closeBtn.click();
        await page.waitForTimeout(300);
      }
    } catch (_) {}

    // 1. Check for horizontal overflow across page
    const overflowInfo = await page.evaluate(() => {
      const docWidth = document.documentElement.clientWidth;
      const scrollWidth = document.documentElement.scrollWidth;
      const bodyScrollWidth = document.body.scrollWidth;
      const hasOverflow = scrollWidth > docWidth || bodyScrollWidth > docWidth;

      const badElements = [];
      if (hasOverflow) {
        document.querySelectorAll('*').forEach((el) => {
          const rect = el.getBoundingClientRect();
          if (rect.right > docWidth + 1.5) {
            badElements.push({
              tag: el.tagName,
              id: el.id,
              className: (el.className || '').toString().slice(0, 80),
              right: rect.right,
              width: rect.width,
              docWidth
            });
          }
        });
      }

      return {
        docWidth,
        scrollWidth,
        bodyScrollWidth,
        hasOverflow,
        badElements: badElements.slice(0, 8)
      };
    });

    results.overflows[vp.name] = overflowInfo;
    console.log(`[Viewport ${vp.name}px] docWidth: ${overflowInfo.docWidth}, scrollWidth: ${overflowInfo.scrollWidth}, hasOverflow: ${overflowInfo.hasOverflow}`);
    if (overflowInfo.hasOverflow) {
      console.log(`  Bad elements at ${vp.name}px:`, JSON.stringify(overflowInfo.badElements, null, 2));
    }

    // Specific 375px interactions (hamburger menu + swipe)
    if (vp.name === '375') {
      // Capture 375 Hero
      const heroShot = path.join(OUT_DIR, 'responsive_375_hero.png');
      await page.screenshot({ path: heroShot });
      results.screenshots.push('responsive_375_hero.png');

      // Test Hamburger Menu
      const menuButton = page.locator('button[aria-label="Mở bảng điều hướng"]');
      if (await menuButton.isVisible()) {
        await menuButton.click({ force: true });
        await page.waitForTimeout(400);

        const drawer = page.locator('aside[aria-label="Menu điều hướng"]');
        const drawerVisible = await drawer.isVisible();
        console.log(`[375px] Hamburger drawer visible: ${drawerVisible}`);

        if (drawerVisible) {
          const drawerShot = path.join(OUT_DIR, 'responsive_375_hamburger_drawer.png');
          await page.screenshot({ path: drawerShot });
          results.screenshots.push('responsive_375_hamburger_drawer.png');

          // Close drawer
          const closeBtn = page.locator('button[aria-label="Đóng menu"]');
          await closeBtn.click();
          await page.waitForTimeout(350);
          results.hamburgerWorked = !(await drawer.isVisible());
          console.log(`[375px] Hamburger drawer closed cleanly: ${results.hamburgerWorked}`);
        }
      }

      // Scroll to Categories (Section 3)
      await page.evaluate(() => window.scrollTo(0, 950));
      await page.waitForTimeout(500);
      const catShot = path.join(OUT_DIR, 'responsive_375_categories.png');
      await page.screenshot({ path: catShot });
      results.screenshots.push('responsive_375_categories.png');

      // Scroll to Product Carousel (Section 5)
      const carouselEl = page.locator('#new-arrivals');
      if (await carouselEl.count() > 0) {
        await carouselEl.scrollIntoViewIfNeeded();
        await page.waitForTimeout(500);

        // Test swipe / touch scroll
        const track = carouselEl.locator('.overflow-x-auto').first();
        const initialScroll = await track.evaluate((el) => el.scrollLeft);
        await track.evaluate((el) => { el.scrollLeft = 240; });
        await page.waitForTimeout(300);
        const newScroll = await track.evaluate((el) => el.scrollLeft);
        results.carouselSwiped = newScroll > initialScroll;
        console.log(`[375px] Carousel scrollLeft changed from ${initialScroll} to ${newScroll}: ${results.carouselSwiped}`);

        const carShot = path.join(OUT_DIR, 'responsive_375_carousel.png');
        await page.screenshot({ path: carShot });
        results.screenshots.push('responsive_375_carousel.png');
      }

      // Scroll to Video Lookbook (Section 9)
      const lookbookEl = page.locator('#video-lookbook');
      if (await lookbookEl.count() > 0) {
        await lookbookEl.scrollIntoViewIfNeeded();
        await page.waitForTimeout(500);
        const lookShot = path.join(OUT_DIR, 'responsive_375_lookbook.png');
        await page.screenshot({ path: lookShot });
        results.screenshots.push('responsive_375_lookbook.png');
      }

      // Scroll to Shop The Look (Section 10)
      const shopLookEl = page.locator('#shop-the-look');
      if (await shopLookEl.count() > 0) {
        await shopLookEl.scrollIntoViewIfNeeded();
        await page.waitForTimeout(500);
        const stlShot = path.join(OUT_DIR, 'responsive_375_shop_the_look.png');
        await page.screenshot({ path: stlShot });
        results.screenshots.push('responsive_375_shop_the_look.png');
      }

      // Scroll to Section 11 (Marquee & Style Grid)
      const marqueeEl = page.locator('#marquee-style-grid');
      if (await marqueeEl.count() > 0) {
        await marqueeEl.scrollIntoViewIfNeeded();
        await page.waitForTimeout(500);
        const mShot = path.join(OUT_DIR, 'responsive_375_marquee_style_grid.png');
        await page.screenshot({ path: mShot });
        results.screenshots.push('responsive_375_marquee_style_grid.png');
      }

      // Scroll to Section 12 (Editorial Final)
      const finalEl = page.locator('#editorial-final');
      if (await finalEl.count() > 0) {
        await finalEl.scrollIntoViewIfNeeded();
        await page.waitForTimeout(500);
        const fShot = path.join(OUT_DIR, 'responsive_375_editorial_final.png');
        await page.screenshot({ path: fShot });
        results.screenshots.push('responsive_375_editorial_final.png');
      }
    }

    if (vp.name === '768') {
      // 768px Hero
      const h768Shot = path.join(OUT_DIR, 'responsive_768_hero.png');
      await page.screenshot({ path: h768Shot });
      results.screenshots.push('responsive_768_hero.png');

      // 768px Carousel & Collage
      const c768El = page.locator('#new-arrivals');
      if (await c768El.count() > 0) {
        await c768El.scrollIntoViewIfNeeded();
        await page.waitForTimeout(500);
        const c768Shot = path.join(OUT_DIR, 'responsive_768_collage_carousel.png');
        await page.screenshot({ path: c768Shot });
        results.screenshots.push('responsive_768_collage_carousel.png');
      }

      // 768px Style Grid & USPs
      const s768El = page.locator('#style-archetypes-grid');
      if (await s768El.count() > 0) {
        await s768El.scrollIntoViewIfNeeded();
        await page.waitForTimeout(500);
        const s768Shot = path.join(OUT_DIR, 'responsive_768_style_grid_usps.png');
        await page.screenshot({ path: s768Shot });
        results.screenshots.push('responsive_768_style_grid_usps.png');
      }
    }

    if (vp.name === '1024') {
      // 1024px Hero
      const h1024Shot = path.join(OUT_DIR, 'responsive_1024_hero.png');
      await page.screenshot({ path: h1024Shot });
      results.screenshots.push('responsive_1024_hero.png');

      // 1024px Categories & Asymmetric Collage
      const c1024El = page.locator('[data-testid="section-asymmetric-collage"]');
      if (await c1024El.count() > 0) {
        await c1024El.scrollIntoViewIfNeeded();
        await page.waitForTimeout(500);
        const c1024Shot = path.join(OUT_DIR, 'responsive_1024_categories_collage.png');
        await page.screenshot({ path: c1024Shot });
        results.screenshots.push('responsive_1024_categories_collage.png');
      }

      // 1024px Lookbook & Styling
      const l1024El = page.locator('#personal-styling-concierge');
      if (await l1024El.count() > 0) {
        await l1024El.scrollIntoViewIfNeeded();
        await page.waitForTimeout(500);
        const l1024Shot = path.join(OUT_DIR, 'responsive_1024_lookbook_styling.png');
        await page.screenshot({ path: l1024Shot });
        results.screenshots.push('responsive_1024_lookbook_styling.png');
      }
    }

    if (vp.name === '1440') {
      // 1440px Hero
      const h1440Shot = path.join(OUT_DIR, 'responsive_1440_hero.png');
      await page.screenshot({ path: h1440Shot });
      results.screenshots.push('responsive_1440_hero.png');

      // 1440px Categories & Asymmetric Collage
      const c1440El = page.locator('[data-testid="section-asymmetric-collage"]');
      if (await c1440El.count() > 0) {
        await c1440El.scrollIntoViewIfNeeded();
        await page.waitForTimeout(500);
        const c1440Shot = path.join(OUT_DIR, 'responsive_1440_categories_collage.png');
        await page.screenshot({ path: c1440Shot });
        results.screenshots.push('responsive_1440_categories_collage.png');
      }

      // 1440px Lookbook & Styling
      const l1440El = page.locator('#personal-styling-concierge');
      if (await l1440El.count() > 0) {
        await l1440El.scrollIntoViewIfNeeded();
        await page.waitForTimeout(500);
        const l1440Shot = path.join(OUT_DIR, 'responsive_1440_lookbook_styling.png');
        await page.screenshot({ path: l1440Shot });
        results.screenshots.push('responsive_1440_lookbook_styling.png');
      }
    }

    await page.close();
  }

  await browser.close();
  console.log('AUDIT_COMPLETED:', JSON.stringify(results, null, 2));
}

run().catch((err) => {
  console.error('Audit script failed:', err);
  process.exit(1);
});
