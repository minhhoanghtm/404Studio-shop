import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AUTOPLAY_MS,
  CustomerReviewsSection,
  MIN_RING_SLOTS,
  PAUSE_MS,
  ROTATION_MS,
  buildRingItems,
  computeCardDepthMetrics,
  computeCylinderRadius,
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

describe('CustomerReviewsSection 3D Cylinder', () => {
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

  it('computes 3D cylinder radius, repeats < 5 reviews to 6 slots, caps at 8, and shades depth smoothly', () => {
    expect(computeCylinderRadius(320, 6, 40)).toBe(Math.round(160 / Math.tan(Math.PI / 6) + 40));

    expect(buildRingItems(MOCK_REVIEWS.slice(0, 2))).toHaveLength(0);
    const threeRepeated = buildRingItems(MOCK_REVIEWS.slice(0, 3));
    expect(threeRepeated).toHaveLength(MIN_RING_SLOTS);
    expect(threeRepeated.map((r) => r.logicalIndex)).toEqual([0, 1, 2, 0, 1, 2]);

    const fourRepeated = buildRingItems(MOCK_REVIEWS.slice(0, 4));
    expect(fourRepeated).toHaveLength(MIN_RING_SLOTS);
    expect(fourRepeated.map((r) => r.logicalIndex)).toEqual([0, 1, 2, 3, 0, 1]);

    expect(buildRingItems(MOCK_REVIEWS)).toHaveLength(5);

    const frontDepth = computeCardDepthMetrics(0, 72, false);
    expect(frontDepth.opacity).toBe(1);
    expect(frontDepth.shadeOpacity).toBe(0);
    expect(frontDepth.isInteractive).toBe(true);

    const rearDepth = computeCardDepthMetrics(180, 72, false);
    expect(rearDepth.opacity).toBe(0.25);
    expect(rearDepth.shadeOpacity).toBeCloseTo(0.52, 2);
    expect(rearDepth.isInteractive).toBe(false);
  });

  it('renders 3D viewport/ring structure with no prev/next arrow buttons and progress dots', async () => {
    await renderLoadedSection();

    const stage = screen.getByTestId('reviews-carousel-stage');
    const ring = screen.getByTestId('reviews-3d-ring');
    expect(stage).toHaveClass('av-reviews-3d-viewport');
    expect(ring).toHaveClass('av-reviews-3d-ring');

    const cards = screen.getAllByTestId('review-card');
    expect(cards).toHaveLength(5);
    for (const card of cards) {
      expect(card).toHaveClass('av-reviews-3d-card');
    }

    expect(screen.queryAllByRole('button')).toHaveLength(0);
    const dots = screen.getAllByTestId('reviews-progress-dot');
    expect(dots).toHaveLength(MOCK_REVIEWS.length);
    expect(dots[0]).toHaveAttribute('data-active', 'true');
  });

  it('rotates one way every 4s (3.1s pause + 900ms rotation) only while in view and loops seamlessly', async () => {
    await renderLoadedSection();
    const stage = screen.getByTestId('reviews-carousel-stage');
    const ring = screen.getByTestId('reviews-3d-ring');

    await act(async () => {
      await vi.advanceTimersByTimeAsync(AUTOPLAY_MS * 2);
    });
    expect(stage).toHaveAttribute('data-active-index', '0');

    triggerIntersection(true);

    // Pause 3100ms + Rotation 900ms = 4000ms per step
    for (const expectedIdx of [1, 2, 3, 4, 0]) {
      await act(async () => {
        await vi.advanceTimersByTimeAsync(AUTOPLAY_MS);
      });
      expect(stage).toHaveAttribute('data-active-index', String(expectedIdx));
    }

    // Ring angle rotated monotonically by -360deg (one full forward revolution)
    expect(ring.style.transform).toMatch(/rotateY\(-360(\.0+)?deg\)/);

    // Out of view stops rotation
    triggerIntersection(false);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(AUTOPLAY_MS * 2);
    });
    expect(stage).toHaveAttribute('data-active-index', '0');
  });

  it('pauses when document.hidden is true or hovered and resumes afterward', async () => {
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
      await vi.advanceTimersByTimeAsync(PAUSE_MS + ROTATION_MS);
    });
    expect(stage).toHaveAttribute('data-active-index', '1');

    fireEvent.mouseEnter(stage);
    expect(stage).toHaveAttribute('data-autoplay-active', 'false');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(AUTOPLAY_MS * 2);
    });
    expect(stage).toHaveAttribute('data-active-index', '1');

    fireEvent.mouseLeave(stage);
    expect(stage).toHaveAttribute('data-autoplay-active', 'true');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(PAUSE_MS + ROTATION_MS);
    });
    expect(stage).toHaveAttribute('data-active-index', '2');
  });

  it('rotates clicked side card to front and resets pause timer', async () => {
    await renderLoadedSection();
    triggerIntersection(true);
    const stage = screen.getByTestId('reviews-carousel-stage');

    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });
    expect(stage).toHaveAttribute('data-active-index', '0');

    const sideCard = stage.querySelector('[data-slot-index="1"]') as HTMLElement;
    fireEvent.click(sideCard);
    expect(stage).toHaveAttribute('data-active-index', '1');

    await act(async () => {
      await vi.advanceTimersByTimeAsync(ROTATION_MS + 1500);
    });
    expect(stage).toHaveAttribute('data-active-index', '1');

    await act(async () => {
      await vi.advanceTimersByTimeAsync(PAUSE_MS);
    });
    expect(stage).toHaveAttribute('data-active-index', '2');
  });

  it('disables auto-rotation under prefers-reduced-motion and switches cards with fade class', async () => {
    mockReducedMotion(true);
    await renderLoadedSection();
    triggerIntersection(true);
    const stage = screen.getByTestId('reviews-carousel-stage');

    await act(async () => {
      await vi.advanceTimersByTimeAsync(AUTOPLAY_MS * 3);
    });
    expect(stage).toHaveAttribute('data-active-index', '0');

    const sideCard = stage.querySelector('[data-slot-index="1"]') as HTMLElement;
    fireEvent.click(sideCard);
    expect(stage).toHaveAttribute('data-active-index', '1');

    const frontCard = stage.querySelector('[data-slot-index="0"]') as HTMLElement;
    expect(frontCard.firstElementChild).toHaveClass('av-review-reduced-fade');
  });

  it('renders WebP images with eager front loading, lazy off-front loading, and explicit dimensions', async () => {
    await renderLoadedSection();

    const cards = screen.getAllByTestId('review-card');
    expect(cards).toHaveLength(5);
    cards.forEach((card, idx) => {
      const img = card.querySelector('img') as HTMLImageElement;
      expect(img.getAttribute('src')).toContain('fm=webp');
      expect(img).toHaveAttribute('loading', idx === 0 ? 'eager' : 'lazy');
      expect(Number(img.getAttribute('width'))).toBeGreaterThan(0);
      expect(Number(img.getAttribute('height'))).toBeGreaterThan(0);
    });
  });
});
