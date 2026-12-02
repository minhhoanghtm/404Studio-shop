import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { CompleteTheLookSection } from '@/pages/ProductDetail/components/discovery/CompleteTheLookSection';
import { productsApi } from '@/shared/api';
import { Product } from '@/shared/types';
import { useCartStore } from '@/shared/stores/useCartStore';

const makeProduct = (id: string, name: string, price: number): Product => ({
  id,
  slug: `slug-${id}`,
  name,
  subtitle: 'Thiết kế đương đại',
  brand: 'ATELIER VÉRITÉ',
  sku: `AV-${id}`,
  price,
  category: 'women',
  subCategory: 'Áo khoác',
  description: 'Mô tả sản phẩm thử nghiệm.',
  details: ['Cắt may thủ công'],
  composition: '100% Cotton',
  origin: 'Atelier Vérité',
  careInstructions: ['Giặt tay nước lạnh'],
  featuredImage: `https://example.com/${id}.jpg`,
  galleryImages: [`https://example.com/${id}.jpg`],
  rating: 4.8,
  reviewCount: 12,
  inStock: true,
  variants: [
    {
      id: `v-${id}`,
      colorName: 'Đen',
      colorHex: '#111111',
      images: [`https://example.com/${id}.jpg`],
      sizes: [{ size: 'M', inStock: true, stockCount: 5, variantId: `v-${id}-m` }],
    },
  ],
});

describe('CompleteTheLookSection ("Các sản phẩm phối đồ gợi ý")', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders AI outfit suggestions with slot badges, stylist note, and adds full outfit to cart', async () => {
    const current = makeProduct('p-main', 'Áo Khoác Bomber Unisex', 589000);
    const addItemSpy = vi.fn().mockResolvedValue(true);
    useCartStore.setState({ addItem: addItemSpy as any });

    vi.spyOn(productsApi, 'getProductOutfit').mockResolvedValue({
      success: true,
      data: {
        sourceProductId: 'p-main',
        sourceGroup: 'outerwear',
        stylistNote: 'Kết hợp Áo Khoác Bomber Unisex cùng Áo Thun Trắng và Quần Tây Ống Suông.',
        items: [
          {
            slot: 'top',
            slotLabel: 'Áo phối trong',
            reason: 'Cân bằng lớp nền tối giản.',
            product: {
              _id: 'p-top',
              slug: 'ao-thun-trang',
              name: 'Áo Thun Trắng',
              new_price: 290000,
              images: ['https://example.com/top.jpg'],
              stock: 8,
            },
          },
          {
            slot: 'bottom',
            slotLabel: 'Quần / Chân váy',
            reason: 'Tạo trục đứng tôn dáng.',
            product: {
              _id: 'p-bottom',
              slug: 'quan-tay-ong-suong',
              name: 'Quần Tây Ống Suông',
              new_price: 490000,
              images: ['https://example.com/bottom.jpg'],
              stock: 6,
            },
          },
        ],
      },
    } as any);

    render(
      <MemoryRouter>
        <CompleteTheLookSection currentProduct={current} />
      </MemoryRouter>
    );

    expect(
      await screen.findByRole('heading', { name: 'Các sản phẩm phối đồ gợi ý' })
    ).toBeInTheDocument();
    expect(screen.getByText('Áo phối trong')).toBeInTheDocument();
    expect(screen.getByText('Quần / Chân váy')).toBeInTheDocument();
    expect(screen.getByText('Áo Thun Trắng')).toBeInTheDocument();
    expect(screen.getByText('Quần Tây Ống Suông')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Thêm bộ phối vào giỏ/i }));
    await waitFor(() => {
      expect(addItemSpy).toHaveBeenCalledTimes(2);
    });
  });
});
