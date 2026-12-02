import { expect, test, type Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const evidenceDir = path.resolve(process.cwd(), '../artifacts/category-scroll');

type CategoryTriggerGeometry = {
  start: number;
  end: number;
  progress: number;
};

async function waitForCategoryTrigger(page: Page): Promise<CategoryTriggerGeometry> {
  await page.waitForFunction(() => {
    const ScrollTrigger = (window as typeof window & { ScrollTrigger?: any }).ScrollTrigger;
    return ScrollTrigger?.getAll?.().some(
      (trigger: any) => trigger.trigger?.matches?.('[data-testid="section-categories"]')
    );
  });

  return page.evaluate(() => {
    const ScrollTrigger = (window as typeof window & { ScrollTrigger?: any }).ScrollTrigger;
    const trigger = ScrollTrigger.getAll().find(
      (candidate: any) => candidate.trigger?.matches?.('[data-testid="section-categories"]')
    );
    return { start: trigger.start, end: trigger.end, progress: trigger.progress };
  });
}

async function settleScroll(page: Page, y: number) {
  await page.evaluate((nextY) => window.scrollTo(0, nextY), y);
  await page.waitForTimeout(1_200);
}

async function dismissConsentBanner(page: Page) {
  const acceptAll = page.getByRole('button', { name: /chấp nhận tất cả/i });
  if (await acceptAll.waitFor({ state: 'visible', timeout: 3_000 }).then(() => true).catch(() => false)) {
    await acceptAll.click();
    await expect(acceptAll).toBeHidden();
  }
}

async function readDesktopState(page: Page) {
  return page.evaluate(() => {
    const section = document.querySelector<HTMLElement>('[data-testid="section-categories"]')!;
    const track = document.querySelector<HTMLElement>('[data-testid="categories-horizontal-track"]')!;
    const viewAll = document.querySelector<HTMLElement>('[data-testid="category-card-view-all"]')!;
    const counter = document.querySelector<HTMLElement>('[data-testid="category-active-counter"]')!;
    const transform = getComputedStyle(track).transform;
    const matrix = transform === 'none' ? null : new DOMMatrixReadOnly(transform);
    const sectionRect = section.getBoundingClientRect();
    const viewAllRect = viewAll.getBoundingClientRect();

    return {
      sectionTop: sectionRect.top,
      sectionBottom: sectionRect.bottom,
      trackX: matrix?.m41 ?? 0,
      viewAllLeft: viewAllRect.left,
      viewAllRight: viewAllRect.right,
      counter: counter.textContent?.trim() || '',
      viewportWidth: window.innerWidth,
    };
  });
}

test.beforeAll(() => {
  fs.mkdirSync(evidenceDir, { recursive: true });
});

test('desktop: pins, traverses the complete track, reverses, and releases without a gap', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await dismissConsentBanner(page);
  await expect(page.getByTestId('section-categories')).toBeVisible();

  const trigger = await waitForCategoryTrigger(page);
  expect(trigger.end - trigger.start).toBeGreaterThan(1440);

  await settleScroll(page, trigger.start + 2);
  const startState = await readDesktopState(page);
  expect(Math.abs(startState.sectionTop)).toBeLessThanOrEqual(2);
  expect(Math.abs(startState.trackX)).toBeLessThan(20);
  await page.screenshot({ path: path.join(evidenceDir, 'desktop-start.png') });

  const midY = trigger.start + (trigger.end - trigger.start) * 0.5;
  await settleScroll(page, midY);
  const midState = await readDesktopState(page);
  expect(Math.abs(midState.sectionTop)).toBeLessThanOrEqual(2);
  expect(midState.trackX).toBeLessThan(-400);
  expect(midState.counter).toMatch(/^0[2-5] \/ 06$/);
  await page.screenshot({ path: path.join(evidenceDir, 'desktop-middle.png') });

  await settleScroll(page, trigger.end - 3);
  const endState = await readDesktopState(page);
  expect(Math.abs(endState.sectionTop)).toBeLessThanOrEqual(3);
  expect(endState.trackX).toBeLessThan(midState.trackX);
  expect(endState.counter).toBe('06 / 06');
  expect(endState.viewAllLeft).toBeLessThan(endState.viewportWidth);
  expect(endState.viewAllRight).toBeLessThanOrEqual(endState.viewportWidth + 4);
  await page.screenshot({ path: path.join(evidenceDir, 'desktop-end.png') });

  await settleScroll(page, trigger.end + 450);
  const releaseState = await page.evaluate(() => {
    const section = document.querySelector<HTMLElement>('[data-testid="section-categories"]')!;
    const pinSpacer = section.parentElement;
    let next = pinSpacer?.nextElementSibling as HTMLElement | null;
    while (next && next.getBoundingClientRect().height === 0) {
      next = next.nextElementSibling as HTMLElement | null;
    }
    return {
      sectionBottom: section.getBoundingClientRect().bottom,
      nextTop: next?.getBoundingClientRect().top ?? Number.POSITIVE_INFINITY,
    };
  });
  expect(releaseState.sectionBottom).toBeLessThan(900);
  expect(releaseState.nextTop).toBeLessThan(900);

  await settleScroll(page, midY);
  const reverseMidState = await readDesktopState(page);
  expect(reverseMidState.trackX).toBeGreaterThan(endState.trackX);
  expect(Math.abs(reverseMidState.sectionTop)).toBeLessThanOrEqual(2);

  await settleScroll(page, trigger.start + 2);
  const reverseStartState = await readDesktopState(page);
  expect(reverseStartState.trackX).toBeGreaterThan(reverseMidState.trackX);
  expect(Math.abs(reverseStartState.trackX)).toBeLessThan(20);
});

test('mobile: uses a natural 75vw snap scroller with a working progress bar', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await dismissConsentBanner(page);

  const section = page.getByTestId('section-categories');
  await section.scrollIntoViewIfNeeded();
  await expect(section).toBeVisible();

  const initial = await page.evaluate(() => {
    const sectionEl = document.querySelector<HTMLElement>('[data-testid="section-categories"]')!;
    const viewport = sectionEl.querySelector<HTMLElement>('.av-hcat-viewport')!;
    const card = sectionEl.querySelector<HTMLElement>('[data-testid="category-card-ao"]')!;
    return {
      sectionPosition: getComputedStyle(sectionEl).position,
      overflowX: getComputedStyle(viewport).overflowX,
      snap: getComputedStyle(viewport).scrollSnapType,
      cardWidth: card.getBoundingClientRect().width,
      viewportWidth: window.innerWidth,
      maxScroll: viewport.scrollWidth - viewport.clientWidth,
    };
  });

  expect(initial.sectionPosition).not.toBe('fixed');
  expect(initial.overflowX).toBe('auto');
  expect(initial.snap).toContain('x');
  expect(initial.cardWidth / initial.viewportWidth).toBeCloseTo(0.75, 1);
  expect(initial.maxScroll).toBeGreaterThan(1000);

  await page.evaluate(() => {
    const viewport = document.querySelector<HTMLElement>('.av-hcat-viewport')!;
    viewport.scrollTo({ left: (viewport.scrollWidth - viewport.clientWidth) * 0.55, behavior: 'instant' });
  });
  await page.waitForTimeout(300);

  const progressed = await page.evaluate(() => {
    const fill = document.querySelector<HTMLElement>('[data-testid="category-progress-fill"]')!;
    const counter = document.querySelector<HTMLElement>('[data-testid="category-active-counter"]')!;
    return { transform: fill.style.transform, counter: counter.textContent?.trim() || '' };
  });
  expect(progressed.transform).not.toBe('scaleX(0)');
  expect(progressed.counter).toMatch(/^0[3-5] \/ 06$/);
  await page.screenshot({ path: path.join(evidenceDir, 'mobile-390.png') });
});

test('reduced motion: keeps the natural scroller and creates no pin trigger', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await dismissConsentBanner(page);
  await page.getByTestId('section-categories').scrollIntoViewIfNeeded();
  await page.waitForTimeout(500);

  const state = await page.evaluate(() => {
    const section = document.querySelector<HTMLElement>('[data-testid="section-categories"]')!;
    const viewport = section.querySelector<HTMLElement>('.av-hcat-viewport')!;
    const ScrollTrigger = (window as typeof window & { ScrollTrigger?: any }).ScrollTrigger;
    const hasCategoryTrigger = Boolean(
      ScrollTrigger?.getAll?.().some(
        (trigger: any) => trigger.trigger?.matches?.('[data-testid="section-categories"]')
      )
    );
    return {
      hasCategoryTrigger,
      overflowX: getComputedStyle(viewport).overflowX,
      snap: getComputedStyle(viewport).scrollSnapType,
    };
  });

  expect(state.hasCategoryTrigger).toBe(false);
  expect(state.overflowX).toBe('auto');
  expect(state.snap).toContain('x');
});
