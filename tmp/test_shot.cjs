const path = require('path');
const { chromium } = require(path.resolve(__dirname, '../frontend/node_modules/@playwright/test'));

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto('http://localhost:5173/', { waitUntil: 'networkidle' });
  await page.evaluate(() => {
    const el = document.querySelector('[data-testid="section-asymmetric-collage"]');
    if (el) el.scrollIntoView({ behavior: 'instant', block: 'start' });
  });
  await page.waitForTimeout(2000);
  await page.screenshot({ path: path.resolve(__dirname, 'test_sec4_after_wait.png') });
  await browser.close();
  console.log('Saved test_sec4_after_wait.png');
})();
