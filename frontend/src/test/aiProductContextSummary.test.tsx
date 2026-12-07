import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ModalProvider } from '@/shared/context/ModalContext';
import { AiAssistantModal } from '@/shared/components/AiAssistantModal';
import { useProductContextStore } from '@/shared/stores/useProductContextStore';
import { aiApi } from '@/shared/api';

vi.mock('@/shared/api/communicationApi', () => ({
  communicationApi: {
    getStaffStatus: vi.fn().mockResolvedValue({
      success: true,
      isStaffOnline: false,
      onlineStaffCount: 0,
      statusText: 'Offline',
    }),
    getGuestMessages: vi.fn().mockResolvedValue([]),
    initGuestChat: vi.fn().mockResolvedValue({}),
    sendGuestMessage: vi.fn().mockResolvedValue({}),
  },
}));

vi.mock('@/shared/services/socketService', () => ({
  socketService: {
    connect: vi.fn(),
    onStaffStatus: vi.fn(() => () => {}),
    onStaffJoined: vi.fn(() => () => {}),
    onTypingStart: vi.fn(() => () => {}),
    onTypingStop: vi.fn(() => () => {}),
    onMessageNew: vi.fn(() => () => {}),
    onTyping: vi.fn(() => () => {}),
    joinConversation: vi.fn(),
    emitTyping: vi.fn(),
  },
}));

describe('AiAssistantModal Product Page Context & Summary Shortcuts', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    sessionStorage.clear();
    useProductContextStore.setState({
      currentProduct: {
        id: '65f1a2b3c4d5e6f7a8b9c0d1',
        slug: 'ao-blazer-linen',
        name: 'Áo Blazer Linen',
        price: 1850000,
      },
      pendingAiPrompt: null,
    });
  });

  it('shows current product context banner and sends currentProductId when clicking "Tóm tắt đánh giá"', async () => {
    const chatSpy = vi.spyOn(aiApi, 'chat').mockResolvedValue({
      success: true,
      data: {
        conversationId: 'conv_test_1',
        reply: '**Tóm tắt đánh giá — Áo Blazer Linen**\n- Điểm trung bình: 4.8/5 sao',
      },
    } as any);

    render(
      <MemoryRouter initialEntries={['/products/ao-blazer-linen']}>
        <ModalProvider>
          <AiAssistantModal isOpen={true} onClose={() => {}} />
        </ModalProvider>
      </MemoryRouter>
    );

    expect(screen.getByTestId('ai-current-product-banner')).toHaveTextContent('Áo Blazer Linen');

    fireEvent.click(screen.getByRole('button', { name: 'Tóm tắt đánh giá' }));

    await waitFor(() => {
      expect(chatSpy).toHaveBeenCalledWith(
        'Tóm tắt đánh giá sản phẩm này giúp tôi',
        expect.objectContaining({
          currentProductId: '65f1a2b3c4d5e6f7a8b9c0d1',
          currentProductSlug: 'ao-blazer-linen',
          metadata: expect.objectContaining({
            currentProductId: '65f1a2b3c4d5e6f7a8b9c0d1',
            currentProduct: expect.objectContaining({
              id: '65f1a2b3c4d5e6f7a8b9c0d1',
              name: 'Áo Blazer Linen',
            }),
          }),
        })
      );
    });
  });

  it('auto-sends queued prompt from ProductDetailPage on modal mount', async () => {
    const chatSpy = vi.spyOn(aiApi, 'chat').mockResolvedValue({
      success: true,
      data: {
        conversationId: 'conv_test_2',
        reply: '**Tóm tắt sản phẩm — Áo Blazer Linen**',
      },
    } as any);

    useProductContextStore.getState().queueAiPrompt('Tóm tắt sản phẩm này giúp tôi', true);

    render(
      <MemoryRouter initialEntries={['/products/ao-blazer-linen']}>
        <ModalProvider>
          <AiAssistantModal isOpen={true} onClose={() => {}} />
        </ModalProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(chatSpy).toHaveBeenCalledWith(
        'Tóm tắt sản phẩm này giúp tôi',
        expect.objectContaining({
          currentProductId: '65f1a2b3c4d5e6f7a8b9c0d1',
        })
      );
    });
  });
});
