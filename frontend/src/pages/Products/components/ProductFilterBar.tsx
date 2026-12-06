import React from 'react';
import { Category } from '../../../shared/types';
import { SortOption } from '../hooks/usePaginatedProducts';
import { SlidersHorizontal, Check, Search, X } from 'lucide-react';
import { vi } from '../../../shared/locales/vi/common';

interface ProductFilterBarProps {
  selectedSubCategory: string | null;
  onSelectSubCategory: (subCategory: string | null) => void;
  availableSubCategories: string[];
  searchQuery: string;
  onSearchChange: (q: string) => void;
  sortBy: SortOption;
  onSortChange: (sort: SortOption) => void;
  onlyInStock: boolean;
  onToggleInStock: (val: boolean) => void;
  totalCount: number;
}

export const ProductFilterBar: React.FC<ProductFilterBarProps> = ({
  selectedSubCategory,
  onSelectSubCategory,
  availableSubCategories,
  searchQuery,
  onSearchChange,
  sortBy,
  onSortChange,
  onlyInStock,
  onToggleInStock,
  totalCount,
}) => {
  return (
    <div className="w-full space-y-5 pb-7 border-b border-[var(--border)]">

      {/* Silhouette Subcategory Pills */}
      {availableSubCategories.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-1">
          <span className="text-[10.5px] uppercase tracking-[0.16em] text-[var(--text-muted)] font-mono mr-1 shrink-0">
            {vi.catalog.silhouettes}
          </span>
          <button
            type="button"
            onClick={() => onSelectSubCategory(null)}
            className={`min-h-[36px] px-3.5 py-1.5 text-xs font-mono transition-colors whitespace-nowrap border ${
              selectedSubCategory === null
                ? 'bg-[var(--accent)]/15 border-[var(--accent)] text-[var(--accent)] font-semibold'
                : 'bg-[var(--bg-alt)] border-[var(--border)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            Tất cả
          </button>
          {availableSubCategories.map((sub) => (
            <button
              key={sub}
              type="button"
              onClick={() => onSelectSubCategory(sub)}
              className={`min-h-[36px] px-3.5 py-1.5 text-xs font-mono transition-colors whitespace-nowrap border ${
                selectedSubCategory === sub
                  ? 'bg-[var(--accent)]/15 border-[var(--accent)] text-[var(--accent)] font-semibold'
                  : 'bg-[var(--bg-alt)] border-[var(--border)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {sub}
            </button>
          ))}
        </div>
      )}

      {/* Search, Count, In-Stock Toggle & Sort Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pt-1">
        <div className="flex items-center gap-4 flex-wrap">
          <span className="font-mono av-num-tabular text-[11px] uppercase tracking-[0.14em] text-[var(--accent)] font-semibold">
            {vi.catalog.showing} {totalCount} {vi.catalog.items}
          </span>

          {/* Keyword Search Field */}
          <div className="relative w-full sm:w-auto sm:min-w-[260px]">
            <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Tìm kiếm sản phẩm..."
              aria-label="Tìm kiếm trong danh mục"
              className="w-full min-h-[44px] pl-9 pr-9 py-2 rounded-[2px] text-xs bg-[var(--bg-card)] border border-[var(--border)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                aria-label="Xóa từ khóa tìm kiếm"
                className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[36px] min-h-[36px] flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="flex items-center gap-4 sm:gap-6 flex-wrap">
          {/* In Stock Toggle */}
          <label className="relative flex items-center gap-2.5 cursor-pointer select-none text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors min-h-[44px] px-1">
            <input
              type="checkbox"
              checked={onlyInStock}
              onChange={(e) => onToggleInStock(e.target.checked)}
              className="sr-only peer"
            />
            <span
              aria-hidden="true"
              className={`w-4 h-4 rounded border transition-colors flex items-center justify-center peer-focus-visible:ring-2 peer-focus-visible:ring-[var(--accent)] peer-focus-visible:ring-offset-2 ${
                onlyInStock
                  ? 'bg-[var(--accent)] border-[var(--accent)] text-[var(--accent-contrast)]'
                  : 'border-[var(--border)] bg-[var(--surface)]'
              }`}
            >
              {onlyInStock && <Check className="w-3 h-3 stroke-[3]" />}
            </span>
            <span>{vi.catalog.inStockOnly}</span>
          </label>

          {/* Sort Selector */}
          <div className="flex items-center gap-2 text-xs">
            <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--accent)] hidden sm:inline-block" />
            <select
              value={sortBy}
              onChange={(e) => onSortChange(e.target.value as SortOption)}
              className="min-h-[44px] bg-[var(--bg-card)] border border-[var(--border)] text-[var(--text-primary)] text-xs px-3.5 py-2 focus:outline-none focus:border-[var(--accent)] cursor-pointer font-mono"
              aria-label="Sắp xếp sản phẩm"
            >
              <option value="curated">{vi.catalog.curatedRunway}</option>
              <option value="price-asc">{vi.catalog.priceAsc}</option>
              <option value="price-desc">{vi.catalog.priceDesc}</option>
              <option value="rating">{vi.catalog.highestRated}</option>
              <option value="newest">{vi.catalog.newest}</option>
            </select>
          </div>
        </div>
      </div>
    </div>
  );
};
