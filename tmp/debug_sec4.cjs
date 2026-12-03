const path = require('path');
const { chromium } = require(path.resolve(__dirname, '../frontend/node_modules/@playwright/test'));

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  page.on('console', msg => console.log('PAGE LOG:', msg.text()));
  page.on('requestfailed', req => console.log('REQ FAILED:', req.url(), req.failure()?.errorText));

  await page.goto('http://localhost:5173/', { waitUntil: 'networkidle' });

  // Scroll to section 4
  await page.evaluate(() => {
    const el = document.querySelector('[data-testid="section-asymmetric-collage"]');
    if (el) el.scrollIntoView({ behavior: 'instant', block: 'start' });
  });
  await page.waitForTimeout(1000);

  const imgs = await page.evaluate(() => {
    const sec4 = document.querySelector('[data-testid="section-asymmetric-collage"]');
    if (!sec4) return 'Section 4 not found';
    return Array.from(sec4.querySelectorAll('img')).map(img => ({
      src: img.src,
      complete: img.complete,
      naturalWidth: img.naturalWidth,
      naturalHeight: img.naturalHeight,
      currentSrc: img.currentSrc,
      style: img.getAttribute('style'),
      className: img.className
    }));
  });
  console.log('Section 4 images:', JSON.stringify(imgs, null, 2));
  await browser.close();
})();
