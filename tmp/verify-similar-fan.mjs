import playwright from '../frontend/node_modules/@playwright/test/index.js';
import fs from 'node:fs/promises';
import path from 'node:path';

const outputDir = path.resolve('.impeccable/review/similar-fan');
await fs.mkdir(outputDir, { recursive: true });

const imageUrls = [
  '/assets/promotions/popup-poster.jpg',
  '/assets/landing-pages/inner-green-assets/card-ethos.jpg',
  '/assets/landing-pages/inner-green-assets/card-ecostove.jpg',
  '/assets/landing-pages/secret-pathways-assets/generated/kage-sanmon-preview.webp',
  '/assets/landing-pages/secret-pathways-assets/generated/kage-moonwater.webp',
  '/assets/landing-pages/secret-pathways-assets/generated/kage-lantern-court.webp',
  '/assets/landing-pages/secret-pathways-assets/generated/kage-approach.webp',
];

const current = {
  _id: '65f000000000000000000001',
  slug: 'sculpted-wool-coat',
  name: 'Áo Khoác Điêu Khắc Atelier',
  description: 'Phom vai kiến trúc hoàn thiện thủ công.',
  category: 'women',
  category_id: '65e000000000000000000001',
  new_price: 18900000,
  old_price: 22000000,
  stock: 8,
  avgRating: 4.9,
  reviewCount: 24,
  displayProduct: imageUrls.slice(0, 4),
  variants: [{ _id: 'v-current', color: 'Đen', color_code: '#17171A', size: 'M', stock: 8, image_url: imageUrls[0] }],
};

const similar = imageUrls.map((image, index) => ({
  _id: `65f0000000000000000000${index + 2}`,
  slug: `goi-y-phoi-${index + 1}`,
  name: ['Áo Blazer Lụa Kiến Trúc', 'Chân Váy Midi Xếp Nếp', 'Áo Khoác Len Điêu Khắc', 'Đầm Cột Lụa Noir', 'Quần Suông Atelier', 'Áo Dệt Kim Cashmere', 'Áo Choàng Satin'][index],
  description: 'Tuyển chọn đồng điệu từ Atelier Vérité.',
  category: 'women',
  category_id: current.category_id,
  new_price: 14500000 + index * 650000,
  old_price: 17500000 + index * 650000,
  stock: 4,
  avgRating: 4.5 + (index % 4) / 10,
  reviewCount: 12 + index,
  displayProduct: [image],
  variants: [
    { _id: `v-${index}-1`, color: 'Đen', color_code: '#17171A', size: 'M', stock: 2, image_url: image },
    { _id: `v-${index}-2`, color: 'Kem', color_code: '#D8CBB7', size: 'L', stock: 2, image_url: image },
  ],
}));

async function installRoutes(page) {
  await page.route('**/api/products/**', async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith('/similar')) {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data: similar }) });
      return;
    }
    if (url.pathname.endsWith('/reviews')) {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data: { reviews: [], pagination: {} } }) });
      return;
    }
    if (url.pathname.endsWith('/sculpted-wool-coat')) {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data: current }) });
      return;
    }
    await route.continue();
  });
}

async function dismissConsent(page) {
  const reject = page.getByRole('button', { name: /từ chối tùy chọn/i });
  if (await reject.isVisible().catch(() => false)) {
    await reject.click();
    await page.waitForTimeout(250);
  }
}

const browser = await playwright.chromium.launch({ headless: true });
const report = {};

const desktop = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'no-preference' });
const page = await desktop.newPage();
await installRoutes(page);
await page.goto('http://127.0.0.1:5173/products/sculpted-wool-coat', { waitUntil: 'networkidle' });
await dismissConsent(page);
await page.locator('.av-similar-fan-section').waitFor({ state: 'attached' });
await page.waitForTimeout(800);

const triggerRange = await page.evaluate(() => {
  const trigger = window.ScrollTrigger?.getAll?.().find((entry) => String(entry.vars?.id || '').startsWith('similar-fan-'));
  return trigger ? { start: trigger.start, end: trigger.end } : null;
});
if (!triggerRange) throw new Error('Similar fan ScrollTrigger was not registered.');

for (const [name, y] of [
  ['desktop-start', triggerRange.start + (triggerRange.end - triggerRange.start) * 0.08],
  ['desktop-middle', triggerRange.start + (triggerRange.end - triggerRange.start) * 0.5],
  ['desktop-end', triggerRange.end - 2],
]) {
  await page.evaluate((nextY) => window.scrollTo(0, nextY), y);
  await page.waitForTimeout(800);
  await page.mouse.move(1428, 24);
  await page.waitForTimeout(120);
  await page.screenshot({ path: path.join(outputDir, `${name}.png`) });
}

await page.locator('.av-fan-slot').nth(3).hover();
await page.waitForTimeout(450);
await page.screenshot({ path: path.join(outputDir, 'desktop-hover.png') });
const hoverState = await page.locator('.av-fan-slot').nth(3).evaluate((element) => {
  const surface = element.querySelector('.av-fan-card-surface');
  const action = element.querySelector('.av-compact-card-actions');
  return {
    surfaceTransform: getComputedStyle(surface).transform,
    actionOpacity: getComputedStyle(action).opacity,
  };
});

await page.evaluate((nextY) => window.scrollTo(0, nextY), triggerRange.start + 2);
await page.waitForTimeout(800);
const reverseState = await page.locator('.av-fan-slot').evaluateAll((elements) => elements.map((element) => getComputedStyle(element).transform));
report.desktop = { triggerRange, hoverState, reverseState };
await desktop.close();

const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: 'no-preference' });
const mobilePage = await mobile.newPage();
await installRoutes(mobilePage);
await mobilePage.goto('http://127.0.0.1:5173/products/sculpted-wool-coat', { waitUntil: 'networkidle' });
await dismissConsent(mobilePage);
const mobileSection = mobilePage.locator('.av-similar-fan-section');
await mobileSection.waitFor({ state: 'attached' });
await mobileSection.scrollIntoViewIfNeeded();
await mobilePage.waitForTimeout(500);
await mobilePage.screenshot({ path: path.join(outputDir, 'mobile-390x844.png') });
report.mobile = await mobilePage.evaluate(() => ({
  viewport: [window.innerWidth, window.innerHeight],
  hasFanPin: Boolean(window.ScrollTrigger?.getAll?.().some((entry) => String(entry.vars?.id || '').startsWith('similar-fan-'))),
  snapType: getComputedStyle(document.querySelector('.av-fan-stage')).scrollSnapType,
  overflowX: getComputedStyle(document.querySelector('.av-fan-stage')).overflowX,
}));
await mobile.close();

const reduced = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
const reducedPage = await reduced.newPage();
await installRoutes(reducedPage);
await reducedPage.goto('http://127.0.0.1:5173/products/sculpted-wool-coat', { waitUntil: 'networkidle' });
await dismissConsent(reducedPage);
const reducedSection = reducedPage.locator('.av-similar-fan-section');
await reducedSection.waitFor({ state: 'attached' });
await reducedSection.scrollIntoViewIfNeeded();
await reducedPage.waitForTimeout(500);
await reducedPage.screenshot({ path: path.join(outputDir, 'reduced-motion.png') });
report.reducedMotion = await reducedPage.evaluate(() => ({
  hasFanPin: Boolean(window.ScrollTrigger?.getAll?.().some((entry) => String(entry.vars?.id || '').startsWith('similar-fan-'))),
  transforms: Array.from(document.querySelectorAll('.av-fan-slot')).map((element) => getComputedStyle(element).transform),
}));
await reduced.close();

await browser.close();
await fs.writeFile(path.join(outputDir, 'report.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
