export const PRODUCTS_PAGE_SIZE = 30;
export const HOME_NEW_ARRIVALS_LIMIT = 20;
export const LOW_STOCK_THRESHOLD = Math.max(
  1,
  Number((import.meta as any)?.env?.VITE_LOW_STOCK_THRESHOLD || 5) || 5
);
