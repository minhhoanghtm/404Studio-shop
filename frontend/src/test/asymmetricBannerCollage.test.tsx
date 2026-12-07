import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AsymmetricBannerCollage } from '@/pages/Home/components/AsymmetricBannerCollage';

const mockCurtainNavigate = vi.fn();

vi.mock('@/shared/motion', () => ({
  MaskHeading: ({ as: Tag = 'h2', lines, ...props }: any) => <Tag {...props}>{lines.join(' ')}</Tag>,
  MagneticLink: ({ children, to, ...props }: any) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
  RevealImage: ({ src, alt, children, wrapperClassName }: any) => (
    <div className={wrapperClassName}>
      <img src={src} alt={alt} />
      {children}
    </div>
  ),
  ensureGsapSettle: () => () => {},
  useCurtainNavigate: () => mockCurtainNavigate,
}));

vi.mock('@/shared/api', () => ({
  categoriesApi: {
    getCategories: vi.fn(async () => ({
      data: [
        { _id: '1', name: 'Áo Nữ', slug: 'ao-nu' },
        { _id: '2', name: 'Đầm & Váy', slug: 'dam-vay' },
        { _id: '3', name: 'Áo Nam', slug: 'ao-nam' },
        { _id: '4', name: 'Túi & Ba lô', slug: 'tui-and-ba-lo' },
      ],
    })),
  },
}));

describe('AsymmetricBannerCollage (Tuyển tập mùa mới)', () => {
  it('renders editorial header, 3 asymmetric cards, real category links, and Curtain navigation', async () => {
    render(
      <MemoryRouter>
        <AsymmetricBannerCollage />
      </MemoryRouter>
    );

    expect(screen.getByText('BỘ SƯU TẬP ĐẶC BIỆT')).toBeInTheDocument();
    expect(screen.getByText('Tuyển tập mùa mới')).toBeInTheDocument();
    expect(screen.getByText('Khám phá bộ sưu tập').closest('a')).toHaveAttribute('href', '/collections');

    const womenCard = screen.getByTestId('collection-card-women');
    const menCard = screen.getByTestId('collection-card-men');
    const leatherCard = screen.getByTestId('collection-card-leather');

    await waitFor(() => {
      expect(womenCard).toHaveAttribute('href', '/products?category=ao-nu%2Cdam-vay');
      expect(menCard).toHaveAttribute('href', '/products?category=ao-nam');
      expect(leatherCard).toHaveAttribute('href', '/products?category=tui-and-ba-lo');
    });

    fireEvent.click(womenCard);
    expect(mockCurtainNavigate).toHaveBeenCalledWith('/products?category=ao-nu%2Cdam-vay');
  });
});
