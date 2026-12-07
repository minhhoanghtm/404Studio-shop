import React from 'react';
import { ArrowRight, ShieldCheck, Truck, Sparkles } from 'lucide-react';
import { formatCurrency } from '../../../shared/utils/formatters';
import { vi } from '../../../shared/locales/vi/common';

interface CartSummaryProps {
  subtotal: number;
  discount: number;
  shipping: number;
  tax: number;
  total: number;
  onProceedToCheckout: () => void;
}

export const CartSummary: React.FC<CartSummaryProps> = ({
  subtotal,
  discount,
  shipping,
  tax,
  total,
  onProceedToCheckout,
}) => {
  return (
    <div className="p-6 sm:p-8 rounded-[2px] bg-[var(--bg-card)] border border-[var(--border)] space-y-6 sticky top-28">
      <div className="border-b border-[var(--border)] pb-4 space-y-1">
        <span className="font-sans text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--accent)] block">
          ĐỐI SOÁT TẠM TÍNH
        </span>
        <h3 className="font-sans text-xl font-semibold text-[var(--text-heading)] tracking-tight">
          Tóm tắt đơn hàng
        </h3>
      </div>

      <div className="space-y-3 text-xs font-sans text-[var(--text-secondary)]">
        <div className="flex justify-between">
          <span>{vi.cart.subtotal}</span>
          <span className="font-sans av-num-tabular font-medium text-[var(--text-primary)]">{formatCurrency(subtotal)}</span>
        </div>

        {discount > 0 && (
          <div className="flex justify-between text-[var(--accent)] font-semibold">
            <span>{vi.cart.courtesyDiscount}</span>
            <span className="font-sans av-num-tabular">-{formatCurrency(discount)}</span>
          </div>
        )}

        <div className="flex justify-between">
          <span className="flex items-center gap-1.5">
            <Truck className="w-3.5 h-3.5 text-[var(--accent)]" />
            {vi.cart.shipping}
          </span>
          <span className="font-sans av-num-tabular font-medium text-[var(--text-primary)]">
            {shipping === 0 ? vi.cart.complimentary : formatCurrency(shipping)}
          </span>
        </div>

        <div className="flex justify-between">
          <span>{vi.cart.tax}</span>
          <span className="font-sans av-num-tabular font-medium text-[var(--text-primary)]">{formatCurrency(tax)}</span>
        </div>

        <div className="flex justify-between items-baseline text-base font-semibold text-[var(--text-primary)] pt-4 border-t border-[var(--border)]">
          <span className="font-sans text-base font-semibold text-[var(--text-heading)]">{vi.cart.total}</span>
          <span className="font-sans av-num-tabular text-lg text-[var(--accent)] font-bold">{formatCurrency(total)}</span>
        </div>
      </div>

      <button
        type="button"
        onClick={onProceedToCheckout}
        className="w-full min-h-[48px] py-3.5 px-6 bg-[var(--accent)] hover:bg-[var(--color-accent-hover)] text-[var(--accent-contrast)] font-sans font-semibold text-xs uppercase tracking-[0.12em] rounded-[2px] transition-colors flex items-center justify-center gap-2 cursor-pointer"
      >
        <span>{vi.cart.checkoutCta}</span>
        <ArrowRight className="w-4 h-4" />
      </button>

      <div className="space-y-2 pt-2 border-t border-[var(--border)] text-[11px] text-[var(--text-muted)] font-sans">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-3.5 h-3.5 text-[var(--accent)]" />
          <span>Giao thức mã hóa an toàn 256-bit chuẩn Maison</span>
        </div>
        <div className="flex items-center gap-2">
          <Sparkles className="w-3.5 h-3.5 text-[var(--accent)]" />
          <span>Bảo hiểm vận chuyển ngoại giao 100% giá trị sản phẩm</span>
        </div>
      </div>
    </div>
  );
};
