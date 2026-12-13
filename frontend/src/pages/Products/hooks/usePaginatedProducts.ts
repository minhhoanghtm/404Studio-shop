import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Product } from '../../../shared/types';
import { productsApi } from '../../../shared/api';
import { adaptBackendProduct } from '../../../shared/utils/productAdapter';
import { PRODUCTS_PAGE_SIZE } from '../../../shared/config/product.config';

export type SortOption = 'curated' | 'price-asc' | 'price-desc' | 'rating' | 'newest';

const API_SORT: Record<SortOption, string> = {
  curated: 'default', 'price-asc': 'price_asc', 'price-desc': 'price_desc', rating: 'popular', newest: 'newest',
};
const parsePage = (value: string | null) => Math.max(1, Number.parseInt(value || '1', 10) || 1);

export const usePaginatedProducts = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const categoryParam = searchParams.get('category');
  const genderParam = searchParams.get('gender') || '';
  const queryParam = searchParams.get('q') || '';
  const sortParam = searchParams.get('sort') as SortOption | null;
  const currentPage = parsePage(searchParams.get('page'));
  const [products, setProducts] = useState<Product[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [totalCount, setTotalCount] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const listTopRef = useRef<HTMLDivElement>(null);
  const [selectedCategory, setSelectedCategory] = useState<string>(categoryParam || 'all');
  const [selectedSubCategory, setSelectedSubCategoryState] = useState<string | null>(searchParams.get('subcategory'));
  const [searchQuery, setSearchQueryState] = useState(queryParam);
  const [sortBy, setSortByState] = useState<SortOption>(sortParam && API_SORT[sortParam] ? sortParam : 'curated');
  const [onlyInStock, setOnlyInStockState] = useState(searchParams.get('stock') === 'in');

  const updateUrl = (changes: Record<string, string | null>, resetPage = true) => {
    const next = new URLSearchParams(searchParams);
    Object.entries(changes).forEach(([key, value]) => value ? next.set(key, value) : next.delete(key));
    if (resetPage) next.delete('page');
    setSearchParams(next, { replace: true });
  };

  useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(() => {
      setIsLoading(true);
      setLoadError(false);
      productsApi.getProducts({
        page: currentPage, limit: PRODUCTS_PAGE_SIZE,
        category: selectedCategory === 'all' ? undefined : selectedCategory,
        gender: genderParam || undefined,
        search: searchQuery.trim() || undefined, sort: API_SORT[sortBy], onlyInStock,
      }).then((res: any) => {
        if (cancelled) return;
        const payload = res?.data || {};
        const pagination = payload?.pagination || {};
        setProducts((Array.isArray(payload?.products) ? payload.products : []).map(adaptBackendProduct));
        setTotalCount(Number(pagination.total) || 0);
        setTotalPages(Math.max(1, Number(pagination.totalPages) || 1));
        const validPage = Math.max(1, Number(pagination.page) || 1);
        if (validPage !== currentPage) updateUrl({ page: validPage > 1 ? String(validPage) : null }, false);
      }).catch(() => {
        if (cancelled) return;
        setProducts([]);
        setTotalCount(0);
        setTotalPages(1);
        setLoadError(true);
      }).finally(() => { if (!cancelled) setIsLoading(false); });
    }, searchQuery ? 250 : 0);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [currentPage, selectedCategory, genderParam, searchQuery, sortBy, onlyInStock, loadAttempt]);

  useEffect(() => { setSelectedCategory(categoryParam || 'all'); setSearchQueryState(queryParam); }, [categoryParam, queryParam]);
  const availableSubCategories = useMemo(() => Array.from(new Set(products.map((item) => item.subCategory).filter(Boolean))), [products]);
  const visibleProducts = useMemo(() => selectedSubCategory ? products.filter((item) => item.subCategory === selectedSubCategory) : products, [products, selectedSubCategory]);

  return {
    selectedCategory,
    handleSelectCategory: (category: string) => {
      setSelectedCategory(category);
      setSelectedSubCategoryState(null);
      setSearchQueryState('');
      updateUrl({ category: category === 'all' ? null : category, subcategory: null, q: null });
    },
    selectedSubCategory,
    setSelectedSubCategory: (value: string | null) => { setSelectedSubCategoryState(value); updateUrl({ subcategory: value }); },
    searchQuery,
    setSearchQuery: (value: string) => { setSearchQueryState(value); updateUrl({ q: value.trim() || null }); },
    sortBy,
    setSortBy: (value: SortOption) => { setSortByState(value); updateUrl({ sort: value === 'curated' ? null : value }); },
    onlyInStock,
    setOnlyInStock: (value: boolean) => { setOnlyInStockState(value); updateUrl({ stock: value ? 'in' : null }); },
    currentPage,
    setCurrentPage: (page: number) => {
      const next = Math.min(Math.max(page, 1), totalPages);
      if (next === currentPage) return;
      updateUrl({ page: next > 1 ? String(next) : null }, false);
      const immediate = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const lenis = (window as unknown as {
        lenis?: { scrollTo?: (target: number, options: { immediate: boolean }) => void };
      }).lenis;
      if (lenis?.scrollTo) lenis.scrollTo(0, { immediate });
      else window.scrollTo({ top: 0, behavior: immediate ? 'instant' : 'smooth' });
    },
    totalPages, totalCount, availableSubCategories, paginatedProducts: visibleProducts, isLoading, listTopRef,
    loadError,
    retryLoad: () => {
      setIsLoading(true);
      setLoadError(false);
      setLoadAttempt((attempt) => attempt + 1);
    },
    resetFilters: () => { setSelectedCategory('all'); setSelectedSubCategoryState(null); setSearchQueryState(''); setSortByState('curated'); setOnlyInStockState(false); setSearchParams({}, { replace: true }); },
  };
};
