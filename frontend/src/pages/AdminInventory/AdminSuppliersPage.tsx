import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import { AdminLayout } from '../Admin/AdminLayout';
import { InventoryTabs } from './components/InventoryTabs';
import { inventoryApi, type SupplierItem } from '@/shared/api/inventoryApi';
import { useAuthStore } from '@/shared/stores/useAuthStore';
import { PERMISSIONS } from '@/shared/config/routePermissions';
import { useInventoryConfig } from '@/shared/contexts/InventoryConfigContext';
import { useToastStore } from '@/shared/stores/useToastStore';
import {
  AtelierButton,
  AtelierInput,
  AtelierModal,
  ConfirmDialog,
} from '@/shared/components/AtelierPrimitives';
import {
  AdminActionGroup,
  DeleteActionButton,
  EditActionButton,
} from '@/shared/components/AdminActionButton';

export const AdminSuppliersPage: React.FC = () => {
  const { addToast } = useToastStore();
  const { user, permissions } = useAuthStore();
  const { remoteWriteBlocked } = useInventoryConfig();
  const isAdmin = user?.role === 'admin' || user?.vipTier === 'admin';
  const canEdit = isAdmin || permissions.includes(PERMISSIONS.INVENTORY_IMPORT);
  const canDelete = isAdmin || permissions.includes(PERMISSIONS.INVENTORY_CANCEL);

  const [suppliers, setSuppliers] = useState<SupplierItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<SupplierItem | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<SupplierItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [form, setForm] = useState({
    code: '',
    name: '',
    phone: '',
    email: '',
    taxCode: '',
    address: '',
    note: '',
    isActive: true,
  });

  const loadSuppliers = useCallback(async () => {
    setLoading(true);
    try {
      const list = await inventoryApi.listSuppliers({ q: search });
      setSuppliers(list);
    } catch (err: any) {
      addToast(err?.message || 'Không thể tải danh sách nhà cung cấp', 'error');
    } finally {
      setLoading(false);
    }
  }, [search, addToast]);

  useEffect(() => {
    loadSuppliers();
  }, [loadSuppliers]);

  const openCreate = () => {
    setEditing(null);
    setForm({ code: '', name: '', phone: '', email: '', taxCode: '', address: '', note: '', isActive: true });
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (sup: SupplierItem) => {
    setEditing(sup);
    setForm({
      code: sup.code || '',
      name: sup.name || '',
      phone: sup.phone || '',
      email: sup.email || '',
      taxCode: sup.taxCode || '',
      address: sup.address || '',
      note: sup.note || '',
      isActive: sup.isActive !== false,
    });
    setFormError(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (remoteWriteBlocked) {
      setFormError('Vui lòng tick xác nhận trên banner DB từ xa trước khi lưu.');
      return;
    }
    if (!form.name.trim()) {
      setFormError('Tên nhà cung cấp là bắt buộc');
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      if (editing) {
        await inventoryApi.updateSupplier(editing._id, form);
        addToast('Đã cập nhật nhà cung cấp', 'success');
      } else {
        await inventoryApi.createSupplier(form);
        addToast('Đã thêm nhà cung cấp mới', 'success');
      }
      setModalOpen(false);
      await loadSuppliers();
    } catch (err: any) {
      setFormError(err?.response?.data?.message || err?.message || 'Lưu nhà cung cấp thất bại');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (sup: SupplierItem) => {
    if (remoteWriteBlocked) {
      addToast('Vui lòng xác nhận cảnh báo DB từ xa trước khi xóa.', 'error');
      return;
    }
    setConfirmDelete(sup);
  };

  const executeDeleteSupplier = async () => {
    if (!confirmDelete) return;
    setDeleting(true);
    try {
      await inventoryApi.deleteSupplier(confirmDelete._id);
      addToast('Đã cập nhật trạng thái nhà cung cấp', 'success');
      setConfirmDelete(null);
      await loadSuppliers();
    } catch (err: any) {
      addToast(err?.message || 'Không thể xóa nhà cung cấp', 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <AdminLayout
      title="Nhà Cung Cấp"
      subtitle="Quản lý danh sách xưởng may, nhà cung cấp vải và đối tác nhập hàng"
    >
      <div className="space-y-5">
        <InventoryTabs />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative w-full sm:w-72 text-xs">
            <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm mã, tên hoặc SĐT nhà cung cấp..."
              className="w-full pl-8 pr-3 py-2 bg-[var(--input-bg)] border border-[var(--border)] rounded-sm"
            />
          </div>
          {canEdit && (
            <button
              type="button"
              onClick={openCreate}
              className="px-4 py-2 text-xs font-mono uppercase tracking-wider bg-[var(--accent)] text-[var(--accent-contrast)] font-bold rounded-sm inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Thêm nhà cung cấp</span>
            </button>
          )}
        </div>

        <div className="bg-[var(--bg-card)] border border-[var(--border)] rounded-sm overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[680px]">
            <thead className="bg-[var(--bg-alt)] text-[var(--text-muted)] font-mono uppercase text-[11px] border-b border-[var(--border)]">
              <tr>
                <th className="p-3">Mã NCC</th>
                <th className="p-3">Tên nhà cung cấp</th>
                <th className="p-3">Điện thoại</th>
                <th className="p-3">Email</th>
                <th className="p-3">Trạng thái</th>
                <th className="p-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {loading ? (
                <tr>
                  <td colSpan={6} className="p-6 text-center text-[var(--text-muted)]">
                    Đang tải...
                  </td>
                </tr>
              ) : suppliers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-6 text-center text-[var(--text-muted)]">
                    Chưa có nhà cung cấp nào.
                  </td>
                </tr>
              ) : (
                suppliers.map((s) => (
                  <tr key={s._id} className="hover:bg-[var(--table-row-hover)]">
                    <td className="p-3 font-mono font-semibold">{s.code}</td>
                    <td className="p-3 font-medium">{s.name}</td>
                    <td className="p-3 font-mono">{s.phone || '—'}</td>
                    <td className="p-3">{s.email || '—'}</td>
                    <td className="p-3">
                      <span
                        className={`px-2 py-0.5 text-[11px] font-mono border rounded-sm ${
                          s.isActive
                            ? 'bg-emerald-500/15 text-emerald-500 border-emerald-500/30'
                            : 'bg-zinc-500/15 text-zinc-400 border-zinc-500/30'
                        }`}
                      >
                        {s.isActive ? 'Hoạt động' : 'Ngừng'}
                      </span>
                    </td>
                    <td className="p-3 text-right">
                      <AdminActionGroup>
                        {canEdit && (
                          <EditActionButton
                            onClick={() => openEdit(s)}
                            title={`Sửa ${s.name}`}
                            ariaLabel={`Sửa ${s.name}`}
                          />
                        )}
                        {canDelete && (
                          <DeleteActionButton
                            onClick={() => handleDelete(s)}
                            title={`Xóa ${s.name}`}
                            ariaLabel={`Xóa ${s.name}`}
                          />
                        )}
                      </AdminActionGroup>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <AtelierModal
          id="admin-supplier-modal"
          isOpen={modalOpen}
          onClose={() => setModalOpen(false)}
          size="md"
          mobileVariant="sheet"
          title={editing ? 'Cập Nhật Nhà Cung Cấp' : 'Thêm Nhà Cung Cấp'}
          subtitle="Quản lý thông tin liên hệ đối tác và xưởng sản xuất"
          preventClose={saving}
          closeOnBackdrop={!saving}
          footer={
            <div className="flex items-center justify-end gap-2.5">
              <AtelierButton
                variant="outline"
                size="md"
                onClick={() => setModalOpen(false)}
                disabled={saving}
              >
                Đóng
              </AtelierButton>
              <AtelierButton
                type="submit"
                form="admin-supplier-form"
                variant="primary"
                size="md"
                loading={saving}
                loadingText="Đang lưu..."
                disabled={remoteWriteBlocked}
              >
                Lưu
              </AtelierButton>
            </div>
          }
        >
          <form id="admin-supplier-form" onSubmit={handleSave} className="space-y-4 text-xs">
            {formError && (
              <div role="alert" className="p-3 rounded-xl bg-[var(--status-error)]/10 border border-[var(--status-error)]/30 text-[var(--status-error)]">
                {formError}
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <AtelierInput
                label="Mã NCC"
                value={form.code}
                onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
                placeholder="Tự sinh nếu trống"
                className="font-mono"
              />
              <AtelierInput
                label="Tên NCC"
                required
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <AtelierInput
                label="Số điện thoại"
                value={form.phone}
                onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                className="font-mono"
              />
              <AtelierInput
                type="email"
                label="Email"
                value={form.email}
                onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
              />
            </div>
            <AtelierInput
              label="Địa chỉ"
              value={form.address}
              onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
            />
          </form>
        </AtelierModal>

        <ConfirmDialog
          id="confirm-delete-supplier"
          isOpen={Boolean(confirmDelete)}
          onClose={() => setConfirmDelete(null)}
          onConfirm={executeDeleteSupplier}
          title="Xác Nhận Ngừng Nhà Cung Cấp"
          description={
            <>
              Bạn có chắc chắn muốn xóa / ngừng hoạt động nhà cung cấp{' '}
              <strong className="text-[var(--text-heading)]">"{confirmDelete?.name}"</strong>?
            </>
          }
          confirmText="Xác Nhận"
          cancelText="Hủy Bỏ"
          variant="danger"
          isLoading={deleting}
        />
      </div>
    </AdminLayout>
  );
};
