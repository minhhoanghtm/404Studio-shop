import React, { useEffect, useState } from 'react';
import { Tag } from 'lucide-react';
import { Coupon } from '../../../shared/types';
import { vi } from '../../../shared/locales/vi/common';
import { formatCurrency } from '../../../shared/utils/formatters';
import {
  getPreferredVoucherCode,
  PREFERRED_VOUCHER_EVENT,
} from '../../../shared/utils/voucherStorage';
import { vouchersApi } from '../../../shared/api';
import { useAuthStore } from '../../../shared/stores/useAuthStore';

interface CouponBoxProps {
  appliedCoupon: Coupon | null;
  couponError: string | null;
  onApplyCoupon: (code: string) => boolean | Promise<boolean>;
  onRemoveCoupon: () => void;
}

export const CouponBox: React.FC<CouponBoxProps> = ({
  appliedCoupon,
  couponError,
  onApplyCoupon,
  onRemoveCoupon,
}) => {
  const [code, setCode] = useState(() => getPreferredVoucherCode());
  const [isApplying, setIsApplying] = useState(false);
  const { isAuthenticated, user } = useAuthStore();

  useEffect(() => {
    const syncPreferred = () => {
      const preferred = getPreferredVoucherCode();
      if (preferred && !appliedCoupon) {
        setCode(preferred);
      }
    };
    window.addEventListener(PREFERRED_VOUCHER_EVENT, syncPreferred);
    return () => window.removeEventListener(PREFERRED_VOUCHER_EVENT, syncPreferred);
  }, [appliedCoupon]);

  // If logged in and no copied code yet, pre-fill from saved wallet voucher
  useEffect(() => {
    if (appliedCoupon || code || !isAuthenticated || user?.role === 'admin') return;
    let active = true;
    void vouchersApi
      .getMyVouchers('CLAIMED')
      .then((res) => {
        if (!active) return;
        const list = Array.isArray(res?.data) ? res.data : [];
        const validSaved = list.find((entry: any) => {
          const v = entry?.voucherId;
          if (!v?.code) return false;
          const endTs = v.endDate ? new Date(v.endDate).getTime() : Infinity;
          return endTs > Date.now() && v.status !== 'INACTIVE';
        });
        if (validSaved?.voucherId?.code) {
          setCode((prev) => prev || String(validSaved.voucherId.code).toUpperCase());
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [appliedCoupon, code, isAuthenticated, user?.role]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = code.trim().toUpperCase();
    if (!clean || isApplying) return;
    setIsApplying(true);
    try {
      const ok = await onApplyCoupon(clean);
      if (ok) {
        setCode('');
      }
    } finally {
      setIsApplying(false);
    }
  };

  return (
    <div className="space-y-2 pt-2">
      <form onSubmit={(e) => void handleSubmit(e)} className="flex gap-2">
        <div className="relative flex-1">
          <Tag className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            data-testid="cart-voucher-input"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="Nhập mã ưu đãi..."
            aria-label="Mã ưu đãi giỏ hàng"
            className="w-full min-h-[44px] pl-9 pr-3 py-2 bg-[var(--input-bg)] border border-[var(--border)] rounded-[2px] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] outline-none font-mono uppercase"
          />
        </div>
        <button
          type="submit"
          disabled={isApplying || !code.trim()}
          className="min-h-[44px] px-5 py-2 bg-[var(--inverse-bg)] hover:bg-[var(--accent)] text-[var(--inverse-text)] hover:text-[var(--accent-contrast)] text-xs font-mono font-semibold uppercase tracking-[0.14em] rounded-[2px] transition-colors disabled:bg-[var(--bg-alt)] disabled:text-[var(--text-muted)] disabled:border disabled:border-[var(--border)] disabled:cursor-not-allowed cursor-pointer shrink-0"
        >
          {isApplying ? 'Đang kiểm...' : vi.cart.apply}
        </button>
      </form>

      {appliedCoupon && (
        <div className="flex items-center justify-between text-xs text-[var(--accent)] pt-1 px-1">
          <span>
            Đặc quyền áp dụng: <strong>{appliedCoupon.code}</strong>{' '}
            {appliedCoupon.discountPercentage > 0
              ? `(-${appliedCoupon.discountPercentage}%)`
              : appliedCoupon.discountAmount && appliedCoupon.discountAmount > 0
                ? `(-${formatCurrency(appliedCoupon.discountAmount)})`
                : ''}
          </span>
          <button
            type="button"
            onClick={onRemoveCoupon}
            className="text-[var(--text-muted)] hover:text-[var(--text)] underline text-[11px]"
          >
            {vi.cart.removeCoupon}
          </button>
        </div>
      )}

      {couponError && (
        <p className="text-xs text-[var(--status-error)] px-1">{couponError}</p>
      )}
    </div>
  );
};
