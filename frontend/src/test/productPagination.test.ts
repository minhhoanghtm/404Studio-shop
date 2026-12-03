import { describe, expect, it } from 'vitest';
import { getPaginationItems } from '../pages/Products/components/ProductGrid';
import { HOME_NEW_ARRIVALS_LIMIT, PRODUCTS_PAGE_SIZE } from '../shared/config/product.config';

describe('product quantity configuration', () => {
  it('uses the requested catalog and home limits', () => {
    expect(PRODUCTS_PAGE_SIZE).toBe(50);
    expect(HOME_NEW_ARRIVALS_LIMIT).toBe(20);
  });

  it('compacts long pagination ranges around the current page', () => {
    expect(getPaginationItems(1, 12)).toEqual([1, 2, 3, 4, 5, 'ellipsis', 12]);
    expect(getPaginationItems(6, 12)).toEqual([1, 'ellipsis', 5, 6, 7, 'ellipsis', 12]);
    expect(getPaginationItems(12, 12)).toEqual([1, 'ellipsis', 8, 9, 10, 11, 12]);
  });
});
