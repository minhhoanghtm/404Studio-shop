import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AUTOPLAY_MS,
  CustomerReviewsSection,
  DESKTOP_ELLIPSE_RX_VW,
  MAX_CARD_TILT_DEG,
  MAX_RING_CARDS,
  MIN_RING_SLOTS,
  MOBILE_ELLIPSE_RX_VW,
  PAUSE_MS,
  ROTATION_MS,
  buildRingItems,
  computeEllipseCardFrame,
} from '@/pages/Home/components/CustomerReviewsSection';

const { getFeaturedReviewsMock } = vi.hoisted(() => ({
  getFeaturedReviewsMock: vi.fn(),
}));

vi.mock('@/shared/api', () => ({
  reviewsApi: {
    getFeaturedReviews: getFeaturedReviewsMock,
  },
}));

vi.mock('@/shared/motion', () => ({
  MaskHeading: ({ as: Tag = 'h2', lines, ...props }: any) => (
    <Tag {...props}>{lines.join(' ')}</Tag>
  ),
  MagneticLink: ({ children, to, ...props }: any) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
}));

const MOCK_REVIEWS = [
  {
    _id: 'rev-1',
    rating: 5,
    comment: 'Chất liệu len dạ Cashmere cực kỳ tinh xảo.',
    images: ['https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=900&h=1200&q=85'],
    user: { name: 'Minh H.' },
    product: {
      _id: 'prod-1',
      name: 'Áo Khoác Dạ Kiến Trúc',
      slug: 'ao-khoac-da',
      price: 58500000,
    },
  },
  {
    _id: 'rev-2',
    rating: 5,
    comment: 'Lụa tơ tằm dệt tay mềm rủ tự nhiên.',
    images: ['https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?auto=format&fit=crop&fm=webp&w=900'],
    user: { name: 'Khánh L.' },
    product: {
      _id: 'prod-2',
      name: 'Đầm Lụa Tơ Tằm',
      slug: 'dam-lua-to-tam',
      price: 74000000,
    },
  },
  {
    _id: 'rev-3',
    rating: 5,
    comment: 'Bộ Suit Hai Hàng Khuy cắt may hoàn hảo.',
    images: ['https://images.unsplash.com/photo-1507679799987-c73779587ccf?auto=format&fit=crop&fm=webp&w=900'],
    user: { name: 'Quốc B.' },
    product: {
      _id: 'prod-3',
      name: 'Bộ Suit Savile Row',
      slug: 'bo-suit-savile-row',
      price: 68500000,
    },
  },
  {
    _id: 'rev-4',
    rating: 4,
    comment: 'Áo sơ mi lụa mặc cả ngày vẫn phẳng phiu.',
    images: ['https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&fm=webp&w=900'],
    user: { name: 'Bảo T.' },
    product: {
      _id: 'prod-4',
      name: 'Áo Sơ Mi Lụa Mulberry',
      slug: 'ao-so-mi-lua',
      price: 22500000,
    },
  },
  {
    _id: 'rev-5',
    rating: 5,
    comment: 'Độ rủ của nẹp ly và chất len Cashmere vượt mong đợi.',
    images: ['https://images.unsplash.com/photo-1479064555552-3ef4979f8908?auto=format&fit=crop&fm=webp&w=900'],
    user: { name: 'Vũ Đ.' },
    product: {
      _id: 'prod-5',
      name: 'Quần Âu Xếp Ly Biella',
      slug: 'quan-au-xep-ly',
      price: 32000000,
    },
  },
];

let ioCallback: ((entries: IntersectionObserverEntry[]) => void) | null = null;
const originalMatchMedia = window.matchMedia;
const originalIntersectionObserver = globalThis.IntersectionObserver;
const originalInnerWidth = window.innerWidth;
const originalInnerHeight = window.innerHeight;

function triggerIntersection(isIntersecting: boolean) {
  act(() => {
    ioCallback?.([{ isIntersecting } as IntersectionObserverEntry]);
  });
}

function setDocumentHidden(hidden: boolean) {
  Object.defineProperty(document, 'hidden', {
    configurable: true,
    get: () => hidden,
  });
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'));
  });
}

function configureEnvironment({
  width = 1440,
  height = 900,
  reducedMotion = false,
}: {
  width?: number;
  height?: number;
  reducedMotion?: boolean;
}) {
  Object.defineProperty(window, 'innerWidth', {
    writable: true,
    configurable: true,
    value: width,
  });
  Object.defineProperty(window, 'innerHeight', {
    writable: true,
    configurable: true,
    value: height,
  });

  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => {
      let matches = false;
      if (query === '(prefers-reduced-motion: reduce)') {
        matches = reducedMotion;
      } else if (query.includes('(min-width: 768px)') && query.includes('no-preference')) {
        matches = width >= 768 && !reducedMotion;
      } else if (query.includes('(max-width: 767px)')) {
        matches = width < 768 || reducedMotion;
      } else if (query.includes('(min-width: 768px)')) {
        matches = width >= 768;
      }
      return {
        matches,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      };
    },
  });
}

async function renderLoadedSection() {
  const utils = render(
    <MemoryRouter>
      <CustomerReviewsSection />
    </MemoryRouter>
  );
  await act(async () => {
    await vi.advanceTimersByTimeAsync(0);
  });
  return utils;
}

describe('CustomerReviewsSection Elliptical Orbit', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    window.scrollTo = vi.fn() as any;
    ioCallback = null;
    configureEnvironment({ width: 1440, height: 900, reducedMotion: false });
    setDocumentHidden(false);
    getFeaturedReviewsMock.mockResolvedValue({ data: MOCK_REVIEWS });

    (globalThis as any).IntersectionObserver = class MockIntersectionObserver {
      constructor(cb: (entries: IntersectionObserverEntry[]) => void) {
        ioCallback = cb;
      }
      observe() {}
      unobserve() {}
      disconnect() {}
      takeRecords() {
        return [];
      }
    };
  });

  afterEach(() => {
    cleanup();
    delete (window as any).lenis;
    vi.useRealTimers();
    vi.clearAllMocks();
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: originalMatchMedia,
    });
    Object.defineProperty(window, 'innerWidth', {
      writable: true,
      configurable: true,
      value: originalInnerWidth,
    });
    Object.defineProperty(window, 'innerHeight', {
      writable: true,
      configurable: true,
      value: originalInnerHeight,
    });
    Object.defineProperty(document, 'hidden', {
      configurable: true,
      get: () => false,
    });
    (globalThis as any).IntersectionObserver = originalIntersectionObserver;
  });

  it('fetches GET /reviews/featured and hides section when fewer than 3 reviews exist', async () => {
    getFeaturedReviewsMock.mockResolvedValueOnce({ data: MOCK_REVIEWS.slice(0, 2) });

    await renderLoadedSection();

    expect(getFeaturedReviewsMock).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('section-customer-reviews')).not.toBeInTheDocument();
  });

  it('repeats < 8 reviews to minimum 8 slots, caps at 10, and computes exact ellipse depth/tilt geometry', () => {
    expect(buildRingItems(MOCK_REVIEWS.slice(0, 2))).toHaveLength(0);

    const fiveRepeated = buildRingItems(MOCK_REVIEWS);
    expect(fiveRepeated).toHaveLength(MIN_RING_SLOTS);
    expect(fiveRepeated.map((r) => r.logicalIndex)).toEqual([0, 1, 2, 3, 4, 0, 1, 2]);

    const twelveReviews = Array.from({ length: 12 }, (_, idx) => ({
      ...MOCK_REVIEWS[0],
      _id: `rev-${idx}`,
    }));
    expect(buildRingItems(twelveReviews)).toHaveLength(MAX_RING_CARDS);

    const rx = 1440 * DESKTOP_ELLIPSE_RX_VW;
    const vh = 900;

    // Front card at progress = 0: x = 0, d = 1, y = 0, scale = 1, opacity = 1, zIndex = 100, tilt = 0
    const front = computeEllipseCardFrame(0, 8, 0, rx, vh);
    expect(front.x).toBeCloseTo(0, 4);
    expect(front.d).toBeCloseTo(1, 4);
    expect(front.y).toBeCloseTo(0, 4);
    expect(front.scale).toBeCloseTo(1, 4);
    expect(front.opacity).toBeCloseTo(1, 4);
    expect(front.zIndex).toBe(100);
    expect(front.rotateYDeg).toBeCloseTo(0, 4);
    expect(front.isFrontCandidate).toBe(true);

    // Right-most card (slot 2 of 8 => θ = π/2): x = +rx, d = 0.5, scale = 0.775, tilt = -12deg
    const rightExtreme = computeEllipseCardFrame(2, 8, 0, rx, vh);
    expect(rightExtreme.x).toBeCloseTo(rx, 2);
    expect(rightExtreme.d).toBeCloseTo(0.5, 4);
    expect(rightExtreme.y).toBeCloseTo(-0.5 * 0.05 * vh, 2);
    expect(rightExtreme.scale).toBeCloseTo(0.775, 4);
    expect(rightExtreme.opacity).toBeCloseTo(0.625, 4);
    expect(rightExtreme.zIndex).toBe(50);
    expect(rightExtreme.rotateYDeg).toBeCloseTo(-MAX_CARD_TILT_DEG, 4);
    expect(rightExtreme.isFrontCandidate).toBe(false);

    // Back card (slot 4 of 8 => θ = π): x = 0, d = 0, y = -5vh, scale = 0.55, opacity = 0.25, zIndex = 0
    const back = computeEllipseCardFrame(4, 8, 0, rx, vh);
    expect(back.x).toBeCloseTo(0, 2);
    expect(back.d).toBeCloseTo(0, 4);
    expect(back.y).toBeCloseTo(-0.05 * vh, 2);
    expect(back.scale).toBeCloseTo(0.55, 4);
    expect(back.opacity).toBeCloseTo(0.25, 4);
    expect(back.zIndex).toBe(0);
    expect(back.isFrontCandidate).toBe(false);

    // Scrolling down (progress 0 -> 1/8) brings right-side slot 1 into exact center & progress = 1 completes 1 full turn
    const slot1AtStart = computeEllipseCardFrame(1, 8, 0, rx, vh);
    expect(slot1AtStart.x).toBeGreaterThan(0);
    const slot1AfterOneStep = computeEllipseCardFrame(1, 8, 1 / 8, rx, vh);
    expect(slot1AfterOneStep.x).toBeCloseTo(0, 4);
    expect(slot1AfterOneStep.d).toBeCloseTo(1, 4);

    const slot0AfterFullTurn = computeEllipseCardFrame(0, 8, 1, rx, vh);
    expect(slot0AfterFullTurn.x).toBeCloseTo(0, 4);
    expect(slot0AfterFullTurn.d).toBeCloseTo(1, 4);
  });

  it('pins desktop section with GSAP ScrollTrigger, shows text only on front card, and cleans up on unmount', async () => {
    const { unmount } = await renderLoadedSection();

    const stage = screen.getByTestId('reviews-carousel-stage');
    expect(stage).toHaveAttribute('data-pinned-mode', 'true');
    expect(stage).toHaveAttribute('data-ring-count', '8');
    expect(stage).toHaveAttribute('data-autoplay-active', 'false');

    const cards = screen.getAllByTestId('review-card');
    expect(cards).toHaveLength(8);

    const overlays = screen.getAllByTestId('review-card-overlay');
    expect(overlays[0]).toHaveAttribute('data-visible', 'true');
    expect(overlays[0]).toHaveClass('is-visible');
    for (let i = 1; i < overlays.length; i += 1) {
      expect(overlays[i]).toHaveAttribute('data-visible', 'false');
      expect(overlays[i]).not.toHaveClass('is-visible');
    }

    // 3 cards near center (slots 0, 1, 7) eager; remaining 5 lazy; all WebP with explicit dimensions
    cards.forEach((card, idx) => {
      const img = card.querySelector('img') as HTMLImageElement;
      expect(img.getAttribute('src')).toContain('fm=webp');
      const expectedLoading = idx === 0 || idx === 1 || idx === 7 ? 'eager' : 'lazy';
      expect(img).toHaveAttribute('loading', expectedLoading);
      expect(Number(img.getAttribute('width'))).toBeGreaterThan(0);
      expect(Number(img.getAttribute('height'))).toBeGreaterThan(0);
    });

    expect(screen.queryAllByRole('button')).toHaveLength(0);
    const dots = screen.getAllByTestId('reviews-progress-dot');
    expect(dots).toHaveLength(MOCK_REVIEWS.length);
    expect(dots[0]).toHaveAttribute('data-active', 'true');

    const stGlobal = (window as any).ScrollTrigger;
    expect(stGlobal.getById('customer-reviews-orbit')).toBeTruthy();

    // Clicking a side card on desktop smoothly scrolls via Lenis when available
    const lenisScrollTo = vi.fn();
    (window as any).lenis = { scrollTo: lenisScrollTo, isScrolling: false, reset: vi.fn() };
    fireEvent.click(cards[1]);
    expect(lenisScrollTo).toHaveBeenCalledTimes(1);

    // ArrowRight also scrolls smoothly to next card snap position
    const section = screen.getByTestId('section-customer-reviews');
    fireEvent.keyDown(section, { key: 'ArrowRight' });
    expect(lenisScrollTo).toHaveBeenCalledTimes(2);

    unmount();
    expect(stGlobal.getById('customer-reviews-orbit')).toBeFalsy();
  });

  it('uses unpinned 38vw ellipse on mobile (<768px) with 4s autoplay, pause on touch/hidden, and click navigation', async () => {
    configureEnvironment({ width: 390, height: 844, reducedMotion: false });
    await renderLoadedSection();

    const stage = screen.getByTestId('reviews-carousel-stage');
    expect(stage).toHaveAttribute('data-pinned-mode', 'false');
    expect(stage).toHaveAttribute('data-active-index', '0');

    // Check 38vw ellipse x on slot 2 (θ = π/2 => x = 390 * 0.38 = 148.2px)
    const cards = screen.getAllByTestId('review-card');
    expect(cards[2].style.transform).toContain(`translate3d(${(390 * MOBILE_ELLIPSE_RX_VW).toFixed(2)}px`);

    triggerIntersection(true);
    expect(stage).toHaveAttribute('data-autoplay-active', 'true');

    await act(async () => {
      await vi.advanceTimersByTimeAsync(PAUSE_MS + ROTATION_MS + 50);
    });
    expect(stage).toHaveAttribute('data-active-slot', '1');
    expect(stage).toHaveAttribute('data-active-index', '1');

    // Pauses when document is hidden
    setDocumentHidden(true);
    expect(stage).toHaveAttribute('data-autoplay-active', 'false');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(AUTOPLAY_MS * 2);
    });
    expect(stage).toHaveAttribute('data-active-slot', '1');

    // Clicking side slot 2 rotates it to center
    setDocumentHidden(false);
    fireEvent.click(cards[2]);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(ROTATION_MS + 50);
    });
    expect(stage).toHaveAttribute('data-active-slot', '2');
  });

  it('disables pinning and auto-rotation under prefers-reduced-motion while preserving ellipse layout and step navigation', async () => {
    configureEnvironment({ width: 1440, height: 900, reducedMotion: true });
    await renderLoadedSection();
    triggerIntersection(true);

    const stage = screen.getByTestId('reviews-carousel-stage');
    expect(stage).toHaveAttribute('data-pinned-mode', 'false');
    expect(stage).toHaveAttribute('data-autoplay-active', 'false');

    await act(async () => {
      await vi.advanceTimersByTimeAsync(AUTOPLAY_MS * 3);
    });
    expect(stage).toHaveAttribute('data-active-slot', '0');

    const cards = screen.getAllByTestId('review-card');
    fireEvent.click(cards[1]);
    expect(stage).toHaveAttribute('data-active-slot', '1');
    expect(stage).toHaveAttribute('data-active-index', '1');
  });
});
