import { chromium } from '../frontend/node_modules/@playwright/test/index.js';
import path from 'node:path';

const baseUrl = process.env.SALE_CAPTURE_URL || 'http://127.0.0.1:5173';
const outputs = [
  { width: 1440, height: 900, file: 'sale-countdown-1440x900.png' },
  { width: 390, height: 844, file: 'sale-countdown-390x844.png' },
];

const browser = await chromium.launch({ headless: true });
try {
  for (const output of outputs) {
    const page = await browser.newPage({
      viewport: { width: output.width, height: output.height },
      deviceScaleFactor: 1,
    });
    await page.goto(baseUrl, { waitUntil: 'networkidle' });
    const sale = page.getByTestId('section-sale-countdown');
    await sale.waitFor({ state: 'visible', timeout: 15_000 });
    await sale.evaluate((node) => {
      const top = node.getBoundingClientRect().top + window.scrollY;
      window.scrollTo({ top: Math.max(0, top - 72), behavior: 'instant' });
    });
    await page.waitForTimeout(600);
    await page.screenshot({
      path: path.resolve('reports', output.file),
      animations: 'disabled',
    });
    console.log(`${output.width}x${output.height}: reports/${output.file}`);
    await page.close();
  }
} finally {
  await browser.close();
}
