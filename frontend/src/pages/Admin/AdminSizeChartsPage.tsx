import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Ruler, Trash2, Save } from 'lucide-react';
import { AdminLayout } from './AdminLayout';
import { api } from '@/shared/api/client';
import { useToastStore } from '@/shared/stores/useToastStore';
import {
  AtelierButton,
  AtelierInput,
  AtelierModal,
  AtelierSelect,
  ConfirmDialog,
} from '@/shared/components/AtelierPrimitives';
import {
  AdminActionGroup,
  DeleteActionButton,
  EditActionButton,
} from '@/shared/components/AdminActionButton';

interface SizeChartRow {
  size: string;
  bust?: string;
  waist?: string;
  hips?: string;
  height?: string;
  length?: string;
}

interface SizeChartItem {
  inUse?: boolean;
  _id: string;
  code: string;
  name: string;
  unit: 'cm' | 'inch';
  notes?: string;
  rows: SizeChartRow[];
}

const EMPTY_ROW = (): SizeChartRow => ({
  size: '',
  bust: '',
  waist: '',
  hips: '',
  height: '',
  length: '',
});

export const AdminSizeChartsPage: React.FC = () => {
  const { addToast } = useToastStore();
  const [charts, setCharts] = useState<SizeChartItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [editing, setEditing] = useState<Partial<SizeChartItem> | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<SizeChartItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchCharts = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/admin/size-charts');
      const list = (res as any)?.data ?? res ?? [];
      setCharts(Array.isArray(list) ? list : []);
    } catch (err: any) {
      addToast(err?.response?.data?.message || 'Không thể tải danh sách bảng size', 'error');
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    fetchCharts();
  }, [fetchCharts]);

  const handleOpenCreate = () => {
    setEditing({
      code: '',
      name: '',
      unit: 'cm',
      notes: '',
      rows: [
        { size: 'S', bust: '82-86', waist: '64-68', hips: '88-92', height: '155-162', length: '' },
        { size: 'M', bust: '86-90', waist: '68-72', hips: '92-96', height: '160-168', length: '' },
      ],
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    if (!editing.code?.trim() || !editing.name?.trim()) {
      addToast('Vui lòng nhập mã và tên bảng size', 'error');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        code: editing.code.trim().toUpperCase(),
        name: editing.name.trim(),
        unit: editing.unit || 'cm',
        notes: editing.notes?.trim() || '',
        rows: (editing.rows || []).filter((r) => r.size.trim()),
      };
      if (editing._id) {
        await api.put(`/admin/size-charts/${editing._id}`, payload);
        addToast('Cập nhật bảng size thành công', 'success');
      } else {
        await api.post('/admin/size-charts', payload);
        addToast('Tạo bảng size thành công', 'success');
      }
      setEditing(null);
      fetchCharts();
    } catch (err: any) {
      addToast(err?.response?.data?.message || 'Lưu bảng size thất bại', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (chart: SizeChartItem) => {
    setConfirmDelete(chart);
  };

  const executeDelete = async () => {
    if (!confirmDelete) return;
    setDeleting(true);
    try {
      await api.delete(`/admin/size-charts/${confirmDelete._id}`);
      addToast('Đã xóa bảng size', 'success');
      setConfirmDelete(null);
      fetchCharts();
    } catch (err: any) {
      addToast(err?.response?.data?.message || 'Xóa bảng size thất bại', 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <AdminLayout
      title="Quản Lý Bảng Size"
      subtitle="Thiết lập bảng thông số kích cỡ chuẩn dùng chung cho các dòng sản phẩm"
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-[var(--text-muted)] font-mono">
            <Ruler className="w-4 h-4 text-[var(--accent)]" />
            <span>Tổng {charts.length} bảng size</span>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleOpenCreate}
              className="px-4 py-2 bg-[var(--accent)] text-[var(--accent-contrast)] text-xs font-mono font-bold uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Thêm Bảng Size</span>
            </button>
          </div>
        </div>

        <div className="bg-[var(--bg-card)] border border-[var(--border)] overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[var(--bg-alt)] border-b border-[var(--border)] text-[var(--text-muted)] uppercase font-mono">
              <tr>
                <th className="p-3">Mã</th>
                <th className="p-3">Tên bảng size</th>
                <th className="p-3">Đơn vị</th>
                <th className="p-3">Số cỡ</th>
                <th className="p-3">Ghi chú</th>
                <th className="p-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {loading ? (
                <tr>
                  <td colSpan={6} className="p-6 text-center text-[var(--text-muted)]">
                    Đang tải dữ liệu...
                  </td>
                </tr>
              ) : charts.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-6 text-center text-[var(--text-muted)]">
                    Chưa có bảng size nào.
                  </td>
                </tr>
              ) : (
                charts.map((c) => (
                  <tr key={c._id} className="hover:bg-[var(--bg-alt)]/40">
                    <td className="p-3 font-mono font-semibold text-[var(--accent)]">{c.code}</td>
                    <td className="p-3 font-medium text-[var(--text-primary)]">{c.name}</td>
                    <td className="p-3 font-mono">{c.unit}</td>
                    <td className="p-3 font-mono">{c.rows?.length || 0}</td>
                    <td className="p-3 text-[var(--text-secondary)] max-w-xs truncate">
                      {c.notes || '—'}
                    </td>
                    <td className="p-3 text-right whitespace-nowrap">
                      <AdminActionGroup>
                        <EditActionButton
                          onClick={() => setEditing({ ...c, rows: c.rows ? [...c.rows] : [] })}
                          title={`Sửa ${c.code}`}
                          ariaLabel={`Sửa ${c.code}`}
                        />
                        <DeleteActionButton
                          onClick={() => handleDelete(c)}
                          disabled={c.inUse}
                          title={c.inUse ? 'Có sản phẩm đang sử dụng bảng size này' : 'Xóa bảng size'}
                          ariaLabel={c.inUse ? `${c.code} đang được sản phẩm sử dụng` : `Xóa ${c.code}`}
                        />
                      </AdminActionGroup>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <AtelierModal
        id="admin-size-chart-modal"
        isOpen={Boolean(editing)}
        onClose={() => setEditing(null)}
        size="lg"
        mobileVariant="sheet"
        title={editing?._id ? `Sửa Bảng Size ${editing.code}` : 'Thêm Bảng Size Mới'}
        subtitle="Thiết lập thông số kích cỡ chuẩn áp dụng cho sản phẩm"
        preventClose={saving}
        closeOnBackdrop={!saving}
        footer={
          <div className="flex items-center justify-end gap-2.5">
            <AtelierButton
              variant="outline"
              size="md"
              onClick={() => setEditing(null)}
              disabled={saving}
            >
              Hủy
            </AtelierButton>
            <AtelierButton
              type="submit"
              form="admin-size-chart-form"
              variant="primary"
              size="md"
              loading={saving}
              loadingText="Đang lưu..."
              leftIcon={<Save className="w-3.5 h-3.5" />}
            >
              Lưu Bảng Size
            </AtelierButton>
          </div>
        }
      >
        {editing && (
          <form id="admin-size-chart-form" onSubmit={handleSave} className="space-y-4 text-xs">
            <div className="grid sm:grid-cols-3 gap-3">
              <AtelierInput
                label="Mã"
                required
                value={editing.code || ''}
                onChange={(e) => setEditing({ ...editing, code: e.target.value })}
                placeholder="ATELIER-NU"
                className="font-mono"
              />
              <AtelierInput
                label="Tên"
                required
                value={editing.name || ''}
                onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                placeholder="Bảng size Nữ chuẩn"
              />
              <AtelierSelect
                label="Đơn vị"
                value={editing.unit || 'cm'}
                onChange={(e) => setEditing({ ...editing, unit: e.target.value as 'cm' | 'inch' })}
                options={[
                  { value: 'cm', label: 'cm' },
                  { value: 'inch', label: 'inch' },
                ]}
              />
            </div>

            <AtelierInput
              label="Ghi chú"
              value={editing.notes || ''}
              onChange={(e) => setEditing({ ...editing, notes: e.target.value })}
            />

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-sans uppercase font-semibold text-[11px] text-[var(--text-secondary)]">
                  Các dòng thông số
                </span>
                <AtelierButton
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    setEditing({ ...editing, rows: [...(editing.rows || []), EMPTY_ROW()] })
                  }
                  leftIcon={<Plus className="w-3.5 h-3.5" />}
                >
                  Thêm dòng
                </AtelierButton>
              </div>
              <div className="overflow-x-auto border border-[var(--border)] rounded-xl">
                <table className="w-full text-[11px]">
                  <thead className="bg-[var(--bg-alt)] text-[var(--text-muted)] font-mono">
                    <tr>
                      <th className="p-2">Kích cỡ</th>
                      <th className="p-2">Ngực</th>
                      <th className="p-2">Eo</th>
                      <th className="p-2">Mông</th>
                      <th className="p-2">Chiều cao</th>
                      <th className="p-2">Dài áo</th>
                      <th className="p-2" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {(editing.rows || []).map((row, idx) => (
                      <tr key={idx}>
                        {(['size', 'bust', 'waist', 'hips', 'height', 'length'] as const).map(
                          (field) => (
                            <td key={field} className="p-1.5">
                              <input
                                type="text"
                                value={row[field] || ''}
                                onChange={(e) => {
                                  const next = [...(editing.rows || [])];
                                  next[idx] = { ...next[idx], [field]: e.target.value };
                                  setEditing({ ...editing, rows: next });
                                }}
                                className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--input-bg)] border border-[var(--border)]"
                              />
                            </td>
                          )
                        )}
                        <td className="p-1.5 text-center">
                          <DeleteActionButton
                            size="sm"
                            title="Xóa dòng"
                            ariaLabel={`Xóa dòng ${idx + 1}`}
                            onClick={() => {
                              const next = (editing.rows || []).filter((_, i) => i !== idx);
                              setEditing({ ...editing, rows: next });
                            }}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </form>
        )}
      </AtelierModal>

      <ConfirmDialog
        id="confirm-delete-size-chart"
        isOpen={Boolean(confirmDelete)}
        onClose={() => setConfirmDelete(null)}
        onConfirm={executeDelete}
        title="Xác Nhận Xóa Bảng Size"
        description={
          <>
            Bạn có chắc chắn muốn xóa bảng size{' '}
            <strong className="text-[var(--text-heading)]">"{confirmDelete?.name}"</strong> ({confirmDelete?.code})?
          </>
        }
        confirmText="Xóa Bảng Size"
        cancelText="Hủy Bỏ"
        variant="danger"
        isLoading={deleting}
      />

    </AdminLayout>
  );
};
