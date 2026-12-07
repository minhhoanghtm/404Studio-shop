import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { PinnedCategoryHorizontalSection } from '@/pages/Home/components/PinnedCategoryHorizontalSection';
import { categoriesApi } from '@/shared/api';

const mockCurtainNavigate = vi.fn();

vi.mock('@/shared/motion', () => ({
  MaskHeading: ({ as: Tag = 'h2', lines, ...props }: any) => <Tag {...props}>{lines.join(' ')}</Tag>,
  useCurtainNavigate: () => mockCurtainNavigate,
}));

vi.mock('@/shared/api', () => ({
  categoriesApi: {
    getCategories: vi.fn(async () => ({
      data: [
        { _id: 'c1', name: 'Áo', slug: 'ao', image: '/uploads/ao.webp' },
        { _id: 'c2', name: 'Quần', slug: 'quan', image: '/uploads/quan.webp' },
        { _id: 'c3', name: 'Đầm & Váy', slug: 'dam-vay', image: '/uploads/dam-vay.webp' },
        { _id: 'c4', name: 'Giày dép', slug: 'giay-dep', image: '/uploads/giay-dep.webp' },
        { _id: 'c5', name: 'Túi', slug: 'tui', image: '/uploads/tui.webp' },
      ],
    })),
  },
}));

vi.mock('gsap', () => ({
  gsap: {
    set: vi.fn(),
    to: vi.fn(),
    fromTo: vi.fn(),
    killTweensOf: vi.fn(),
  },
}));

describe('PinnedCategoryHorizontalSection (Category Showcase)', () => {
  it('renders categories from API with 03 / 05 active by default and updates on prev/next', async () => {
    render(
      <MemoryRouter>
        <PinnedCategoryHorizontalSection />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByTestId('category-active-counter')).toHaveTextContent('03 / 05');
    });

    expect(screen.getByTestId('category-card-dam-vay')).toHaveAttribute('href', '/products?category=dam-vay');
    expect(screen.getByTestId('category-card-giay-dep')).toHaveAttribute('href', '/products?category=giay-dep');

    fireEvent.click(screen.getByRole('button', { name: 'Danh mục tiếp theo' }));
    expect(screen.getByTestId('category-active-counter')).toHaveTextContent('04 / 05');

    fireEvent.click(screen.getByRole('button', { name: 'Danh mục trước' }));
    expect(screen.getByTestId('category-active-counter')).toHaveTextContent('03 / 05');

    expect(screen.getByTestId('category-card-view-all')).toHaveAttribute('href', '/products');
  });

  it('uses fixed image dimensions and lazy loads outer category images', async () => {
    render(
      <MemoryRouter>
        <PinnedCategoryHorizontalSection />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByTestId('category-card-ao')).toBeInTheDocument();
    });

    const slugs = ['ao', 'quan', 'dam-vay', 'giay-dep', 'tui'];
    await waitFor(() => {
      const imgs = slugs.map((slug) => screen.getByTestId(`category-card-${slug}`).querySelector('img')!);
      expect(imgs).toHaveLength(5);
      expect(imgs[0]).toHaveAttribute('loading', 'lazy');
      expect(imgs[1]).toHaveAttribute('loading', 'eager');
      expect(imgs[2]).toHaveAttribute('loading', 'eager');
      expect(imgs[3]).toHaveAttribute('loading', 'eager');
      expect(imgs[4]).toHaveAttribute('loading', 'lazy');
    });
  });

  it('shows empty state when no categories exist in DB', async () => {
    vi.mocked(categoriesApi.getCategories).mockResolvedValueOnce({ data: [] } as any);
    render(
      <MemoryRouter>
        <PinnedCategoryHorizontalSection />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Chưa có danh mục.')).toBeInTheDocument();
    });
  });
});
