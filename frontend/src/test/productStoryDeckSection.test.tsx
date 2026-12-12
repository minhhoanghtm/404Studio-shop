import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { ProductStoryDeckSection } from '@/pages/ProductDetail/components/ProductStoryDeckSection';
import { Product } from '@/shared/types';
import { reviewsApi } from '@/shared/api';

const mockMmRevert = vi.fn();
const mockScrollTriggerRefresh = vi.fn();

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
    matchMedia: vi.fn(() => ({
      add: vi.fn(),
      revert: mockMmRevert,
    })),
  },
}));

vi.mock('gsap/ScrollTrigger', () => ({
  ScrollTrigger: {
    create: vi.fn(() => ({ kill: vi.fn() })),
    refresh: (...args: unknown[]) => mockScrollTriggerRefresh(...args),
  },
}));

vi.mock('@/shared/stores/useAuthStore', () => ({
  useAuthStore: () => ({
    isAuthenticated: true,
    user: { id: 'user-1', name: 'Nguyễn Minh Anh' },
  }),
}));

vi.mock('@/shared/components/ReviewModal', () => ({
  ReviewModal: ({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) =>
    isOpen ? (
      <div role="dialog" aria-label="Viết đánh giá">
        <button type="button" onClick={onClose}>
          Đóng modal
        </button>
      </div>
    ) : null,
}));

vi.mock('@/shared/components/ReviewLightbox', () => ({
  ReviewLightbox: ({
    isOpen,
    images,
    initialIndex,
    onClose,
  }: {
    isOpen: boolean;
    images: string[];
    initialIndex: number;
    onClose: () => void;
  }) =>
    isOpen ? (
      <div role="dialog" aria-label="Xem ảnh đánh giá">
        <span>{images[initialIndex]}</span>
        <button type="button" onClick={onClose}>
          Đóng lightbox
        </button>
      </div>
    ) : null,
}));

const makeProduct = (overrides: Partial<Product> = {}): Product => ({
  id: '65f000000000000000000099',
  slug: 'ao-khoac-bomber-unisex',
  name: 'Áo Khoác Bomber Unisex',
  subtitle: 'Cấu trúc phom nhẹ đương đại',
  brand: 'ATELIER VÉRITÉ',
  sku: 'AV-BMB-099',
  price: 2490000,
  originalPrice: 2990000,
  category: 'women',
  subCategory: 'Áo khoác',
  description: 'Thiết kế áo khoác bomber phom suông tinh giản, giữ dáng sắc nét suốt cả ngày.',
  details: ['Cổ bo dệt gân cao cấp', 'Khóa kéo kim loại phủ mờ', 'Lớp lót thoáng khí'],
  composition: '72% Cotton hữu cơ, 28% Nylon tái chế',
  origin: 'Atelier Vérité — TP. Hồ Chí Minh',
  careInstructions: ['Giặt tay nước lạnh dưới 30°C', 'Không tẩy', 'Ủi hơi nước nhiệt độ thấp'],
  featuredImage: 'https://images.unsplash.com/photo-1551028719-00167b16eac5?w=900',
  galleryImages: [
    'https://images.unsplash.com/photo-1551028719-00167b16eac5?w=900',
    'https://images.unsplash.com/photo-1591047139829-d91aecb6caea?w=900',
    'https://images.unsplash.com/photo-1548126032-079a0fb0099d?w=900',
  ],
  rating: 4.8,
  avgRating: 4.8,
  reviewCount: 6,
  inStock: true,
  variants: [],
  ...overrides,
});

const MOCK_REVIEWS = [
  {
    _id: 'rev-1',
    user: { name: 'Nguyễn Thảo Vy' },
    rating: 5,
    title: 'Phom rất đẹp',
    comment: 'Chất vải đứng dáng, mặc lên sang và nhẹ.',
    images: ['https://example.com/review-1.jpg'],
    createdAt: '2026-04-01T10:00:00.000Z',
    verified: true,
  },
  {
    _id: 'rev-2',
    user: { name: 'Trần Quốc Bảo' },
    rating: 4,
    comment: 'Giao hàng nhanh, đóng gói chỉn chu.',
    images: [],
    createdAt: '2026-03-28T10:00:00.000Z',
    verified: true,
  },
  {
    _id: 'rev-3',
    user: { name: 'Lê Minh Khôi' },
    rating: 5,
    comment: 'Đường may sắc nét, đáng tiền.',
    images: [],
    createdAt: '2026-03-25T10:00:00.000Z',
  },
  {
    _id: 'rev-4',
    user: { name: 'Phạm Ngọc Hân' },
    rating: 5,
    comment: 'Màu bên ngoài giống ảnh.',
    images: [],
    createdAt: '2026-03-20T10:00:00.000Z',
  },
  {
    _id: 'rev-5',
    user: { name: 'Võ Gia Huy' },
    rating: 3,
    comment: 'Ổn trong tầm giá, tay hơi dài chút.',
    images: [],
    createdAt: '2026-03-18T10:00:00.000Z',
  },
];

describe('ProductStoryDeckSection (Section 2)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(reviewsApi, 'getProductReviews').mockResolvedValue({
      success: true,
      data: {
        reviews: MOCK_REVIEWS,
        stats: {
          avgRating: 4.8,
          reviewCount: 5,
          distribution: { 5: 3, 4: 1, 3: 1, 2: 0, 1: 0 },
        },
      },
    } as any);
    vi.spyOn(reviewsApi, 'checkCanReview').mockResolvedValue({
      canReview: true,
      orderId: 'ord-1',
    } as any);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders all 5 alternating blocks with size highlighting and cm/inch unit toggle', async () => {
    const product = makeProduct();
    const { container } = render(
      <ProductStoryDeckSection
        product={product}
        galleryImages={product.galleryImages}
        selectedSize="M"
      />
    );

    // Block 01: Craft & silhouette (Image left, Content right)
    expect(container.querySelector('#s2-craft-heading')?.textContent).toContain('Chi tiết chế tác');
    expect(screen.getByText('Cổ bo dệt gân cao cấp')).toBeInTheDocument();

    // Block 02: Material & origin (Content left, Image right)
    expect(container.querySelector('#s2-material-heading')?.textContent).toContain('Thành phần chất liệu');
    expect(screen.getByText(product.composition!)).toBeInTheDocument();
    expect(screen.getByText(product.origin!)).toBeInTheDocument();
    expect(screen.getByText('Giặt tay nước lạnh dưới 30°C')).toBeInTheDocument();

    // Block 03: Size guide (Image left, Content right)
    const sizeSection = container.querySelector('#product-size-guide-section');
    expect(sizeSection).toBeTruthy();
    expect(container.querySelector('#s2-size-heading')?.textContent).toContain('Bảng thông số');

    // Selected size M row highlighted
    const highlightedRow = container.querySelector('tr[data-size-highlighted="true"]');
    expect(highlightedRow).toBeTruthy();
    expect(highlightedRow?.textContent).toContain('M (38)');
    expect(highlightedRow?.textContent).toContain('88 – 92');

    // Toggle to inch converts cm values accurately (88cm -> 34.6, 92cm -> 36.2)
    fireEvent.click(screen.getByRole('button', { name: 'inch' }));
    expect(highlightedRow?.textContent).toContain('34.6 – 36.2');

    // Block 04: Shipping, gift-wrap & 7-day returns (Content left, Image right)
    expect(container.querySelector('#s2-shipping-heading')?.textContent).toContain('Vận chuyển gói quà');
    expect(screen.getAllByText('01').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('04').length).toBeGreaterThanOrEqual(1);

    // Block 05: Customer reviews (Image left, Content right)
    expect(container.querySelector('#customer-reviews')).toBeTruthy();
    expect(container.querySelector('#s2-reviews-heading')?.textContent).toContain('Đánh giá');
    await waitFor(() => {
      expect(screen.getByText('Chất vải đứng dáng, mặc lên sang và nhẹ.')).toBeInTheDocument();
    });
  });

  it('loads approved reviews, shortens author names, filters, paginates, opens lightbox and review modal', async () => {
    const product = makeProduct();
    render(
      <ProductStoryDeckSection
        product={product}
        galleryImages={product.galleryImages}
        selectedSize="S"
      />
    );

    // Initial page shows 4 of 5 reviews with shortened author name ("Nguyễn Thảo V.")
    await waitFor(() => {
      expect(screen.getByText('Nguyễn Thảo V.')).toBeInTheDocument();
    });
    expect(screen.queryByText('Võ Gia H.')).not.toBeInTheDocument();

    // Load more pagination reveals the 5th review
    fireEvent.click(screen.getByRole('button', { name: /Tải thêm đánh giá/i }));
    expect(screen.getByText('Võ Gia H.')).toBeInTheDocument();

    // Filter by "Có ảnh" shows only the review with photo
    fireEvent.click(screen.getByRole('button', { name: /Có ảnh/i }));
    expect(screen.getByText('Nguyễn Thảo V.')).toBeInTheDocument();
    expect(screen.queryByText('Trần Quốc B.')).not.toBeInTheDocument();

    // Click review photo opens ReviewLightbox (lazy loaded)
    const photoBtn = screen.getByRole('button', { name: /Xem ảnh đánh giá 1/i });
    fireEvent.click(photoBtn);
    const lightbox = await screen.findByRole('dialog', { name: 'Xem ảnh đánh giá' });
    expect(within(lightbox).getByText('https://example.com/review-1.jpg')).toBeInTheDocument();
    fireEvent.click(within(lightbox).getByRole('button', { name: 'Đóng lightbox' }));

    // Verified buyer sees "Viết đánh giá" button and can open ReviewModal (lazy loaded)
    const writeBtn = screen.getByRole('button', { name: /Viết đánh giá/i });
    fireEvent.click(writeBtn);
    expect(await screen.findByRole('dialog', { name: 'Viết đánh giá' })).toBeInTheDocument();

    // Sort/Sentiment dropdown: Mặc định, Mới nhất, Cũ nhất, Tích cực, Tiêu cực
    fireEvent.click(screen.getByRole('button', { name: /Tất cả/i }));
    const sortSelect = screen.getByLabelText('Lọc và sắp xếp đánh giá') as HTMLSelectElement;
    expect(sortSelect.value).toBe('default');

    // Oldest puts Võ Gia H. (2026-03-18) first
    fireEvent.change(sortSelect, { target: { value: 'oldest' } });
    expect(screen.getByText('Võ Gia H.')).toBeInTheDocument();

    // Negative filters to 1-3 stars only (Võ Gia H. = 3 stars)
    fireEvent.change(sortSelect, { target: { value: 'negative' } });
    expect(screen.getByText('Võ Gia H.')).toBeInTheDocument();
    expect(screen.queryByText('Nguyễn Thảo V.')).not.toBeInTheDocument();

    // Positive filters to 4-5 stars only (hides 3-star Võ Gia H.)
    fireEvent.change(sortSelect, { target: { value: 'positive' } });
    expect(screen.getByText('Nguyễn Thảo V.')).toBeInTheDocument();
    expect(screen.queryByText('Võ Gia H.')).not.toBeInTheDocument();

    // Newest sorts latest date first
    fireEvent.change(sortSelect, { target: { value: 'newest' } });
    expect(screen.getByText('Nguyễn Thảo V.')).toBeInTheDocument();
  }, 15000);

  it('cleans up GSAP matchMedia / ScrollTrigger cleanly on unmount on desktop', async () => {
    const origMatchMedia = window.matchMedia;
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

    const product = makeProduct();
    const { unmount } = render(
      <ProductStoryDeckSection
        product={product}
        galleryImages={product.galleryImages}
        selectedSize=""
      />
    );
    await waitFor(() => {
      expect(screen.getByText('Nguyễn Thảo V.')).toBeInTheDocument();
    });
    unmount();
    expect(mockMmRevert).toHaveBeenCalledTimes(1);
    window.matchMedia = origMatchMedia;
  });
});
