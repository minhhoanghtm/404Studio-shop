import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { SaleCountdownSection } from '@/pages/Home/components/SaleCountdownSection';
import { salesApi } from '@/shared/api';
import { useCartStore } from '@/shared/stores/useCartStore';

describe('SaleCountdownSection', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.useFakeTimers({ shouldAdvanceTime: true });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('hides the entire section when GET /sales/active returns no active sale', async () => {
    vi.spyOn(salesApi, 'getActiveSale').mockResolvedValue({
      success: true,
      data: { campaign: null, products: [], serverTime: new Date().toISOString() },
    } as any);

    const { container } = render(
      <MemoryRouter>
        <SaleCountdownSection />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(container.querySelector('[data-testid="section-sale-countdown"]')).toBeNull();
    });
  });

  it('renders 4-unit countdown, low-stock bar, quick-add, and fades out gracefully on expiry', async () => {
    const serverNow = new Date('2026-12-03T10:00:00.000Z');
    const saleEndAt = new Date('2026-12-03T10:00:05.000Z'); // 5 seconds remaining

    const getActiveSpy = vi
      .spyOn(salesApi, 'getActiveSale')
      .mockResolvedValueOnce({
        success: true,
        data: {
          serverTime: serverNow.toISOString(),
          campaign: {
            _id: 'camp-1',
            id: 'camp-1',
            name: 'Ưu đãi giới hạn',
            slug: 'uu-dai-gioi-han',
            description: 'Thiết kế lưu trữ trong thời gian ngắn.',
            status: 'active',
            saleStartAt: new Date('2026-12-03T09:00:00.000Z').toISOString(),
            saleEndAt: saleEndAt.toISOString(),
          },
          products: [
            {
              productId: 'prod-1',
              _id: 'prod-1',
              name: 'Áo Khoác Bomber Unisex',
              slug: 'ao-khoac-bomber-unisex',
              image: 'https://images.unsplash.com/photo-1591047139829-d91aecb6caea?w=600',
              price: 1000000,
              salePrice: 600000,
              discountPercent: 40,
              saleStock: 4,
              saleStartAt: new Date('2026-12-03T09:00:00.000Z').toISOString(),
              saleEndAt: saleEndAt.toISOString(),
            },
          ],
        },
      } as any)
      .mockResolvedValue({
        success: true,
        data: {
          serverTime: new Date('2026-12-03T10:00:06.000Z').toISOString(),
          campaign: null,
          products: [],
        },
      } as any);

    const addItemSpy = vi.fn().mockResolvedValue(true);
    useCartStore.setState({ addItem: addItemSpy as any });

    const { container } = render(
      <MemoryRouter>
        <SaleCountdownSection />
      </MemoryRouter>
    );

    expect(await screen.findByText('-40%')).toBeInTheDocument();
    expect(screen.getByText('còn 4 sản phẩm')).toBeInTheDocument();
    expect(screen.getByText('Ngày')).toBeInTheDocument();
    expect(screen.getByText('Giờ')).toBeInTheDocument();
    expect(screen.getByText('Phút')).toBeInTheDocument();
    expect(screen.getByText('Giây')).toBeInTheDocument();

    const timer = screen.getByTestId('sale-countdown-clock');
    expect(timer).toHaveAttribute('aria-live', 'off');
    expect(timer.getAttribute('aria-label')).toContain('giây');

    // Quick add adds product with salePrice
    fireEvent.click(screen.getByRole('button', { name: /Thêm nhanh/i }));
    await waitFor(() => {
      expect(addItemSpy).toHaveBeenCalledWith(
        expect.objectContaining({ productId: 'prod-1', price: 600000 })
      );
    });

    // Advance 6 seconds -> countdown reaches 0, re-fetches /sales/active, fades & hides
    await act(async () => {
      vi.advanceTimersByTime(6500);
    });

    await waitFor(() => {
      expect(getActiveSpy).toHaveBeenCalledTimes(2);
    });

    await act(async () => {
      vi.advanceTimersByTime(500);
    });

    await waitFor(() => {
      expect(container.querySelector('[data-testid="section-sale-countdown"]')).toBeNull();
    });
  });

  it('shows "Bắt đầu sau" when saleStartAt is in the future relative to serverTime', async () => {
    const serverNow = new Date('2026-12-03T10:00:00.000Z');
    const saleStartAt = new Date('2026-12-03T11:00:00.000Z');
    const saleEndAt = new Date('2026-12-03T14:00:00.000Z');

    vi.spyOn(salesApi, 'getActiveSale').mockResolvedValue({
      success: true,
      data: {
        serverTime: serverNow.toISOString(),
        campaign: {
          _id: 'camp-upcoming',
          id: 'camp-upcoming',
          name: 'Private Archive',
          slug: 'private-archive',
          status: 'scheduled',
          saleStartAt: saleStartAt.toISOString(),
          saleEndAt: saleEndAt.toISOString(),
        },
        products: [
          {
            productId: 'prod-2',
            _id: 'prod-2',
            name: 'Áo Sơ Mi Lụa',
            slug: 'ao-so-mi-lua',
            price: 900000,
            salePrice: 540000,
            discountPercent: 40,
            saleStock: 8,
            saleStartAt: saleStartAt.toISOString(),
            saleEndAt: saleEndAt.toISOString(),
          },
        ],
      },
    } as any);

    render(
      <MemoryRouter>
        <SaleCountdownSection />
      </MemoryRouter>
    );

    expect(await screen.findByText('Bắt đầu sau')).toBeInTheDocument();
    expect(screen.getByTestId('sale-countdown-clock').getAttribute('aria-label')).toContain(
      'Bắt đầu sau'
    );
  });
});
