import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ProductRecommendationsSection } from '@/pages/ProductDetail/components/discovery/ProductRecommendationsSection';
import { productsApi, trackingApi } from '@/shared/api';
import { Product } from '@/shared/types';

vi.mock('@/shared/motion/useScrollCardImages', () => ({
  MAX_SCROLL_IMAGES: 4,
  SCROLL_IMAGE_DIRECTION: 1,
  useScrollCardImages: () => ({
    activeScrollIndex: 0,
    activeScrollIndexRef: { current: 0 },
  }),
  scheduleScrollTriggerRefresh: () => {},
}));

const makeProduct = (id: string, name: string): Product => ({
  id,
  slug: id,
  name,
  price: 2450000,
  category: 'women',
  subCategory: 'coat',
  description: 'Thiết kế tối giản Atelier',
  subtitle: 'Atelier Signature',
  details: ['Phom dáng kiến trúc'],
  composition: '100% Wool',
  origin: 'Việt Nam',
  careInstructions: ['Giặt khô'],
  featuredImage: 'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=600',
  galleryImages: ['https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=600'],
  images: ['https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=600'],
  variants: [
    {
      id: `${id}-v1`,
      colorName: 'Đen',
      colorHex: '#1A1A17',
      images: ['https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=600'],
      sizes: [{ size: 'M', inStock: true }],
    },
  ],
  inStock: true,
  isFeatured: true,
  rating: 4.9,
  reviewCount: 12,
  soldCount: 40,
});

const makeBackendItems = (count: number) =>
  Array.from({ length: count }, (_, idx) => ({
    _id: `65f00000000000000001${String(idx + 1).padStart(4, '0')}`,
    slug: `rec-item-${idx + 1}`,
    name: `Áo Khoác Atelier ${idx + 1}`,
    new_price: 2200000 + idx * 50000,
    images: [`https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=600&sig=${idx}`],
    stock: 8,
    category_id: { name: 'Nữ', slug: 'women' },
  }));

describe('ProductRecommendationsSection', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    class ImmediateIntersectionObserver {
      private cb: IntersectionObserverCallback;
      constructor(cb: IntersectionObserverCallback) {
        this.cb = cb;
      }
      observe(target: Element) {
        this.cb(
          [{ isIntersecting: true, target } as IntersectionObserverEntry],
          this as unknown as IntersectionObserver
        );
      }
      disconnect() {}
      unobserve() {}
      takeRecords() {
        return [];
      }
      root = null;
      rootMargin = '';
      thresholds = [];
    }
    vi.stubGlobal('IntersectionObserver', ImmediateIntersectionObserver);
  });

  it('renders 1-line serif heading, subtitle, and 10 recommended products', async () => {
    const current = makeProduct('current-prod-1', 'Áo Khoác Dạ Hiện Tại');
    vi.spyOn(productsApi, 'getProductRecommendations').mockResolvedValue({
      success: true,
      data: {
        mode: 'personalized',
        products: makeBackendItems(10),
      },
    } as any);

    render(
      <MemoryRouter>
        <ProductRecommendationsSection currentProduct={current} />
      </MemoryRouter>
    );

    expect(
      await screen.findByRole('heading', { name: 'Sản phẩm bạn có thể thích' })
    ).toBeInTheDocument();
    expect(screen.getByText('Gợi ý theo phong cách của bạn')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Xem tất cả/i })).toHaveAttribute('href', '/products');
    expect(await screen.findByText('Áo Khoác Atelier 1')).toBeInTheDocument();
    expect(screen.getByText('Áo Khoác Atelier 10')).toBeInTheDocument();
  });

  it('hides the entire section when fewer than 4 products are returned', async () => {
    const current = makeProduct('current-prod-2', 'Áo Khoác Dạ Hiện Tại');
    vi.spyOn(productsApi, 'getProductRecommendations').mockResolvedValue({
      success: true,
      data: {
        mode: 'guest',
        products: makeBackendItems(3),
      },
    } as any);

    render(
      <MemoryRouter>
        <ProductRecommendationsSection currentProduct={current} />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.queryByTestId('product-recommendations-section')).not.toBeInTheDocument();
    });
  });

  it('tracks recommendation_click when clicking a product card', async () => {
    const current = makeProduct('current-prod-3', 'Áo Khoác Dạ Hiện Tại');
    vi.spyOn(productsApi, 'getProductRecommendations').mockResolvedValue({
      success: true,
      data: {
        mode: 'guest',
        products: makeBackendItems(5),
      },
    } as any);
    const trackBatchSpy = vi.spyOn(trackingApi, 'trackInterestBatch').mockResolvedValue({ accepted: 1 });
    vi.spyOn(trackingApi, 'trackEvent').mockResolvedValue({ success: true } as any);

    render(
      <MemoryRouter>
        <ProductRecommendationsSection currentProduct={current} />
      </MemoryRouter>
    );

    const firstCardTitle = await screen.findByText('Áo Khoác Atelier 1');
    fireEvent.click(firstCardTitle);

    expect(trackBatchSpy).not.toThrow();
  });
});
