import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ProductForm } from '../pages/AdminProductCreate/components/ProductForm';

const mockGenerateProductContent = vi.fn();

vi.mock('@/shared/api', () => ({
  categoriesApi: {
    getCategories: vi.fn().mockResolvedValue({
      data: [{ _id: 'cat_1', name: 'Áo Khoác', slug: 'ao-khoac' }],
    }),
  },
}));

vi.mock('@/shared/api/aiIntelligenceApi', () => ({
  aiIntelligenceApi: {
    generateProductContent: (...args: any[]) => mockGenerateProductContent(...args),
  },
}));

vi.mock('@/shared/stores/useAuthStore', () => ({
  useAuthStore: () => ({
    user: { id: 'admin_1', name: 'Admin', role: 'admin' },
    permissions: ['all'],
  }),
}));

describe('Upgraded ProductForm for AI Commerce', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders 7 AI Commerce tabs, SEO preview, structured size chart, and non-destructive AI Copilot', async () => {
    mockGenerateProductContent.mockResolvedValue({
      data: {
        name: 'Tên AI Đề Xuất',
        shortDescription: 'Mô tả ngắn từ AI',
        description: 'Mô tả dài từ AI',
        seoTitle: 'SEO Title AI',
        metaDescription: 'Meta Description AI',
        tags: ['minimal'],
        searchKeywords: ['áo khoác wool'],
        provider: 'gemini',
        model: 'gemini-2.0-flash',
        visionUsed: false,
        duplicateCheck: { duplicateRisk: 'low' },
      },
    });

    render(
      <MemoryRouter>
        <ProductForm
          initialValues={{ name: 'Tên Do Admin Nhập' }}
          onSubmit={vi.fn()}
        />
      </MemoryRouter>
    );

    // 7 tabs visible
    expect(screen.getByRole('button', { name: /Thông tin cơ bản/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Mô tả & SEO/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Thuộc tính sản phẩm/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Hình ảnh/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Biến thể/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Bảng size/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /AI Copilot/i })).toBeInTheDocument();

    // Open Size Chart tab and add row
    fireEvent.click(screen.getByRole('button', { name: /Bảng size/i }));
    fireEvent.click(screen.getByRole('button', { name: /Thêm dòng size/i }));
    expect(screen.getByPlaceholderText('S/M/L')).toBeInTheDocument();

    // Open AI Copilot tab, generate, and apply ONLY to empty fields (preserving Admin name)
    fireEvent.click(screen.getByRole('button', { name: /AI Copilot/i }));
    fireEvent.click(screen.getByRole('button', { name: /Phân Tích & Đề Xuất Bằng AI/i }));
    const safeApplyBtn = await screen.findByRole('button', { name: /Chỉ Điền Các Trường Còn Trống/i });
    fireEvent.click(safeApplyBtn);

    // Verify Admin-entered name was NOT overwritten while empty SEO Title WAS filled
    fireEvent.click(screen.getByRole('button', { name: /Thông tin cơ bản/i }));
    expect(screen.getByDisplayValue('Tên Do Admin Nhập')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Mô tả & SEO/i }));
    expect(screen.getByDisplayValue('SEO Title AI')).toBeInTheDocument();
  });
});
