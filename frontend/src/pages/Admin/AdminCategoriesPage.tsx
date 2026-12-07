import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { AdminLayout } from './AdminLayout';
import { Plus, FolderTree, AlertCircle, Loader2 } from 'lucide-react';
import { categoriesApi, adminApi, productsApi } from '@/shared/api';
import { useToastStore } from '@/shared/stores/useToastStore';
import { CategoryImageUploader } from '@/shared/components/category/CategoryImageUploader';
import { TablePagination } from '@/shared/components/TablePagination';
import { StatusBadge } from '@/shared/components/StatusBadge';
import { ErrorState } from '@/shared/components/StatePanel';
import { AdminActionGroup, EditActionButton, DeleteActionButton } from '@/shared/components/AdminActionButton';
import {
  AtelierButton,
  AtelierInput,
  AtelierModal,
  AtelierTextarea,
  ConfirmDialog,
} from '@/shared/components/AtelierPrimitives';

export const AdminCategoriesPage: React.FC = () => {
  const [categories, setCategories] = useState<any[]>([]);
  const [productCounts, setProductCounts] = useState<Record<string, number>>({});
  const [productStocks, setProductStocks] = useState<Record<string, number>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  // Modal form states
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCat, setEditingCat] = useState<any | null>(null);
  const [formName, setFormName] = useState('');
  const [formSlug, setFormSlug] = useState('');
  const [formImage, setFormImage] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<{ id: string; name: string } | null>(null);
  const [page, setPage] = useState(1);

  const { addToast } = useToastStore();

  const paginatedCategories = useMemo(() => {
    const start = (page - 1) * 10;
    return categories.slice(start, start + 10);
  }, [categories, page]);

  const fetchCategories = useCallback(async (silent = false) => {
    if (!silent) setIsLoading(true);
    setLoadError(false);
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
      setLoadError(true);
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

  const handleDelete = (id: string, name: string) => {
    const count = productCounts[id] || 0;
    if (count > 0) {
      addToast(`Không thể xóa danh mục "${name}" vì đang có ${count} sản phẩm thuộc danh mục này.`, 'error');
      return;
    }
    setConfirmDelete({ id, name });
  };

  const executeDeleteCategory = async () => {
    if (!confirmDelete) return;
    const { id, name } = confirmDelete;
    setDeletingId(id);
    try {
      await adminApi.deleteCategory(id);
      addToast(`Đã xóa danh mục "${name}" thành công!`, 'success');
      setCategories((prev) => prev.filter((c) => c._id !== id && c.id !== id));
      setConfirmDelete(null);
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
      subtitle="Quản lý cấu trúc cây danh mục và hình ảnh đại diện"
    >
      <div className="space-y-6">
        {/* Action Header & Toolbar */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
          <div className="text-xs text-[var(--text-muted)]">
            Tổng cộng: <strong className="text-[var(--text-primary)] font-mono">{categories.length}</strong> danh mục
          </div>

          <div className="flex flex-wrap items-center gap-2">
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
          ) : loadError ? (
            <div className="p-8">
              <ErrorState
                title="Không thể tải danh sách danh mục"
                message="Đã xảy ra lỗi khi kết nối máy chủ. Vui lòng thử lại."
                onRetry={() => fetchCategories(false)}
              />
            </div>
          ) : categories.length === 0 ? (
            <div className="p-16 text-center space-y-3">
              <FolderTree className="w-10 h-10 text-[var(--text-muted)]/40 mx-auto" />
              <h4 className="text-xs font-medium text-[var(--text-primary)]">Chưa có danh mục nào</h4>
              <p className="text-[11px] text-[var(--text-muted)] max-w-sm mx-auto">
                Quý khách có thể thêm danh mục đầu tiên để bắt đầu phân loại sản phẩm.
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

                          <td className="py-3.5 px-4 font-sans font-medium text-[var(--text-primary)] text-sm">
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
        <AtelierModal
          id="admin-category-form-modal"
          isOpen={isModalOpen}
          onClose={() => setIsModalOpen(false)}
          size="md"
          mobileVariant="sheet"
          title={editingCat ? 'Chỉnh Sửa Danh Mục Thời Trang' : 'Tạo Danh Mục Thời Trang Mới'}
          subtitle="Quản lý tên hiển thị, ảnh đại diện và đường dẫn danh mục"
          preventClose={isSaving}
          closeOnBackdrop={!isSaving}
          footer={
            <div className="flex items-center justify-end gap-2.5">
              <AtelierButton
                variant="outline"
                size="md"
                onClick={() => setIsModalOpen(false)}
                disabled={isSaving}
              >
                Hủy
              </AtelierButton>
              <AtelierButton
                type="submit"
                form="admin-category-form"
                variant="primary"
                size="md"
                loading={isSaving}
                loadingText="Đang Lưu..."
              >
                {editingCat ? 'Cập Nhật' : 'Tạo Mới'}
              </AtelierButton>
            </div>
          }
        >
          <form id="admin-category-form" onSubmit={handleSave} className="space-y-4 text-xs">
            <AtelierInput
              label="Tên Danh Mục"
              required
              value={formName}
              onChange={(e) => setFormName(e.target.value)}
              placeholder="Ví dụ: Đầm Dạ Tiệc"
            />

            <CategoryImageUploader
              value={formImage}
              onChange={setFormImage}
              required={true}
            />

            <AtelierInput
              label="Đường Dẫn Slug (Tùy chọn)"
              value={formSlug}
              onChange={(e) => setFormSlug(e.target.value)}
              placeholder="Tuỳ chọn (hệ thống tự động sinh từ tên nếu để trống)"
              className="font-mono"
            />

            <AtelierTextarea
              label="Mô Tả Định Hướng"
              rows={3}
              value={formDescription}
              onChange={(e) => setFormDescription(e.target.value)}
              placeholder="Mô tả phong cách, kiểu dáng hoặc chất liệu..."
            />
          </form>
        </AtelierModal>

        <ConfirmDialog
          id="confirm-delete-category"
          isOpen={Boolean(confirmDelete)}
          onClose={() => setConfirmDelete(null)}
          onConfirm={executeDeleteCategory}
          title="Xác Nhận Xóa Danh Mục"
          description={
            <>
              Quý khách có chắc chắn muốn xóa danh mục{' '}
              <strong className="text-[var(--text-heading)]">"{confirmDelete?.name}"</strong>?
            </>
          }
          confirmText="Xóa Danh Mục"
          cancelText="Hủy Bỏ"
          variant="danger"
          isLoading={Boolean(deletingId)}
        />

      </div>
    </AdminLayout>
  );
};
