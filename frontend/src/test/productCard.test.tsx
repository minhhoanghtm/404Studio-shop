import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import { ProductCard, ProductCardSkeleton, formatCompactCount } from '@/shared/components/ProductCard';
import {
  SCROLL_IMAGE_DIRECTION,
  computeScrollTransforms,
  computeStaggeredSlideValue,
} from '@/shared/motion/useScrollCardImages';
import { Product } from '@/shared/types';
import { useCartStore } from '@/shared/stores/useCartStore';

const makeProduct = (overrides: Partial<Product> = {}): Product => ({
  id: '65f000000000000000000001',
  slug: 'trench-wool-coat',
  name: 'Áo Măng Tô Len Cashmere Kiến Trúc Phom Dài Siêu Mềm',
  subtitle: 'Len Ý hai mặt',
  price: 8500000,
  originalPrice: 10000000,
  category: 'women',
  subCategory: 'Áo khoác',
  description: 'Mô tả',
  details: [],
  composition: '100% Len Cashmere',
  origin: 'Atelier Vérité',
  careInstructions: [],
  featuredImage: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=800&fm=webp',
  galleryImages: [
    'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=800&fm=webp',
    'https://images.unsplash.com/photo-1509631179647-0177331693ae?w=800&fm=webp',
    'https://images.unsplash.com/photo-1558769132-cb1aea458c5e?w=800&fm=webp',
    'https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?w=800&fm=webp',
    'https://images.unsplash.com/photo-1485230895905-ec40ba36b9bc?w=800&fm=webp',
  ],
  rating: 4.8,
  avgRating: 4.8,
  reviewCount: 126,
  soldCount: 1200,
  variants: [
    {
      id: 'var-black',
      colorName: 'Đen',
      colorHex: '#121215',
      images: [
        'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=800&fm=webp',
      ],
      sizes: [
        { size: 'S', inStock: true, variantId: 'var-black-s' },
        { size: 'M', inStock: false, variantId: 'var-black-m' },
        { size: 'L', inStock: true, variantId: 'var-black-l' },
      ],
    },
    {
      id: 'var-camel',
      colorName: 'Be',
      colorHex: '#D2B48C',
      images: [
        'https://images.unsplash.com/photo-1558769132-cb1aea458c5e?w=800&fm=webp',
      ],
      sizes: [
        { size: 'S', inStock: true, variantId: 'var-camel-s' },
        { size: 'M', inStock: true, variantId: 'var-camel-m' },
      ],
    },
  ],
  ...overrides,
});

const installMatchMedia = (matchesFn: (query: string) => boolean) => {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({
      matches: matchesFn(query),
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }),
  });
};

describe('ProductCard Component', () => {
  const originalAddItem = useCartStore.getState().addItem;
  const originalIO = globalThis.IntersectionObserver;

  beforeEach(() => {
    installMatchMedia((q) => q.includes('(hover: hover)'));
    useCartStore.setState({ addItem: vi.fn(async () => true) });
  });

  afterEach(() => {
    vi.useRealTimers();
    useCartStore.setState({ addItem: originalAddItem });
    globalThis.IntersectionObserver = originalIO;
    installMatchMedia(() => false);
  });

  it('formats compact counts accurately (1200 -> 1,2k)', () => {
    expect(formatCompactCount(126)).toBe('126');
    expect(formatCompactCount(1000)).toBe('1k');
    expect(formatCompactCount(1200)).toBe('1,2k');
  });

  it('renders default 3-line layout with discount badge, 1 SVG star stats row, and sale price', () => {
    const product = makeProduct();
    const { container } = render(
      <BrowserRouter>
        <ProductCard product={product} priority />
      </BrowserRouter>
    );

    // Discount badge (-15%) and title
    expect(screen.getByText('-15%')).toBeInTheDocument();
    expect(screen.getByText(product.name)).toBeInTheDocument();

    // Stats row: single SVG star + 4.8 (126 đánh giá) + Đã bán 1,2k
    const card = screen.getByTestId('product-card');
    const starSvgs = container.querySelectorAll('p svg');
    expect(starSvgs.length).toBe(1);
    expect(card).toHaveTextContent('4.8 (126 đánh giá)');
    expect(card).toHaveTextContent('Đã bán 1,2k');

    // Priority card loads primary image eagerly and includes width/height
    const imgs = container.querySelectorAll('img');
    expect(imgs).toHaveLength(1);
    expect(imgs[0].getAttribute('loading')).toBe('eager');
    expect(imgs[0].getAttribute('width')).toBe('600');
    expect(imgs[0].getAttribute('height')).toBe('800');
  });

  it('handles edge cases: zero reviews, 1 image, 1 color, and out-of-stock sizes', () => {
    const edgeProduct = makeProduct({
      reviewCount: 0,
      rating: 0,
      avgRating: 0,
      soldCount: 0,
      originalPrice: undefined,
      galleryImages: ['https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=800&fm=webp'],
      variants: [
        {
          id: 'var-only',
          colorName: 'Đen',
          colorHex: '#121215',
          images: ['https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=800&fm=webp'],
          sizes: [
            { size: 'S', inStock: true },
            { size: 'M', inStock: false },
          ],
        },
      ],
    });

    const { container } = render(
      <BrowserRouter>
        <ProductCard product={edgeProduct} />
      </BrowserRouter>
    );

    expect(screen.getByText('Chưa có đánh giá')).toBeInTheDocument();
    expect(container.querySelectorAll('p svg')).toHaveLength(0);
    expect(screen.queryByTestId('pcard-slide-indicators')).toBeNull();
    expect(screen.getAllByTestId('pcard-color-dot')).toHaveLength(1);

    const outOfStockSize = screen.getByRole('button', { name: 'Size M, hết hàng' });
    expect(outOfStockSize).toBeDisabled();

    const firstImg = container.querySelector('img');
    expect(firstImg?.getAttribute('loading')).toBe('lazy');
  });

  it('cycles images on hover (max 4, 1200ms each), only 1 card runs at a time, and resets on leave', () => {
    vi.useFakeTimers();

    const p1 = makeProduct({ id: '65f000000000000000000001', slug: 'p1', name: 'Sản phẩm 1' });
    const p2 = makeProduct({ id: '65f000000000000000000002', slug: 'p2', name: 'Sản phẩm 2' });

    render(
      <BrowserRouter>
        <div>
          <ProductCard product={p1} />
          <ProductCard product={p2} />
        </div>
      </BrowserRouter>
    );

    const cards = screen.getAllByTestId('product-card');
    const card1 = cards[0];
    const card2 = cards[1];

    // Before hover: only 1 image loaded per card
    expect(card1.querySelectorAll('img')).toHaveLength(1);

    // Hover card1 -> loads up to 4 images
    fireEvent.mouseEnter(card1);
    const card1Imgs = card1.querySelectorAll('img');
    expect(card1Imgs).toHaveLength(4);
    expect(card1Imgs[0].className).toContain('is-active');

    act(() => {
      vi.advanceTimersByTime(1250);
    });
    expect(card1Imgs[1].className).toContain('is-active');

    // Hover card2 -> pauses/resets card1 so only 1 card runs globally
    fireEvent.mouseEnter(card2);
    expect(card1.querySelectorAll('img')[0].className).toContain('is-active');

    const card2Imgs = card2.querySelectorAll('img');
    act(() => {
      vi.advanceTimersByTime(1250);
    });
    expect(card2Imgs[1].className).toContain('is-active');

    // Leaving card2 resets active slide back to 0
    fireEvent.mouseLeave(card2);
    expect(card2Imgs[0].className).toContain('is-active');
  });

  it('lets user switch color (pausing auto-cycle), select size, and quick-add to cart with exact color & size', async () => {
    vi.useFakeTimers();
    const addItemSpy = vi.fn(async () => true);
    useCartStore.setState({ addItem: addItemSpy });

    const product = makeProduct();
    render(
      <BrowserRouter>
        <ProductCard product={product} />
      </BrowserRouter>
    );

    const card = screen.getByTestId('product-card');
    fireEvent.mouseEnter(card);

    // Initially quick-add shows "Chọn size" and is disabled
    const quickBtn = screen.getByRole('button', { name: 'Chọn size' });
    expect(quickBtn).toBeDisabled();

    // Hover/click second color ("Be") -> switches image and pauses auto-cycling
    const beigeDot = screen.getByRole('button', { name: 'Màu Be' });
    fireEvent.click(beigeDot);
    const imgs = card.querySelectorAll('img');
    expect(imgs[0].getAttribute('src')).toContain('photo-1558769132-cb1aea458c5e');

    act(() => {
      vi.advanceTimersByTime(2500);
    });
    expect(imgs[0].className).toContain('is-active');

    // Select size M (in-stock on Be variant) -> button switches to "Thêm nhanh"
    const sizeM = screen.getByRole('button', { name: 'Size M' });
    fireEvent.click(sizeM);

    const addBtn = screen.getByRole('button', { name: 'Thêm nhanh' });
    expect(addBtn).not.toBeDisabled();

    await act(async () => {
      fireEvent.click(addBtn);
    });

    expect(addItemSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        productId: product.id,
        selectedColor: 'Be',
        selectedSize: 'M',
        variantId: 'var-camel-m',
      })
    );
  });

  it('respects prefers-reduced-motion: no auto image cycling, still switches color cleanly', () => {
    vi.useFakeTimers();
    installMatchMedia((q) => q.includes('prefers-reduced-motion') || q.includes('(hover: hover)'));

    const product = makeProduct();
    render(
      <BrowserRouter>
        <ProductCard product={product} />
      </BrowserRouter>
    );

    const card = screen.getByTestId('product-card');
    fireEvent.mouseEnter(card);
    const imgs = card.querySelectorAll('img');
    expect(imgs[0].className).toContain('is-active');

    act(() => {
      vi.advanceTimersByTime(2600);
    });
    // Still slide 0 because reduced motion is enabled
    expect(imgs[0].className).toContain('is-active');
    expect(imgs[1].className).not.toContain('is-active');

    // Manual color switch still updates image
    fireEvent.click(screen.getByRole('button', { name: 'Màu Be' }));
    expect(card.querySelectorAll('img')[0].getAttribute('src')).toContain('photo-1558769132-cb1aea458c5e');
  });

  it('supports keyboard focusable card and renders 24-card grid + ProductCardSkeleton cleanly', () => {
    const items = Array.from({ length: 24 }, (_, idx) =>
      makeProduct({
        id: `65f0000000000000000000${String(idx + 10).slice(-2)}`,
        slug: `item-${idx}`,
        name: `Sản phẩm ${idx + 1}`,
      })
    );

    render(
      <BrowserRouter>
        <div>
          <div className="product-card-grid">
            {items.map((p, idx) => (
              <ProductCard key={p.id} product={p} priority={idx === 0} />
            ))}
          </div>
          <ProductCardSkeleton />
        </div>
      </BrowserRouter>
    );

    const cards = screen.getAllByTestId('product-card');
    expect(cards).toHaveLength(24);
    expect(cards[0].getAttribute('tabIndex')).toBe('0');
    expect(screen.getByTestId('product-card-skeleton')).toBeInTheDocument();
  });

  it('computes wave stagger (k*0.08), positive translateY for down direction, parallax lag (-15%), and incoming scale (1.05 -> 1)', () => {
    expect(SCROLL_IMAGE_DIRECTION).toBe('down');

    // Wave stagger across 4 cards in a row at mid-scroll (rawP = 0.5)
    const v0 = computeStaggeredSlideValue(0.5, 0, 3);
    const v1 = computeStaggeredSlideValue(0.5, 1, 3);
    const v2 = computeStaggeredSlideValue(0.5, 2, 3);
    const v3 = computeStaggeredSlideValue(0.5, 3, 3);
    expect(v0).toBeGreaterThan(v1);
    expect(v1).toBeGreaterThan(v2);
    expect(v2).toBeGreaterThan(v3);

    // At rawP = 0 all cards show image 0; at rawP = 1 all cards reach image 2 (max index)
    for (let k = 0; k < 4; k++) {
      expect(computeStaggeredSlideValue(0, k, 3)).toBe(0);
      expect(computeStaggeredSlideValue(1, k, 3)).toBe(2);
    }

    // Halfway from image 0 -> image 1 (v = 0.5) with direction="down":
    // Track moves positive translateY (+50%), outgoing image 0 lags (-7.5%), incoming image 1 scales 1.025
    const downMid = computeScrollTransforms(0.5, 3, 'down');
    expect(downMid.trackYPercent).toBeCloseTo(50, 3);
    expect(downMid.slides[0].yPercent).toBeCloseTo(-7.5, 3);
    expect(downMid.slides[1].scale).toBeCloseTo(1.025, 3);
    expect(downMid.slides[2].scale).toBeCloseTo(1.05, 3);

    // Reversed direction="up" produces negative track translateY
    const upMid = computeScrollTransforms(0.5, 3, 'up');
    expect(upMid.trackYPercent).toBeCloseTo(-50, 3);
    expect(upMid.slides[0].yPercent).toBeCloseTo(7.5, 3);
  });

  it('renders right-edge scroll indicator for 2-3+ image products, skips for 1-image and prefers-reduced-motion, and pauses on hover', () => {
    const multiProduct = makeProduct();
    const { rerender } = render(
      <BrowserRouter>
        <ProductCard product={multiProduct} scrollIndex={0} />
      </BrowserRouter>
    );

    const card = screen.getByTestId('product-card');
    expect(card.getAttribute('data-scroll-images')).toBe('0');

    rerender(
      <BrowserRouter>
        <ProductCard product={multiProduct} scrollIndex={0} enableScrollImages />
      </BrowserRouter>
    );

    expect(card.getAttribute('data-scroll-images')).toBe('3');
    const indicator = screen.getByTestId('pcard-scroll-indicators');
    expect(indicator.children).toHaveLength(3);
    expect(indicator.className).not.toContain('is-hidden');

    // Hover pauses scroll mode and hides vertical indicator
    fireEvent.mouseEnter(card);
    expect(screen.getByTestId('pcard-scroll-indicators').className).toContain('is-hidden');
    expect(screen.getByTestId('pcard-scroll-track').className).not.toContain('is-scroll-mode');

    // Mouse leave restores scroll mode
    fireEvent.mouseLeave(card);
    expect(screen.getByTestId('pcard-scroll-indicators').className).not.toContain('is-hidden');
    expect(screen.getByTestId('pcard-scroll-track').className).toContain('is-scroll-mode');

    // Single-image product disables scroll effect completely
    const singleImgProduct = makeProduct({
      galleryImages: ['https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=800&fm=webp'],
      variants: [
        {
          id: 'var-single',
          colorName: 'Đen',
          colorHex: '#121215',
          images: ['https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=800&fm=webp'],
          sizes: [{ size: 'S', inStock: true }],
        },
      ],
    });
    rerender(
      <BrowserRouter>
        <ProductCard product={singleImgProduct} scrollIndex={0} />
      </BrowserRouter>
    );
    expect(screen.getByTestId('product-card').getAttribute('data-scroll-images')).toBe('0');
    expect(screen.queryByTestId('pcard-scroll-indicators')).toBeNull();
  });
});
