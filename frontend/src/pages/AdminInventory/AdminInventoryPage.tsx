import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  FileSpreadsheet,
  Plus,
  Search,
  Eye,
  Trash2,
  Loader2,
  X,
  RotateCcw,
} from 'lucide-react';
import { AdminLayout } from '../Admin/AdminLayout';
import { InventoryTabs } from './components/InventoryTabs';
import { ImportDialog } from '@/shared/components/import/ImportDialog';
import {
  inventoryApi,
  type InventorySkuOption,
  type StockReceiptSummary,
  type SupplierItem,
} from '@/shared/api/inventoryApi';
import { useAuthStore } from '@/shared/stores/useAuthStore';
import { PERMISSIONS } from '@/shared/config/routePermissions';
import { useInventoryConfig } from '@/shared/contexts/InventoryConfigContext';
import { useToastStore } from '@/shared/stores/useToastStore';
import { formatCurrency } from '@/shared/utils/formatters';
import { AtelierButton, AtelierModal } from '@/shared/components/AtelierPrimitives';

interface ManualLine {
  rowId: string;
  sku: string;
  quantity: number;
  unitCost: number;
  note: string;
  meta?: InventorySkuOption | null;
}

const STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  draft: { label: 'Nháp', cls: 'bg-amber-500/15 text-amber-500 border-amber-500/30' },
  confirmed: { label: 'Đã xác nhận', cls: 'bg-emerald-500/15 text-emerald-500 border-emerald-500/30' },
  cancelled: { label: 'Đã hủy', cls: 'bg-red-500/15 text-red-400 border-red-500/30' },
};

export const AdminInventoryPage: React.FC = () => {
  const navigate = useNavigate();
  const { addToast } = useToastStore();
  const { user, permissions } = useAuthStore();
  const { remoteWriteBlocked } = useInventoryConfig();

  const isAdmin = user?.role === 'admin' || user?.vipTier === 'admin';
  const canImport = isAdmin || permissions.includes(PERMISSIONS.INVENTORY_IMPORT);
  const canConfirm = isAdmin || permissions.includes(PERMISSIONS.INVENTORY_CONFIRM);

  const [receipts, setReceipts] = useState<StockReceiptSummary[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState('all');
  const [supplierFilter, setSupplierFilter] = useState('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [searchCode, setSearchCode] = useState('');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);

  const [isImportOpen, setIsImportOpen] = useState(false);
  const [isManualOpen, setIsManualOpen] = useState(false);

  // Manual receipt form state
  const [manualSupplierId, setManualSupplierId] = useState('');
  const [manualSupplierName, setManualSupplierName] = useState('');
  const [manualImportDate, setManualImportDate] = useState(() => new Date().toISOString().slice(0, 16));
  const [manualNote, setManualNote] = useState('');
  const [manualConfirmNow, setManualConfirmNow] = useState(false);
  const [manualLines, setManualLines] = useState<ManualLine[]>([
    { rowId: crypto.randomUUID(), sku: '', quantity: 1, unitCost: 0, note: '', meta: null },
  ]);
  const [skuSuggestions, setSkuSuggestions] = useState<Record<string, InventorySkuOption[]>>({});
  const [submittingManual, setSubmittingManual] = useState(false);
  const [manualError, setManualError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [recRes, supRes] = await Promise.all([
        inventoryApi.listReceipts({
          status: statusFilter,
          supplierId: supplierFilter,
          fromDate,
          toDate,
          q: searchCode,
          page,
          limit: 20,
        }),
        inventoryApi.listSuppliers(),
      ]);
      setReceipts(recRes.receipts || []);
      setTotal(recRes.total || 0);
      setSuppliers(supRes || []);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Không thể tải danh sách phiếu nhập kho');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, supplierFilter, fromDate, toDate, searchCode, page]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSkuQuery = async (rowId: string, q: string) => {
    setManualLines((prev) =>
      prev.map((l) => (l.rowId === rowId ? { ...l, sku: q.toUpperCase(), meta: null } : l))
    );
    if (!q.trim()) {
      setSkuSuggestions((prev) => ({ ...prev, [rowId]: [] }));
      return;
    }
    try {
      const list = await inventoryApi.searchSkus(q.trim(), 10);
      setSkuSuggestions((prev) => ({ ...prev, [rowId]: list }));
    } catch {
      setSkuSuggestions((prev) => ({ ...prev, [rowId]: [] }));
    }
  };

  const handleSelectSkuSuggestion = (rowId: string, opt: InventorySkuOption) => {
    setManualLines((prev) =>
      prev.map((l) =>
        l.rowId === rowId
          ? { ...l, sku: opt.sku, unitCost: l.unitCost > 0 ? l.unitCost : opt.currentCost, meta: opt }
          : l
      )
    );
    setSkuSuggestions((prev) => ({ ...prev, [rowId]: [] }));
  };

  const handleSubmitManual = async (e: React.FormEvent) => {
    e.preventDefault();
    setManualError(null);

    if (manualConfirmNow && remoteWriteBlocked) {
      setManualError('Vui lòng xác nhận cảnh báo DB từ xa trước khi cộng kho ngay.');
      return;
    }

    const chosenSup = suppliers.find((s) => s._id === manualSupplierId);
    const supName = chosenSup?.name || manualSupplierName.trim();
    if (!supName) {
      setManualError('Vui lòng chọn nhà cung cấp hoặc nhập tên nhà cung cấp mới.');
      return;
    }

    const seen = new Set<string>();
    for (const line of manualLines) {
      const cleanSku = line.sku.trim().toUpperCase();
      if (!cleanSku) {
        setManualError('Vui lòng nhập đầy đủ mã SKU cho tất cả các dòng.');
        return;
      }
      if (seen.has(cleanSku)) {
        setManualError(`SKU "${cleanSku}" bị trùng trong cùng phiếu.`);
        return;
      }
      seen.add(cleanSku);
      if (!Number.isInteger(Number(line.quantity)) || Number(line.quantity) < 1) {
        setManualError(`Số lượng của SKU "${cleanSku}" phải là số nguyên >= 1.`);
        return;
      }
      if (!Number.isFinite(Number(line.unitCost)) || Number(line.unitCost) < 0) {
        setManualError(`Giá vốn của SKU "${cleanSku}" không được âm.`);
        return;
      }
    }

    setSubmittingManual(true);
    try {
      const created = await inventoryApi.createReceipt({
        supplierId: chosenSup?._id,
        supplierName: supName,
        importDate: manualImportDate ? new Date(manualImportDate).toISOString() : undefined,
        note: manualNote.trim(),
        confirmImmediately: canConfirm && manualConfirmNow,
        items: manualLines.map((l) => ({
          sku: l.sku.trim().toUpperCase(),
          quantity: Number(l.quantity),
          unitCost: Number(l.unitCost),
          note: l.note.trim(),
        })),
      });
      addToast(
        manualConfirmNow ? 'Đã tạo và xác nhận nhập kho thành công!' : 'Đã tạo phiếu nhập nháp!',
        'success'
      );
      setIsManualOpen(false);
      setManualLines([{ rowId: crypto.randomUUID(), sku: '', quantity: 1, unitCost: 0, note: '', meta: null }]);
      setManualNote('');
      setManualConfirmNow(false);
      await loadData();
      if (created?.receipt?._id) {
        navigate(`/admin/inventory/receipts/${created.receipt._id}`);
      }
    } catch (err: any) {
      setManualError(err?.response?.data?.message || err?.message || 'Không thể tạo phiếu nhập kho');
    } finally {
      setSubmittingManual(false);
    }
  };

  return (
    <AdminLayout
      title="Kho Hàng & Nhập Kho"
      subtitle="Quản lý phiếu nhập kho, giá vốn bình quân gia quyền, nhà cung cấp và sổ biến động"
    >
      <div className="space-y-5">
        <InventoryTabs />

        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-[var(--text-muted)] font-mono">
            Tổng số phiếu: <strong className="text-[var(--text-primary)]">{total}</strong>
          </div>
          {canImport && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setIsImportOpen(true)}
                className="px-3.5 py-2 text-xs font-mono uppercase tracking-wider border border-[var(--border)] bg-[var(--bg-card)] hover:border-[var(--accent)] text-[var(--text-primary)] rounded-sm inline-flex items-center gap-1.5 cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-[var(--accent)]" />
                <span>Import từ Excel</span>
              </button>
              <button
                type="button"
                onClick={() => setIsManualOpen(true)}
                className="px-4 py-2 text-xs font-mono uppercase tracking-wider bg-[var(--accent)] text-[var(--accent-contrast)] font-bold rounded-sm inline-flex items-center gap-1.5 cursor-pointer hover:brightness-105"
              >
                <Plus className="w-4 h-4" />
                <span>Tạo phiếu thủ công</span>
              </button>
            </div>
          )}
        </div>

        {/* Filters */}
        <div className="bg-[var(--bg-card)] border border-[var(--border)] p-3 rounded-sm grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 text-xs">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchCode}
              onChange={(e) => {
                setSearchCode(e.target.value);
                setPage(1);
              }}
              placeholder="Tìm mã phiếu hoặc NCC..."
              className="w-full pl-8 pr-3 py-2 bg-[var(--input-bg)] border border-[var(--border)] rounded-sm text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
            />
          </div>
          <select
            aria-label="Lọc trạng thái phiếu"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="py-2 px-3 bg-[var(--input-bg)] border border-[var(--border)] rounded-sm text-[var(--text-primary)]"
          >
            <option value="all">Tất cả trạng thái</option>
            <option value="draft">Nháp</option>
            <option value="confirmed">Đã xác nhận</option>
            <option value="cancelled">Đã hủy</option>
          </select>
          <select
            aria-label="Lọc nhà cung cấp"
            value={supplierFilter}
            onChange={(e) => {
              setSupplierFilter(e.target.value);
              setPage(1);
            }}
            className="py-2 px-3 bg-[var(--input-bg)] border border-[var(--border)] rounded-sm text-[var(--text-primary)]"
          >
            <option value="all">Tất cả nhà cung cấp</option>
            {suppliers.map((s) => (
              <option key={s._id} value={s._id}>
                {s.name} ({s.code})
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
            className="py-2 px-3 bg-[var(--input-bg)] border border-[var(--border)] rounded-sm text-[var(--text-primary)]"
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
              className="flex-1 py-2 px-3 bg-[var(--input-bg)] border border-[var(--border)] rounded-sm text-[var(--text-primary)]"
            />
            {(statusFilter !== 'all' || supplierFilter !== 'all' || fromDate || toDate || searchCode) && (
              <button
                type="button"
                onClick={() => {
                  setStatusFilter('all');
                  setSupplierFilter('all');
                  setFromDate('');
                  setToDate('');
                  setSearchCode('');
                  setPage(1);
                }}
                title="Xóa bộ lọc"
                className="p-2 border border-[var(--border)] hover:border-[var(--accent)] rounded-sm cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {errorMsg && (
          <div role="alert" className="p-3 bg-red-500/10 border border-red-500/40 text-red-400 text-xs rounded-sm">
            {errorMsg}
          </div>
        )}

        {/* Receipts Table */}
        <div className="bg-[var(--bg-card)] border border-[var(--border)] rounded-sm overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[760px]">
            <thead className="bg-[var(--bg-alt)] text-[var(--text-muted)] font-mono uppercase text-[11px] border-b border-[var(--border)]">
              <tr>
                <th className="p-3">Mã phiếu</th>
                <th className="p-3">Nhà cung cấp</th>
                <th className="p-3">Ngày nhập</th>
                <th className="p-3 text-right">Số SKU</th>
                <th className="p-3 text-right">Tổng SL</th>
                <th className="p-3 text-right">Tổng tiền</th>
                <th className="p-3">Trạng thái</th>
                <th className="p-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {loading ? (
                Array.from({ length: 4 }).map((_, i) => (
                  <tr key={i} className="animate-pulse">
                    <td colSpan={8} className="p-4">
                      <div className="h-4 bg-[var(--bg-alt)] rounded-sm w-full" />
                    </td>
                  </tr>
                ))
              ) : receipts.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-8 text-center text-[var(--text-muted)]">
                    Chưa có phiếu nhập kho nào phù hợp.
                  </td>
                </tr>
              ) : (
                receipts.map((r) => {
                  const badge = STATUS_BADGE[r.status] || STATUS_BADGE.draft;
                  return (
                    <tr key={r._id} className="hover:bg-[var(--table-row-hover)] transition-colors">
                      <td className="p-3 font-mono font-semibold text-[var(--text-primary)]">{r.receiptCode}</td>
                      <td className="p-3">{r.supplierName}</td>
                      <td className="p-3 font-mono text-[var(--text-muted)]">
                        {new Date(r.importDate).toLocaleDateString('vi-VN')}
                      </td>
                      <td className="p-3 text-right font-mono">{r.totalItems}</td>
                      <td className="p-3 text-right font-mono">{r.totalQuantity}</td>
                      <td className="p-3 text-right font-mono">{formatCurrency(r.totalAmount)}</td>
                      <td className="p-3">
                        <span className={`px-2 py-0.5 text-[11px] font-mono border rounded-sm ${badge.cls}`}>
                          {badge.label}
                        </span>
                      </td>
                      <td className="p-3 text-right">
                        <Link
                          to={`/admin/inventory/receipts/${r._id}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1 border border-[var(--border)] hover:border-[var(--accent)] text-[var(--text-primary)] rounded-sm"
                        >
                          <Eye className="w-3.5 h-3.5 text-[var(--accent)]" />
                          <span>Chi tiết</span>
                        </Link>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <ImportDialog
          isOpen={isImportOpen}
          onClose={() => setIsImportOpen(false)}
          feature="stock-receipts"
          title="Nhập hàng bằng file Excel"
          canConfirmImmediately={canConfirm}
          remoteWriteBlocked={remoteWriteBlocked}
          onSuccess={loadData}
        />

        {/* Manual Receipt Modal */}
        <AtelierModal
          id="admin-inventory-manual-receipt-modal"
          isOpen={isManualOpen}
          onClose={() => setIsManualOpen(false)}
          size="xl"
          mobileVariant="sheet"
          title="Tạo Phiếu Nhập Kho Thủ Công"
          subtitle="Nhập trực tiếp danh sách SKU, số lượng và giá vốn lô hàng"
          preventClose={submittingManual}
          closeOnBackdrop={!submittingManual}
          footer={
            <div className="flex items-center justify-end gap-2.5">
              <AtelierButton
                variant="outline"
                size="md"
                onClick={() => setIsManualOpen(false)}
                disabled={submittingManual}
              >
                Đóng
              </AtelierButton>
              <AtelierButton
                type="submit"
                form="admin-manual-receipt-form"
                variant="primary"
                size="md"
                loading={submittingManual}
                loadingText="Đang lưu..."
                disabled={manualConfirmNow && remoteWriteBlocked}
              >
                {manualConfirmNow ? 'Tạo & Cộng Kho' : 'Lưu Phiếu Nháp'}
              </AtelierButton>
            </div>
          }
        >
          <form id="admin-manual-receipt-form" onSubmit={handleSubmitManual} className="space-y-4 text-xs">
            {manualError && (
              <div role="alert" className="p-3.5 bg-[var(--status-error)]/10 border border-[var(--status-error)]/30 text-[var(--status-error)] rounded-xl">
                {manualError}
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-sans font-semibold text-[11px] uppercase text-[var(--text-secondary)] mb-1">Nhà cung cấp có sẵn</label>
                <select
                  value={manualSupplierId}
                  onChange={(e) => setManualSupplierId(e.target.value)}
                  className="w-full py-2.5 px-3 bg-[var(--input-bg)] border border-[var(--border)] rounded-xl"
                >
                  <option value="">-- Nhập tên NCC mới bên cạnh --</option>
                  {suppliers.map((s) => (
                    <option key={s._id} value={s._id}>
                      {s.name} ({s.code})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-sans font-semibold text-[11px] uppercase text-[var(--text-secondary)] mb-1">Hoặc tên NCC mới *</label>
                <input
                  type="text"
                  disabled={Boolean(manualSupplierId)}
                  value={manualSupplierName}
                  onChange={(e) => setManualSupplierName(e.target.value)}
                  placeholder="VD: Xưởng Lụa Bảo Lộc"
                  className="w-full py-2.5 px-3 bg-[var(--input-bg)] border border-[var(--border)] rounded-xl disabled:opacity-50"
                />
              </div>
              <div>
                <label className="block font-sans font-semibold text-[11px] uppercase text-[var(--text-secondary)] mb-1">Ngày nhập</label>
                <input
                  type="datetime-local"
                  value={manualImportDate}
                  onChange={(e) => setManualImportDate(e.target.value)}
                  className="w-full py-2.5 px-3 bg-[var(--input-bg)] border border-[var(--border)] rounded-xl"
                />
              </div>
            </div>

            <div>
              <label className="block font-sans font-semibold text-[11px] uppercase text-[var(--text-secondary)] mb-1">Ghi chú phiếu</label>
              <input
                type="text"
                value={manualNote}
                onChange={(e) => setManualNote(e.target.value)}
                placeholder="Ghi chú lô hàng..."
                className="w-full py-2.5 px-3 bg-[var(--input-bg)] border border-[var(--border)] rounded-xl"
              />
            </div>

            {/* Line Items */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-sans uppercase text-[11px] font-semibold text-[var(--text-secondary)]">Chi tiết SKU nhập *</span>
                <AtelierButton
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    setManualLines((prev) => [
                      ...prev,
                      { rowId: crypto.randomUUID(), sku: '', quantity: 1, unitCost: 0, note: '', meta: null },
                    ])
                  }
                  leftIcon={<Plus className="w-3.5 h-3.5" />}
                >
                  Thêm dòng SKU
                </AtelierButton>
              </div>
              <div className="space-y-2">
                {manualLines.map((line) => (
                  <div key={line.rowId} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-start p-3 bg-[var(--bg-alt)] border border-[var(--border)] rounded-xl">
                    <div className="sm:col-span-5 relative">
                      <input
                        type="text"
                        value={line.sku}
                        onChange={(e) => handleSkuQuery(line.rowId, e.target.value)}
                        placeholder="Nhập hoặc tìm mã SKU..."
                        className="w-full py-2 px-2.5 bg-[var(--input-bg)] border border-[var(--border)] rounded-lg font-mono"
                      />
                      {line.meta && (
                        <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
                          {line.meta.productName} / {line.meta.colorName} / {line.meta.size} (Tồn: {line.meta.currentStock})
                        </p>
                      )}
                      {(skuSuggestions[line.rowId] || []).length > 0 && (
                        <div className="absolute left-0 right-0 top-full mt-1 z-30 bg-[var(--bg-card)] border border-[var(--border)] rounded-xl shadow-lg max-h-40 overflow-y-auto">
                          {skuSuggestions[line.rowId].map((opt) => (
                            <button
                              key={opt.sku}
                              type="button"
                              onClick={() => handleSelectSkuSuggestion(line.rowId, opt)}
                              className="w-full text-left px-3 py-2 hover:bg-[var(--table-row-hover)] border-b border-[var(--border)]/50 cursor-pointer"
                            >
                              <span className="font-mono font-semibold">{opt.sku}</span>
                              <span className="text-[var(--text-muted)] ml-2">
                                {opt.productName} · {opt.colorName} · {opt.size} (Tồn: {opt.currentStock})
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="sm:col-span-2">
                      <input
                        type="number"
                        min={1}
                        step={1}
                        aria-label="Số lượng"
                        value={line.quantity}
                        onChange={(e) =>
                          setManualLines((prev) =>
                            prev.map((l) => (l.rowId === line.rowId ? { ...l, quantity: Number(e.target.value) } : l))
                          )
                        }
                        placeholder="SL"
                        className="w-full py-2 px-2.5 bg-[var(--input-bg)] border border-[var(--border)] rounded-lg font-mono"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <input
                        type="number"
                        min={0}
                        step={1000}
                        aria-label="Giá vốn"
                        value={line.unitCost}
                        onChange={(e) =>
                          setManualLines((prev) =>
                            prev.map((l) => (l.rowId === line.rowId ? { ...l, unitCost: Number(e.target.value) } : l))
                          )
                        }
                        placeholder="Giá vốn (VNĐ)"
                        className="w-full py-2 px-2.5 bg-[var(--input-bg)] border border-[var(--border)] rounded-lg font-mono"
                      />
                    </div>
                    <div className="sm:col-span-2 flex items-center justify-end gap-1">
                      {manualLines.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setManualLines((prev) => prev.filter((l) => l.rowId !== line.rowId))
                          }
                          aria-label="Xóa dòng"
                          className="min-w-[36px] min-h-[36px] flex items-center justify-center text-[var(--status-error)] hover:bg-[var(--status-error)]/10 rounded-lg cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {canConfirm && (
              <label className="inline-flex items-center gap-2.5 cursor-pointer font-semibold text-[var(--text-heading)]">
                <input
                  type="checkbox"
                  checked={manualConfirmNow}
                  onChange={(e) => setManualConfirmNow(e.target.checked)}
                />
                <span>Xác nhận nhập và cộng kho ngay</span>
              </label>
            )}
          </form>
        </AtelierModal>
      </div>
    </AdminLayout>
  );
};
