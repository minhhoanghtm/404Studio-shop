import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export function getPaginationRange(currentPage: number, totalPages: number): (number | string)[] {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }

  if (currentPage <= 4) {
    return [1, 2, 3, 4, 5, '...', totalPages];
  }

  if (currentPage >= totalPages - 3) {
    return [1, '...', totalPages - 4, totalPages - 3, totalPages - 2, totalPages - 1, totalPages];
  }

  return [1, '...', currentPage - 1, currentPage, currentPage + 1, '...', totalPages];
}

export interface TablePaginationProps {
  currentPage: number;
  totalItems?: number;
  totalPages?: number;
  pageSize?: number;
  onPageChange: (page: number) => void;
  itemName?: string;
  className?: string;
}

export const TablePagination: React.FC<TablePaginationProps> = ({
  currentPage,
  totalItems,
  totalPages: propTotalPages,
  pageSize = 10,
  onPageChange,
  itemName = 'mục',
  className = '',
}) => {
  const calculatedTotalPages = typeof totalItems === 'number'
    ? Math.max(1, Math.ceil(totalItems / pageSize))
    : 1;

  const finalTotalPages = propTotalPages ?? calculatedTotalPages;
  const validPage = Math.min(Math.max(1, currentPage), finalTotalPages);

  // If there are no items and totalPages is 0 or 1 with 0 items, don't show
  if (typeof totalItems === 'number' && totalItems === 0) return null;
  if (finalTotalPages <= 1 && typeof totalItems === 'undefined') return null;

  const startItem = typeof totalItems === 'number'
    ? (totalItems > 0 ? (validPage - 1) * pageSize + 1 : 0)
    : undefined;
  const endItem = typeof totalItems === 'number'
    ? Math.min(validPage * pageSize, totalItems)
    : undefined;

  const paginationRange = getPaginationRange(validPage, finalTotalPages);

  return (
    <div
      className={`px-6 py-4 border-t border-[var(--border)] bg-[var(--bg-card-muted)] flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[var(--text-muted)] ${className}`}
    >
      <div className="font-mono text-xs">
        {typeof startItem === 'number' && typeof endItem === 'number' && typeof totalItems === 'number' ? (
          <span>
            Hiển thị <strong className="text-[var(--text-heading)] font-mono">{startItem}</strong> –{' '}
            <strong className="text-[var(--text-heading)] font-mono">{endItem}</strong> trong tổng số{' '}
            <strong className="text-[var(--text-heading)] font-mono">{totalItems.toLocaleString('vi-VN')}</strong>{' '}
            {itemName} (Trang {validPage}/{finalTotalPages})
          </span>
        ) : (
          <span>
            Hiển thị trang <strong className="text-[var(--text-heading)] font-mono">{validPage}</strong> /{' '}
            <strong className="text-[var(--text-heading)] font-mono">{finalTotalPages}</strong>{' '}
            {itemName ? `(${itemName})` : ''}
          </span>
        )}
      </div>

      <div className="flex items-center gap-1.5 flex-wrap justify-center sm:justify-end">
        {/* Nút Trước */}
        <button
          type="button"
          onClick={() => onPageChange(Math.max(1, validPage - 1))}
          disabled={validPage <= 1}
          className="pagination-btn-nav px-3.5 py-1.5 bg-[var(--bg-card)] hover:bg-[var(--bg-sage-tint)] border border-[var(--border)] text-[var(--text-primary)] rounded-lg disabled:opacity-35 disabled:cursor-not-allowed transition-all duration-200 flex items-center gap-1.5 text-[11px] font-mono cursor-pointer hover:border-[var(--color-sage-fresh)] hover:text-[var(--text-heading)] active:scale-95"
          aria-label="Trang trước"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          <span>Trước</span>
        </button>

        {/* Các nút số trang và dấu ... */}
        {paginationRange.map((item, idx) => {
          if (typeof item === 'string') {
            return (
              <span
                key={`ellipsis-${idx}`}
                className="px-2 py-1 text-xs text-[var(--text-muted)] select-none font-mono"
              >
                ...
              </span>
            );
          }

          const isActive = item === validPage;
          return (
            <button
              key={`page-${item}`}
              type="button"
              onClick={() => onPageChange(item)}
              aria-current={isActive ? 'page' : undefined}
              className={`min-w-[34px] h-8 px-2 text-xs font-mono rounded-lg border transition-all duration-200 flex items-center justify-center cursor-pointer ${
                isActive
                  ? 'pagination-btn-active bg-[#536B5B] text-white border-[#34483B] dark:bg-[#A8BFA9] dark:text-[#121714] dark:border-[#A8BFA9] font-bold hover:brightness-105 active:scale-95'
                  : 'pagination-btn-inactive bg-[var(--bg-card)] border-[var(--border)] text-[var(--text-primary)] hover:border-[var(--color-sage-fresh)] hover:text-[var(--text-heading)] hover:bg-[var(--bg-sage-tint)] active:scale-95'
              }`}
            >
              {item}
            </button>
          );
        })}

        {/* Nút Sau */}
        <button
          type="button"
          onClick={() => onPageChange(Math.min(finalTotalPages, validPage + 1))}
          disabled={validPage >= finalTotalPages}
          className="pagination-btn-nav px-3.5 py-1.5 bg-[var(--bg-card)] hover:bg-[var(--bg-sage-tint)] border border-[var(--border)] text-[var(--text-primary)] rounded-lg disabled:opacity-35 disabled:cursor-not-allowed transition-all duration-200 flex items-center gap-1.5 text-[11px] font-mono cursor-pointer hover:border-[var(--color-sage-fresh)] hover:text-[var(--text-heading)] active:scale-95"
          aria-label="Trang sau"
        >
          <span>Sau</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
