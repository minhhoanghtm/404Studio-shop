import React from 'react';
import { usePaginatedProducts } from './hooks/usePaginatedProducts';
import { ProductFilterBar } from './components/ProductFilterBar';
import { ProductGrid } from './components/ProductGrid';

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
    resetFilters,
    listTopRef,
  } = usePaginatedProducts();

  const getCategoryHeader = () => {
    switch (selectedCategory) {
      case 'women':
        return {
          eyebrow: 'WOMEN · LỤA TƠ TẰM & PHOM DÁNG RỦ',
          title: 'Thời Trang Nữ May Sẵn',
          subtitle: 'Những đường cắt xéo toán học, lụa 30-momme và áo khoác len nguyên chất.',
        };
      case 'men':
        return {
          eyebrow: 'MEN · MAY ĐO KIẾN TRÚC',
          title: 'Thời Trang Nam May Đo & Áo Khoác',
          subtitle: 'Kỹ nghệ may đo kiến trúc cân bằng cấu trúc vai sắc nét và sự thoải mái đương đại.',
        };
      case 'accessories':
        return {
          eyebrow: 'ACCESSORIES · DA THUỘC THẢO MỘC',
          title: 'Đồ Da Thủ Công & Vật Phẩm Điêu Khắc',
          subtitle: 'Thuộc da thảo mộc truyền thống, hoàn thiện cạnh thủ công và đánh số định danh.',
        };
      case 'couture':
        return {
          eyebrow: 'ATELIER CAPSULE · ĐỘC BẢN MAY ĐO',
          title: 'Haute Couture & Độc Bản May Đo',
          subtitle: 'Sản phẩm may đo riêng theo số đo nhân trắc học với số lượng giới hạn.',
        };
      case 'all':
      default:
        return {
          eyebrow: 'ATELIER ARCHIVE · FW26',
          title: 'Kho Lưu Trữ Sản Phẩm Toàn Diện',
          subtitle: 'Khám phá các thiết kế trình diễn và ấn phẩm may đo kiến trúc từ Atelier Vérité.',
        };
    }
  };

  const header = getCategoryHeader();

  return (
    <div className="w-full min-h-screen bg-[var(--bg-page)] text-[var(--text-primary)]">
      {/* Selective Deep Ink Archive Banner (Catalog.dc.html reference) */}
      <section
        aria-label="Tiêu đề kho lưu trữ sản phẩm"
        className="w-full bg-[#1A1A17] text-[#FAF8F3] border-b border-[var(--border)] py-12 sm:py-16 px-4 sm:px-6 lg:px-8"
      >
        <div className="max-w-7xl mx-auto space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="font-mono text-[11px] tracking-[0.22em] uppercase text-[#F0D478] font-medium">
              {header.eyebrow}
            </span>
            <span className="font-mono av-num-tabular text-[11px] tracking-[0.14em] uppercase text-[#FAF8F3]/75">
              ARCHIVE · {totalCount} TÁC PHẨM
            </span>
          </div>
          <h1 className="font-serif text-4xl sm:text-5xl lg:text-6xl font-normal tracking-tight leading-[1.04] text-[#FAF8F3]">
            {header.title}
          </h1>
          <p className="text-sm sm:text-base text-[#FAF8F3]/85 font-sans max-w-2xl font-light leading-relaxed">
            {header.subtitle}
          </p>
        </div>
      </section>

      <div className="max-w-7xl mx-auto py-10 sm:py-14 px-4 sm:px-6 lg:px-8 space-y-10">
        <ProductFilterBar
          selectedCategory={selectedCategory}
          onSelectCategory={handleSelectCategory}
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
        <ProductGrid
          products={paginatedProducts}
          currentPage={currentPage}
          totalPages={totalPages}
          onPageChange={setCurrentPage}
          onResetFilters={resetFilters}
          isLoading={isLoading}
          totalCount={totalCount}
        />
        </div>
      </div>
    </div>
  );
};
