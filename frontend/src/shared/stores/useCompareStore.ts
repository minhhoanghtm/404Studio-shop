import { create } from 'zustand';

export interface CompareProductItem {
  id: string;
  slug: string;
  name: string;
  price: number;
  image?: string;
}

const STORAGE_KEY = 'atelier_ai_compare_items';

function loadInitialItems(): CompareProductItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.slice(0, 3) : [];
  } catch {
    return [];
  }
}

function saveItems(items: CompareProductItem[]) {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Ignore quota errors
  }
}

interface CompareState {
  items: CompareProductItem[];
  isModalOpen: boolean;
  toggleProduct: (product: CompareProductItem) => 'added' | 'removed' | 'limit';
  removeProduct: (id: string) => void;
  clearAll: () => void;
  isSelected: (id: string) => boolean;
  openModal: () => void;
  closeModal: () => void;
}

export const useCompareStore = create<CompareState>((set, get) => ({
  items: loadInitialItems(),
  isModalOpen: false,

  toggleProduct: (product) => {
    const current = get().items;
    const exists = current.some((p) => p.id === product.id);
    if (exists) {
      const next = current.filter((p) => p.id !== product.id);
      saveItems(next);
      set({ items: next });
      return 'removed';
    }
    if (current.length >= 3) {
      return 'limit';
    }
    const next = [...current, product];
    saveItems(next);
    set({ items: next });
    return 'added';
  },

  removeProduct: (id) => {
    const next = get().items.filter((p) => p.id !== id);
    saveItems(next);
    set({ items: next, isModalOpen: next.length < 2 ? false : get().isModalOpen });
  },

  clearAll: () => {
    saveItems([]);
    set({ items: [], isModalOpen: false });
  },

  isSelected: (id) => get().items.some((p) => p.id === id),

  openModal: () => {
    if (get().items.length >= 2) {
      set({ isModalOpen: true });
    }
  },

  closeModal: () => set({ isModalOpen: false }),
}));
