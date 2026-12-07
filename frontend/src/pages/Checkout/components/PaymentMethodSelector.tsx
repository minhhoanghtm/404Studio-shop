import React from 'react';
import { Banknote, CreditCard, Lock, ShieldCheck } from 'lucide-react';
import { vi } from '../../../shared/locales/vi/common';

export type PaymentMethod = 'cod' | 'momo' | 'vnpay';

interface PaymentMethodSelectorProps {
  method: PaymentMethod;
  onSelectMethod: (method: PaymentMethod) => void;
}

const methods: Array<{ id: PaymentMethod; label: string; badge: string; detail: string; icon: typeof CreditCard }> = [
  {
    id: 'cod',
    label: 'Thanh toán khi nhận hàng (COD)',
    badge: 'WHITE-GLOVE',
    detail: 'Xác nhận đơn trực tiếp, kiểm tra niêm phong và thanh toán khi nhận kiện hàng.',
    icon: Banknote,
  },
  {
    id: 'vnpay',
    label: 'Cổng thanh toán VNPAY / Thẻ nội địa & Quốc tế',
    badge: 'REDIRECT · HMAC',
    detail: 'Chuyển hướng tới cổng VNPAY do máy chủ ký số và xác nhận qua IPN độc lập.',
    icon: CreditCard,
  },
  {
    id: 'momo',
    label: 'Ví điện tử MoMo',
    badge: 'REDIRECT · HMAC',
    detail: 'Chuyển hướng tới cổng MoMo do máy chủ khởi tạo; trạng thái thanh toán chỉ cập nhật khi có IPN.',
    icon: CreditCard,
  },
];

export const PaymentMethodSelector: React.FC<PaymentMethodSelectorProps> = ({
  method,
  onSelectMethod,
}) => (
  <section
    id="sec-co-payment"
    aria-label="Phương thức thanh toán"
    className="p-6 sm:p-8 bg-[var(--bg-card)] border border-[var(--border)] space-y-6"
  >
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-4">
      <div>
        <span className="font-sans text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--accent)] block">
          03 · PHƯƠNG THỨC THANH TOÁN
        </span>
        <h2 className="font-sans text-xl sm:text-2xl font-semibold text-[var(--text-heading)] mt-1">
          {vi.checkout.step3}
        </h2>
      </div>
      <div className="inline-flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-[0.12em] text-[var(--status-success)] border border-[var(--border)] px-3 py-1.5 bg-[var(--bg-page)]">
        <Lock className="w-3.5 h-3.5" />
        <span>Máy chủ ký số · Không lưu thẻ</span>
      </div>
    </div>

    <div className="space-y-3">
      {methods.map(({ id, label, badge, detail, icon: Icon }) => {
        const active = method === id;
        return (
          <button
            key={id}
            type="button"
            aria-pressed={active}
            onClick={() => onSelectMethod(id)}
            className={`w-full min-h-[68px] p-4 sm:p-5 border flex items-start justify-between text-left gap-4 transition-all ${
              active
                ? 'border-[var(--accent)] bg-[var(--accent)]/5 text-[var(--text-primary)]'
                : 'border-[var(--border)] bg-[var(--bg-page)] text-[var(--text-secondary)] hover:border-[var(--accent)]/60'
            }`}
          >
            <div className="flex items-start gap-3">
              <Icon className="w-4 h-4 text-[var(--accent)] shrink-0 mt-1" />
              <div>
                <strong className="block font-sans text-xs sm:text-sm font-semibold text-[var(--text-primary)]">
                  {label}
                </strong>
                <span className="block text-xs text-[var(--text-secondary)] font-light mt-1 leading-relaxed">
                  {detail}
                </span>
              </div>
            </div>
            <span
              className={`font-mono text-[9.5px] uppercase tracking-[0.12em] px-2.5 py-1 border shrink-0 ${
                active
                  ? 'border-[var(--accent)] text-[var(--accent)] bg-[var(--bg-card)]'
                  : 'border-[var(--border)] text-[var(--text-muted)]'
              }`}
            >
              {badge}
            </span>
          </button>
        );
      })}
    </div>

    <div className="p-3.5 bg-[var(--bg-alt)] border border-[var(--border)] flex items-start gap-2.5 text-[11.5px] text-[var(--text-secondary)] font-sans">
      <ShieldCheck className="w-4 h-4 flex-shrink-0 mt-0.5 text-[var(--accent)]" />
      <span>
        Không nhập số thẻ, CVV hoặc mật khẩu OTP tại biểu mẫu này. Hệ thống chỉ xác nhận đã thanh toán sau khi máy chủ đối soát phản hồi ký số từ MoMo hoặc VNPAY.
      </span>
    </div>
  </section>
);
