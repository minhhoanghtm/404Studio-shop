import { jest } from '@jest/globals';
import mongoose from 'mongoose';
import Product, {
  ProductVariant,
  isVariantSaleActive,
  recomputeProductAggregates,
} from '../product.model.js';

describe('Variant-by-Color Sale & Product Aggregates', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('isVariantSaleActive respects price and start/end window', () => {
    const now = Date.now();
    expect(
      isVariantSaleActive({
        price: 2000000,
        salePrice: 1500000,
        saleStartAt: new Date(now - 60_000),
        saleEndAt: new Date(now + 60_000),
      })
    ).toBe(true);

    expect(
      isVariantSaleActive({
        price: 2000000,
        salePrice: 2500000,
      })
    ).toBe(false);

    expect(
      isVariantSaleActive({
        price: 2000000,
        salePrice: 1500000,
        saleStartAt: new Date(now + 60_000),
      })
    ).toBe(false);

    expect(
      isVariantSaleActive({
        price: 2000000,
        salePrice: 1500000,
        saleEndAt: new Date(now - 60_000),
      })
    ).toBe(false);
  });

  test('recomputeProductAggregates computes priceMin, priceMax, hasSale, maxDiscountPercent, totalStock, colorsCount', async () => {
    const productId = new mongoose.Types.ObjectId();
    const variants = [
      {
        _id: new mongoose.Types.ObjectId(),
        colorName: 'Đen',
        isDefault: true,
        price: 2000000,
        salePrice: 1600000,
        images: [{ url: 'https://example.com/black-1.jpg', kind: 'gallery', order: 1 }],
        sizes: [
          { size: 'S', stock: 3, sku: 'A-DEN-S' },
          { size: 'M', stock: 5, sku: 'A-DEN-M' },
        ],
      },
      {
        _id: new mongoose.Types.ObjectId(),
        colorName: 'Be',
        isDefault: false,
        price: 2400000,
        salePrice: null,
        images: [{ url: 'https://example.com/beige-1.jpg', kind: 'gallery', order: 1 }],
        sizes: [
          { size: 'S', stock: 0, sku: 'A-BE-S' },
          { size: 'M', stock: 2, sku: 'A-BE-M' },
        ],
      },
    ];

    jest.spyOn(Product, 'findById').mockReturnValue({
      session: jest.fn().mockResolvedValue({ _id: productId, new_price: 2000000 }),
    });

    jest.spyOn(ProductVariant, 'find').mockReturnValue({
      session: jest.fn().mockReturnValue({
        sort: jest.fn().mockReturnValue({
          lean: jest.fn().mockResolvedValue(variants),
        }),
      }),
    });

    const updateSpy = jest
      .spyOn(Product, 'updateOne')
      .mockResolvedValue({ acknowledged: true, modifiedCount: 1 });

    const agg = await recomputeProductAggregates(productId);
    expect(agg.priceMin).toBe(1600000);
    expect(agg.priceMax).toBe(2400000);
    expect(agg.hasSale).toBe(true);
    expect(agg.maxDiscountPercent).toBe(20);
    expect(agg.totalStock).toBe(10);
    expect(agg.colorsCount).toBe(2);
    expect(agg.thumbnail).toBe('https://example.com/black-1.jpg');
    expect(updateSpy).toHaveBeenCalledTimes(1);
  });
});
