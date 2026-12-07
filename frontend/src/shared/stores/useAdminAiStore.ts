import { create } from 'zustand';
import { adminAiApi, AdminAiMessage, AdminAiInsight, AdminAiSettingsData, AIProviderInfo } from '../api/adminAiApi';
import { formatAiProviderError } from '../utils/formatters';
import { socketService, AdminAiProgressPayload } from '../services/socketService';

export type AdminAiWindowMode = 'floating' | 'expanded' | 'fullscreen';

export interface AdminAiProcessingStep {
  stage: string;
  label: string;
  status: 'in_progress' | 'done' | 'error';
  timestamp?: string;
}

interface AdminAiStoreState {
  isSidebarOpen: boolean;
  isExpanded: boolean;
  windowMode: AdminAiWindowMode;
  activeMode: string;
  activeProvider: string;
  conversationId: string | null;
  messages: AdminAiMessage[];
  isLoading: boolean;
  processingSteps: AdminAiProcessingStep[];
  error: string | null;
  insights: AdminAiInsight[];
  isScanningInsights: boolean;
  attachments: string[];
  settingsData: AdminAiSettingsData | null;
  isSettingsLoading: boolean;

  // Actions
  toggleSidebar: () => void;
  openSidebar: () => void;
  closeSidebar: () => void;
  toggleExpanded: () => void;
  setWindowMode: (mode: AdminAiWindowMode) => void;
  setMode: (mode: string) => void;
  setActiveProvider: (provider: string) => void;
  addAttachment: (url: string) => void;
  removeAttachment: (index: number) => void;
  clearAttachments: () => void;
  newConversation: () => void;
  loadConversation: (id: string) => Promise<void>;
  deleteConversation: (id: string) => Promise<boolean>;
  sendMessage: (content: string, routeContext?: any) => Promise<void>;
  cancelRequest: () => void;
  retryMessage: (prompt: string, routeContext?: any) => Promise<void>;
  confirmAction: (actionProposal: any) => Promise<boolean>;
  cancelAction: (actionId: string) => Promise<boolean>;
  regenerateImage: (cardData: any) => Promise<void>;
  fetchInsights: () => Promise<void>;
  loadSettings: () => Promise<void>;
  testConnection: (providerId: string) => Promise<any>;
  updateSettings: (payload: any) => Promise<boolean>;
}

let chatInFlightLock = false;
let activeChatAbortController: AbortController | null = null;

export const useAdminAiStore = create<AdminAiStoreState>((set, get) => ({
  isSidebarOpen: false,
  isExpanded: false,
  windowMode: 'floating',
  activeMode: 'auto',
  activeProvider: 'auto',
  conversationId: null,
  messages: [
    {
      role: 'assistant',
      content:
        'Xin chào Quản trị viên! Tôi là AI ADMIN của 404 Studio. Tôi sẵn sàng hỗ trợ bạn phân tích kinh doanh, quản lý sản phẩm, tối ưu tồn kho và xây dựng chiến dịch marketing thông minh. \nBạn muốn tôi hỗ trợ công việc gì hôm nay?',
      cardType: 'none',
      createdAt: new Date().toISOString(),
    },
  ],
  isLoading: false,
  processingSteps: [],
  error: null,
  insights: [],
  isScanningInsights: false,
  attachments: [],
  settingsData: null,
  isSettingsLoading: false,

  toggleSidebar: () => set((state) => ({ isSidebarOpen: !state.isSidebarOpen })),
  openSidebar: () => set({ isSidebarOpen: true }),
  closeSidebar: () => set({ isSidebarOpen: false }),
  toggleExpanded: () =>
    set((state) => {
      const nextMode: AdminAiWindowMode = state.windowMode === 'floating' ? 'expanded' : 'floating';
      return { windowMode: nextMode, isExpanded: nextMode !== 'floating' };
    }),
  setWindowMode: (mode: AdminAiWindowMode) =>
    set({ windowMode: mode, isExpanded: mode !== 'floating' }),

  setMode: (mode: string) => set({ activeMode: mode }),
  setActiveProvider: (provider: string) => set({ activeProvider: provider }),

  addAttachment: (url: string) => set((state) => ({ attachments: [...state.attachments, url] })),
  removeAttachment: (index: number) =>
    set((state) => ({ attachments: state.attachments.filter((_, i) => i !== index) })),
  clearAttachments: () => set({ attachments: [] }),

  newConversation: () => {
    set({
      conversationId: null,
      error: null,
      attachments: [],
      messages: [
        {
          role: 'assistant',
          content:
            'Đã bắt đầu phiên làm việc mới. Bạn muốn phân tích doanh thu, kiểm tra tồn kho, lên chiến dịch marketing hay thiết kế poster?',
          cardType: 'none',
          createdAt: new Date().toISOString(),
        },
      ],
    });
  },

  loadConversation: async (id: string) => {
    set({ isLoading: true, error: null });
    try {
      const res = await adminAiApi.getConversation(id);
      if (res?.data) {
        set({
          conversationId: res.data._id,
          activeMode: res.data.mode || 'auto',
          messages: res.data.messages || [],
        });
      }
    } catch (err: any) {
      set({ error: err.message || 'Không thể tải phiên làm việc' });
    } finally {
      set({ isLoading: false });
    }
  },

  deleteConversation: async (id: string) => {
    try {
      await adminAiApi.deleteConversation(id);
      if (get().conversationId === id) {
        get().newConversation();
      }
      return true;
    } catch (err: any) {
      set({ error: err?.message || 'Không thể xóa cuộc hội thoại' });
      return false;
    }
  },

  cancelRequest: () => {
    if (activeChatAbortController) {
      activeChatAbortController.abort();
      activeChatAbortController = null;
    }
    chatInFlightLock = false;
    set({ isLoading: false, processingSteps: [] });
  },

  sendMessage: async (content: string, routeContext = {}) => {
    if (chatInFlightLock || get().isLoading) return;
    if (!content.trim() && get().attachments.length === 0) return;
    chatInFlightLock = true;
    activeChatAbortController = new AbortController();

    const currentAttachments = [...get().attachments];
    const userMsg: AdminAiMessage = {
      role: 'user',
      content: content.trim() || (currentAttachments.length > 0 ? 'Phân tích hình ảnh đã tải lên' : ''),
      attachments: currentAttachments,
      createdAt: new Date().toISOString(),
    };

    set((state) => ({
      messages: [...state.messages, userMsg],
      isLoading: true,
      processingSteps: [],
      error: null,
      attachments: [], // Clear attachments after sending
    }));

    let unsubProgress: (() => void) | null = null;
    try {
      unsubProgress = socketService.onAdminAiProgress((event: AdminAiProgressPayload) => {
        const currentConvId = get().conversationId;
        if (currentConvId && event.conversationId && event.conversationId !== currentConvId) {
          return;
        }
        set((state) => {
          const idx = state.processingSteps.findIndex(
            (s) => s.stage === event.stage && s.label === event.label
          );
          const nextStep: AdminAiProcessingStep = {
            stage: event.stage,
            label: event.label,
            status: event.status,
            timestamp: event.timestamp,
          };
          if (idx >= 0) {
            const copy = [...state.processingSteps];
            copy[idx] = nextStep;
            return { processingSteps: copy };
          }
          return { processingSteps: [...state.processingSteps, nextStep] };
        });
      });
    } catch {
      // Socket listener optional in headless/unit tests
    }

    try {
      const { conversationId, activeMode, activeProvider } = get();
      const res = await adminAiApi.chat(
        {
          message: userMsg.content,
          conversationId: conversationId || undefined,
          mode: activeMode,
          provider: activeProvider,
          context: routeContext,
          attachments: currentAttachments,
        },
        { signal: activeChatAbortController.signal }
      );

      if (res?.data) {
        const returnedConvId = res.data.conversationId;
        const assistantMsg: AdminAiMessage = {
          role: 'assistant',
          content: res.data.message || '',
          cardType: res.data.cardType as any,
          cardData: res.data.cardData,
          chartCardType: res.data.chartCardType ?? null,
          chartData: res.data.chartData ?? null,
          actionProposal: res.data.actionProposal,
          toolCalls: res.data.toolCalls,
          providerUsed: res.data.providerUsed,
          providerModel: res.data.providerModel,
          latencyMs: res.data.latencyMs,
          fallbackUsed: res.data.fallbackUsed,
          createdAt: new Date().toISOString(),
        };

        set((state) => ({
          conversationId: returnedConvId,
          messages: [...state.messages, assistantMsg],
        }));
      }
    } catch (err: any) {
      if (err?.name === 'AbortError' || String(err?.message || '').toLowerCase().includes('aborted')) {
        set((state) => ({
          messages: [
            ...state.messages,
            {
              role: 'assistant',
              content: 'Đã dừng xử lý yêu cầu theo lệnh của bạn.',
              cardType: 'none',
              createdAt: new Date().toISOString(),
            },
          ],
        }));
        return;
      }
      const friendlyError = formatAiProviderError(err?.message);
      const errorMsg: AdminAiMessage = {
        role: 'assistant',
        content: `⚠️ **Lỗi xử lý:** ${friendlyError}`,
        cardType: 'none',
        isError: true,
        retryPrompt: userMsg.content,
        createdAt: new Date().toISOString(),
      };
      set((state) => ({
        messages: [...state.messages, errorMsg],
        error: friendlyError,
      }));
    } finally {
      if (unsubProgress) {
        try {
          unsubProgress();
        } catch {
          // ignore
        }
      }
      activeChatAbortController = null;
      chatInFlightLock = false;
      set({ isLoading: false });
    }
  },

  retryMessage: async (prompt: string, routeContext = {}) => {
    if (!prompt?.trim() || get().isLoading) return;
    await get().sendMessage(prompt, routeContext);
  },

  confirmAction: async (actionProposal: any) => {
    set({ isLoading: true });
    try {
      const res = await adminAiApi.confirmAction({
        actionId: actionProposal.actionId,
        confirmationToken: actionProposal.confirmationToken,
        payload: actionProposal.payload,
        actionType: actionProposal.actionType,
      });

      if (res?.data?.success) {
        const resultData = res.data.result;
        set((state) => ({
          messages: state.messages.map((m): AdminAiMessage => {
            if (m.actionProposal && m.actionProposal.actionId === actionProposal.actionId) {
              return {
                ...m,
                cardType: 'confirmation_required',
                actionProposal: {
                  ...m.actionProposal,
                  status: 'confirmed',
                },
                cardData: { ...m.cardData, status: 'confirmed', result: resultData },
              };
            }
            return m;
          }),
        }));
        return true;
      }
      return false;
    } catch (err: any) {
      set({ error: err.message || 'Lỗi khi thực hiện xác nhận' });
      return false;
    } finally {
      set({ isLoading: false });
    }
  },

  cancelAction: async (actionId: string) => {
    set({ isLoading: true });
    try {
    await adminAiApi.cancelAction(actionId);
    set((state) => ({
      messages: state.messages.map((m): AdminAiMessage => {
        if (m.actionProposal?.actionId === actionId || m.cardData?.actionId === actionId) {
          return {
            ...m,
            cardData: { ...m.cardData, status: 'cancelled' },
            actionProposal: m.actionProposal ? { ...m.actionProposal, status: 'cancelled' } : undefined,
          };
        }
        return m;
      }),
    }));
    return true;
    } catch (err: any) { set({ error: err.message || 'Không thể hủy xác nhận' }); return false; }
    finally { set({ isLoading: false }); }
  },

  regenerateImage: async (cardData: any) => {
    if (get().isLoading) return;
    set({ isLoading: true, error: null });
    try {
      const { conversationId, activeProvider } = get();
      const params = cardData?.promptParams || {};
      const res: any = await adminAiApi.generateImage({
        prompt: params.visualDirection || cardData?.name || '',
        mode: 'IMAGE_GENERATION',
        regenerate: true,
        campaign: params.campaign || '',
        productCategory: params.productCategory || '',
        productIdentity: params.productIdentity || '',
        occasion: params.occasion || '',
        artDirection: params.artDirection || '',
        colorPalette: params.colorPalette || '',
        aspectRatio: params.aspectRatio || '',
        title: params.title || '',
        subtitle: params.subtitle || '',
        discountText: params.discountText || '',
        style: params.style || 'editorial_neutral',
        preset: params.preset || cardData?.preset || 'instagram_portrait',
        provider: params.requestedProvider || activeProvider || 'auto',
        conversationId,
      });

      const payload = res?.data;
      if (res?.success && payload?.generationStatus === 'COMPLETED' && payload?.imageUrl) {
        set((state) => ({
          messages: [
            ...state.messages,
            {
              role: 'assistant',
              content: '',
              cardType: 'poster_preview',
              cardData: payload,
              createdAt: new Date().toISOString(),
            },
          ],
        }));
      } else {
        const errMsg = formatAiProviderError(payload?.errorMessage || res?.message);
        set((state) => ({
          messages: [
            ...state.messages,
            {
              role: 'assistant',
              content: `Không thể tạo ảnh: ${errMsg}`,
              cardType: 'image_error',
              cardData: payload || { generationStatus: 'FAILED', errorMessage: errMsg },
              createdAt: new Date().toISOString(),
            },
          ],
        }));
      }
    } catch (err: any) {
      const friendlyError = formatAiProviderError(err?.message);
      set((state) => ({
        messages: [
          ...state.messages,
          {
            role: 'assistant',
            content: `Không thể tạo ảnh: ${friendlyError}`,
            cardType: 'image_error',
            cardData: { generationStatus: 'FAILED', errorMessage: friendlyError },
            createdAt: new Date().toISOString(),
          },
        ],
      }));
    } finally {
      set({ isLoading: false });
    }
  },

  fetchInsights: async () => {
    set({ isScanningInsights: true });
    try {
      const res = await adminAiApi.getInsights();
      if (res?.data?.insights) {
        set({ insights: res.data.insights });
      }
    } catch {
      // Handled silently
    } finally {
      set({ isScanningInsights: false });
    }
  },

  loadSettings: async () => {
    set({ isSettingsLoading: true });
    try {
      const res = await adminAiApi.getSettings();
      if (res?.data) {
        set({ settingsData: res.data });
      }
    } catch (err: any) {
      console.warn('Failed to load AI settings:', err.message);
    } finally {
      set({ isSettingsLoading: false });
    }
  },

  testConnection: async (providerId: string) => {
    try {
      const res = await adminAiApi.testConnection(providerId);
      return res?.data;
    } catch (err: any) {
      return { success: false, status: 'UNAVAILABLE', message: err.message };
    }
  },

  updateSettings: async (payload: any) => {
    try {
      const res = await adminAiApi.updateSettings(payload);
      if (res?.data) {
        await get().loadSettings();
        return true;
      }
      return false;
    } catch {
      return false;
    }
  },
}));
