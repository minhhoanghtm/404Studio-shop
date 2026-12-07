import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AdminAiIntelligencePage } from '../pages/AdminAiIntelligence/AdminAiIntelligencePage';

vi.mock('@/shared/api/aiIntelligenceApi', () => ({
  aiIntelligenceApi: {
    getOverview: vi.fn().mockResolvedValue({
      data: {
        generatedAt: new Date().toISOString(),
        alerts: [{ module: 'inventory', severity: 'Critical', title: '1 SP sắp hết', detail: 'Kiểm tra ngay' }],
        kpis: { activeProviders: 2, monthlyRequests: 12, monthlyTokens: 5400, monthlyCostUsd: 0.02, monthlyBudgetUsd: 10 },
        moduleUsage: [],
        providers: [],
        recentActivity: [],
      },
    }),
    getAnalystHistory: vi.fn().mockResolvedValue({ data: [] }),
    getInventoryForecast: vi.fn().mockResolvedValue({
      data: { overallConfidence: 'medium', totalDataPointsUsed: 12, summary: {}, projectionCurve: [], restockList: [], slowMovingList: [] },
    }),
    getSupportConversations: vi.fn().mockResolvedValue({ data: [] }),
    getFraudMonitor: vi.fn().mockResolvedValue({ data: { summary: {}, orders: [] } }),
    getModerationReviews: vi.fn().mockResolvedValue({ data: { stats: {}, reviews: [] } }),
    getSmartPricing: vi.fn().mockResolvedValue({ data: { proposals: [], comboBundles: [] } }),
    getSettings: vi.fn().mockResolvedValue({ data: { settings: {}, providers: [] } }),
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
  useThemeStore: () => ({ theme: 'light', toggleTheme: vi.fn() }),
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

describe('AdminAiIntelligencePage (AI Intelligence Center)', () => {
  beforeEach(() => {
    Element.prototype.scrollTo = vi.fn();
    Element.prototype.scrollIntoView = vi.fn();
  });

  it('renders all 9 AI Intelligence Center tabs and switches views cleanly', async () => {
    render(
      <MemoryRouter initialEntries={['/admin/ai-intelligence']}>
        <AdminAiIntelligencePage />
      </MemoryRouter>
    );

    expect(await screen.findByText('Tổng quan AI')).toBeInTheDocument();
    expect(screen.getByText('AI Sản phẩm')).toBeInTheDocument();
    expect(screen.getByText('Phân tích kinh doanh')).toBeInTheDocument();
    expect(screen.getByText('Dự báo tồn kho')).toBeInTheDocument();
    expect(screen.getByText('Hỗ trợ CSKH AI')).toBeInTheDocument();
    expect(screen.getByText('Phát hiện gian lận')).toBeInTheDocument();
    expect(screen.getByText('Kiểm duyệt đánh giá')).toBeInTheDocument();
    expect(screen.getByText('Định giá thông minh')).toBeInTheDocument();
    expect(screen.getByText('Cấu hình AI')).toBeInTheDocument();

    fireEvent.click(screen.getByText('AI Sản phẩm'));
    expect(await screen.findByRole('button', { name: /Tạo bằng AI/i })).toBeInTheDocument();

    fireEvent.click(screen.getByText('Phân tích kinh doanh'));
    expect(await screen.findByText(/Hỏi Dữ Liệu MongoDB/i)).toBeInTheDocument();
  });

  it('displays Vietnamese error alert and retry button when overview request fails', async () => {
    const { aiIntelligenceApi } = await import('@/shared/api/aiIntelligenceApi');
    vi.mocked(aiIntelligenceApi.getOverview).mockRejectedValueOnce(new Error('Internal server error'));

    render(
      <MemoryRouter initialEntries={['/admin/ai-intelligence']}>
        <AdminAiIntelligencePage />
      </MemoryRouter>
    );

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toMatch(/Hệ thống AI|Trợ lý AI/i);
    expect(screen.getByRole('button', { name: /Thử lại/i })).toBeInTheDocument();
  });
});
