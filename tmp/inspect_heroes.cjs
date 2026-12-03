const path = require('path');
const { chromium } = require(path.resolve(__dirname, '../frontend/node_modules/@playwright/test'));

(async () => {
  const browser = await chromium.launch();
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
  });
  const page = await context.newPage();
  
  await page.goto('http://localhost:5173/', { waitUntil: 'networkidle' });
  await page.waitForTimeout(1500); // allow initial animations

  // Hero 1 (scrollY = 0)
  await page.screenshot({ path: path.join(__dirname, 'hero1_current.png'), fullPage: false });
  console.log('Hero 1 captured at scroll 0');

  // Scroll to Hero 2
  await page.evaluate(() => window.scrollTo({ top: window.innerHeight, behavior: 'instant' }));
  await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(__dirname, 'hero2_current.png'), fullPage: false });
  console.log('Hero 2 captured at scroll 1 vh');

  // Scroll to Hero 3
  await page.evaluate(() => window.scrollTo({ top: window.innerHeight * 2, behavior: 'instant' }));
  await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(__dirname, 'hero3_current.png'), fullPage: false });
  console.log('Hero 3 captured at scroll 2 vh');

  // Scroll to Categories (Section 3)
  await page.evaluate(() => {
    const cat = document.getElementById('home-category-index-title')?.closest('section');
    if (cat) cat.scrollIntoView();
  });
  await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(__dirname, 'categories_current.png'), fullPage: false });
  console.log('Categories captured');

  // Scroll to Footer
  await page.evaluate(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
  await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(__dirname, 'footer_current.png'), fullPage: false });
  console.log('Footer captured');

  await browser.close();
})();
