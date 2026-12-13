export interface HeaderSubmenuLink {
  label: string;
  labelEn?: string;
  href: string;
}

export interface HeaderMenuItem {
  id: string;
  label: string;
  labelEn?: string;
  href: string;
  order: number;
  visible: boolean;
  hasSubmenu?: boolean;
  showSaleDot?: boolean;
  children?: HeaderSubmenuLink[];
}

export interface HeaderMenuConfig {
  showCollectionsSubmenu: boolean;
  featuredCollectionSlug?: string;
  items: HeaderMenuItem[];
}

export interface AboutContentConfig {
  heroTitle?: string;
  heroTitleEn?: string;
  heroImage?: string;
  storyHeading?: string;
  storyBody?: string;
  pillars?: Array<{ title: string; description: string }>;
  craftHeading?: string;
  craftBody?: string;
  commitmentReturn?: string;
  commitmentShipping?: string;
  mapEmbedUrl?: string;
}

export const DEFAULT_HEADER_MENU_ITEMS: HeaderMenuItem[] = [
  {
    id: 'collections',
    label: 'BỘ SƯU TẬP',
    labelEn: 'COLLECTIONS',
    href: '/collections',
    order: 1,
    visible: true,
    hasSubmenu: true,
  },
  {
    id: 'sale',
    label: 'SALE',
    labelEn: 'SALE',
    href: '/sale',
    order: 2,
    visible: true,
    showSaleDot: true,
  },
  {
    id: 'vouchers',
    label: 'VOUCHER',
    labelEn: 'VOUCHER',
    href: '/vouchers',
    order: 3,
    visible: true,
  },
  {
    id: 'about',
    label: 'VỀ CHÚNG TÔI',
    labelEn: 'ABOUT US',
    href: '/about',
    order: 4,
    visible: true,
  },
];

export const DEFAULT_HEADER_MENU_CONFIG: HeaderMenuConfig = {
  showCollectionsSubmenu: true,
  featuredCollectionSlug: '',
  items: DEFAULT_HEADER_MENU_ITEMS,
};

export function hasSavedHeaderMenu(homeContent: Record<string, any> | undefined | null): boolean {
  const saved = homeContent?.headerMenu;
  return Boolean(saved && Array.isArray(saved.items) && saved.items.length > 0);
}

export function resolveHeaderMenuConfig(homeContent: Record<string, any> | undefined | null): HeaderMenuConfig {
  const saved = homeContent?.headerMenu;
  if (saved && Array.isArray(saved.items) && saved.items.length > 0) {
    const normalizedItems: HeaderMenuItem[] = saved.items
      .map((item: any, index: number) => ({
        id: String(item.id || `nav-${index + 1}`),
        label: String(item.label || '').trim() || 'Mục menu',
        labelEn: item.labelEn ? String(item.labelEn).trim() : undefined,
        href: String(item.href || '/').trim() || '/',
        order: Number.isFinite(Number(item.order)) ? Number(item.order) : index + 1,
        visible: item.visible !== false,
        hasSubmenu: Boolean(item.hasSubmenu),
        showSaleDot: Boolean(item.showSaleDot),
        children: Array.isArray(item.children) ? item.children : undefined,
      }))
      .sort((a: HeaderMenuItem, b: HeaderMenuItem) => a.order - b.order);

    return {
      showCollectionsSubmenu: saved.showCollectionsSubmenu !== false,
      featuredCollectionSlug: typeof saved.featuredCollectionSlug === 'string' ? saved.featuredCollectionSlug : '',
      items: normalizedItems,
    };
  }

  return DEFAULT_HEADER_MENU_CONFIG;
}

export function getLocalizedMenuLabel(item: { label: string; labelEn?: string }, language: 'VI' | 'EN'): string {
  if (language === 'EN' && item.labelEn) return item.labelEn;
  return item.label;
}
