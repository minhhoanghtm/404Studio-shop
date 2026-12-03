import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { chromium } from '../frontend/node_modules/@playwright/test/index.mjs';

const children = [
  spawn(process.execPath, ['src/server.js'], { cwd: 'backend', stdio: 'ignore' }),
  spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', '5189'], { cwd: 'frontend', stdio: 'ignore' }),
];
const base = 'http://127.0.0.1:5189';
const slug = 'ao-khoac-chan-bong-co-be-tay-dai';
let browser;
try {
  for (let attempt = 0; attempt < 60; attempt++) {
    const response = await fetch(base + '/api/products/' + slug).catch(() => null);
    if (response?.ok) break;
    if (attempt === 59) throw new Error('Product API unavailable');
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  browser = await chromium.launch({ channel: 'msedge' });
  await mkdir('reports/section-2', { recursive: true });
  for (const [width, height] of [[1440, 900], [1366, 768], [390, 844]]) {
    const page = await browser.newPage({ viewport: { width, height } });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(base + '/products/' + slug);
    const sections = page.locator('.av-s2-block');
    await sections.last().waitFor({ timeout: 30000 });
    const consent = page.getByRole('button', { name: /từ chối tùy chọn/i });
    if (await consent.isVisible()) await consent.click();
    if (await sections.count() !== 5) throw new Error('Expected five sections');
    for (let index = 0; index < 5; index++) {
      const block = sections.nth(index);
      const target = await block.evaluate((element) => {
        const header = parseFloat(getComputedStyle(element).top) || 108;
        return Math.max(0, element.getBoundingClientRect().top + scrollY - header);
      });
      await page.evaluate(async (end) => {
        const start = scrollY;
        for (let step = 1; step <= 24; step++) {
          window.scrollTo({ top: start + (end - start) * step / 24, behavior: 'instant' });
          await new Promise((resolve) => setTimeout(resolve, 25));
        }
      }, target);
      await block.locator('img').first().evaluate((img) => img.decode());
      await page.waitForTimeout(1000);
      if (index === 2) {
        await block.getByRole('button', { name: 'inch', exact: true }).click();
        if (await block.getByRole('button', { name: 'inch', exact: true }).getAttribute('aria-pressed') !== 'true') throw new Error('Unit switch failed');
      }
      const geometry = await block.evaluate((element) => {
        const content = element.querySelector('.av-s2-content-col');
        return { title: element.querySelector('h2').textContent.trim(), top: Math.round(element.getBoundingClientRect().top),
          height: Math.round(element.getBoundingClientRect().height), clipped: content.scrollHeight > content.clientHeight + 2 };
      });
      if (geometry.clipped) throw new Error(JSON.stringify(geometry));
      if (width !== 390) await page.screenshot({ path: `reports/section-2/${width}x${height}-0${index + 1}.png` });
      console.log(JSON.stringify({ width, height, ...geometry }));
    }
    console.log(JSON.stringify({ width, errors }));
    await page.close();
  }
} finally {
  await browser?.close();
  children.forEach((child) => child.kill());
}
