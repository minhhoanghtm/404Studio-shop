import React, { useState } from 'react';
import { Product } from '../../../shared/types';
import { ProductCard, ProductCardSkeleton } from '../../../shared/components/ProductCard';
import { QuickViewModal } from '../../../shared/components/QuickViewModal';
import { EmptyState } from '../../../shared/components/StatePanel';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { vi } from '../../../shared/locales/vi/common';

interface ProductGridProps {
  products: Product[];
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  onResetFilters: () => void;
  isLoading?: boolean;
}

export const ProductGrid: React.FC<ProductGridProps> = ({
  products,
  currentPage,
  totalPages,
  onPageChange,
  onResetFilters,
  isLoading = false,
}) => {
  const [quickViewProduct, setQuickViewProduct] = useState<Product | null>(null);

  if (isLoading && products.length === 0) {
    return (
      <div
        aria-label="Đang tải danh sách sản phẩm"
        className="product-card-grid grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-5 lg:gap-6"
      >
        {Array.from({ length: 8 }).map((_, idx) => (
          <ProductCardSkeleton key={`grid-skeleton-${idx}`} />
        ))}
      </div>
    );
  }

  if (products.length === 0) {
    return (
      <EmptyState
        title={vi.catalog.emptyTitle}
        description={vi.catalog.emptySubtitle}
        actionLabel={vi.catalog.resetFilters}
        onAction={onResetFilters}
        className="max-w-lg mx-auto"
      />
    );
  }

  return (
    <div className="space-y-12">
      <div className="product-card-grid grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-5 lg:gap-6">
        {products.map((product, idx) => (
          <ProductCard
            key={product.id}
            product={product}
            priority={idx === 0}
            scrollIndex={idx}
            onQuickView={(p) => setQuickViewProduct(p)}
          />
        ))}
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-3 pt-8 border-t border-[var(--border)]">
          <button
            type="button"
            onClick={() => onPageChange(currentPage - 1)}
            disabled={currentPage === 1}
            className="pagination-btn-nav min-w-[44px] min-h-[44px] p-2 rounded-lg border border-[var(--border)] bg-[var(--bg-card)] text-[var(--text-primary)] hover:text-[var(--accent)] hover:border-[var(--accent)] disabled:opacity-30 disabled:pointer-events-none transition-colors flex items-center justify-center"
            aria-label="Trang trước"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <div className="flex items-center gap-1.5 text-xs font-mono">
            {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => (
              <button
                key={page}
                type="button"
                onClick={() => onPageChange(page)}
                className={`min-w-[40px] min-h-[40px] rounded-lg font-mono text-xs border transition-all duration-200 flex items-center justify-center cursor-pointer ${
                  currentPage === page
                    ? 'pagination-btn-active bg-[var(--accent)] text-[var(--accent-contrast)] border-[var(--accent)] font-bold'
                    : 'pagination-btn-inactive border-[var(--border)] bg-[var(--bg-card)] text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)]'
                }`}
              >
                {page}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => onPageChange(currentPage + 1)}
            disabled={currentPage === totalPages}
            className="pagination-btn-nav min-w-[44px] min-h-[44px] p-2 rounded-lg border border-[var(--border)] bg-[var(--bg-card)] text-[var(--text-primary)] hover:text-[var(--accent)] hover:border-[var(--accent)] disabled:opacity-30 disabled:pointer-events-none transition-colors flex items-center justify-center"
            aria-label="Trang sau"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}

      <QuickViewModal
        product={quickViewProduct}
        isOpen={Boolean(quickViewProduct)}
        onClose={() => setQuickViewProduct(null)}
      />
    </div>
  );
};
