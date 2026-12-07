import React, { useState } from 'react';
import { Loader2, FileSpreadsheet, Image as ImageIcon, Download, Layers } from 'lucide-react';
import { exportCategoriesToExcel } from '@/shared/utils/excel/categoryExcel';
import { exportProductsToExcel } from '@/shared/utils/excel/productExcel';
import { categoriesApi, productsApi, adminApi } from '@/shared/api';
import { useToastStore } from '@/shared/stores/useToastStore';
import { AtelierButton, AtelierModal } from '../AtelierPrimitives';

interface ExcelExportButtonProps {
  type: 'category' | 'product';
  className?: string;
  selectedIds?: string[];
  currentCategory?: string;
  currentSearch?: string;
}

export const ExcelExportButton: React.FC<ExcelExportButtonProps> = ({
  type,
  className = '',
  selectedIds = [],
  currentCategory = 'all',
  currentSearch = '',
}) => {
  const [loading, setLoading] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [exportScope, setExportScope] = useState<'all' | 'filtered' | 'selected'>(
    selectedIds.length > 0 ? 'selected' : 'all'
  );
  const [includeImages, setIncludeImages] = useState(true);
  const { addToast } = useToastStore();

  const handleOpenExportModal = () => {
    if (type === 'category') {
      handleCategoryExport();
    } else {
      setExportScope(selectedIds.length > 0 ? 'selected' : 'all');
      setIsModalOpen(true);
    }
  };

  const handleCategoryExport = async () => {
    setLoading(true);
    try {
      const res = await categoriesApi.getCategories();
      const data = res.data || (res as any) || [];
      if (!Array.isArray(data) || data.length === 0) {
        addToast('Không có danh mục nào để xuất Excel.', 'info');
        return;
      }
      await exportCategoriesToExcel(data);
      addToast(`Đã xuất thành công ${data.length} danh mục ra tệp Excel!`, 'success');
    } catch (err: any) {
      addToast(`Lỗi xuất Excel: ${err.message || 'Không rõ nguyên nhân'}`, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleProductExport = async () => {
    setLoading(true);
    try {
      // 1. Try server-side export with direct image embedding
      try {
        const blob = await adminApi.exportProductsExcel({
          scope: exportScope,
          ids: exportScope === 'selected' ? selectedIds : undefined,
          category: exportScope === 'filtered' && currentCategory !== 'all' ? currentCategory : undefined,
          search: exportScope === 'filtered' && currentSearch ? currentSearch : undefined,
          includeImages,
          maxItems: 500,
        });

        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        const dateStr = new Date().toISOString().slice(0, 10);
        link.download = `danh-sach-san-pham-${dateStr}.xlsx`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);

        addToast(
          includeImages
            ? 'Đã xuất file Excel thành công kèm hình ảnh nhúng trực tiếp vào ô!'
            : 'Đã xuất file Excel danh sách sản phẩm thành công!',
          'success'
        );
        setIsModalOpen(false);
        return;
      } catch (serverErr: any) {
        // If server returned specific business error (e.g., > 500 products), rethrow to alert admin
        if (serverErr.message && (serverErr.message.includes('500') || serverErr.message.includes('lọc'))) {
          throw serverErr;
        }
        // Otherwise fallback to client-side exporter
        console.warn('Server Excel export failed, falling back to client-side:', serverErr);
      }

      // 2. Client-side fallback
      const [prodRes, catRes] = await Promise.all([
        productsApi.getProducts({ limit: 500 }),
        categoriesApi.getCategories(),
      ]);
      const rawProds = prodRes?.data ?? (prodRes as any);
      let prods = Array.isArray(rawProds)
        ? rawProds
        : Array.isArray(rawProds?.products)
          ? rawProds.products
          : [];
      const cats = catRes.data || (catRes as any) || [];

      if (!Array.isArray(prods) || prods.length === 0) {
        addToast('Không có sản phẩm nào để xuất Excel.', 'info');
        return;
      }

      // Filter prods based on scope
      if (exportScope === 'selected' && selectedIds.length > 0) {
        prods = prods.filter((p: any) => selectedIds.includes(p._id || p.id));
      } else if (exportScope === 'filtered') {
        if (currentCategory !== 'all') {
          prods = prods.filter(
            (p: any) =>
              p.category === currentCategory ||
              p.category_id === currentCategory ||
              (typeof p.category_id === 'object' && p.category_id?.slug === currentCategory)
          );
        }
        if (currentSearch) {
          const s = currentSearch.toLowerCase();
          prods = prods.filter(
            (p: any) =>
              (p.name || '').toLowerCase().includes(s) || (p.slug || '').toLowerCase().includes(s)
          );
        }
      }

      await exportProductsToExcel(prods, cats);
      addToast(
        `Đã xuất thành công ${prods.length} sản phẩm ra tệp Excel (Chế độ tương thích)!`,
        'success'
      );
      setIsModalOpen(false);
    } catch (err: any) {
      addToast(`Lỗi xuất Excel: ${err.message || 'Không rõ nguyên nhân'}`, 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleOpenExportModal}
        disabled={loading}
        className={`px-3.5 py-2 text-xs font-mono uppercase tracking-wider text-[var(--text-primary)] hover:text-[var(--accent)] hover:border-[var(--accent)] bg-[var(--bg-card)] hover:bg-[var(--bg-card-muted)] border border-[var(--border)] rounded-lg transition-all shadow-xs hover:shadow-sm flex items-center gap-1.5 disabled:opacity-50 cursor-pointer ${className}`}
        title={type === 'category' ? 'Xuất danh mục ra Excel' : 'Xuất danh sách sản phẩm ra Excel kèm ảnh nhúng'}
      >
        {loading ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--accent)]" />
        ) : (
          <FileSpreadsheet className="w-3.5 h-3.5 text-[var(--accent)]" />
        )}
        <span>{type === 'category' ? 'Xuất Excel Danh Mục' : 'Xuất Excel Sản Phẩm'}</span>
      </button>

      {/* Export Options Modal for Products */}
      <AtelierModal
        id="excel-export-products-modal"
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        size="md"
        mobileVariant="sheet"
        title="Xuất Dữ Liệu Sản Phẩm Ra Excel (.xlsx)"
        subtitle="Tùy chọn phạm vi xuất và hình thức nhúng hình ảnh"
        preventClose={loading}
        closeOnBackdrop={!loading}
        headerIcon={
          <div className="w-10 h-10 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-fresh)]/60 flex items-center justify-center text-[var(--text-heading)]">
            <FileSpreadsheet className="w-5 h-5" />
          </div>
        }
        footer={
          <div className="flex items-center justify-end gap-2.5">
            <AtelierButton
              variant="outline"
              size="md"
              onClick={() => setIsModalOpen(false)}
              disabled={loading}
            >
              Hủy Bỏ
            </AtelierButton>
            <AtelierButton
              variant="primary"
              size="md"
              onClick={handleProductExport}
              loading={loading}
              loadingText="Đang Tạo File Excel..."
              leftIcon={<Download className="w-4 h-4" />}
            >
              Bắt Đầu Xuất Excel
            </AtelierButton>
          </div>
        }
      >
        <div className="space-y-5 text-xs">
          {/* Scope Selection */}
          <div>
            <label className="text-[11px] font-sans font-semibold uppercase tracking-wider text-[var(--text-secondary)] block mb-2">
              1. Phạm Vi Dữ Liệu Cần Xuất
            </label>
            <div className="space-y-2">
              <label className="flex items-center gap-3 p-3 bg-[var(--bg-alt)] border border-[var(--border)] rounded-xl cursor-pointer hover:border-[var(--accent-fresh)] transition-colors">
                <input
                  type="radio"
                  name="exportScope"
                  value="all"
                  checked={exportScope === 'all'}
                  onChange={() => setExportScope('all')}
                  className="text-[var(--accent)] focus:ring-[var(--accent)]"
                />
                <div className="text-xs">
                  <div className="font-semibold text-[var(--text-heading)]">Tất cả sản phẩm trong hệ thống</div>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    Xuất toàn bộ kho hàng (tối đa 500 sản phẩm có ảnh nhúng)
                  </div>
                </div>
              </label>

              <label className="flex items-center gap-3 p-3 bg-[var(--bg-alt)] border border-[var(--border)] rounded-xl cursor-pointer hover:border-[var(--accent-fresh)] transition-colors">
                <input
                  type="radio"
                  name="exportScope"
                  value="filtered"
                  checked={exportScope === 'filtered'}
                  onChange={() => setExportScope('filtered')}
                  className="text-[var(--accent)] focus:ring-[var(--accent)]"
                />
                <div className="text-xs">
                  <div className="font-semibold text-[var(--text-heading)]">Theo bộ lọc hiện tại trên trang</div>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    {currentCategory !== 'all' && `Danh mục: ${currentCategory} • `}
                    {currentSearch ? `Từ khóa: "${currentSearch}"` : 'Theo điều kiện đang lọc'}
                  </div>
                </div>
              </label>

              <label
                className={`flex items-center gap-3 p-3 bg-[var(--bg-alt)] border border-[var(--border)] rounded-xl transition-colors ${
                  selectedIds.length > 0
                    ? 'cursor-pointer hover:border-[var(--accent-fresh)]'
                    : 'opacity-50 cursor-not-allowed'
                }`}
              >
                <input
                  type="radio"
                  name="exportScope"
                  value="selected"
                  disabled={selectedIds.length === 0}
                  checked={exportScope === 'selected'}
                  onChange={() => setExportScope('selected')}
                  className="text-[var(--accent)] focus:ring-[var(--accent)]"
                />
                <div className="text-xs">
                  <div className="font-semibold text-[var(--text-heading)]">
                    Chỉ sản phẩm đã chọn ({selectedIds.length} sản phẩm)
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    {selectedIds.length > 0
                      ? 'Xuất danh sách sản phẩm bạn đang tích chọn ở bảng'
                      : 'Hãy tích chọn sản phẩm ở bảng trước để dùng tùy chọn này'}
                  </div>
                </div>
              </label>
            </div>
          </div>

          {/* Image Option */}
          <div>
            <label className="text-[11px] font-sans font-semibold uppercase tracking-wider text-[var(--text-secondary)] block mb-2">
              2. Cấu Hình Hình Ảnh Nhúng
            </label>
            <label className="flex items-start gap-3 p-3.5 bg-[var(--bg-sage-tint)] border border-[var(--accent-fresh)]/60 rounded-xl cursor-pointer">
              <input
                type="checkbox"
                checked={includeImages}
                onChange={(e) => setIncludeImages(e.target.checked)}
                className="mt-0.5 rounded text-[var(--accent)] focus:ring-[var(--accent)] border-[var(--border)]"
              />
              <div className="text-xs space-y-1">
                <div className="font-semibold text-[var(--text-heading)] flex items-center gap-1.5">
                  <ImageIcon className="w-3.5 h-3.5 text-[var(--accent)]" />
                  <span>Nhúng hình ảnh trực tiếp vào ô Excel (Khuyên dùng)</span>
                </div>
                <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
                  Hình ảnh được tải về, nén JPEG chất lượng 80%, thu nhỏ tối đa 300px và neo cố định vào ô
                  (&apos;oneCell&apos;). Tương thích hoàn toàn với Microsoft Excel, WPS Office, Apple Numbers mà không
                  cần kết nối internet khi mở file.
                </p>
              </div>
            </label>
          </div>

          {/* Safety notice */}
          <div className="p-3.5 bg-[var(--bg-alt)] border border-[var(--border)] rounded-xl text-[11px] text-[var(--text-muted)] space-y-1">
            <div className="font-semibold text-[var(--text-heading)] flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-[var(--accent)]" />
              <span>Quy định an toàn &amp; giới hạn hệ thống:</span>
            </div>
            <p>
              Tối đa 500 sản phẩm có ảnh nhúng cho mỗi lần xuất nhằm tối ưu RAM và tránh gián đoạn mạng.
              Tên file tự động đính kèm ngày xuất.
            </p>
          </div>
        </div>
      </AtelierModal>
  </>
);
};
