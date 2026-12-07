import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import adminThemeCss from '../admin-theme.css?raw';
import { AdminAiSidebar } from '../shared/components/adminAi/AdminAiSidebar';

const mockSendMessage = vi.fn();
const mockSetWindowMode = vi.fn();

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
  mockSendMessage.mockClear();
  mockSetWindowMode.mockClear();
});

vi.mock('../shared/stores/useAdminAiStore', () => ({
  useAdminAiStore: () => ({
    isSidebarOpen: true,
    isExpanded: false,
    windowMode: 'floating',
    messages: [
      { role: 'user', content: 'Tổng hợp doanh thu tháng này', createdAt: '2026-12-07T10:00:00.000Z' },
      { role: 'assistant', content: 'Đã tổng hợp số liệu từ hệ thống.', createdAt: '2026-12-07T10:00:05.000Z' },
    ],
    isLoading: false,
    processingSteps: [],
    attachments: [],
    closeSidebar: vi.fn(),
    toggleExpanded: vi.fn(),
    setWindowMode: mockSetWindowMode,
    addAttachment: vi.fn(),
    removeAttachment: vi.fn(),
    newConversation: vi.fn(),
    loadConversation: vi.fn(),
    deleteConversation: vi.fn(),
    sendMessage: mockSendMessage,
    cancelRequest: vi.fn(),
    retryMessage: vi.fn(),
  }),
}));

describe('AdminAiSidebar UI & Light Sage Luxury Regression Suite', () => {
  it('renders AI ADMIN header with MULTI-AI badge and removes context/route text and provider dropdown', () => {
    render(
      <MemoryRouter initialEntries={['/admin']}>
        <AdminAiSidebar />
      </MemoryRouter>
    );

    expect(screen.getByText('AI ADMIN')).toBeDefined();
    expect(screen.getByText('MULTI-AI')).toBeDefined();
    expect(screen.queryByText(/Ngữ cảnh:/i)).toBeNull();
    expect(screen.queryByTitle('Lựa chọn AI Model Provider')).toBeNull();
    expect(screen.queryByText(/Auto \(Thông minh\)/i)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Tự Động' })).toBeNull();
  });

  it('renders user questions with Light Sage Luxury Forest Green bubble styling and no image upload control', () => {
    const { container } = render(
      <MemoryRouter initialEntries={['/admin']}>
        <AdminAiSidebar />
      </MemoryRouter>
    );

    const userMsg = screen.getAllByText('Tổng hợp doanh thu tháng này')[0];
    expect(userMsg.className).toContain('bg-[#536B5B]');
    expect(userMsg.className).toContain('text-[#FFFFFF]');
    expect(container.querySelector('input[type="file"]')).toBeNull();
  });

  it('supports quick prompts and window mode controls', () => {
    render(
      <MemoryRouter initialEntries={['/admin']}>
        <AdminAiSidebar />
      </MemoryRouter>
    );

    const quickPromptBtn = screen.getByRole('button', { name: 'Phân tích lợi nhuận' });
    fireEvent.click(quickPromptBtn);
    expect(mockSendMessage).toHaveBeenCalledWith('Phân tích lợi nhuận', { path: '/admin' });

    const fullscreenBtn = screen.getByRole('button', { name: 'Toàn màn hình' });
    fireEvent.click(fullscreenBtn);
    expect(mockSetWindowMode).toHaveBeenCalledWith('fullscreen');
  });

  it('does not contain cyclic CSS custom property self-references in admin-theme.css', () => {
    expect(adminThemeCss).not.toMatch(/--accent:\s*var\(--accent\)/);
    expect(adminThemeCss).not.toMatch(/--accent-contrast:\s*var\(--accent-contrast\)/);
    expect(adminThemeCss).not.toMatch(/--border:\s*var\(--border\)/);
  });
});
