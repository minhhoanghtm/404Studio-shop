import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AdminAiPosterCard } from '../shared/components/adminAi/cards/AdminAiCards';
import { AdminAiSidebar } from '../shared/components/adminAi/AdminAiSidebar';

const mockRegenerate = vi.fn();

const storeState: any = {
  isSidebarOpen: true,
  isExpanded: false,
  messages: [],
  isLoading: false,
  attachments: [],
  closeSidebar: vi.fn(),
  toggleExpanded: vi.fn(),
  addAttachment: vi.fn(),
  removeAttachment: vi.fn(),
  newConversation: vi.fn(),
  sendMessage: vi.fn(),
  regenerateImage: mockRegenerate,
};

vi.mock('../shared/stores/useAdminAiStore', () => ({
  useAdminAiStore: (selector?: (s: any) => any) => (selector ? selector(storeState) : storeState),
}));

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
  mockRegenerate.mockReset();
});

describe('Admin AI Image-Only Card & Error Card Suite', () => {
  it('renders clean Image-Only card with image, Download, Studio link, Zoom, and Regenerate controls without AI_ASSISTED_LAYOUT', () => {
    render(
      <AdminAiPosterCard
        data={{
          generationStatus: 'COMPLETED',
          generationType: 'AI_GENERATED_IMAGE',
          responseMode: 'IMAGE_ONLY',
          imageUrl: 'https://assets.atelier.local/uploads/designs/test_shoe_1212.png',
          designId: 'design_shoes_1',
          preset: 'instagram_portrait',
          width: 1024,
          height: 1280,
          name: 'Poster 12.12 Giày Dép',
        }}
      />
    );

    expect(screen.getByTestId('admin-image-card')).toBeTruthy();
    const img = screen.getByRole('img', { name: 'Poster 12.12 Giày Dép' });
    expect(img.getAttribute('src')).toBe('https://assets.atelier.local/uploads/designs/test_shoe_1212.png');
    expect(screen.queryByText(/AI Assisted Layout/i)).toBeNull();
    expect(screen.getByRole('link', { name: /Tải ảnh xuống/i })).toBeTruthy();
    expect(screen.getByRole('link', { name: /Mở Trong Studio/i }).getAttribute('href')).toBe(
      '/admin/ai-assistant?tab=creative&designId=design_shoes_1'
    );
    expect(screen.getByRole('button', { name: /Tạo lại ảnh/i })).toBeTruthy();
  });

  it('renders honest Error card instead of a fake placeholder card when image generation fails', () => {
    render(
      <AdminAiPosterCard
        data={{
          generationStatus: 'FAILED',
          generationType: 'FAILED',
          responseMode: 'IMAGE_ERROR',
          errorCode: 'NO_ELIGIBLE_FREE_IMAGE_PROVIDER',
          errorMessage: 'Chưa cấu hình provider tạo ảnh khả dụng.',
        }}
      />
    );

    const errCard = screen.getByTestId('admin-image-error-card');
    expect(errCard.textContent).toContain('NO_ELIGIBLE_FREE_IMAGE_PROVIDER');
    expect(screen.queryByTestId('admin-image-card')).toBeNull();
    expect(screen.queryByText(/AI Assisted Layout/i)).toBeNull();
  });

  it('renders Image-Only response in AdminAiSidebar without any text bubble above the image', () => {
    storeState.messages = [
      { role: 'user', content: 'Tạo poster sale giày dép cho 12.12' },
      {
        role: 'assistant',
        content: '',
        cardType: 'poster_preview',
        cardData: {
          generationStatus: 'COMPLETED',
          generationType: 'AI_GENERATED_IMAGE',
          responseMode: 'IMAGE_ONLY',
          imageUrl: 'https://assets.atelier.local/uploads/designs/shoe_1212.png',
          designId: 'd_1212',
          name: '12.12 Shoes',
        },
      },
    ];

    render(
      <MemoryRouter initialEntries={['/admin']}>
        <AdminAiSidebar />
      </MemoryRouter>
    );

    expect(screen.getByTestId('admin-image-card')).toBeTruthy();
    // Ensure only the user message text bubble is rendered, zero assistant descriptive paragraphs
    expect(screen.queryByText(/Creative brief/i)).toBeNull();
    expect(screen.queryByText(/Thông số kỹ thuật/i)).toBeNull();
  });
});
