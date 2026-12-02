import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AUTOPLAY_MS,
  CARD_GAP,
  CustomerReviewsSection,
  TRANSITION_MS,
  computeSlotTranslateX,
  getSlotScale,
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

function mockReducedMotion(matches: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({
      matches: query.includes('prefers-reduced-motion') ? matches : false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }),
  });
}

async function renderLoadedSection() {
  render(
    <MemoryRouter>
      <CustomerReviewsSection />
    </MemoryRouter>
  );
  await act(async () => {
    await vi.advanceTimersByTimeAsync(0);
  });
}

describe('CustomerReviewsSection', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    ioCallback = null;
    mockReducedMotion(false);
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
    vi.useRealTimers();
    vi.clearAllMocks();
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: originalMatchMedia,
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

  it('renders no prev/next arrow buttons and renders non-interactive progress dots', async () => {
    await renderLoadedSection();

    expect(screen.queryByRole('button', { name: /trước|tiếp/i })).not.toBeInTheDocument();
    expect(screen.queryAllByRole('button')).toHaveLength(0);

    const dots = screen.getAllByTestId('reviews-progress-dot');
    expect(dots).toHaveLength(MOCK_REVIEWS.length);
    expect(dots[0]).toHaveAttribute('data-active', 'true');
    expect(screen.getByTestId('reviews-progress-fill')).toHaveClass('av-review-progress-fill');
  });

  it('guarantees exact 8px spacing between adjacent slots on both desktop and mobile', () => {
    for (const [cardWidth, isMobile] of [
      [300, false],
      [253, false],
      [276, true],
      [230, true],
    ] as const) {
      const maxSlot = isMobile ? 1 : 2;
      for (let k = -maxSlot; k < maxSlot; k += 1) {
        const txLeft = computeSlotTranslateX(k, cardWidth, isMobile);
        const hwLeft = (cardWidth * getSlotScale(Math.abs(k), isMobile)) / 2;
        const txRight = computeSlotTranslateX(k + 1, cardWidth, isMobile);
        const hwRight = (cardWidth * getSlotScale(Math.abs(k + 1), isMobile)) / 2;
        const gap = txRight - hwRight - (txLeft + hwLeft);
        expect(gap).toBeCloseTo(CARD_GAP, 6);
      }
    }
  });

  it('auto-advances every 4000ms only while in view, loops infinitely, and pauses out of view', async () => {
    await renderLoadedSection();
    const stage = screen.getByTestId('reviews-carousel-stage');

    // Out of view initially -> must NOT advance
    await act(async () => {
      await vi.advanceTimersByTimeAsync(AUTOPLAY_MS * 2);
    });
    expect(stage).toHaveAttribute('data-active-index', '0');

    // Enters viewport -> cycles 0 -> 1 -> 2 -> 3 -> 4 -> 0 smoothly
    triggerIntersection(true);
    for (const expectedIdx of [1, 2, 3, 4, 0]) {
      await act(async () => {
        await vi.advanceTimersByTimeAsync(AUTOPLAY_MS);
      });
      expect(stage).toHaveAttribute('data-active-index', String(expectedIdx));
    }

    // Leaves viewport -> stops advancing
    triggerIntersection(false);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(AUTOPLAY_MS * 2);
    });
    expect(stage).toHaveAttribute('data-active-index', '0');
  });

  it('pauses when document.hidden is true and resumes when visible again', async () => {
    await renderLoadedSection();
    triggerIntersection(true);
    const stage = screen.getByTestId('reviews-carousel-stage');

    setDocumentHidden(true);
    expect(stage).toHaveAttribute('data-autoplay-active', 'false');

    await act(async () => {
      await vi.advanceTimersByTimeAsync(AUTOPLAY_MS * 2);
    });
    expect(stage).toHaveAttribute('data-active-index', '0');

    setDocumentHidden(false);
    expect(stage).toHaveAttribute('data-autoplay-active', 'true');

    await act(async () => {
      await vi.advanceTimersByTimeAsync(AUTOPLAY_MS);
    });
    expect(stage).toHaveAttribute('data-active-index', '1');
  });

  it('pauses on hover and touch, then resumes on leave/end', async () => {
    await renderLoadedSection();
    triggerIntersection(true);
    const stage = screen.getByTestId('reviews-carousel-stage');

    fireEvent.mouseEnter(stage);
    expect(stage).toHaveAttribute('data-autoplay-active', 'false');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(AUTOPLAY_MS * 2);
    });
    expect(stage).toHaveAttribute('data-active-index', '0');

    fireEvent.mouseLeave(stage);
    expect(stage).toHaveAttribute('data-autoplay-active', 'true');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(AUTOPLAY_MS);
    });
    expect(stage).toHaveAttribute('data-active-index', '1');

    fireEvent.touchStart(stage, { touches: [{ clientX: 200, clientY: 100 }] });
    expect(stage).toHaveAttribute('data-autoplay-active', 'false');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(AUTOPLAY_MS * 2);
    });
    expect(stage).toHaveAttribute('data-active-index', '1');

    fireEvent.touchEnd(stage);
    expect(stage).toHaveAttribute('data-autoplay-active', 'true');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(AUTOPLAY_MS);
    });
    expect(stage).toHaveAttribute('data-active-index', '2');
  });

  it('brings clicked side card to center and resets the 4000ms timer', async () => {
    await renderLoadedSection();
    triggerIntersection(true);
    const stage = screen.getByTestId('reviews-carousel-stage');

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2500);
    });
    expect(stage).toHaveAttribute('data-active-index', '0');

    const slotOneCard = stage.querySelector('[data-slot="1"]') as HTMLElement;
    fireEvent.click(slotOneCard);
    expect(stage).toHaveAttribute('data-active-index', '1');

    // Old remaining 1500ms must NOT advance because timer reset to 4000ms
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2500);
    });
    expect(stage).toHaveAttribute('data-active-index', '1');

    // Full 4000ms from click -> advances to 2
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1500);
    });
    expect(stage).toHaveAttribute('data-active-index', '2');
  });

  it('sets will-change: transform only during transition and clears to auto afterward', async () => {
    await renderLoadedSection();
    triggerIntersection(true);
    const stage = screen.getByTestId('reviews-carousel-stage');

    const centerBefore = stage.querySelector('[data-slot="0"]') as HTMLElement;
    expect(centerBefore.style.willChange).toBe('auto');

    await act(async () => {
      await vi.advanceTimersByTimeAsync(AUTOPLAY_MS);
    });

    const centerDuring = stage.querySelector('[data-slot="0"]') as HTMLElement;
    expect(centerDuring.style.willChange).toBe('transform');

    await act(async () => {
      await vi.advanceTimersByTimeAsync(TRANSITION_MS + 60);
    });

    const centerAfter = stage.querySelector('[data-slot="0"]') as HTMLElement;
    expect(centerAfter.style.willChange).toBe('auto');
  });

  it('disables autoplay under prefers-reduced-motion and switches cards with fade class', async () => {
    mockReducedMotion(true);
    await renderLoadedSection();
    triggerIntersection(true);
    const stage = screen.getByTestId('reviews-carousel-stage');

    await act(async () => {
      await vi.advanceTimersByTimeAsync(AUTOPLAY_MS * 3);
    });
    expect(stage).toHaveAttribute('data-active-index', '0');

    const rightCard = stage.querySelector('[data-slot="1"]') as HTMLElement;
    fireEvent.click(rightCard);
    expect(stage).toHaveAttribute('data-active-index', '1');

    const centerCard = stage.querySelector('[data-slot="0"]') as HTMLElement;
    expect(centerCard.firstElementChild).toHaveClass('av-review-reduced-fade');
  });

  it('renders WebP lazy-loaded images with explicit width and height attributes', async () => {
    await renderLoadedSection();

    const images = screen.getAllByRole('img');
    expect(images.length).toBeGreaterThan(0);
    for (const img of images) {
      expect(img.getAttribute('src')).toContain('fm=webp');
      expect(img).toHaveAttribute('loading', 'lazy');
      expect(Number(img.getAttribute('width'))).toBeGreaterThan(0);
      expect(Number(img.getAttribute('height'))).toBeGreaterThan(0);
    }
  });
});
