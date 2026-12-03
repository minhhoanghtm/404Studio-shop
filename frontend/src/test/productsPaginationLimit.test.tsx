import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ProductsPage } from '@/pages/Products/ProductsPage';
import { productsApi } from '@/shared/api';
import {
  HOME_NEW_ARRIVALS_LIMIT,
  PRODUCTS_PAGE_SIZE,
} from '@/shared/config/product.config';

const makeBackendItems = (count: number) =>
  Array.from({ length: count }, (_, idx) => ({
    _id: `65f00000000000000000${String(idx + 1).padStart(4, '0')}`,
    slug: `san-pham-${idx + 1}`,
    name: `Thiết Kế Atelier ${idx + 1}`,
    new_price: 1500000 + idx * 10000,
    images: [`https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=600&sig=${idx}`],
    stock: 10,
    category_id: { name: 'Nữ', slug: 'women' },
  }));

describe('ProductsPage pagination & Home New Arrivals limits', () => {
  beforeEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('configures 50 products per page for catalog and 20 for Home New Arrivals', () => {
    expect(PRODUCTS_PAGE_SIZE).toBe(50);
    expect(HOME_NEW_ARRIVALS_LIMIT).toBe(20);
  });

  it('requests limit=50 and renders 50-item page range with pagination', async () => {
    const getProductsSpy = vi.spyOn(productsApi, 'getProducts').mockResolvedValue({
      success: true,
      data: {
        products: makeBackendItems(50),
        pagination: {
          page: 1,
          limit: 50,
          total: 120,
          totalPages: 3,
        },
      },
    } as any);

    render(
      <MemoryRouter initialEntries={['/products']}>
        <ProductsPage />
      </MemoryRouter>
    );

    expect(
      await screen.findByText('Hiển thị 1-50 trên 120 sản phẩm', {}, { timeout: 10000 })
    ).toBeInTheDocument();
    expect(getProductsSpy).toHaveBeenCalledWith(
      expect.objectContaining({ page: 1, limit: 50 })
    );
    expect(screen.getByRole('button', { name: '3' })).toBeInTheDocument();
  }, 15000);
});
