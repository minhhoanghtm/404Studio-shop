import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, XCircle, Printer, Loader2 } from 'lucide-react';
import { AdminLayout } from '../Admin/AdminLayout';
import { InventoryTabs } from './components/InventoryTabs';
import {
  inventoryApi,
  type StockReceiptLineItem,
  type StockReceiptSummary,
} from '@/shared/api/inventoryApi';
import { useAuthStore } from '@/shared/stores/useAuthStore';
import { PERMISSIONS } from '@/shared/config/routePermissions';
import { useInventoryConfig } from '@/shared/contexts/InventoryConfigContext';
import { useToastStore } from '@/shared/stores/useToastStore';
import { formatCurrency, translateReceiptStatus } from '@/shared/utils/formatters';
import { AtelierButton, AtelierInput, AtelierModal } from '@/shared/components/AtelierPrimitives';

export const AdminStockReceiptDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const { addToast } = useToastStore();
  const { user, permissions } = useAuthStore();
  const { remoteWriteBlocked } = useInventoryConfig();

  const isAdmin = user?.role === 'admin' || user?.vipTier === 'admin';
  const canConfirm = isAdmin || permissions.includes(PERMISSIONS.INVENTORY_CONFIRM);
  const canCancel = isAdmin || permissions.includes(PERMISSIONS.INVENTORY_CANCEL);

  const [receipt, setReceipt] = useState<StockReceiptSummary | null>(null);
  const [items, setItems] = useState<StockReceiptLineItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [confirmModalOpen, setConfirmModalOpen] = useState(false);
  const [cancelModalOpen, setCancelModalOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadDetail = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await inventoryApi.getReceiptDetail(id);
      setReceipt(data.receipt);
      setItems(data.items || []);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Không thể tải chi tiết phiếu nhập kho');
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail]);

  const handleConfirm = async () => {
    if (!id || remoteWriteBlocked) return;
    setSubmitting(true);
    setActionError(null);
    try {
      await inventoryApi.confirmReceipt(id);
      addToast('Đã xác nhận phiếu nhập và cập nhật tồn kho!', 'success');
      setConfirmModalOpen(false);
      await loadDetail();
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || 'Xác nhận phiếu thất bại';
      setActionError(msg);
      addToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCancel = async () => {
    if (!id || remoteWriteBlocked) return;
    setSubmitting(true);
    setActionError(null);
    try {
      await inventoryApi.cancelReceipt(id, cancelReason.trim());
      addToast('Đã hủy phiếu nhập kho', 'success');
      setCancelModalOpen(false);
      setCancelReason('');
      await loadDetail();
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || 'Hủy phiếu thất bại';
      setActionError(msg);
      addToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AdminLayout
      title={receipt ? `Phiếu Nhập ${receipt.receiptCode}` : 'Chi Tiết Phiếu Nhập Kho'}
      subtitle="Kiểm tra tồn kho trước/sau, giá vốn bình quân gia quyền và xác nhận nhập kho"
    >
      <div className="space-y-5">
        <div className="print:hidden space-y-4">
          <InventoryTabs />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link
              to="/admin/inventory"
              className="inline-flex items-center gap-1.5 text-xs font-mono text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Quay lại danh sách phiếu</span>
            </Link>
            {receipt && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-3 py-1.5 text-xs font-mono border border-[var(--border)] rounded-sm inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>In phiếu</span>
                </button>
                {receipt.status === 'draft' && canConfirm && (
                  <button
                    type="button"
                    disabled={remoteWriteBlocked || submitting}
                    onClick={() => {
                      setActionError(null);
                      setConfirmModalOpen(true);
                    }}
                    className="px-4 py-1.5 text-xs font-mono font-bold bg-emerald-700 text-white rounded-sm inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Xác nhận nhập kho</span>
                  </button>
                )}
                {receipt.status !== 'cancelled' && canCancel && (
                  <button
                    type="button"
                    disabled={remoteWriteBlocked || submitting}
                    onClick={() => {
                      setActionError(null);
                      setCancelModalOpen(true);
                    }}
                    className="px-3.5 py-1.5 text-xs font-mono border border-red-500/40 text-red-400 hover:bg-red-500/10 rounded-sm inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    <span>Hủy phiếu</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {errorMsg && (
          <div role="alert" className="p-3 bg-red-500/10 border border-red-500/40 text-red-400 text-xs rounded-sm">
            {errorMsg}
          </div>
        )}
        {actionError && (
          <div role="alert" className="p-3 bg-red-500/10 border border-red-500/40 text-red-400 text-xs rounded-sm">
            {actionError}
          </div>
        )}

        {loading ? (
          <div className="p-8 bg-[var(--bg-card)] border border-[var(--border)] rounded-sm text-center text-xs text-[var(--text-muted)]">
            <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2" />
            Đang tải chi tiết phiếu...
          </div>
        ) : receipt ? (
          <>
            <div className="bg-[var(--bg-card)] border border-[var(--border)] p-4 rounded-sm grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
              <div>
                <p className="text-[var(--text-muted)] font-mono uppercase text-[10px]">Mã phiếu / Kho</p>
                <p className="font-mono font-bold text-sm mt-0.5">{receipt.receiptCode} ({receipt.warehouse})</p>
              </div>
              <div>
                <p className="text-[var(--text-muted)] font-mono uppercase text-[10px]">Nhà cung cấp</p>
                <p className="font-semibold mt-0.5">{receipt.supplierName}</p>
              </div>
              <div>
                <p className="text-[var(--text-muted)] font-mono uppercase text-[10px]">Ngày nhập / Trạng thái</p>
                <p className="mt-0.5 font-mono">
                  {new Date(receipt.importDate).toLocaleString('vi-VN')} ·{' '}
                  <strong className="uppercase">{translateReceiptStatus(receipt.status)}</strong>
                </p>
              </div>
              <div>
                <p className="text-[var(--text-muted)] font-mono uppercase text-[10px]">Tổng SL / Tổng tiền</p>
                <p className="mt-0.5 font-mono font-bold">
                  {receipt.totalQuantity} sp · {formatCurrency(receipt.totalAmount)}
                </p>
              </div>
              {receipt.note && (
                <div className="sm:col-span-2 lg:col-span-4 text-[var(--text-secondary)]">
                  Ghi chú: {receipt.note}
                </div>
              )}
              {receipt.cancelReason && (
                <div className="sm:col-span-2 lg:col-span-4 text-red-400">
                  Lý do hủy: {receipt.cancelReason}
                </div>
              )}
            </div>

            <div className="bg-[var(--bg-card)] border border-[var(--border)] rounded-sm overflow-x-auto">
              <table className="w-full text-left text-xs min-w-[780px]">
                <thead className="bg-[var(--bg-alt)] text-[var(--text-muted)] font-mono uppercase text-[11px] border-b border-[var(--border)]">
                  <tr>
                    <th className="p-3">SKU</th>
                    <th className="p-3">Sản phẩm / Màu / Size</th>
                    <th className="p-3 text-right">SL nhập</th>
                    <th className="p-3 text-right">Đơn giá vốn</th>
                    <th className="p-3 text-right">Thành tiền</th>
                    <th className="p-3 text-right">
                      {receipt.status === 'draft' ? 'Tồn (hiện tại → dự kiến)' : 'Tồn (trước → sau)'}
                    </th>
                    <th className="p-3 text-right">
                      {receipt.status === 'draft' ? 'Giá vốn (cũ → dự kiến)' : 'Giá vốn (cũ → mới)'}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {items.map((it) => {
                    const stBefore = receipt.status === 'draft' ? it.currentStock ?? 0 : it.stockBefore ?? 0;
                    const stAfter = receipt.status === 'draft' ? it.projectedStock ?? stBefore + it.quantity : it.stockAfter ?? stBefore;
                    const cBefore = receipt.status === 'draft' ? it.currentCost ?? 0 : it.costBefore ?? 0;
                    const cAfter = receipt.status === 'draft' ? it.projectedCost ?? it.unitCost : it.costAfter ?? it.unitCost;
                    return (
                      <tr key={it._id}>
                        <td className="p-3 font-mono font-semibold">
                          <Link
                            to={`/admin/inventory/movements?sku=${encodeURIComponent(it.sku)}`}
                            className="hover:text-[var(--accent)] underline"
                          >
                            {it.sku}
                          </Link>
                        </td>
                        <td className="p-3">
                          {it.productName} · {it.colorName} · <span className="font-mono">{it.size}</span>
                        </td>
                        <td className="p-3 text-right font-mono">{it.quantity}</td>
                        <td className="p-3 text-right font-mono">{formatCurrency(it.unitCost)}</td>
                        <td className="p-3 text-right font-mono font-semibold">{formatCurrency(it.lineTotal)}</td>
                        <td className="p-3 text-right font-mono">
                          {stBefore} → <strong className="text-emerald-500">{stAfter}</strong>
                        </td>
                        <td className="p-3 text-right font-mono">
                          {formatCurrency(cBefore)} → <strong>{formatCurrency(cAfter)}</strong>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        ) : null}

        {/* Confirm Modal */}
        <AtelierModal
          id="confirm-stock-receipt-modal"
          isOpen={Boolean(confirmModalOpen && receipt)}
          onClose={() => setConfirmModalOpen(false)}
          size="sm"
          title={receipt ? `Xác nhận nhập kho ${receipt.receiptCode}` : 'Xác nhận nhập kho'}
          preventClose={submitting}
          closeOnBackdrop={!submitting}
          footer={
            <div className="flex items-center justify-end gap-2.5">
              <AtelierButton
                variant="outline"
                size="md"
                onClick={() => setConfirmModalOpen(false)}
                disabled={submitting}
              >
                Đóng
              </AtelierButton>
              <AtelierButton
                variant="primary"
                size="md"
                disabled={remoteWriteBlocked}
                loading={submitting}
                loadingText="Đang xử lý..."
                onClick={handleConfirm}
              >
                Xác nhận cộng kho
              </AtelierButton>
            </div>
          }
        >
          {receipt && (
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
              Hệ thống sẽ cộng tồn kho cho <strong className="text-[var(--text-heading)]">{receipt.totalItems} SKU</strong> (tổng{' '}
              <strong className="text-[var(--text-heading)]">{receipt.totalQuantity} sản phẩm</strong>) và cập nhật giá vốn bình quân gia quyền.
            </p>
          )}
        </AtelierModal>

        {/* Cancel Modal */}
        <AtelierModal
          id="cancel-stock-receipt-modal"
          isOpen={Boolean(cancelModalOpen && receipt)}
          onClose={() => setCancelModalOpen(false)}
          size="sm"
          title={receipt ? `Hủy phiếu ${receipt.receiptCode}` : 'Hủy phiếu nhập kho'}
          preventClose={submitting}
          closeOnBackdrop={!submitting}
          footer={
            <div className="flex items-center justify-end gap-2.5">
              <AtelierButton
                variant="outline"
                size="md"
                onClick={() => setCancelModalOpen(false)}
                disabled={submitting}
              >
                Đóng
              </AtelierButton>
              <AtelierButton
                variant="destructive"
                size="md"
                disabled={remoteWriteBlocked}
                loading={submitting}
                loadingText="Đang hủy..."
                onClick={handleCancel}
              >
                Xác nhận hủy
              </AtelierButton>
            </div>
          }
        >
          {receipt && (
            <div className="space-y-4 text-xs">
              <p className="text-[var(--text-secondary)] leading-relaxed">
                {receipt.status === 'confirmed'
                  ? 'Phiếu đã xác nhận sẽ được hủy bằng bút toán trừ ngược tồn kho (nếu tồn hiện tại đủ).'
                  : 'Phiếu nháp sẽ chuyển sang trạng thái Đã hủy.'}
              </p>
              <AtelierInput
                label="Lý do hủy phiếu"
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="Nhập lý do hủy phiếu..."
                error={actionError || undefined}
              />
            </div>
          )}
        </AtelierModal>
      </div>
    </AdminLayout>
  );
};
