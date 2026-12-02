import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom';
import { ProductDetailPage } from '@/pages/ProductDetail/ProductDetailPage';
import { productsApi, reviewsApi } from '@/shared/api';

const mockMmRevert = vi.fn();

vi.mock('gsap', () => ({
  default: {
    registerPlugin: vi.fn(),
    set: vi.fn(),
    to: vi.fn(() => ({ kill: vi.fn() })),
    fromTo: vi.fn(() => ({ kill: vi.fn() })),
    timeline: vi.fn(() => ({
      to: vi.fn().mockReturnThis(),
      fromTo: vi.fn().mockReturnThis(),
      kill: vi.fn(),
    })),
    utils: {
      toArray: () => [],
    },
    matchMedia: vi.fn(() => ({
      add: vi.fn(),
      revert: mockMmRevert,
    })),
  },
}));

vi.mock('gsap/ScrollTrigger', () => ({
  ScrollTrigger: {
    create: vi.fn(() => ({ kill: vi.fn() })),
    refresh: vi.fn(),
  },
}));

const makeBackendProduct = (overrides: Record<string, any> = {}) => ({
  _id: '65f000000000000000000101',
  slug: 'san-pham-don-sac',
  name: 'Áo Sơ Mi Lụa Đơn Sắc',
  brand: 'ATELIER VÉRITÉ',
  sku: 'AV-SILK-101',
  price: 1890000,
  category: 'women',
  description: 'Thiết kế lụa tự nhiên thoáng nhẹ.',
  featuredImage: 'https://example.com/single-hero.jpg',
  galleryImages: ['https://example.com/single-hero.jpg'],
  rating: 0,
  avgRating: 0,
  reviewCount: 0,
  soldCount: 0,
  inStock: true,
  stockCount: 5,
  variants: [
    {
      _id: 'v-only',
      colorName: 'Trắng Ngà',
      colorHex: '#FAF8F3',
      images: ['https://example.com/single-hero.jpg'],
      sizes: [{ size: 'M', inStock: true, stockCount: 5, variantId: 'v-only-m' }],
    },
  ],
  ...overrides,
});

function SwitchHelper({ targetSlug }: { targetSlug: string }) {
  const navigate = useNavigate();
  return (
    <button type="button" onClick={() => navigate(`/products/${targetSlug}`)}>
      Chuyển sản phẩm
    </button>
  );
}

describe('ProductDetailPage edge cases, LCP preload, and leak-free route switching', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.scrollTo = vi.fn() as any;
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: true,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })) as any;
    vi.spyOn(reviewsApi, 'getProductReviews').mockResolvedValue({
      success: true,
      data: { reviews: [], stats: { avgRating: 0, reviewCount: 0, distribution: {} } },
    } as any);
    vi.spyOn(reviewsApi, 'checkCanReview').mockResolvedValue({
      canReview: false,
      orderId: '',
    } as any);
    vi.spyOn(productsApi, 'getSimilarProducts').mockResolvedValue({
      success: true,
      data: { products: [] },
    } as any);
    vi.spyOn(productsApi, 'getProductOutfit').mockResolvedValue({
      success: true,
      data: { items: [], stylistNote: '' },
    } as any);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    document.head.querySelectorAll('link[data-pd-hero-preload="true"]').forEach((el) => el.remove());
  });

  it('handles 1 color, 1 image, 0 reviews and injects + cleans up LCP preload link', async () => {
    vi.spyOn(productsApi, 'getProductBySlug').mockResolvedValue({
      success: true,
      data: makeBackendProduct(),
    } as any);

    const { container, unmount } = render(
      <MemoryRouter initialEntries={['/products/san-pham-don-sac']}>
        <Routes>
          <Route path="/products/:slug" element={<ProductDetailPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Trắng Ngà')).toBeInTheDocument();
    });

    // Single image class & high fetchPriority on first image
    expect(container.querySelector('.av-pd-slide--single')).toBeTruthy();
    const firstImg = container.querySelector('.av-pd-slide-img') as HTMLImageElement;
    expect(firstImg.getAttribute('loading')).toBe('eager');
    expect(firstImg.getAttribute('fetchpriority')).toBe('high');

    // Zero reviews state
    expect(screen.getAllByText('Chưa có đánh giá').length).toBeGreaterThanOrEqual(1);

    // Preload link injected in <head>
    await waitFor(() => {
      const preload = document.head.querySelector('link[data-pd-hero-preload="true"]') as HTMLLinkElement;
      expect(preload).toBeTruthy();
      expect(preload.href).toContain('single-hero.jpg');
      expect(preload.getAttribute('fetchpriority')).toBe('high');
    });

    // Unmount removes preload link and reverts GSAP matchMedia cleanly
    unmount();
    expect(document.head.querySelector('link[data-pd-hero-preload="true"]')).toBeNull();
    expect(mockMmRevert).toHaveBeenCalled();
  });

  it('disables purchase buttons when product is out of stock', async () => {
    vi.spyOn(productsApi, 'getProductBySlug').mockResolvedValue({
      success: true,
      data: makeBackendProduct({
        inStock: false,
        stockCount: 0,
        variants: [
          {
            _id: 'v-oos',
            colorName: 'Đen',
            colorHex: '#111111',
            images: ['https://example.com/oos.jpg'],
            sizes: [{ size: 'S', inStock: false, stockCount: 0 }],
          },
        ],
      }),
    } as any);

    render(
      <MemoryRouter initialEntries={['/products/san-pham-het-hang']}>
        <Routes>
          <Route path="/products/:slug" element={<ProductDetailPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getAllByRole('button', { name: /Hết hàng/i }).length).toBeGreaterThanOrEqual(1);
    });

    screen.getAllByRole('button', { name: /Hết hàng/i }).forEach((btn) => {
      expect(btn).toBeDisabled();
    });
  });

  it('resets scroll, replaces preload link, and cleans up GSAP matchMedia when switching products', async () => {
    const productA = makeBackendProduct({
      _id: '65f000000000000000000201',
      slug: 'prod-a',
      name: 'Sản Phẩm A',
      featuredImage: 'https://example.com/hero-a.jpg',
      variants: [
        {
          _id: 'va',
          colorName: 'Đen',
          colorHex: '#111111',
          images: ['https://example.com/hero-a.jpg'],
          sizes: [{ size: 'M', inStock: true, stockCount: 4 }],
        },
      ],
    });
    const productB = makeBackendProduct({
      _id: '65f000000000000000000202',
      slug: 'prod-b',
      name: 'Sản Phẩm B',
      featuredImage: 'https://example.com/hero-b.jpg',
      variants: [
        {
          _id: 'vb',
          colorName: 'Kem',
          colorHex: '#EAE4D8',
          images: ['https://example.com/hero-b.jpg'],
          sizes: [{ size: 'L', inStock: true, stockCount: 6 }],
        },
      ],
    });

    vi.spyOn(productsApi, 'getProductBySlug').mockImplementation(async (slug: string) => ({
      success: true,
      data: slug === 'prod-b' ? productB : productA,
    }) as any);

    render(
      <MemoryRouter initialEntries={['/products/prod-a']}>
        <Routes>
          <Route
            path="/products/:slug"
            element={
              <>
                <SwitchHelper targetSlug="prod-b" />
                <ProductDetailPage />
              </>
            }
          />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Sản Phẩm A')).toBeInTheDocument();
    });
    expect(document.head.querySelectorAll('link[data-pd-hero-preload="true"]').length).toBe(1);

    // Switch to Product B
    fireEvent.click(screen.getByRole('button', { name: 'Chuyển sản phẩm' }));

    await waitFor(() => {
      expect(screen.getByText('Sản Phẩm B')).toBeInTheDocument();
    });

    // Only 1 preload link exists (Product B's, Product A's removed), scrollTo(0) called, and matchMedia reverted
    const preloads = document.head.querySelectorAll('link[data-pd-hero-preload="true"]');
    expect(preloads.length).toBe(1);
    expect((preloads[0] as HTMLLinkElement).href).toContain('hero-b.jpg');
    expect(window.scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'auto' });
    expect(mockMmRevert).toHaveBeenCalled();
  });
});
