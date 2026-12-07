import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { SalePage } from '@/pages/Vouchers/SalePage';

const { apiGetMock, getProductsMock } = vi.hoisted(() => ({
  apiGetMock: vi.fn(),
  getProductsMock: vi.fn(),
}));

vi.mock('@/shared/api/client', () => ({
  api: {
    get: apiGetMock,
    post: vi.fn(),
  },
  getAccessToken: () => null,
}));

vi.mock('@/shared/api', () => ({
  productsApi: {
    getProducts: getProductsMock,
  },
}));

const futureIso = new Date(Date.now() + 86_400_000).toISOString();

const SAMPLE_SALE_DATA = {
  products: [
    {
      productId: 'p1',
      price: 2000000,
      salePrice: 1400000,
      discountPercent: 30,
      savings: 600000,
      saleEndAt: futureIso,
      saleStock: 5,
      saleSold: 3,
      saleStockTotal: 8,
      inStock: true,
      product: {
        _id: 'p1',
        name: 'Đầm Lụa Tơ Tằm',
        slug: 'dam-lua-to-tam',
        price: 2000000,
        salePrice: 1400000,
        images: ['https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?w=600'],
        variants: [{ _id: 'v1', color: 'Xanh Sage', color_code: '#536B5B', size: 'M', stock: 5 }],
      },
    },
  ],
  endingSoon: [],
  upcoming: [],
  running: [],
  categories: [{ _id: 'cat-dam', name: 'Đầm' }],
  sizes: ['S', 'M', 'L'],
  colors: [{ name: 'Xanh Sage', hex: '#536B5B' }],
  stats: { count: 1, maxDiscount: 30, maxSavings: 600000, endsAt: futureIso },
  pagination: { page: 1, total: 1, totalPages: 1, limit: 30 },
  serverTime: new Date().toISOString(),
  vouchers: [{ _id: 'v1', title: 'Ưu đãi Thành Viên', code: 'ATELIER10' }],
};

describe('SalePage (Sale Atelier Redesign)', () => {
  it('renders active sale grid, filter drawer, quick view modal, and voucher copy', async () => {
    apiGetMock.mockResolvedValue({ data: SAMPLE_SALE_DATA });
    Object.assign(navigator, {
      clipboard: { writeText: vi.fn().mockResolvedValue(undefined) },
    });

    render(
      <MemoryRouter initialEntries={['/sale']}>
        <SalePage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Đầm Lụa Tơ Tằm')).toBeInTheDocument();
    });

    expect(document.title).toBe('Sale Atelier | 404 Studio');
    expect(screen.getByText('−30%')).toBeInTheDocument();

    // Open Filter Drawer and verify real color & size pills
    fireEvent.click(screen.getByRole('button', { name: /Bộ lọc/i }));
    expect(screen.getByRole('dialog', { name: 'Bộ lọc sản phẩm sale' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Xanh Sage' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'M' }));
    fireEvent.click(screen.getByRole('button', { name: 'Áp dụng' }));

    // Quick View button opens modal
    fireEvent.click(screen.getByRole('button', { name: 'Xem nhanh Đầm Lụa Tơ Tằm' }));
    await waitFor(() => {
      expect(screen.getByText('ATELIER10')).toBeInTheDocument();
    });

    // Copy voucher
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Sao chép mã ATELIER10' }));
    });
    expect(screen.getByRole('button', { name: 'Sao chép mã ATELIER10' })).toHaveTextContent('Đã sao chép');
  });

  it('shows honest empty state and real suggested products when no active sale exists', async () => {
    apiGetMock.mockResolvedValueOnce({
      data: {
        products: [],
        endingSoon: [],
        upcoming: [],
        running: [],
        categories: [],
        sizes: [],
        colors: [],
        stats: { count: 0, maxDiscount: 0, maxSavings: 0, endsAt: null },
        pagination: { page: 1, total: 0, totalPages: 1, limit: 30 },
        serverTime: new Date().toISOString(),
        vouchers: [],
      },
    });
    getProductsMock.mockResolvedValueOnce({
      data: {
        products: [
          {
            _id: 'rec-1',
            name: 'Áo Polo Nam Cổ Bẻ',
            slug: 'ao-polo-nam',
            new_price: 299000,
            old_price: 350000,
            images: ['https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?w=600'],
          },
        ],
      },
    });

    render(
      <MemoryRouter initialEntries={['/sale']}>
        <SalePage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Hiện chưa có sản phẩm ưu đãi')).toBeInTheDocument();
      expect(screen.getByText('Khám phá sản phẩm mới')).toBeInTheDocument();
      expect(screen.getByText('Áo Polo Nam Cổ Bẻ')).toBeInTheDocument();
    });
  });

  it('shows error state with retry button when API fails', async () => {
    apiGetMock.mockRejectedValueOnce(new Error('Network error'));

    render(
      <MemoryRouter initialEntries={['/sale']}>
        <SalePage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Chưa tải được sản phẩm sale lúc này');
      expect(screen.getByRole('button', { name: 'Thử lại' })).toBeInTheDocument();
    });
  });
});
