import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { HORIZONTAL_CATEGORIES, PinnedCategoryHorizontalSection } from '@/pages/Home/components/PinnedCategoryHorizontalSection';

vi.mock('@/shared/motion', () => ({
  MaskHeading: ({ as: Tag = 'h2', lines, ...props }: any) => <Tag {...props}>{lines.join(' ')}</Tag>,
}));

vi.mock('gsap', () => ({
  gsap: {
    registerPlugin: vi.fn(),
    matchMedia: () => ({ add: vi.fn(), revert: vi.fn() }),
  },
}));

vi.mock('gsap/ScrollTrigger', () => ({
  ScrollTrigger: { sort: vi.fn(), refresh: vi.fn() },
}));

describe('PinnedCategoryHorizontalSection', () => {
  it('preserves all six category labels and links plus the all-products card', () => {
    render(
      <MemoryRouter>
        <PinnedCategoryHorizontalSection />
      </MemoryRouter>
    );

    expect(HORIZONTAL_CATEGORIES).toHaveLength(6);
    for (const category of HORIZONTAL_CATEGORIES) {
      const link = screen.getByTestId(`category-card-${category.id}`);
      expect(link).toHaveAttribute('href', category.href);
      expect(link).toHaveTextContent(category.label);
      expect(link).toHaveTextContent(category.num);
    }
    expect(screen.getByTestId('category-card-view-all')).toHaveAttribute('href', '/products');
    expect(screen.getByTestId('category-active-counter')).toHaveTextContent('01 / 06');
  });

  it('uses fixed image dimensions and only eagerly loads the first category image', () => {
    render(
      <MemoryRouter>
        <PinnedCategoryHorizontalSection />
      </MemoryRouter>
    );

    const images = screen.getAllByRole('img');
    expect(images).toHaveLength(6);
    expect(images[0]).toHaveAttribute('width', '840');
    expect(images[0]).toHaveAttribute('height', '1120');
    expect(images[0]).toHaveAttribute('loading', 'eager');
    images.slice(1).forEach((image) => expect(image).toHaveAttribute('loading', 'lazy'));
  });
});
