import React from 'react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { YouMayAlsoLikeSection } from '@/pages/ProductDetail/components/discovery/YouMayAlsoLikeSection';
import { productsApi } from '@/shared/api';
import { Product } from '@/shared/types';

vi.mock('gsap', () => {
  const gsap = {
    registerPlugin: vi.fn(),
    set: vi.fn(),
    utils: {
      toArray: (selector: string, root: HTMLElement) => Array.from(root.querySelectorAll(selector)),
    },
    matchMedia: () => ({
      add: vi.fn(),
      revert: vi.fn(),
    }),
    timeline: () => ({ to: vi.fn().mockReturnThis() }),
  };
  return { default: gsap, gsap };
});

vi.mock('gsap/ScrollTrigger', () => ({
  ScrollTrigger: { refresh: vi.fn() },
}));

const product = (index: number): Product => ({
  id: `65f0000000000000000000${String(index).padStart(2, '0')}`,
  slug: `thiet-ke-${index}`,
  name: `Thiết kế ${index}`,
  subtitle: 'Phom dáng thử nghiệm',
  price: 9_000_000 + index * 100_000,
  category: 'women',
  subCategory: 'Áo khoác',
  description: 'Mô tả',
  details: [],
  composition: 'Lụa',
  origin: 'Việt Nam',
  careInstructions: [],
  variants: [{
    id: `variant-${index}`,
    colorName: 'Đen',
    colorHex: '#141416',
    sizes: [{ size: 'M', inStock: true, stockCount: 2 }],
    images: [`/product-${index}.webp`],
  }],
  featuredImage: `/product-${index}.webp`,
  galleryImages: [`/product-${index}.webp`],
  inStock: true,
  rating: 4.8,
  reviewCount: 12,
});

describe('Product detail similar fan section', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('hides the whole section when the API returns fewer than three products', async () => {
    vi.spyOn(productsApi, 'getSimilarProducts').mockResolvedValue({ data: [product(2), product(3)] } as any);
    const { container } = render(
      <MemoryRouter>
        <YouMayAlsoLikeSection currentProduct={product(1)} />
      </MemoryRouter>
    );
    await waitFor(() => expect(productsApi.getSimilarProducts).toHaveBeenCalledWith(product(1).id));
    await waitFor(() => expect(container.querySelector('.av-similar-fan-section')).toBeNull());
  });

  it('renders the fan, compact cards and catalog action for three or more products', async () => {
    vi.spyOn(productsApi, 'getSimilarProducts').mockResolvedValue({
      data: [product(2), product(3), product(4), product(5)],
    } as any);
    render(
      <MemoryRouter>
        <YouMayAlsoLikeSection currentProduct={product(1)} />
      </MemoryRouter>
    );
    expect(await screen.findByRole('heading', { name: 'Các sản phẩm liên quan' })).toBeInTheDocument();
    expect(screen.getAllByTestId('compact-product-card')).toHaveLength(4);
    expect(screen.getByRole('link', { name: /xem tất cả/i })).toHaveAttribute('href', '/products?category=women');
  });
});
