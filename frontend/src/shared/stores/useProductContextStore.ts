import { create } from 'zustand';

export interface CurrentProductContext {
  id: string;
  slug: string;
  name: string;
  price?: number;
  category?: string;
  rating?: number;
  reviewCount?: number;
  image?: string;
}

export interface PendingAiPrompt {
  prompt: string;
  autoSend: boolean;
  nonce: number;
}

interface ProductContextState {
  currentProduct: CurrentProductContext | null;
  pendingAiPrompt: PendingAiPrompt | null;
  setCurrentProduct: (product: CurrentProductContext | null) => void;
  clearCurrentProduct: () => void;
  queueAiPrompt: (prompt: string, autoSend?: boolean) => void;
  consumePendingAiPrompt: () => PendingAiPrompt | null;
}

export const useProductContextStore = create<ProductContextState>((set, get) => ({
  currentProduct: null,
  pendingAiPrompt: null,

  setCurrentProduct: (product) => set({ currentProduct: product }),
  clearCurrentProduct: () => set({ currentProduct: null }),

  queueAiPrompt: (prompt, autoSend = false) => {
    const trimmed = String(prompt || '').trim();
    if (!trimmed) return;
    set({
      pendingAiPrompt: {
        prompt: trimmed,
        autoSend: Boolean(autoSend),
        nonce: Date.now() + Math.random(),
      },
    });
  },

  consumePendingAiPrompt: () => {
    const current = get().pendingAiPrompt;
    if (current) {
      set({ pendingAiPrompt: null });
    }
    return current;
  },
}));
