import React, { useEffect, useState } from 'react';
import { CartItem } from '../../../shared/types';
import { formatCurrency } from '../../../shared/utils/formatters';
import { vi } from '../../../shared/locales/vi/common';
import { ShieldCheck, ArrowRight, Lock, Tag, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { AtelierImage } from '../../../shared/components/AtelierImage';

interface CheckoutSummaryProps {
  items: CartItem[];
  subtotal: number;
  discount: number;
  shipping: number;
  tax: number;
  total: number;
  isProcessing: boolean;
  onSubmit: (e: React.FormEvent) => void;
  activeVoucherCode?: string;
  suggestedVoucherCode?: string;
  voucherStatusText?: string;
  voucherErrorText?: string;
  voucherValidating?: boolean;
  onApplyVoucher?: (code: string) => Promise<void>;
  onRemoveVoucher?: () => void;
}

export const CheckoutSummary: React.FC<CheckoutSummaryProps> = ({
  items,
  subtotal,
  discount,
  shipping,
  tax,
  total,
  isProcessing,
  onSubmit,
  activeVoucherCode,
  suggestedVoucherCode,
  voucherStatusText,
  voucherErrorText,
  voucherValidating = false,
  onApplyVoucher,
  onRemoveVoucher,
}) => {
  const [agreeTerms, setAgreeTerms] = useState(false);
  const [agreeDelivery, setAgreeDelivery] = useState(false);
  const [agreeMarketing, setAgreeMarketing] = useState(false);
  const [consentError, setConsentError] = useState('');
  const [voucherInput, setVoucherInput] = useState(() => suggestedVoucherCode || '');

  useEffect(() => {
    if (!activeVoucherCode && suggestedVoucherCode) {
      setVoucherInput((prev) => prev || suggestedVoucherCode);
    }
  }, [activeVoucherCode, suggestedVoucherCode]);

  const handleValidatedSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!agreeTerms) {
      setConsentError('Quý khách vui lòng đồng ý với Điều khoản sử dụng và Chính sách đổi trả.');
      return;
    }
    if (!agreeDelivery) {
      setConsentError('Quý khách vui lòng xác nhận đồng ý cho phép xử lý thông tin giao vận.');
      return;
    }
    setConsentError('');
    onSubmit(e);
  };

  const handleVoucherClick = async () => {
    if (!onApplyVoucher) return;
    const trimmed = voucherInput.trim().toUpperCase();
    if (!trimmed) return;
    await onApplyVoucher(trimmed);
  };

  return (
    <aside
      aria-label="Tóm tắt đơn hàng"
      className="p-6 sm:p-8 bg-[var(--bg-card)] border border-[var(--border)] space-y-6 lg:sticky lg:top-24 text-[var(--text-primary)]"
    >
      <div className="border-b border-[var(--border)] pb-4 flex items-center justify-between gap-2">
        <div>
          <span className="font-sans text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--accent)] block">
            04 · ĐỐI SOÁT MÁY CHỦ
          </span>
          <h2 className="font-sans text-xl font-semibold text-[var(--text-heading)] mt-0.5">
            Tóm Tắt Đơn Hàng
          </h2>
        </div>
        <span className="font-sans av-num-tabular text-xs font-medium text-[var(--text-muted)]">
          {items.reduce((acc, it) => acc + it.quantity, 0)} sản phẩm
        </span>
      </div>

      {/* Items Preview */}
      <div className="space-y-3 max-h-64 overflow-y-auto divide-y divide-[var(--border)] pr-1">
        {items.map((item) => (
          <div key={`${item.productId}-${item.selectedColor}-${item.selectedSize}`} className="flex gap-3.5 pt-3 first:pt-0">
            <div className="w-14 h-18 border border-[var(--border)] bg-[var(--bg-alt)] overflow-hidden shrink-0">
              <AtelierImage
                src={item.image}
                alt={item.name}
                className="w-full h-full object-cover"
              />
            </div>
            <div className="flex-1 min-w-0 text-xs space-y-1">
              <h3 className="font-sans text-sm font-semibold text-[var(--text-heading)] truncate">
                {item.name}
              </h3>
              <p className="font-sans text-[11.5px] text-[var(--text-muted)]">
                {item.selectedColor} · Size {item.selectedSize} × {item.quantity}
              </p>
              <p className="font-sans av-num-tabular text-[var(--accent)] text-xs font-semibold">
                {formatCurrency(item.price * item.quantity)}
              </p>
            </div>
          </div>
        ))}
      </div>

      {/* Server-Validated Voucher Input */}
      {onApplyVoucher && (
        <div className="space-y-2 pt-3 border-t border-[var(--border)]">
          <label
            htmlFor="checkout-voucher-input"
            className="flex items-center gap-1.5 font-sans text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text-muted)]"
          >
            <Tag className="w-3.5 h-3.5 text-[var(--accent)]" />
            <span>Mã Ưu Đãi Atelier</span>
          </label>
          {activeVoucherCode ? (
            <div className="flex items-center justify-between gap-2 px-3 py-2 bg-[var(--accent)]/10 border border-[var(--accent)] text-xs">
              <span className="font-mono font-semibold text-[var(--accent)]">
                Đang áp dụng: {activeVoucherCode}
              </span>
              {onRemoveVoucher && (
                <button
                  type="button"
                  onClick={onRemoveVoucher}
                  aria-label="Gỡ mã ưu đãi"
                  className="min-w-[32px] min-h-[32px] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--status-error)]"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ) : (
            <div className="flex gap-2">
              <input
                id="checkout-voucher-input"
                type="text"
                value={voucherInput}
                onChange={(e) => setVoucherInput(e.target.value)}
                placeholder="Nhập mã ưu đãi..."
                className="flex-1 min-h-[44px] px-3 bg-[var(--input-bg)] border border-[var(--border)] text-xs font-mono uppercase text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)]"
              />
              <button
                type="button"
                disabled={voucherValidating || !voucherInput.trim()}
                onClick={handleVoucherClick}
                className="min-h-[44px] px-4 border border-[var(--border)] bg-[var(--bg-alt)] hover:border-[var(--accent)] hover:text-[var(--accent)] font-sans text-xs uppercase tracking-[0.08em] font-semibold disabled:opacity-45"
              >
                {voucherValidating ? 'Đang kiểm...' : 'Áp dụng'}
              </button>
            </div>
          )}
          {voucherStatusText && (
            <p className="text-[11px] text-[var(--status-success)] font-sans">{voucherStatusText}</p>
          )}
          {voucherErrorText && (
            <p role="alert" className="text-[11px] text-[var(--status-error)] font-sans">
              {voucherErrorText}
            </p>
          )}
        </div>
      )}

      {/* Cost Ledger (Strictly from Server Quote) */}
      <div className="space-y-2.5 text-xs font-sans text-[var(--text-secondary)] pt-4 border-t border-[var(--border)]">
        <div className="flex justify-between">
          <span>{vi.cart.subtotal}</span>
          <span className="font-sans av-num-tabular font-medium text-[var(--text-primary)]">{formatCurrency(subtotal)}</span>
        </div>

        {discount > 0 && (
          <div className="flex justify-between text-[var(--status-success)] font-semibold">
            <span>{vi.cart.courtesyDiscount}</span>
            <span className="font-sans av-num-tabular">-{formatCurrency(discount)}</span>
          </div>
        )}

        <div className="flex justify-between">
          <span>{vi.cart.shipping}</span>
          <span className="font-sans av-num-tabular font-medium text-[var(--text-primary)]">
            {shipping === 0 ? vi.cart.complimentary : formatCurrency(shipping)}
          </span>
        </div>

        <div className="flex justify-between">
          <span>{vi.cart.tax}</span>
          <span className="font-sans av-num-tabular font-medium text-[var(--text-primary)]">{formatCurrency(tax)}</span>
        </div>

        <div className="flex justify-between items-baseline text-base font-semibold text-[var(--text-primary)] pt-3 border-t border-[var(--border)]">
          <span className="font-sans font-semibold text-[var(--text-heading)] uppercase tracking-[0.04em]">{vi.cart.total}</span>
          <span className="font-sans av-num-tabular text-lg text-[var(--accent)] font-bold">
            {formatCurrency(total)}
          </span>
        </div>
      </div>

      {/* Prior Notice Disclosure Box */}
      <div className="p-3.5 bg-[var(--bg-alt)] border border-[var(--border)] text-[11px] text-[var(--text-secondary)] space-y-1 leading-relaxed font-light">
        <div className="flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-[0.12em] font-semibold text-[var(--accent)]">
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>Thông Báo Xử Lý Dữ Liệu (Luật 91/2025/QH15)</span>
        </div>
        <p>
          Dữ liệu: Họ tên, địa chỉ, SĐT, phương thức thanh toán. Mục đích: Giao nhận kiện hàng và đối soát cổng MoMo/VNPAY hoặc GHN Logistics.
        </p>
      </div>

      {/* Unbundled Mandatory & Optional Consent Checkboxes */}
      <div className="space-y-2.5 pt-1 text-[11px] text-[var(--text-secondary)] leading-relaxed">
        <label className="flex items-start gap-2.5 cursor-pointer min-h-[28px]">
          <input
            type="checkbox"
            checked={agreeTerms}
            onChange={(e) => {
              setAgreeTerms(e.target.checked);
              if (e.target.checked) setConsentError('');
            }}
            className="w-4 h-4 mt-0.5 accent-[var(--accent)] cursor-pointer shrink-0"
          />
          <span>
            Tôi đã đọc và đồng ý với{' '}
            <Link to="/terms-of-service" target="_blank" className="text-[var(--accent)] underline">
              Điều khoản sử dụng
            </Link>{' '}
            và{' '}
            <Link to="/returns-refunds" target="_blank" className="text-[var(--accent)] underline">
              Chính sách đổi trả 07 ngày
            </Link>
            . <span className="text-[var(--accent)]">*</span>
          </span>
        </label>

        <label className="flex items-start gap-2.5 cursor-pointer min-h-[28px]">
          <input
            type="checkbox"
            checked={agreeDelivery}
            onChange={(e) => {
              setAgreeDelivery(e.target.checked);
              if (e.target.checked) setConsentError('');
            }}
            className="w-4 h-4 mt-0.5 accent-[var(--accent)] cursor-pointer shrink-0"
          />
          <span>
            Tôi đồng ý cho phép xử lý dữ liệu cá nhân (địa chỉ, SĐT) để giao vận đơn hàng.{' '}
            <span className="text-[var(--accent)]">*</span>
          </span>
        </label>

        <label className="flex items-start gap-2.5 cursor-pointer min-h-[28px]">
          <input
            type="checkbox"
            checked={agreeMarketing}
            onChange={(e) => setAgreeMarketing(e.target.checked)}
            className="w-4 h-4 mt-0.5 accent-[var(--accent)] cursor-pointer shrink-0"
          />
          <span>Tôi đồng ý nhận thư mời bộ sưu tập mới qua email (Tùy chọn).</span>
        </label>

        {consentError && (
          <p role="alert" className="text-xs text-[var(--status-error)] pt-1 font-medium">
            {consentError}
          </p>
        )}
      </div>

      {/* Primary Submit Button */}
      <button
        type="submit"
        onClick={handleValidatedSubmit}
        disabled={isProcessing}
        className="w-full min-h-[48px] py-3.5 px-6 bg-[var(--accent)] hover:bg-[var(--color-accent-hover)] text-[var(--accent-contrast)] font-sans font-semibold text-xs uppercase tracking-[0.12em] transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
      >
        <span>
          {isProcessing ? vi.checkout.authorizing : vi.checkout.confirmAndAuthorize}
        </span>
        {!isProcessing && <ArrowRight className="w-4 h-4" />}
      </button>

      <div className="flex items-center gap-2 text-[11px] font-mono text-[var(--text-muted)] justify-center pt-1">
        <Lock className="w-3.5 h-3.5 text-[var(--accent)]" />
        <span>Số tiền cuối cùng luôn do máy chủ xác thực</span>
      </div>
    </aside>
  );
};
