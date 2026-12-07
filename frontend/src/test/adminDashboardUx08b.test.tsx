import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AdminDashboardPage } from '../pages/Admin/AdminDashboardPage';

const mockGetStats = vi.fn();
const mockGetOrderStats = vi.fn();
const mockGetProducts = vi.fn();
const mockGetCustomers = vi.fn();
const mockGetRevenue = vi.fn();
const mockGetAllOrders = vi.fn();
const mockGetInsights = vi.fn();

vi.mock('@/shared/api', () => ({
  adminApi: {
    getStats: (...args: any[]) => mockGetStats(...args),
    getOrderStats: (...args: any[]) => mockGetOrderStats(...args),
    getProducts: (...args: any[]) => mockGetProducts(...args),
    getCustomers: (...args: any[]) => mockGetCustomers(...args),
    getRevenue: (...args: any[]) => mockGetRevenue(...args),
    getAllOrders: (...args: any[]) => mockGetAllOrders(...args),
    getOrderItems: vi.fn(),
  },
  adminAiApi: {
    getInsights: (...args: any[]) => mockGetInsights(...args),
  },
}));

vi.mock('@/shared/components/excel/AnalyticsExportButton', () => ({
  AnalyticsExportButton: () => <button type="button">Export</button>,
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
    openSidebar: vi.fn(),
    sendMessage: vi.fn(),
    messages: [],
    isLoading: false,
    attachments: [],
    closeSidebar: vi.fn(),
    toggleExpanded: vi.fn(),
    addAttachment: vi.fn(),
    removeAttachment: vi.fn(),
    newConversation: vi.fn(),
  }),
}));

describe('AdminDashboardPage UX-08B partial/rejected state handling', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    Element.prototype.scrollTo = vi.fn();
    Element.prototype.scrollIntoView = vi.fn();
    mockGetRevenue.mockResolvedValue({ data: [] });
    mockGetInsights.mockResolvedValue({ data: { insights: [] } });
  });

  it('preserves fulfilled KPI/revenue while marking failed orderStats, inventory, customers and orders explicitly unavailable', async () => {
    mockGetStats.mockResolvedValue({
      data: { totalRevenue: 12500000, totalOrders: 4, totalCustomers: 2, avgOrderValue: 3125000 },
    });
    mockGetOrderStats.mockRejectedValue(new Error('503 order stats'));
    mockGetProducts.mockRejectedValue(new Error('503 products'));
    mockGetCustomers.mockRejectedValue(new Error('503 customers'));
    mockGetAllOrders.mockRejectedValue(new Error('503 orders'));

    render(
      <MemoryRouter initialEntries={['/admin']}>
        <AdminDashboardPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Không thể tải dữ liệu tồn kho')).toBeInTheDocument();
    });

    // Preserved fulfilled KPI value
    expect(screen.getByText(/12\.500\.000/)).toBeInTheDocument();
    expect(screen.getByText('4 đơn')).toBeInTheDocument();

    // Failed orderStats / inventory / customers / orders show explicit unavailable/error states, not silent zeros
    expect(screen.getByText('Không thể tải phân tầng khách hàng')).toBeInTheDocument();
    expect(screen.getByText('Không thể tải danh sách đơn hàng')).toBeInTheDocument();
    expect(screen.getByText('Chưa xác nhận')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Tải lại chỉ số lỗi/i })).toBeInTheDocument();
  });

  it('shows legitimate zero/empty states when backend succeeds with empty datasets and retries failed orders cleanly', async () => {
    mockGetStats.mockResolvedValue({
      data: { totalRevenue: 0, totalOrders: 0, totalCustomers: 0, avgOrderValue: 0 },
    });
    mockGetOrderStats.mockResolvedValue({
      data: { totalOrders: 0, deliveredOrders: 0, pendingOrders: 0, shippingOrders: 0, cancelledOrders: 0, confirmedOrders: 0 },
    });
    mockGetProducts.mockResolvedValue({ data: { products: [] } });
    mockGetCustomers.mockResolvedValue({ data: { items: [] } });
    mockGetAllOrders
      .mockRejectedValueOnce(new Error('transient error'))
      .mockResolvedValueOnce({ data: { items: [], pagination: { totalPages: 1 } } });

    render(
      <MemoryRouter initialEntries={['/admin']}>
        <AdminDashboardPage />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Không thể tải danh sách đơn hàng')).toBeInTheDocument();
    });

    // Legitimate zero metrics from successful responses
    expect(screen.getAllByText('0 đơn').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('0 khách')).toBeInTheDocument();
    expect(screen.getByText('0%')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Tải lại chỉ số lỗi/i })).toBeNull();

    // Retry failed order list
    const retryButtons = screen.getAllByRole('button', { name: /Thử lại/i });
    fireEvent.click(retryButtons[retryButtons.length - 1]);

    await waitFor(() => {
      expect(screen.getByText('Chưa có đơn hàng phù hợp')).toBeInTheDocument();
    });
  });
});
