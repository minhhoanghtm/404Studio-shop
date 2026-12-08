import React from 'react';
import { usePaginatedProducts } from './hooks/usePaginatedProducts';
import { ProductFilterBar } from './components/ProductFilterBar';
import { CategoryCarouselStrip } from './components/CategoryCarouselStrip';
import { ProductGrid } from './components/ProductGrid';
import { ErrorState } from '@/shared/components/StatePanel';

export const ProductsPage: React.FC = () => {
  const {
    selectedCategory,
    handleSelectCategory,
    selectedSubCategory,
    setSelectedSubCategory,
    searchQuery,
    setSearchQuery,
    sortBy,
    setSortBy,
    onlyInStock,
    setOnlyInStock,
    currentPage,
    setCurrentPage,
    totalPages,
    totalCount,
    availableSubCategories,
    paginatedProducts,
    isLoading,
    loadError,
    retryLoad,
    resetFilters,
    listTopRef,
  } = usePaginatedProducts();

  return (
    <div className="w-full min-h-screen bg-[var(--bg-page)] text-[var(--text-primary)]">
      <h1 className="sr-only">Bộ Sưu Tập Sản Phẩm — Atelier Vérité</h1>
      <div className="max-w-7xl mx-auto py-8 sm:py-10 px-4 sm:px-6 lg:px-8 space-y-8">
        <CategoryCarouselStrip
          selectedCategory={selectedCategory}
          searchQuery={searchQuery}
          onSelectCategory={handleSelectCategory}
        />

        <ProductFilterBar
          selectedSubCategory={selectedSubCategory}
          onSelectSubCategory={setSelectedSubCategory}
          availableSubCategories={availableSubCategories}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          sortBy={sortBy}
          onSortChange={setSortBy}
          onlyInStock={onlyInStock}
          onToggleInStock={setOnlyInStock}
          totalCount={totalCount}
        />

        <div ref={listTopRef} className="scroll-mt-24">
          {loadError ? (
            <ErrorState
              title="Không thể tải danh mục"
              message="Danh sách sản phẩm chưa tải được. Quý khách có thể thử lại với bộ lọc hiện tại."
              onRetry={retryLoad}
            />
          ) : (
            <ProductGrid
              products={paginatedProducts}
              currentPage={currentPage}
              totalPages={totalPages}
              onPageChange={setCurrentPage}
              onResetFilters={resetFilters}
              isLoading={isLoading}
              totalCount={totalCount}
            />
          )}
        </div>
      </div>
    </div>
  );
};
