import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ProductGrid, getPaginationItems } from '@/pages/Products/components/ProductGrid';
import {
  HOME_NEW_ARRIVALS_LIMIT,
  PRODUCTS_PAGE_SIZE,
} from '@/shared/config/product.config';
import { Product } from '@/shared/types';

const makeProducts = (count: number): Product[] =>
  Array.from({ length: count }, (_, idx) => ({
    id: `65f00000000000000000${String(idx + 1).padStart(4, '0')}`,
    slug: `san-pham-${idx + 1}`,
    name: `Thiết Kế Atelier ${idx + 1}`,
    price: 1500000 + idx * 10000,
    category: 'women',
    subCategory: 'dress',
    description: 'Thiết kế Atelier',
    subtitle: 'Atelier Signature',
    details: ['Phom dáng chuẩn'],
    composition: '100% Silk',
    origin: 'Việt Nam',
    careInstructions: ['Giặt khô'],
    featuredImage: `https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=600&sig=${idx}`,
    galleryImages: [`https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=600&sig=${idx}`],
    images: [`https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=600&sig=${idx}`],
    variants: [
      {
        id: `var-${idx + 1}`,
        colorName: 'Đen',
        colorHex: '#1A1A17',
        images: [`https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=600&sig=${idx}`],
        sizes: [{ size: 'M', inStock: true }],
      },
    ],
    inStock: true,
    isFeatured: false,
    rating: 4.8,
    reviewCount: 10,
    soldCount: 25,
  }));

describe('ProductsPage pagination & Home New Arrivals limits', () => {
  it('configures 50 products per page for catalog and 20 for Home New Arrivals', () => {
    expect(PRODUCTS_PAGE_SIZE).toBe(50);
    expect(HOME_NEW_ARRIVALS_LIMIT).toBe(20);
    expect(getPaginationItems(1, 3)).toEqual([1, 2, 3]);
  });

  it('renders 50-item page range and pagination controls in ProductGrid', () => {
    render(
      <MemoryRouter>
        <ProductGrid
          products={makeProducts(50)}
          currentPage={1}
          totalPages={3}
          totalCount={120}
          onPageChange={vi.fn()}
          onResetFilters={vi.fn()}
        />
      </MemoryRouter>
    );

    expect(screen.getByText('Hiển thị 1-50 trên 120 sản phẩm')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '3' })).toBeInTheDocument();
  });
});
