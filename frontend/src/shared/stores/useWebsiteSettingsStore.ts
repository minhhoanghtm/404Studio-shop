import { create } from 'zustand';
import { api } from '../api/client';

interface WebsiteSettingsState {
  maintenanceMode: boolean;
  maintenanceMessage: string;
  maintenanceUntil: string | null;
  siteName: string;
  siteDescription: string;
  logoUrl: string;
  faviconUrl: string;
  hotline: string;
  email: string;
  address: string;
  workingHours: string;
  homeContent: Record<string, any>;
  metaTitle: string;
  metaDescription: string;
  isLoaded: boolean;
  fetchSettings: () => Promise<void>;
  applySettingsPayload: (data: any) => void;
  setMaintenanceState: (mode: boolean, message?: string, until?: string | null) => void;
  initSocketListener: () => () => void;
}

const DEFAULT_MAINTENANCE_MSG =
  'Hệ thống đang được nâng cấp để mang đến trải nghiệm tốt hơn. Quý khách vui lòng quay lại sau ít phút.';

export const useWebsiteSettingsStore = create<WebsiteSettingsState>((set) => ({
  maintenanceMode: false,
  maintenanceMessage: DEFAULT_MAINTENANCE_MSG,
  maintenanceUntil: null,
  siteName: 'Atelier Vérité',
  siteDescription: '',
  logoUrl: '',
  faviconUrl: '',
  hotline: '',
  email: '',
  address: '',
  workingHours: '',
  homeContent: {},
  metaTitle: '',
  metaDescription: '',
  isLoaded: false,

  applySettingsPayload: (data: any) => {
    if (!data || typeof data !== 'object') return;
    const sys = data.system;
    const general = data.general;
    const seo = data.seo;
    set((state) => ({
      maintenanceMode: sys?.maintenanceMode !== undefined ? Boolean(sys.maintenanceMode) : state.maintenanceMode,
      maintenanceMessage: sys?.maintenanceMessage !== undefined ? (sys.maintenanceMessage || DEFAULT_MAINTENANCE_MSG) : state.maintenanceMessage,
      maintenanceUntil: sys?.maintenanceUntil !== undefined ? (sys.maintenanceUntil || null) : state.maintenanceUntil,
      siteName: general?.siteName !== undefined ? (String(general.siteName).trim() || 'Atelier Vérité') : state.siteName,
      siteDescription: general?.siteDescription !== undefined ? String(general.siteDescription || '').trim() : state.siteDescription,
      logoUrl: general?.logoUrl !== undefined ? String(general.logoUrl || '').trim() : state.logoUrl,
      faviconUrl: general?.faviconUrl !== undefined ? String(general.faviconUrl || '').trim() : state.faviconUrl,
      hotline: general?.hotline !== undefined ? String(general.hotline || '') : state.hotline,
      email: general?.email !== undefined ? String(general.email || '') : state.email,
      address: general?.address !== undefined ? String(general.address || '').trim() : state.address,
      workingHours: general?.workingHours !== undefined ? String(general.workingHours || '').trim() : state.workingHours,
      homeContent: data.homeContent !== undefined && typeof data.homeContent === 'object' ? (data.homeContent || {}) : state.homeContent,
      metaTitle: seo?.metaTitle !== undefined ? String(seo.metaTitle || '').trim() : state.metaTitle,
      metaDescription: seo?.metaDescription !== undefined ? String(seo.metaDescription || '').trim() : state.metaDescription,
      isLoaded: true,
    }));
  },

  fetchSettings: async () => {
    try {
      const res: any = await api.get('/settings');
      const data = res?.data || res;
      const sys = data?.system;
      const general = data?.general;
      const seo = data?.seo;

      set({
        maintenanceMode: Boolean(sys?.maintenanceMode),
        maintenanceMessage: sys?.maintenanceMessage || DEFAULT_MAINTENANCE_MSG,
        maintenanceUntil: sys?.maintenanceUntil || null,
        siteName: String(general?.siteName || '').trim() || 'Atelier Vérité',
        siteDescription: String(general?.siteDescription || '').trim(),
        logoUrl: String(general?.logoUrl || '').trim(),
        faviconUrl: String(general?.faviconUrl || '').trim(),
        hotline: general?.hotline || '',
        email: general?.email || '',
        address: String(general?.address || '').trim(),
        workingHours: String(general?.workingHours || '').trim(),
        homeContent: data?.homeContent && typeof data.homeContent === 'object' ? data.homeContent : {},
        metaTitle: String(seo?.metaTitle || '').trim(),
        metaDescription: String(seo?.metaDescription || '').trim(),
        isLoaded: true,
      });
    } catch {
      // In case /settings fails or backend is unreachable
      set({ isLoaded: true });
    }
  },

  setMaintenanceState: (mode: boolean, message?: string, until?: string | null) => {
    set((state) => ({
      maintenanceMode: mode,
      maintenanceMessage: message !== undefined ? message : state.maintenanceMessage,
      maintenanceUntil: until !== undefined ? until : state.maintenanceUntil,
    }));
  },

  initSocketListener: () => {
    let disposed = false;
    let detach: (() => void) | null = null;

    void import('../services/socketService')
      .then(({ socketService }) => {
        if (disposed) return;
        const socket = socketService.connect();
        const onSettingsUpdated = (data: any) => {
          useWebsiteSettingsStore.getState().applySettingsPayload(data);
        };

        socket.on('settings:updated', onSettingsUpdated);
        detach = () => {
          socket.off('settings:updated', onSettingsUpdated);
        };
      })
      .catch(() => {});

    return () => {
      disposed = true;
      detach?.();
    };
  },
}));
