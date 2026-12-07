import React, { lazy, Suspense, useState } from 'react';
import { Product } from '../../../shared/types';
import { ProductCard, ProductCardSkeleton } from '../../../shared/components/ProductCard';
import { EmptyState } from '../../../shared/components/StatePanel';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { vi } from '../../../shared/locales/vi/common';
import { PRODUCTS_PAGE_SIZE } from '../../../shared/config/product.config';
import { SectionReveal } from '../../../shared/motion';

const QuickViewModal = lazy(() => import('../../../shared/components/QuickViewModal')
  .then(({ QuickViewModal }) => ({ default: QuickViewModal })));

interface ProductGridProps {
  products: Product[];
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  onResetFilters: () => void;
  isLoading?: boolean;
  totalCount: number;
}

type PaginationItem = number | 'ellipsis';

export const getPaginationItems = (currentPage: number, totalPages: number): PaginationItem[] => {
  if (totalPages <= 7) return Array.from({ length: totalPages }, (_, index) => index + 1);
  if (currentPage <= 4) return [1, 2, 3, 4, 5, 'ellipsis', totalPages];
  if (currentPage >= totalPages - 3) return [1, 'ellipsis', totalPages - 4, totalPages - 3, totalPages - 2, totalPages - 1, totalPages];
  return [1, 'ellipsis', currentPage - 1, currentPage, currentPage + 1, 'ellipsis', totalPages];
};

export const ProductGrid: React.FC<ProductGridProps> = ({
  products,
  currentPage,
  totalPages,
  onPageChange,
  onResetFilters,
  isLoading = false,
  totalCount,
}) => {
  const [quickViewProduct, setQuickViewProduct] = useState<Product | null>(null);

  if (isLoading && products.length === 0) {
    return (
      <div
        aria-label="Đang tải danh sách sản phẩm"
        className="product-card-grid grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4 sm:gap-5 lg:gap-6"
      >
        {Array.from({ length: PRODUCTS_PAGE_SIZE }).map((_, idx) => (
          <ProductCardSkeleton key={`grid-skeleton-${idx}`} />
        ))}
      </div>
    );
  }

  if (products.length === 0) {
    return (
      <EmptyState
        title={totalCount === 0 ? 'Chưa có sản phẩm.' : vi.catalog.emptyTitle}
        description={
          totalCount === 0
            ? 'Danh mục sản phẩm hiện đang trống. Vui lòng quay lại sau khi quản trị viên cập nhật bộ sưu tập mới.'
            : vi.catalog.emptySubtitle
        }
        actionLabel={totalCount === 0 ? undefined : vi.catalog.resetFilters}
        onAction={totalCount === 0 ? undefined : onResetFilters}
        className="max-w-lg mx-auto"
      />
    );
  }

  return (
    <div className="space-y-12">
      <p className="font-mono av-num-tabular text-[11px] uppercase tracking-[0.12em] text-[var(--text-secondary)]" aria-live="polite">
        Hiển thị {(currentPage - 1) * PRODUCTS_PAGE_SIZE + 1}-{Math.min(currentPage * PRODUCTS_PAGE_SIZE, totalCount)} trên {totalCount} sản phẩm
      </p>
      <div className="product-card-grid grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4 sm:gap-5 lg:gap-6">
        {products.map((product, idx) => (
          <SectionReveal
            key={product.id}
            variant="up"
            immediate={idx < 5}
            staggerIndex={idx < 10 ? idx % 5 : 0}
          >
            <ProductCard
              product={product}
              priority={idx === 0}
              enableScrollImages={false}
              onQuickView={setQuickViewProduct}
              className="[content-visibility:auto] [contain-intrinsic-block-size:auto_330px]"
            />
          </SectionReveal>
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
            {getPaginationItems(currentPage, totalPages).map((page, index) => page === 'ellipsis' ? (
              <span key={`ellipsis-${index}`} className="min-w-[28px] text-center text-[var(--text-muted)]" aria-hidden="true">…</span>
            ) : (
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

      {quickViewProduct && (
        <Suspense fallback={null}>
          <QuickViewModal
            product={quickViewProduct}
            isOpen
            onClose={() => setQuickViewProduct(null)}
          />
        </Suspense>
      )}
    </div>
  );
};
