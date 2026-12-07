import React, { useState } from 'react';
import { FileSpreadsheet, Download, ShieldCheck, Filter } from 'lucide-react';
import { OrderExportData, exportOrdersToExcel, normalizeOrderForExport } from '@/shared/utils/excel/orderExcel';
import { adminApi } from '@/shared/api';
import { useToastStore } from '@/shared/stores/useToastStore';
import { useAuthStore } from '@/shared/stores/useAuthStore';
import { AtelierButton, AtelierModal } from '../AtelierPrimitives';

interface OrderExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentPageOrders: any[];
  selectedOrders: any[];
  currentFilterStatus: string;
  currentSearchQuery: string;
  totalFilteredCount: number;
}

export const OrderExportModal: React.FC<OrderExportModalProps> = ({
  isOpen,
  onClose,
  currentPageOrders,
  selectedOrders,
  currentFilterStatus,
  currentSearchQuery,
  totalFilteredCount,
}) => {
  const { addToast } = useToastStore();
  const { user } = useAuthStore();

  const [scope, setScope] = useState<'filtered_all' | 'current_page' | 'selected'>('filtered_all');
  const [includeItems, setIncludeItems] = useState(true);
  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState({ current: 0, total: 0 });

  if (!isOpen) return null;

  const handleExport = async () => {
    setIsExporting(true);
    setExportProgress({ current: 0, total: 0 });

    try {
      let ordersToExport: any[] = [];

      if (scope === 'selected') {
        if (selectedOrders.length === 0) {
          addToast('Quý khách chưa chọn đơn hàng nào để xuất.', 'error');
          setIsExporting(false);
          return;
        }
        ordersToExport = [...selectedOrders];
      } else if (scope === 'current_page') {
        ordersToExport = [...currentPageOrders];
      } else {
        // filtered_all: Fetch all orders across pages safely
        addToast('Đang thu thập toàn bộ đơn hàng phù hợp bộ lọc...', 'info');
        const limitPerPage = 100;
        let page = 1;
        let hasMore = true;
        const collected: any[] = [];

        while (hasMore) {
          const res = await adminApi.getAllOrders({
            page,
            limit: limitPerPage,
            status: currentFilterStatus !== 'all' ? currentFilterStatus : undefined,
            search: currentSearchQuery || undefined,
          });

          const items = res?.data?.items || (Array.isArray(res?.data) ? res.data : []);
          collected.push(...items);

          const totalPages = res?.data?.pagination?.totalPages || 1;
          setExportProgress({ current: collected.length, total: res?.data?.pagination?.total || collected.length });

          if (page >= totalPages || items.length === 0 || collected.length >= 2000) {
            hasMore = false;
          } else {
            page++;
          }
        }
        ordersToExport = collected;
      }

      if (ordersToExport.length === 0) {
        addToast('Không có đơn hàng nào để xuất dữ liệu.', 'error');
        setIsExporting(false);
        return;
      }

      // If user selected includeItems, populate items for orders lacking them
      const normalizedOrders: OrderExportData[] = [];
      for (let i = 0; i < ordersToExport.length; i++) {
        const ord = ordersToExport[i];
        let normalized = normalizeOrderForExport(ord);

        // Fetch detailed items if requested and not yet present
        if (includeItems && (!normalized.items || normalized.items.length === 0) && ord._id) {
          try {
            const itemRes = await adminApi.getOrderItems(ord._id);
            if (itemRes?.data && Array.isArray(itemRes.data)) {
              const fullOrd = { ...ord, items: itemRes.data };
              normalized = normalizeOrderForExport(fullOrd);
            }
          } catch {
            // Keep default normalized
          }
        }
        normalizedOrders.push(normalized);
      }

      // Describe active filter
      const filterDescParts = [];
      if (currentFilterStatus !== 'all') filterDescParts.push(`Trạng thái: ${currentFilterStatus}`);
      if (currentSearchQuery) filterDescParts.push(`Từ khóa: "${currentSearchQuery}"`);
      const filterDescription = filterDescParts.length > 0 ? filterDescParts.join(' | ') : 'Tất cả trạng thái';

      await exportOrdersToExcel({
        scope,
        filterDescription,
        adminName: user?.name || 'Admin',
        adminEmail: user?.email || 'admin@atelierverite.com',
        orders: normalizedOrders,
      });

      addToast(`Đã xuất thành công ${normalizedOrders.length} đơn hàng ra tệp Excel!`, 'success');
      onClose();
    } catch (err: any) {
      addToast(`Lỗi khi xuất đơn hàng: ${err?.message || 'Không thể tạo tệp Excel'}`, 'error');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <AtelierModal
      id="order-export-modal"
      isOpen={isOpen}
      onClose={onClose}
      size="md"
      mobileVariant="sheet"
      title="Xuất Dữ Liệu Đơn Hàng Ra Excel"
      subtitle="Bảo vệ chống Spreadsheet Formula Injection (CWE-1236)"
      preventClose={isExporting}
      closeOnBackdrop={!isExporting}
      headerIcon={
        <div className="w-10 h-10 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-fresh)]/60 flex items-center justify-center text-[var(--text-heading)]">
          <FileSpreadsheet className="w-5 h-5" />
        </div>
      }
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
            <ShieldCheck className="w-4 h-4 text-[var(--status-success)] shrink-0" />
            <span>Định dạng .xlsx • Khử trùng công thức</span>
          </div>
          <div className="flex items-center gap-2.5 ml-auto">
            <AtelierButton
              variant="outline"
              size="md"
              onClick={onClose}
              disabled={isExporting}
            >
              Hủy
            </AtelierButton>
            <AtelierButton
              variant="primary"
              size="md"
              onClick={handleExport}
              loading={isExporting}
              loadingText="Đang Xuất..."
              leftIcon={<Download className="w-4 h-4" />}
            >
              Xác Nhận Xuất Excel
            </AtelierButton>
          </div>
        </div>
      }
    >
      <div className="space-y-5 text-xs">
        {/* Scope selection */}
        <div className="space-y-2">
          <label className="text-[var(--text-secondary)] font-sans font-semibold uppercase tracking-wider text-[11px] block">
            Chọn Phạm Vi Xuất Dữ Liệu
          </label>
          <div className="space-y-2">
            <label
              className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${scope === 'filtered_all'
                ? 'border-[var(--accent)] bg-[var(--bg-sage-tint)]'
                : 'border-[var(--border)] hover:border-[var(--accent-fresh)] bg-[var(--bg-alt)]'
                }`}
            >
              <input
                type="radio"
                name="exportScope"
                value="filtered_all"
                checked={scope === 'filtered_all'}
                onChange={() => setScope('filtered_all')}
                className="mt-0.5 text-[var(--accent)] focus:ring-[var(--accent)]"
              />
              <div className="flex-1">
                <div className="font-semibold text-[var(--text-heading)] flex items-center justify-between">
                  <span>Tất cả đơn phù hợp bộ lọc</span>
                  <span className="font-mono text-[var(--accent)] text-[11px]">
                    {totalFilteredCount} đơn hàng
                  </span>
                </div>
                <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
                  Tự động nạp toàn bộ các trang dữ liệu đã lọc, không bị giới hạn bởi trang hiển thị hiện tại.
                </p>
              </div>
            </label>

            <label
              className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${scope === 'current_page'
                ? 'border-[var(--accent)] bg-[var(--bg-sage-tint)]'
                : 'border-[var(--border)] hover:border-[var(--accent-fresh)] bg-[var(--bg-alt)]'
                }`}
            >
              <input
                type="radio"
                name="exportScope"
                value="current_page"
                checked={scope === 'current_page'}
                onChange={() => setScope('current_page')}
                className="mt-0.5 text-[var(--accent)] focus:ring-[var(--accent)]"
              />
              <div className="flex-1">
                <div className="font-semibold text-[var(--text-heading)] flex items-center justify-between">
                  <span>Trang hiện tại</span>
                  <span className="font-mono text-[var(--text-muted)] text-[11px]">
                    {currentPageOrders.length} đơn hàng
                  </span>
                </div>
                <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
                  Chỉ xuất các dòng đang xem trên màn hình hiện tại.
                </p>
              </div>
            </label>

            <label
              className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${scope === 'selected'
                ? 'border-[var(--accent)] bg-[var(--bg-sage-tint)]'
                : 'border-[var(--border)] hover:border-[var(--accent-fresh)] bg-[var(--bg-alt)]'
                }`}
            >
              <input
                type="radio"
                name="exportScope"
                value="selected"
                checked={scope === 'selected'}
                onChange={() => setScope('selected')}
                disabled={selectedOrders.length === 0}
                className="mt-0.5 text-[var(--accent)] focus:ring-[var(--accent)] disabled:opacity-40"
              />
              <div className="flex-1">
                <div className="font-semibold text-[var(--text-heading)] flex items-center justify-between">
                  <span className={selectedOrders.length === 0 ? 'text-[var(--text-muted)]' : 'text-[var(--text-heading)]'}>
                    Các đơn hàng đã chọn
                  </span>
                  <span className="font-mono text-[var(--text-muted)] text-[11px]">
                    {selectedOrders.length} đã chọn
                  </span>
                </div>
                <p className="text-[11px] text-[var(--text-muted)] mt-0.5">
                  {selectedOrders.length > 0
                    ? 'Xuất các đơn hàng quý khách đã tích chọn trên bảng.'
                    : 'Vui lòng tích chọn ít nhất 1 đơn hàng trên bảng để sử dụng tùy chọn này.'}
                </p>
              </div>
            </label>
          </div>
        </div>

        {/* Include items option */}
        <label className="p-3.5 bg-[var(--bg-alt)] border border-[var(--border)] rounded-xl flex items-center justify-between gap-3 cursor-pointer">
          <div>
            <span className="font-semibold text-[var(--text-heading)] block">Kèm Chi Tiết Sản Phẩm &amp; Biến Thể</span>
            <span className="text-[11px] text-[var(--text-muted)]">
              Xuất kèm Sheet 2 chứa SKU, màu sắc, kích cỡ, số lượng, đơn giá
            </span>
          </div>
          <input
            type="checkbox"
            checked={includeItems}
            onChange={(e) => setIncludeItems(e.target.checked)}
            className="w-4 h-4 rounded text-[var(--accent)] focus:ring-[var(--accent)] border-[var(--border)]"
          />
        </label>

        {/* Active filter summary */}
        <div className="p-3 bg-[var(--bg-alt)] border border-[var(--border)] rounded-xl flex items-center gap-2 text-[11px] text-[var(--text-muted)]">
          <Filter className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
          <span>
            Bộ lọc: <strong className="text-[var(--text-heading)]">{currentFilterStatus === 'all' ? 'Tất cả trạng thái' : currentFilterStatus}</strong>
            {currentSearchQuery && <span> • Từ khóa: "{currentSearchQuery}"</span>}
          </span>
        </div>

        {/* Export progress */}
        {isExporting && exportProgress.total > 0 && (
          <div className="space-y-1.5">
            <div className="flex justify-between text-[11px] text-[var(--text-muted)]">
              <span>Đang nạp dữ liệu đơn hàng...</span>
              <span className="font-mono text-[var(--accent)]">
                {exportProgress.current} / {exportProgress.total}
              </span>
            </div>
            <div className="w-full bg-[var(--track-bar)] h-1.5 rounded-full overflow-hidden">
              <div
                className="bg-[var(--accent)] h-full transition-all duration-300"
                style={{
                  width: `${Math.min(100, Math.round((exportProgress.current / exportProgress.total) * 100))}%`,
                }}
              />
            </div>
          </div>
        )}
      </div>
    </AtelierModal>
  );
};
