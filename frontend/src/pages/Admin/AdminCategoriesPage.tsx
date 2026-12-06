import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { AdminLayout } from './AdminLayout';
import { Plus, FolderTree, Upload, AlertCircle, Loader2, X } from 'lucide-react';
import { categoriesApi, adminApi, productsApi } from '@/shared/api';
import { useToastStore } from '@/shared/stores/useToastStore';
import { CategoryImageUploader } from '@/shared/components/category/CategoryImageUploader';
import { ExcelTemplateButton } from '@/shared/components/excel/ExcelTemplateButton';
import { ExcelExportButton } from '@/shared/components/excel/ExcelExportButton';
import { ExcelImportModal } from '@/shared/components/excel/ExcelImportModal';
import { useModal, ModalPortal } from '@/shared/context/ModalContext';
import { TablePagination } from '@/shared/components/TablePagination';
import { StatusBadge } from '@/shared/components/StatusBadge';
import { AdminActionGroup, EditActionButton, DeleteActionButton } from '@/shared/components/AdminActionButton';

export const AdminCategoriesPage: React.FC = () => {
  const [categories, setCategories] = useState<any[]>([]);
  const [productCounts, setProductCounts] = useState<Record<string, number>>({});
  const [productStocks, setProductStocks] = useState<Record<string, number>>({});
  const [isLoading, setIsLoading] = useState(true);

  // Modal form states
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);

  const { overlayZIndex, contentZIndex } = useModal({
    id: 'admin-category-form-modal',
    isOpen: isModalOpen,
    onClose: () => setIsModalOpen(false),
  });
  const [editingCat, setEditingCat] = useState<any | null>(null);
  const [formName, setFormName] = useState('');
  const [formSlug, setFormSlug] = useState('');
  const [formImage, setFormImage] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [page, setPage] = useState(1);

  const { addToast } = useToastStore();

  const paginatedCategories = useMemo(() => {
    const start = (page - 1) * 10;
    return categories.slice(start, start + 10);
  }, [categories, page]);

  const fetchCategories = useCallback(async (silent = false) => {
    if (!silent) setIsLoading(true);
    try {
      const [catRes, prodRes] = await Promise.all([
        categoriesApi.getCategories(),
        productsApi.getProducts({ limit: 500 }).catch(() => ({ data: [] })),
      ]);

      const catData = catRes?.data || (catRes as any);
      if (Array.isArray(catData)) {
        setCategories(catData);
      } else {
        setCategories([]);
      }

      // Calculate product count and total stock per category
      const rawProd = prodRes?.data ?? (prodRes as any);
      const prods = Array.isArray(rawProd)
        ? rawProd
        : Array.isArray(rawProd?.products)
          ? rawProd.products
          : [];
      const counts: Record<string, number> = {};
      const stocks: Record<string, number> = {};
      prods.forEach((p: any) => {
        const key = typeof p.category_id === 'object' ? (p.category_id?._id || p.category_id?.id) : p.category_id;
        if (key) {
          const k = String(key);
          counts[k] = (counts[k] || 0) + 1;
          const pStock = Number(p.totalStock ?? p.available_stock ?? p.stock ?? 0);
          stocks[k] = (stocks[k] || 0) + (Number.isFinite(pStock) ? pStock : 0);
        }
      });
      if (Array.isArray(catData)) {
        catData.forEach((c: any) => {
          const cid = String(c._id || c.id || '');
          if (!cid) return;
          if (typeof c.productCount === 'number') counts[cid] = c.productCount;
          if (typeof c.totalStock === 'number') stocks[cid] = c.totalStock;
        });
      }
      setProductCounts(counts);
      setProductStocks(stocks);
    } catch (_err: any) {
      addToast('Không thể tải danh sách danh mục từ máy chủ.', 'error');
    } finally {
      if (!silent) setIsLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    fetchCategories();
  }, [fetchCategories]);

  const handleOpenCreate = () => {
    setEditingCat(null);
    setFormName('');
    setFormSlug('');
    setFormImage('');
    setFormDescription('');
    setIsModalOpen(true);
  };

  const handleOpenEdit = (cat: any) => {
    setEditingCat(cat);
    setFormName(cat.name || '');
    setFormSlug(cat.slug || '');
    setFormImage(cat.image || '');
    setFormDescription(cat.description || '');
    setIsModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = formName.trim();
    if (!trimmedName) {
      addToast('Vui lòng nhập tên danh mục.', 'error');
      return;
    }

    if (!formImage.trim()) {
      addToast('Hình ảnh đại diện danh mục là bắt buộc theo quy định của hệ thống.', 'error');
      return;
    }

    setIsSaving(true);
    try {
      const payload = {
        name: trimmedName,
        image: formImage.trim(),
        slug: formSlug.trim() || undefined,
        description: formDescription.trim() || undefined,
      };

      if (editingCat) {
        const id = editingCat._id || editingCat.id;
        const res: any = await adminApi.updateCategory(id, payload);
        const updatedCat = res?.data || { ...editingCat, ...payload };
        // Cập nhật trực tiếp cục bộ, không reload lại toàn bộ bảng
        setCategories((prev) =>
          prev.map((c) => ((c._id || c.id) === id ? { ...c, ...updatedCat } : c))
        );
        addToast(`Cập nhật danh mục "${trimmedName}" thành công!`, 'success');
      } else {
        const res: any = await adminApi.createCategory(payload);
        const newCat = res?.data || { id: `cat-${Date.now()}`, ...payload };
        // Thêm trực tiếp vào đầu danh sách, không reload lại bảng
        setCategories((prev) => [newCat, ...prev]);
        addToast(`Đã thêm danh mục mới "${trimmedName}" thành công!`, 'success');
      }

      setIsModalOpen(false);
      setEditingCat(null);
      void fetchCategories(true);
    } catch (err: any) {
      const msg = err?.data?.message || err?.message || 'Lỗi khi lưu danh mục';
      addToast(`Không thể lưu danh mục: ${msg}`, 'error');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (id: string, name: string) => {
    const count = productCounts[id] || 0;
    if (count > 0) {
      addToast(`Không thể xóa danh mục "${name}" vì đang có ${count} sản phẩm thuộc danh mục này.`, 'error');
      return;
    }

    if (!window.confirm(`Quý khách có chắc chắn muốn xóa danh mục "${name}"?`)) return;

    setDeletingId(id);
    try {
      await adminApi.deleteCategory(id);
      addToast(`Đã xóa danh mục "${name}" thành công!`, 'success');
      // Loại bỏ mục trực tiếp khỏi danh sách, không reload lại toàn bộ bảng
      setCategories((prev) => prev.filter((c) => c._id !== id && c.id !== id));
      void fetchCategories(true);
    } catch (err: any) {
      const msg = err?.data?.message || err?.message || 'Lỗi khi xóa danh mục';
      addToast(`Không thể xóa danh mục: ${msg}`, 'error');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <AdminLayout
      title="Quản Lý Danh Mục Thời Trang"
      subtitle="Quản lý cấu trúc cây danh mục, hình ảnh đại diện, xuất nhập dữ liệu Excel"
    >
      <div className="space-y-6">
        {/* Action Header & Toolbar */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
          <div className="text-xs text-[var(--text-muted)]">
            Tổng cộng: <strong className="text-[var(--text-primary)] font-mono">{categories.length}</strong> danh mục
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Download Template */}
            <ExcelTemplateButton type="category" />

            {/* Import Excel */}
            <button
              type="button"
              onClick={() => setIsImportModalOpen(true)}
              className="px-3 py-2 text-xs font-mono uppercase tracking-wider text-[var(--text-secondary)] hover:text-[var(--text-primary)] bg-[var(--bg-card-muted)] hover:bg-[var(--table-row-hover)] border border-[var(--border)] rounded-sm transition-all flex items-center gap-1.5 shadow-sm"
              title="Nhập danh mục từ tệp Excel"
            >
              <Upload className="w-3.5 h-3.5 text-[var(--accent)]" />
              <span>Nhập Excel</span>
            </button>

            {/* Export Excel */}
            <ExcelExportButton type="category" />

            {/* Add Category */}
            <button
              type="button"
              onClick={handleOpenCreate}
              className="px-4 py-2 bg-[var(--accent)] text-[var(--accent-contrast)] border border-[var(--accent)] font-bold text-xs font-mono uppercase tracking-wider rounded-lg hover:brightness-105 transition-all shadow-md hover:shadow-lg flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Thêm Danh Mục Mới</span>
            </button>
          </div>
        </div>

        {/* Categories Table */}
        <div className="bg-[var(--bg-card)] border border-[var(--border)] rounded-sm overflow-hidden shadow-sm">
          {isLoading ? (
            <div className="p-16 text-center space-y-3">
              <Loader2 className="w-8 h-8 text-[var(--accent)] animate-spin mx-auto" />
              <p className="text-xs text-[var(--text-muted)]">Đang nạp dữ liệu danh mục thời trang từ máy chủ...</p>
            </div>
          ) : categories.length === 0 ? (
            <div className="p-16 text-center space-y-3">
              <FolderTree className="w-10 h-10 text-[var(--text-muted)]/40 mx-auto" />
              <h4 className="text-xs font-medium text-[var(--text-primary)]">Chưa có danh mục nào</h4>
              <p className="text-[11px] text-[var(--text-muted)] max-w-sm mx-auto">
                Quý khách có thể thêm danh mục đầu tiên hoặc nhập hàng loạt từ tệp Excel.
              </p>
              <button
                type="button"
                onClick={handleOpenCreate}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[var(--accent)] text-[var(--accent-contrast)] text-xs font-semibold rounded-sm mt-2 shadow-sm"
              >
                <Plus className="w-3.5 h-3.5" /> Tạo Danh Mục Đầu Tiên
              </button>
            </div>
          ) : (
            <div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-white/10 text-platinum-dark uppercase tracking-wider bg-white/5 font-mono text-[11px]">
                      <th className="py-3 px-3 w-12 text-center">STT</th>
                      <th className="py-3 px-4 w-16">Hình Ảnh</th>
                      <th className="py-3 px-4">Tên Danh Mục</th>
                      <th className="py-3 px-4">Đường Dẫn Slug</th>
                      <th className="py-3 px-4">Mô Tả Định Hướng</th>
                      <th className="py-3 px-4">Số Sản Phẩm</th>
                      <th className="py-3 px-4 text-right">Thao Tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {paginatedCategories.map((cat, idx) => {
                      const id = cat._id || cat.id;
                      const count = productCounts[id] ?? productCounts[cat.slug] ?? cat.productCount ?? 0;
                      const stockTotal = productStocks[id] ?? productStocks[cat.slug] ?? cat.totalStock ?? 0;
                      const hasRemainingStock = count > 0 && stockTotal > 0;
                      const deleteBlockedMsg = `Không thể xóa: danh mục còn ${count} sản phẩm (tổng ${stockTotal} sản phẩm trong kho)`;
                      return (
                        <tr key={id} className="hover:bg-white/5 transition-colors">
                          <td className="py-3 px-3 text-center font-mono text-xs text-[var(--text-muted)]">
                            {(page - 1) * 10 + idx + 1}
                          </td>
                          {/* Image Thumbnail */}
                          <td className="py-3 px-4">
                            {cat.image ? (
                              <img
                                src={cat.image}
                                alt={cat.name}
                                className="w-10 h-10 rounded-sm object-cover bg-noir-950 border border-white/10"
                                onError={(e) => {
                                  (e.target as HTMLImageElement).src = 'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=200';
                                }}
                              />
                            ) : (
                              <div
                                className="w-10 h-10 rounded-sm bg-white/5 border border-amber-800/40 flex items-center justify-center text-amber-400"
                                title="Thiếu ảnh đại diện"
                              >
                                <AlertCircle className="w-5 h-5" />
                              </div>
                            )}
                          </td>

                          <td className="py-3.5 px-4 font-serif font-medium text-[var(--text-primary)] text-sm">
                            {cat.name}
                          </td>
                          <td className="py-3.5 px-4 font-mono text-[var(--accent)]">{cat.slug}</td>
                          <td className="py-3.5 px-4 text-[var(--text-muted)] max-w-xs truncate">
                            {cat.description || 'Danh mục thời trang cao cấp'}
                          </td>
                          <td className="py-3.5 px-4 font-mono">
                            <StatusBadge variant="neutral">
                              {count} sản phẩm
                            </StatusBadge>
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            <AdminActionGroup>
                              <EditActionButton
                                onClick={() => handleOpenEdit(cat)}
                                title="Chỉnh sửa danh mục"
                              />
                              {hasRemainingStock ? (
                                <span
                                  className="relative inline-flex group cursor-not-allowed"
                                  title={deleteBlockedMsg}
                                >
                                  <DeleteActionButton
                                    onClick={() => {}}
                                    disabled
                                    title={deleteBlockedMsg}
                                    ariaLabel={deleteBlockedMsg}
                                  />
                                  <span
                                    role="tooltip"
                                    className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-150 absolute right-0 bottom-full mb-2 z-30 w-max max-w-[260px] whitespace-normal text-left px-2.5 py-1.5 rounded-sm bg-[var(--text-primary)] text-[var(--bg-page)] text-[11px] font-sans leading-snug shadow-lg"
                                  >
                                    {deleteBlockedMsg}
                                  </span>
                                </span>
                              ) : (
                                <DeleteActionButton
                                  onClick={() => handleDelete(id, cat.name)}
                                  disabled={deletingId === id}
                                  loading={deletingId === id}
                                  title="Xóa danh mục"
                                />
                              )}
                            </AdminActionGroup>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <TablePagination
                currentPage={page}
                totalItems={categories.length}
                pageSize={10}
                onPageChange={setPage}
                itemName="danh mục"
              />
            </div>
          )}
        </div>

        {/* Modal Create / Edit */}
        {isModalOpen && (
          <ModalPortal>
            <div
              className="fixed inset-0 bg-[rgba(26,26,23,0.55)] backdrop-blur-sm flex items-center justify-center p-4 pointer-events-auto"
              style={{ zIndex: overlayZIndex }}
              onClick={(e) => {
                if (e.target === e.currentTarget && !isSaving) setIsModalOpen(false);
              }}
              role="dialog"
              aria-modal="true"
              aria-label={editingCat ? 'Chỉnh Sửa Danh Mục' : 'Tạo Danh Mục Mới'}
            >
              <div
                className="bg-[var(--surface)] border border-[var(--border)] w-full max-w-md p-6 rounded-sm text-[var(--text)] space-y-4 max-h-[calc(100dvh-32px)] overflow-y-auto shadow-2xl admin-content-scrollbar"
                style={{ zIndex: contentZIndex }}
              >
                <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
                  <h3 className="font-display text-base font-semibold text-[var(--text)] uppercase tracking-wider">
                    {editingCat ? 'Chỉnh Sửa Danh Mục Thời Trang' : 'Tạo Danh Mục Thời Trang Mới'}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="p-1 text-[var(--text-muted)] hover:text-[var(--text)] transition-colors"
                    aria-label="Đóng"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

              <form onSubmit={handleSave} className="space-y-4 text-xs">
                {/* Category Name */}
                <div>
                  <label className="block text-[11px] font-mono uppercase tracking-wider text-[var(--text)] mb-1">
                    Tên Danh Mục <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="Ví dụ: Đầm Dạ Tiệc"
                    className="w-full px-3 py-2 bg-[var(--bg-alt)] border border-[var(--border)] focus:border-[var(--accent)] outline-none text-[var(--text)] rounded-sm"
                  />
                </div>

                {/* Category Image Uploader */}
                <CategoryImageUploader
                  value={formImage}
                  onChange={setFormImage}
                  required={true}
                />

                {/* Slug */}
                <div>
                  <label className="block text-[11px] font-mono uppercase tracking-wider text-[var(--text)] mb-1">
                    Đường Dẫn Slug (Tùy chọn)
                  </label>
                  <input
                    type="text"
                    value={formSlug}
                    onChange={(e) => setFormSlug(e.target.value)}
                    placeholder="Tuỳ chọn (hệ thống tự động sinh từ tên nếu để trống)"
                    className="w-full px-3 py-2 bg-[var(--bg-alt)] border border-[var(--border)] focus:border-[var(--accent)] outline-none font-mono text-[var(--text)] rounded-sm"
                  />
                </div>

                {/* Description */}
                <div>
                  <label className="block text-[11px] font-mono uppercase tracking-wider text-[var(--text)] mb-1">
                    Mô Tả Định Hướng
                  </label>
                  <textarea
                    rows={3}
                    value={formDescription}
                    onChange={(e) => setFormDescription(e.target.value)}
                    placeholder="Mô tả phong cách, kiểu dáng hoặc chất liệu..."
                    className="w-full px-3 py-2 bg-[var(--bg-alt)] border border-[var(--border)] focus:border-[var(--accent)] outline-none text-[var(--text)] rounded-sm"
                  />
                </div>

                {/* Action buttons */}
                <div className="pt-4 flex justify-end gap-2 border-t border-[var(--border)]">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    disabled={isSaving}
                    className="px-4 py-2 border border-[var(--border)] hover:border-[var(--accent)] bg-[var(--bg-card)] text-[var(--text)] hover:text-[var(--accent)] rounded-lg text-xs font-mono uppercase tracking-wider transition-all shadow-xs hover:shadow-sm cursor-pointer"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={isSaving}
                    className="px-5 py-2 bg-[var(--accent)] text-[var(--accent-contrast)] border border-[var(--accent)] font-bold rounded-lg text-xs font-mono uppercase tracking-wider hover:brightness-105 shadow-md hover:shadow-lg transition-all flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                  >
                    {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>{isSaving ? 'Đang Lưu...' : editingCat ? 'Cập Nhật' : 'Tạo Mới'}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
          </ModalPortal>
        )}

        {/* Excel Import Modal */}
        <ExcelImportModal
          isOpen={isImportModalOpen}
          onClose={() => setIsImportModalOpen(false)}
          type="category"
          onSuccess={fetchCategories}
        />
      </div>
    </AdminLayout>
  );
};
