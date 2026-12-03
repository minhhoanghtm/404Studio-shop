import { describe, expect, it } from 'vitest';
import {
  HOME_NEW_ARRIVALS_LIMIT,
  PRODUCTS_PAGE_SIZE,
} from '@/shared/config/product.config';

describe('ProductsPage pagination & Home New Arrivals limits', () => {
  it('configures 50 products per page for catalog and 20 for Home New Arrivals', () => {
    expect(PRODUCTS_PAGE_SIZE).toBe(50);
    expect(HOME_NEW_ARRIVALS_LIMIT).toBe(20);
  });
});
