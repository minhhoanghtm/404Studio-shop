import React from 'react';
import { Truck, ShieldCheck } from 'lucide-react';
import { formatCurrency } from '../../../shared/utils/formatters';
import { vi } from '../../../shared/locales/vi/common';

interface DeliveryMethodSelectorProps {
  baseShipping: number;
  ghnEstimateFee?: number | null;
  ghnLoading?: boolean;
}

export const DeliveryMethodSelector: React.FC<DeliveryMethodSelectorProps> = ({
  baseShipping,
  ghnEstimateFee,
  ghnLoading = false,
}) => (
  <section
    id="sec-co-delivery"
    aria-label="Phương thức vận chuyển"
    className="p-6 sm:p-8 bg-[var(--bg-card)] border border-[var(--border)] space-y-5"
  >
    <div className="border-b border-[var(--border)] pb-4">
      <span className="font-sans text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--accent)] block">
        02 · GIAO NHẬN WHITE-GLOVE
      </span>
      <h2 className="font-sans text-xl sm:text-2xl font-semibold text-[var(--text-heading)] mt-1">
        {vi.checkout.step2}
      </h2>
    </div>

    <div className="p-4 border border-[var(--accent)] bg-[var(--accent)]/5 flex items-start justify-between gap-4">
      <div className="flex items-start gap-3">
        <Truck className="w-5 h-5 text-[var(--accent)] shrink-0 mt-0.5" />
        <div className="space-y-1">
          <p className="text-sm font-medium text-[var(--text-primary)]">
            Giao Hàng Tiêu Chuẩn Có Bảo Hiểm (GHN Express)
          </p>
          <p className="text-xs text-[var(--text-secondary)] font-light">
            Đóng gói hộp cứng niêm phong sáp Atelier. Phí chính thức được máy chủ tính theo quy tắc miễn phí đơn từ 1.000.000 ₫.
          </p>
          {ghnLoading ? (
            <p className="font-mono text-[10.5px] text-[var(--text-muted)]">
              Đang tra cứu cước tham chiếu GHN...
            </p>
          ) : typeof ghnEstimateFee === 'number' && ghnEstimateFee > 0 ? (
            <p className="font-mono text-[10.5px] text-[var(--text-muted)]">
              Cước tham chiếu GHN theo tuyến: {formatCurrency(ghnEstimateFee)}
            </p>
          ) : null}
        </div>
      </div>

      <span className="font-sans av-num-tabular text-xs sm:text-sm text-[var(--accent)] font-semibold shrink-0">
        {baseShipping === 0 ? vi.cart.complimentary : formatCurrency(baseShipping)}
      </span>
    </div>

    <div className="flex items-center gap-2 text-[11px] font-mono text-[var(--text-muted)]">
      <ShieldCheck className="w-4 h-4 text-[var(--accent)] shrink-0" />
      <span>Tất cả đơn hàng đều được bảo hiểm 100% giá trị trong suốt quá trình vận chuyển.</span>
    </div>
  </section>
);
