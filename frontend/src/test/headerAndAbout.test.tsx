import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { Header } from '../shared/components/Header';
import { AboutPage } from '../pages/About/AboutPage';
import { useWebsiteSettingsStore } from '../shared/stores/useWebsiteSettingsStore';
import { resolveHeaderMenuConfig, DEFAULT_HEADER_MENU_ITEMS } from '../shared/config/headerMenu';

const mockGetCategories = vi.fn();
const mockGetCollections = vi.fn();
const mockGetActiveSale = vi.fn();
const mockGetProducts = vi.fn();

vi.mock('../shared/api', () => ({
  categoriesApi: {
    getCategories: (...args: any[]) => mockGetCategories(...args),
  },
  collectionsApi: {
    getCollections: (...args: any[]) => mockGetCollections(...args),
  },
  salesApi: {
    getActiveSale: (...args: any[]) => mockGetActiveSale(...args),
  },
  productsApi: {
    getProducts: (...args: any[]) => mockGetProducts(...args),
  },
}));

vi.mock('../shared/hooks/useDynamicCMSPage', () => ({
  useDynamicCMSPage: () => ({ page: null, sections: [], isDynamic: false, loading: false }),
}));

vi.mock('../shared/hooks/useAuth', () => ({
  useAuth: () => ({ isAuthenticated: false, user: null, logout: vi.fn() }),
}));

describe('Header 4-item navigation & config', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useWebsiteSettingsStore.setState({
      siteName: 'ATELIER VÉRITÉ',
      siteDescription: '',
      logoUrl: '',
      hotline: '',
      email: '',
      address: '',
      workingHours: '',
      homeContent: {},
      isLoaded: true,
    });
    mockGetCategories.mockResolvedValue({
      data: Array.from({ length: 10 }, (_, idx) => ({
        _id: `cat-${idx + 1}`,
        name: `Danh mục ${idx + 1}`,
        slug: `danh-muc-${idx + 1}`,
      })),
    });
    mockGetCollections.mockResolvedValue({
      data: [{ slug: 'noir-absolu', title: 'Noir Absolu', season: 'FW', year: '2026', heroImage: '/assets/atelier/hero-editorial-1.webp' }],
    });
    mockGetActiveSale.mockResolvedValue({ data: { campaign: null, products: [] } });
    mockGetProducts.mockResolvedValue({ data: [] });
  });

  it('renders exactly 4 default items in order and hides NAM/NỮ/BLOG', async () => {
    render(
      <MemoryRouter>
        <Header />
      </MemoryRouter>
    );

    const nav = screen.getByRole('navigation', { name: 'Điều hướng chính' });
    const links = Array.from(nav.querySelectorAll('a'));
    expect(links.map((a) => a.textContent?.trim())).toEqual([
      'BỘ SƯU TẬP',
      'SALE',
      'VOUCHER',
      'VỀ CHÚNG TÔI',
    ]);
    expect(screen.queryByTestId('header-sale-active-dot')).not.toBeInTheDocument();
  });

  it('shows SALE dot only when active sale campaign exists', async () => {
    mockGetActiveSale.mockResolvedValue({
      data: { campaign: { _id: 'sale-1', name: 'Flash Sale' }, products: [] },
    });

    render(
      <MemoryRouter>
        <Header />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByTestId('header-sale-active-dot')).toBeInTheDocument();
    });
  });

  it('supports keyboard ArrowDown & Escape on BỘ SƯU TẬP mega menu when enabled', async () => {
    render(
      <MemoryRouter>
        <Header />
      </MemoryRouter>
    );

    const nav = screen.getByRole('navigation', { name: 'Điều hướng chính' });
    const collectionsLink = nav.querySelector('a[href="/collections"]') as HTMLElement;
    expect(collectionsLink).toHaveAttribute('aria-expanded', 'false');

    fireEvent.keyDown(collectionsLink, { key: 'ArrowDown' });

    await waitFor(() => {
      expect(collectionsLink).toHaveAttribute('aria-expanded', 'true');
      expect(screen.getByText('Tất cả sản phẩm')).toBeInTheDocument();
      expect(screen.getByText('Hàng mới về')).toBeInTheDocument();
      expect(screen.getByText('Danh mục 8')).toBeInTheDocument();
      expect(screen.queryByText('Danh mục 9')).not.toBeInTheDocument();
      expect(screen.getByText('Nam')).toBeInTheDocument();
      expect(screen.getByText('Nữ')).toBeInTheDocument();
      expect(screen.getByText('Unisex')).toBeInTheDocument();
    });

    fireEvent.keyDown(collectionsLink, { key: 'Escape' });
    expect(collectionsLink).toHaveAttribute('aria-expanded', 'false');
  });

  it('turns BỘ SƯU TẬP into a plain link when showCollectionsSubmenu is false', () => {
    useWebsiteSettingsStore.setState({
      homeContent: {
        headerMenu: {
          showCollectionsSubmenu: false,
          items: DEFAULT_HEADER_MENU_ITEMS,
        },
      },
    });

    render(
      <MemoryRouter>
        <Header />
      </MemoryRouter>
    );

    const nav = screen.getByRole('navigation', { name: 'Điều hướng chính' });
    const collectionsLink = nav.querySelector('a[href="/collections"]') as HTMLElement;
    expect(collectionsLink).not.toHaveAttribute('aria-expanded');
    fireEvent.keyDown(collectionsLink, { key: 'ArrowDown' });
    expect(screen.queryByRole('region', { name: /Menu con/i })).not.toBeInTheDocument();
  });

  it('preserves saved custom menu configuration without overwriting', () => {
    const resolved = resolveHeaderMenuConfig({
      headerMenu: {
        showCollectionsSubmenu: true,
        items: [
          { id: 'custom-1', label: 'TÙY CHỈNH 1', href: '/products', order: 1, visible: true },
          { id: 'custom-2', label: 'TÙY CHỈNH 2', href: '/about', order: 2, visible: true },
        ],
      },
    });
    expect(resolved.items.map((i) => i.label)).toEqual(['TÙY CHỈNH 1', 'TÙY CHỈNH 2']);

    useWebsiteSettingsStore.setState({
      homeContent: {
        headerMenu: resolved,
      },
    });

    render(
      <MemoryRouter>
        <Header />
      </MemoryRouter>
    );

    const nav = screen.getByRole('navigation', { name: 'Điều hướng chính' });
    const links = Array.from(nav.querySelectorAll('a'));
    expect(links.map((a) => a.textContent?.trim())).toEqual(['TÙY CHỈNH 1', 'TÙY CHỈNH 2']);
  });

  it('opens mobile drawer with 4 items, accordion, and shortcuts', async () => {
    render(
      <MemoryRouter>
        <Header />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: 'Mở bảng điều hướng' }));
    const dialog = await screen.findByRole('dialog', { name: 'Menu điều hướng' });
    expect(dialog).toBeInTheDocument();
    expect(dialog).toHaveTextContent('Tất cả sản phẩm');
    expect(dialog).toHaveTextContent('Tạp chí');

    const expandBtn = screen.getByRole('button', { name: 'Mở rộng danh mục BỘ SƯU TẬP' });
    fireEvent.click(expandBtn);
    expect(expandBtn).toHaveAttribute('aria-expanded', 'true');
  });
});

describe('AboutPage (/about)', () => {
  it('renders [Điền nội dung] markers cleanly when brand fields are missing', () => {
    useWebsiteSettingsStore.setState({
      siteName: 'ATELIER VÉRITÉ',
      siteDescription: '',
      address: '',
      email: '',
      hotline: '',
      workingHours: '',
      homeContent: {},
    });

    render(
      <MemoryRouter>
        <AboutPage />
      </MemoryRouter>
    );

    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Về ATELIER VÉRITÉ');
    expect(screen.getAllByText(/\[Điền nội dung/).length).toBeGreaterThanOrEqual(4);
    expect(screen.getByText(/07 ngày/i)).toBeInTheDocument();
  });

  it('renders real contact info from WebsiteSettings when present', () => {
    useWebsiteSettingsStore.setState({
      siteName: 'ATELIER VÉRITÉ',
      siteDescription: 'Thương hiệu thời trang thiết kế.',
      address: '88 Đồng Khởi, Quận 1, TP.HCM',
      email: 'atelier@404studio.vn',
      hotline: '1900 404 000',
      workingHours: '09:00 - 21:30',
      homeContent: {},
    });

    render(
      <MemoryRouter>
        <AboutPage />
      </MemoryRouter>
    );

    expect(screen.getByText('88 Đồng Khởi, Quận 1, TP.HCM')).toBeInTheDocument();
    expect(screen.getByText('atelier@404studio.vn')).toBeInTheDocument();
    expect(screen.getByText('1900 404 000')).toBeInTheDocument();
    expect(screen.getByText('09:00 - 21:30')).toBeInTheDocument();
  });
});
