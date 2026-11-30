import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import adminThemeCss from '../admin-theme.css?raw';
import { AdminAiSidebar } from '../shared/components/adminAi/AdminAiSidebar';

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
});

vi.mock('../shared/stores/useAdminAiStore', () => ({
  useAdminAiStore: () => ({
    isSidebarOpen: true,
    isExpanded: false,
    messages: [
      { role: 'user', content: 'tạo postet sale giày dép cho 12.12' },
      { role: 'assistant', content: 'Đã dựng bản layout có thể chỉnh sửa.' },
    ],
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

describe('AdminAiSidebar UI & Theme Contrast Regression Suite', () => {
  it('removes the provider selector and mode sub-header bar', () => {
    render(
      <MemoryRouter initialEntries={['/admin']}>
        <AdminAiSidebar />
      </MemoryRouter>
    );

    expect(screen.getByText('Admin AI Copilot')).toBeDefined();
    expect(screen.queryByTitle('Lựa chọn AI Model Provider')).toBeNull();
    expect(screen.queryByText(/Auto \(Thông minh\)/i)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Tự Động' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Doanh Thu' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Marketing' })).toBeNull();
  });

  it('renders user questions with distinct high-contrast accent bubble styling', () => {
    render(
      <MemoryRouter initialEntries={['/admin']}>
        <AdminAiSidebar />
      </MemoryRouter>
    );

    const userMsg = screen.getByText('tạo postet sale giày dép cho 12.12');
    expect(userMsg.className).toContain('bg-[var(--accent)]');
    expect(userMsg.className).toContain('text-[var(--accent-contrast)]');
    expect(userMsg.className).toContain('border-[var(--accent)]');
  });

  it('does not contain cyclic CSS custom property self-references in admin-theme.css', () => {
    expect(adminThemeCss).not.toMatch(/--accent:\s*var\(--accent\)/);
    expect(adminThemeCss).not.toMatch(/--accent-contrast:\s*var\(--accent-contrast\)/);
    expect(adminThemeCss).not.toMatch(/--border:\s*var\(--border\)/);
  });
});
