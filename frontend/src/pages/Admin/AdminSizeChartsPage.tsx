import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Ruler, Trash2, Upload, Edit3, X, Save } from 'lucide-react';
import { AdminLayout } from './AdminLayout';
import { api } from '@/shared/api/client';
import { useToastStore } from '@/shared/stores/useToastStore';
import { ImportDialog } from '@/shared/components/import/ImportDialog';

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
  const [isImportOpen, setIsImportOpen] = useState(false);

  const [editing, setEditing] = useState<Partial<SizeChartItem> | null>(null);
  const [saving, setSaving] = useState(false);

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

  const handleDelete = async (chart: SizeChartItem) => {
    if (!window.confirm(`Xóa bảng size "${chart.name}" (${chart.code})?`)) return;
    try {
      await api.delete(`/admin/size-charts/${chart._id}`);
      addToast('Đã xóa bảng size', 'success');
      fetchCharts();
    } catch (err: any) {
      addToast(err?.response?.data?.message || 'Xóa bảng size thất bại', 'error');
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
              onClick={() => setIsImportOpen(true)}
              className="px-3.5 py-2 border border-[var(--border)] bg-[var(--bg-card)] hover:border-[var(--accent)] text-xs font-mono uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5 text-[var(--accent)]" />
              <span>Nhập Excel</span>
            </button>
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
                    <td className="p-3 text-right space-x-2 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setEditing({ ...c, rows: c.rows ? [...c.rows] : [] })}
                        className="p-1.5 border border-[var(--border)] hover:border-[var(--accent)] text-[var(--text-primary)] cursor-pointer inline-flex items-center"
                        aria-label={`Sửa ${c.code}`}
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(c)}
                        disabled={c.inUse}
                        className="p-1.5 border border-[var(--border)] enabled:hover:border-red-500 text-red-400 enabled:cursor-pointer disabled:cursor-not-allowed disabled:opacity-40 inline-flex items-center"
                        title={c.inUse ? 'Có sản phẩm đang sử dụng bảng size này' : 'Xóa bảng size'}
                        aria-label={c.inUse ? `${c.code} đang được sản phẩm sử dụng` : `Xóa ${c.code}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <form
            onSubmit={handleSave}
            className="w-full max-w-3xl max-h-[90vh] overflow-y-auto bg-[var(--bg-card)] border border-[var(--border)] p-5 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[var(--border)]">
              <h3 className="font-serif text-lg text-[var(--text-primary)]">
                {editing._id ? `Sửa bảng size ${editing.code}` : 'Thêm bảng size mới'}
              </h3>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid sm:grid-cols-3 gap-3">
              <label className="space-y-1">
                <span className="font-mono uppercase text-[10px] text-[var(--text-muted)]">Mã *</span>
                <input
                  type="text"
                  required
                  value={editing.code || ''}
                  onChange={(e) => setEditing({ ...editing, code: e.target.value })}
                  placeholder="ATELIER-NU"
                  className="w-full px-3 py-2 bg-[var(--bg-alt)] border border-[var(--border)] text-[var(--text-primary)]"
                />
              </label>
              <label className="space-y-1">
                <span className="font-mono uppercase text-[10px] text-[var(--text-muted)]">Tên *</span>
                <input
                  type="text"
                  required
                  value={editing.name || ''}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  placeholder="Bảng size Nữ chuẩn"
                  className="w-full px-3 py-2 bg-[var(--bg-alt)] border border-[var(--border)] text-[var(--text-primary)]"
                />
              </label>
              <label className="space-y-1">
                <span className="font-mono uppercase text-[10px] text-[var(--text-muted)]">Đơn vị</span>
                <select
                  value={editing.unit || 'cm'}
                  onChange={(e) => setEditing({ ...editing, unit: e.target.value as 'cm' | 'inch' })}
                  className="w-full px-3 py-2 bg-[var(--bg-alt)] border border-[var(--border)] text-[var(--text-primary)]"
                >
                  <option value="cm">cm</option>
                  <option value="inch">inch</option>
                </select>
              </label>
            </div>

            <label className="block space-y-1">
              <span className="font-mono uppercase text-[10px] text-[var(--text-muted)]">Ghi chú</span>
              <input
                type="text"
                value={editing.notes || ''}
                onChange={(e) => setEditing({ ...editing, notes: e.target.value })}
                className="w-full px-3 py-2 bg-[var(--bg-alt)] border border-[var(--border)] text-[var(--text-primary)]"
              />
            </label>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-mono uppercase text-[10px] text-[var(--text-muted)]">
                  Các dòng thông số
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setEditing({ ...editing, rows: [...(editing.rows || []), EMPTY_ROW()] })
                  }
                  className="px-2.5 py-1 border border-[var(--border)] hover:border-[var(--accent)] text-[11px] cursor-pointer"
                >
                  + Thêm dòng
                </button>
              </div>
              <div className="overflow-x-auto border border-[var(--border)]">
                <table className="w-full text-[11px]">
                  <thead className="bg-[var(--bg-alt)] text-[var(--text-muted)] font-mono">
                    <tr>
                      <th className="p-2">Size</th>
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
                            <td key={field} className="p-1">
                              <input
                                type="text"
                                value={row[field] || ''}
                                onChange={(e) => {
                                  const next = [...(editing.rows || [])];
                                  next[idx] = { ...next[idx], [field]: e.target.value };
                                  setEditing({ ...editing, rows: next });
                                }}
                                className="w-full px-2 py-1 bg-[var(--bg-alt)] border border-[var(--border)]"
                              />
                            </td>
                          )
                        )}
                        <td className="p-1 text-center">
                          <button
                            type="button"
                            onClick={() => {
                              const next = (editing.rows || []).filter((_, i) => i !== idx);
                              setEditing({ ...editing, rows: next });
                            }}
                            className="p-1 text-red-400 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="flex justify-end gap-2.5 pt-2 border-t border-[var(--border)]">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-4 py-2 border border-[var(--border)] cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 bg-[var(--accent)] text-[var(--accent-contrast)] font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{saving ? 'Đang lưu...' : 'Lưu bảng size'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      <ImportDialog
        isOpen={isImportOpen}
        onClose={() => setIsImportOpen(false)}
        feature="size-charts"
        title="Nhập Bảng Size từ Excel"
        onSuccess={fetchCharts}
      />
    </AdminLayout>
  );
};
