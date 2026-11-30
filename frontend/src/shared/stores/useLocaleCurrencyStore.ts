import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type StoreCurrency = 'VND' | 'USD';
export type StoreLanguage = 'VI' | 'EN';

interface LocaleCurrencyState {
  currency: StoreCurrency;
  language: StoreLanguage;
  setCurrency: (currency: StoreCurrency) => void;
  setLanguage: (language: StoreLanguage) => void;
}

export const useLocaleCurrencyStore = create<LocaleCurrencyState>()(
  persist(
    (set) => ({
      currency: 'VND',
      language: 'VI',
      setCurrency: (currency) => set({ currency }),
      setLanguage: (language) => set({ language }),
    }),
    {
      name: 'atelier_locale_currency',
    }
  )
);
