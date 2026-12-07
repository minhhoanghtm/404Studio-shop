import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Download, Search, RotateCcw } from 'lucide-react';
import { AdminLayout } from '../Admin/AdminLayout';
import { InventoryTabs } from './components/InventoryTabs';
import { inventoryApi, type StockMovementRow } from '@/shared/api/inventoryApi';
import { useToastStore } from '@/shared/stores/useToastStore';
import { formatCurrency } from '@/shared/utils/formatters';

const TYPE_LABELS: Record<string, string> = {
  opening: 'Đầu kỳ',
  import: 'Nhập kho',
  receipt_cancel: 'Hủy phiếu nhập',
  order_deduct: 'Bán / Trừ đơn',
  order_restore: 'Hoàn đơn',
  manual_adjust: 'Điều chỉnh tay',
};

export const AdminStockMovementsPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { addToast } = useToastStore();

  const [sku, setSku] = useState(() => searchParams.get('sku') || '');
  const [type, setType] = useState('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [page, setPage] = useState(1);

  const [rows, setRows] = useState<StockMovementRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  const loadMovements = useCallback(async () => {
    setLoading(true);
    try {
      const res = await inventoryApi.listMovements({ sku, type, fromDate, toDate, page, limit: 30 });
      setRows(res.movements || []);
      setTotal(res.total || 0);
    } catch (err: any) {
      addToast(err?.message || 'Không thể tải sổ biến động kho', 'error');
    } finally {
      setLoading(false);
    }
  }, [sku, type, fromDate, toDate, page, addToast]);

  useEffect(() => {
    loadMovements();
  }, [loadMovements]);

  const handleExport = async () => {
    setExporting(true);
    try {
      await inventoryApi.downloadMovementsExcel({ sku, type, fromDate, toDate });
      addToast('Đã xuất sổ biến động kho (.xlsx)', 'success');
    } catch (err: any) {
      addToast(err?.message || 'Xuất Excel thất bại', 'error');
    } finally {
      setExporting(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / 30));

  return (
    <AdminLayout
      title="Sổ Biến Động Kho"
      subtitle="Truy vết toàn bộ lịch sử nhập kho, hủy phiếu, bán hàng, hoàn đơn và điều chỉnh thủ công"
    >
      <div className="space-y-5">
        <InventoryTabs />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs font-mono text-[var(--text-muted)]">
            Tổng bút toán: <strong className="text-[var(--text-primary)]">{total}</strong>
          </div>
          <button
            type="button"
            disabled={exporting}
            onClick={handleExport}
            className="px-3.5 py-2 text-xs font-mono uppercase tracking-wider border border-[var(--border)] bg-[var(--bg-card)] hover:border-[var(--accent)] rounded-sm inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5 text-[var(--accent)]" />
            <span>{exporting ? 'Đang xuất...' : 'Xuất Excel'}</span>
          </button>
        </div>

        <div className="bg-[var(--bg-card)] border border-[var(--border)] p-3 rounded-sm grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={sku}
              onChange={(e) => {
                const v = e.target.value.toUpperCase();
                setSku(v);
                setPage(1);
                if (v) setSearchParams({ sku: v });
                else setSearchParams({});
              }}
              placeholder="Lọc theo mã SKU..."
              className="w-full pl-8 pr-3 py-2 bg-[var(--input-bg)] border border-[var(--border)] rounded-sm font-mono"
            />
          </div>
          <select
            aria-label="Lọc loại biến động"
            value={type}
            onChange={(e) => {
              setType(e.target.value);
              setPage(1);
            }}
            className="py-2 px-3 bg-[var(--input-bg)] border border-[var(--border)] rounded-sm"
          >
            <option value="all">Tất cả loại biến động</option>
            {Object.entries(TYPE_LABELS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <input
            type="date"
            aria-label="Từ ngày"
            value={fromDate}
            onChange={(e) => {
              setFromDate(e.target.value);
              setPage(1);
            }}
            className="py-2 px-3 bg-[var(--input-bg)] border border-[var(--border)] rounded-sm"
          />
          <div className="flex items-center gap-2">
            <input
              type="date"
              aria-label="Đến ngày"
              value={toDate}
              onChange={(e) => {
                setToDate(e.target.value);
                setPage(1);
              }}
              className="flex-1 py-2 px-3 bg-[var(--input-bg)] border border-[var(--border)] rounded-sm"
            />
            {(sku || type !== 'all' || fromDate || toDate) && (
              <button
                type="button"
                onClick={() => {
                  setSku('');
                  setType('all');
                  setFromDate('');
                  setToDate('');
                  setPage(1);
                  setSearchParams({});
                }}
                title="Xóa bộ lọc"
                className="p-2 border border-[var(--border)] rounded-sm cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="bg-[var(--bg-card)] border border-[var(--border)] rounded-sm overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[820px]">
            <thead className="bg-[var(--bg-alt)] text-[var(--text-muted)] font-mono uppercase text-[11px] border-b border-[var(--border)]">
              <tr>
                <th className="p-3">Thời gian</th>
                <th className="p-3">SKU</th>
                <th className="p-3">Sản phẩm</th>
                <th className="p-3">Loại</th>
                <th className="p-3 text-right">Biến động</th>
                <th className="p-3 text-right">Trước → Sau</th>
                <th className="p-3 text-right">Giá vốn lô</th>
                <th className="p-3">Chứng từ / Ghi chú</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {loading ? (
                <tr>
                  <td colSpan={8} className="p-6 text-center text-[var(--text-muted)]">
                    Đang tải sổ biến động...
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-8 text-center text-[var(--text-muted)]">
                    Chưa có bút toán biến động kho nào.
                  </td>
                </tr>
              ) : (
                rows.map((m) => (
                  <tr key={m._id} className="hover:bg-[var(--table-row-hover)]">
                    <td className="p-3 font-mono text-[var(--text-muted)] whitespace-nowrap">
                      {new Date(m.createdAt).toLocaleString('vi-VN')}
                    </td>
                    <td className="p-3 font-mono font-semibold">{m.sku}</td>
                    <td className="p-3">
                      {typeof m.productId === 'object' ? m.productId?.name : ''} {m.size ? `(${m.size})` : ''}
                    </td>
                    <td className="p-3 font-mono">{TYPE_LABELS[m.type] || m.type}</td>
                    <td
                      className={`p-3 text-right font-mono font-bold ${
                        m.quantityDelta >= 0 ? 'text-emerald-500' : 'text-red-400'
                      }`}
                    >
                      {m.quantityDelta > 0 ? `+${m.quantityDelta}` : m.quantityDelta}
                    </td>
                    <td className="p-3 text-right font-mono">
                      {m.stockBefore} → <strong>{m.stockAfter}</strong>
                    </td>
                    <td className="p-3 text-right font-mono">{formatCurrency(m.unitCost || 0)}</td>
                    <td className="p-3 text-[var(--text-secondary)]">
                      <span className="font-mono text-[10px] text-[var(--text-muted)] block">
                        {m.referenceType}:{m.referenceId}
                      </span>
                      {m.note}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div className="flex items-center justify-end gap-2 text-xs font-mono">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="px-3 py-1 border border-[var(--border)] rounded-sm disabled:opacity-40 cursor-pointer"
            >
              Trước
            </button>
            <span>
              Trang {page} / {totalPages}
            </span>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="px-3 py-1 border border-[var(--border)] rounded-sm disabled:opacity-40 cursor-pointer"
            >
              Sau
            </button>
          </div>
        )}
      </div>
    </AdminLayout>
  );
};
