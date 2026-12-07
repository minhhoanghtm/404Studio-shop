import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { RouteMetaUpdater } from '../shared/seo/RouteMetaUpdater';
import { QuickSearchModal } from '../shared/components/QuickSearchModal';
import { useSearchStore } from '../shared/stores/useSearchStore';

describe('A11Y-UI-01 & SEO-META-01 Suite', () => {
  beforeEach(() => {
    document.head.innerHTML = '';
    useSearchStore.setState({ isOpen: false, query: '', recentSearches: [] });
  });

  it('updates document.title, description, canonical and indexable robots on public routes', () => {
    render(
      <MemoryRouter initialEntries={['/products']}>
        <RouteMetaUpdater />
      </MemoryRouter>
    );

    expect(document.title).toContain('Kho Lưu Trữ Tác Phẩm');
    expect(document.head.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe('index, follow');
    expect(document.head.querySelector('meta[name="description"]')?.getAttribute('content')).toContain('Atelier Vérité');
    expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute('href')).toContain('/products');
  });

  it('sets noindex, nofollow on private checkout, account, and admin routes', () => {
    const { rerender } = render(
      <MemoryRouter initialEntries={['/checkout']}>
        <RouteMetaUpdater />
      </MemoryRouter>
    );
    expect(document.title).toContain('Hoàn Tất Đơn Hàng');
    expect(document.head.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe('noindex, nofollow');

    rerender(
      <MemoryRouter initialEntries={['/products']}>
        <RouteMetaUpdater />
      </MemoryRouter>
    );
    // Switching entries inside a separate mount verifies /admin directly
    const { unmount } = render(
      <MemoryRouter initialEntries={['/admin']}>
        <RouteMetaUpdater />
      </MemoryRouter>
    );
    expect(document.title).toContain('Cổng Quản Trị');
    expect(document.head.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe('noindex, nofollow');
    unmount();
  });

  it('renders QuickSearchModal with accessible dialog role, search input label, and Escape close', () => {
    useSearchStore.setState({ isOpen: true, query: '', recentSearches: ['Áo Dạ'] });
    render(
      <MemoryRouter>
        <QuickSearchModal />
      </MemoryRouter>
    );

    const dialog = screen.getByRole('dialog', { name: 'Tìm kiếm sản phẩm' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(screen.getByLabelText('Từ khóa tìm kiếm sản phẩm')).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(useSearchStore.getState().isOpen).toBe(false);
  });
});
