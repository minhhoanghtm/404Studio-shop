import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AdminProductsPage } from '../pages/AdminProducts/AdminProductsPage';

const mockGetAdminProducts = vi.fn();
const mockGetCatalogProducts = vi.fn();
const mockGetCategories = vi.fn();

vi.mock('@/shared/api', () => ({
  adminApi: {
    getProducts: (...args: any[]) => mockGetAdminProducts(...args),
    updateProduct: vi.fn(),
    deleteProduct: vi.fn(),
    downloadProductTemplate: vi.fn(),
    exportProductsExcel: vi.fn(),
  },
  productsApi: {
    getProducts: (...args: any[]) => mockGetCatalogProducts(...args),
  },
  categoriesApi: {
    getCategories: (...args: any[]) => mockGetCategories(...args),
  },
}));

vi.mock('@/shared/stores/useAuthStore', () => ({
  useAuthStore: () => ({
    user: { id: 'admin_1', name: 'Admin Root', role: 'admin' },
    permissions: ['all'],
    logout: vi.fn(),
  }),
}));

vi.mock('@/shared/stores/useThemeStore', () => ({
  useThemeStore: () => ({
    theme: 'light',
    toggleTheme: vi.fn(),
  }),
}));

vi.mock('@/shared/stores/useAdminAiStore', () => ({
  useAdminAiStore: () => ({
    isSidebarOpen: false,
    toggleSidebar: vi.fn(),
    messages: [],
    isLoading: false,
    attachments: [],
    closeSidebar: vi.fn(),
    toggleExpanded: vi.fn(),
    addAttachment: vi.fn(),
    removeAttachment: vi.fn(),
    newConversation: vi.fn(),
    sendMessage: vi.fn(),
  }),
}));

describe('AdminProductsPage Data Loading & Display Suite', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Element.prototype.scrollTo = vi.fn();
    Element.prototype.scrollIntoView = vi.fn();
    mockGetCategories.mockResolvedValue({
      success: true,
      data: [{ _id: 'cat_1', name: 'Thời Trang Nữ', slug: 'women' }],
    });
  });

  it('displays products when adminApi.getProducts returns { data: { products: [...] } }', async () => {
    mockGetAdminProducts.mockResolvedValue({
      success: true,
      data: {
        products: [
          {
            _id: 'prod_1',
            name: 'Đầm Lụa Charmeuse',
            slug: 'dam-lua-charmeuse',
            category_id: 'cat_1',
            new_price: 6800000,
            stock: 0,
            is_active: true,
            variants: [{ _id: 'v1', stock: 12 }],
          },
          {
            _id: 'prod_2',
            name: 'Áo Khoác Len Tạm Ẩn',
            slug: 'ao-khoac-len',
            category_id: 'cat_1',
            new_price: 8500000,
            stock: 5,
            is_active: false,
            variants: [],
          },
        ],
        pagination: { total: 2, page: 1, limit: 500, totalPages: 1 },
      },
    });

    render(
      <MemoryRouter initialEntries={['/admin/products']}>
        <AdminProductsPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Đầm Lụa Charmeuse')).toBeDefined();
    });
    expect(screen.getByText('Áo Khoác Len Tạm Ẩn')).toBeDefined();
    expect(screen.getAllByText('Thời Trang Nữ').length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText('Sắp hết hàng (12)')).toBeInTheDocument();
  });

  it('highlights low and zero stock and filters the 1–19 range', async () => {
    const products = [0, 1, 19, 20].map((stock) => ({
      _id: `stock-${stock}`, name: `Mẫu ${stock}`, stock, new_price: 100000, variants: [],
    }));
    mockGetAdminProducts.mockResolvedValue({ data: { products } });
    render(<MemoryRouter><AdminProductsPage /></MemoryRouter>);

    expect((await screen.findByText('Mẫu 0')).closest('tr')).toHaveClass('bg-red-500/10');
    expect(screen.getByText('Mẫu 19').closest('tr')).toHaveClass('bg-amber-400/15');
    expect(screen.getByText('Mẫu 20').closest('tr')).not.toHaveClass('bg-amber-400/15');
    fireEvent.change(screen.getByRole('combobox', { name: 'Lọc tồn kho' }), { target: { value: 'low_stock' } });
    expect(screen.getByText('Mẫu 1')).toBeInTheDocument();
    expect(screen.getByText('Mẫu 19')).toBeInTheDocument();
    expect(screen.queryByText('Mẫu 0')).not.toBeInTheDocument();
    expect(screen.queryByText('Mẫu 20')).not.toBeInTheDocument();
  });

  it('falls back to productsApi.getProducts when admin endpoint is unavailable and parses { data: { products: [...] } }', async () => {
    mockGetAdminProducts.mockRejectedValue(new Error('Not Found'));
    mockGetCatalogProducts.mockResolvedValue({
      success: true,
      data: {
        products: [
          {
            _id: 'prod_3',
            name: 'Quần Âu Ống Suông',
            slug: 'quan-au-ong-suong',
            category_id: 'cat_1',
            new_price: 3200000,
            stock: 8,
            is_active: true,
            variants: [],
          },
        ],
      },
    });

    render(
      <MemoryRouter initialEntries={['/admin/products']}>
        <AdminProductsPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Quần Âu Ống Suông')).toBeDefined();
    });
    expect(mockGetCatalogProducts).toHaveBeenCalledTimes(1);
  });

  it('does not render Excel import/export actions on AdminProductsPage', async () => {
    mockGetAdminProducts.mockResolvedValue({ data: { products: [] } });
    render(
      <MemoryRouter initialEntries={['/admin/products']}>
        <AdminProductsPage />
      </MemoryRouter>
    );

    await screen.findByRole('link', { name: /Thêm Sản Phẩm Mới/i });
    expect(screen.queryByRole('button', { name: /Tải Mẫu Nhập Tồn Kho/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Tải Mẫu Sản Phẩm/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Xuất Excel/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Nhập Excel/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Nhập tồn kho/i })).not.toBeInTheDocument();
  });
});
