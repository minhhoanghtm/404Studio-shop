import { useEffect, useRef, type ComponentPropsWithoutRef, type CSSProperties } from 'react';
import { Check } from 'lucide-react';
import type { PublicVoucherItem } from '@/shared/api';
import { formatCurrency } from '@/shared/utils/formatters';
import './VoucherTicket.css';

export function VoucherTicket({
  children,
  className = '',
  copying = false,
  variant = 'wallet',
  ...props
}: ComponentPropsWithoutRef<'article'> & { copying?: boolean; variant?: 'wallet' | 'home' }) {
  return (
    <article
      {...props}
      data-copying={copying}
      className={variant === 'home' ? className : `av-wallet-ticket ${className}`}
      onPointerMove={
        variant === 'wallet'
          ? (event) => {
              if (event.pointerType !== 'mouse' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
              const box = event.currentTarget.getBoundingClientRect();
              const slope = (position: number, start: number, size: number) =>
                Math.max(-4, Math.min(4, ((position - start) / size - 0.5) * 8));
              event.currentTarget.style.setProperty('--ticket-y', `${slope(event.clientX, box.left, box.width)}deg`);
              event.currentTarget.style.setProperty('--ticket-x', `${-slope(event.clientY, box.top, box.height)}deg`);
            }
          : undefined
      }
    >
      {children}
    </article>
  );
}

export function VoucherBarcode({ code, className = '' }: { code: string; className?: string }) {
  const bars = Array.from(code).flatMap((letter) =>
    Array.from({ length: 7 }, (_, bit) => (letter.charCodeAt(0) >> bit) & 1)
  );
  return (
    <svg
      aria-hidden="true"
      width="112"
      height="24"
      viewBox={`0 0 ${bars.length * 2 || 1} 24`}
      preserveAspectRatio="none"
      className={`opacity-75 ${className}`}
    >
      {bars.map((bar, index) => (bar ? <rect key={index} x={index * 2} width="1.4" height="24" fill="currentColor" /> : null))}
    </svg>
  );
}

export function formatShortVoucherValue(voucher: PublicVoucherItem): string {
  if (voucher.type === 'freeship') return 'FREESHIP';
  if (voucher.type === 'percent') return `${voucher.value ?? voucher.discountValue ?? 0}%`;
  const val = Number(voucher.value ?? voucher.discountValue ?? 0);
  if (val >= 1000 && val % 1000 === 0) return `${Math.round(val / 1000)}K`;
  return formatCurrency(val);
}

export interface WalletCardProps {
  voucher: PublicVoucherItem;
  isActive: boolean;
  isSaved: boolean;
  isExpired: boolean;
  isUsed: boolean;
  missingAmount: number;
  remainingUses?: number;
  baseRotationDeg: number;
  liftPx?: number;
  dropDelayMs?: number;
  isNewSlideIn?: boolean;
  style?: CSSProperties;
  className?: string;
  onSelect: () => void;
  onKeyDown?: (e: React.KeyboardEvent<HTMLButtonElement>) => void;
}

export function WalletCard({
  voucher,
  isActive,
  isSaved,
  isExpired,
  isUsed,
  missingAmount,
  remainingUses,
  baseRotationDeg,
  liftPx = 0,
  dropDelayMs = 0,
  isNewSlideIn = false,
  style,
  className = '',
  onSelect,
  onKeyDown,
}: WalletCardProps) {
  const btnRef = useRef<HTMLButtonElement>(null);
  const rafRef = useRef<number | null>(null);
  const inactive = isExpired || isUsed;
  const kind = voucher.type === 'freeship' ? 'freeship' : voucher.type === 'fixed' ? 'fixed' : 'percent';
  const shortVal = formatShortVoucherValue(voucher);
  const cardTitle = voucher.title || voucher.name || voucher.code;

  // Touch/mobile: gentle foil shimmer synced with page scroll when not reduced-motion
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (!window.matchMedia('(hover: none)').matches) return;

    const onScroll = () => {
      if (rafRef.current !== null) return;
      rafRef.current = window.requestAnimationFrame(() => {
        rafRef.current = null;
        const el = btnRef.current;
        if (!el) return;
        const pct = Math.max(15, Math.min(85, 50 + Math.sin(window.scrollY * 0.008) * 32));
        el.style.setProperty('--mx', `${pct}%`);
        el.style.setProperty('--my', '42%');
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.pointerType !== 'mouse') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const el = btnRef.current;
    if (!el) return;
    const { clientX, clientY } = e;
    if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
    rafRef.current = window.requestAnimationFrame(() => {
      rafRef.current = null;
      const box = el.getBoundingClientRect();
      if (!box.width || !box.height) return;
      const rx = ((clientX - box.left) / box.width) * 100;
      const ry = ((clientY - box.top) / box.height) * 100;
      const tiltY = Math.max(-4, Math.min(4, ((clientX - box.left) / box.width - 0.5) * 8));
      const tiltX = Math.max(-4, Math.min(4, -((clientY - box.top) / box.height - 0.5) * 8));
      el.style.setProperty('--mx', `${rx.toFixed(1)}%`);
      el.style.setProperty('--my', `${ry.toFixed(1)}%`);
      el.style.setProperty('--card-tilt-x', `${tiltX.toFixed(2)}deg`);
      el.style.setProperty('--card-tilt-y', `${tiltY.toFixed(2)}deg`);
      el.style.setProperty('--card-lift', '-20px');
    });
  };

  const handlePointerLeave = () => {
    const el = btnRef.current;
    if (!el) return;
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    el.style.setProperty('--card-tilt-x', '0deg');
    el.style.setProperty('--card-tilt-y', '0deg');
    el.style.setProperty('--card-lift', `${liftPx}px`);
  };

  const ariaStatus = isUsed
    ? 'Đã dùng'
    : isExpired
      ? 'Hết hạn'
      : missingAmount > 0
        ? `Mua thêm ${formatCurrency(missingAmount)} để mở khóa`
        : isSaved
          ? 'Đã lưu trong ví'
          : 'Có thể sử dụng';

  return (
    <button
      ref={btnRef}
      type="button"
      data-active={isActive}
      data-voucher-id={voucher._id}
      aria-pressed={isActive}
      aria-label={`Thẻ ưu đãi ${cardTitle}, giá trị ${shortVal}, mã ${voucher.code}, ${ariaStatus}`}
      onClick={onSelect}
      onKeyDown={onKeyDown}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      style={{
        '--card-base-rot': `${baseRotationDeg}deg`,
        '--card-lift': `${liftPx}px`,
        animationDelay: `${dropDelayMs}ms`,
        ...style,
      } as CSSProperties}
      className={`av-wallet-card av-wallet-card--${kind} ${
        isNewSlideIn ? 'av-wallet-card-slide-in' : 'av-wallet-card-drop'
      } ${inactive ? 'opacity-75 grayscale-[30%]' : missingAmount > 0 ? 'opacity-85' : ''} ${className}`}
    >
      <span className="av-wallet-card-foil" aria-hidden="true" />
      <span className="av-wallet-card-noise" aria-hidden="true" />
      <span className="av-wallet-card-perforation" aria-hidden="true" />

      <div className="relative z-10 flex h-full flex-col justify-between p-5 sm:p-6">
        {/* Top strip (visible even when stacked ~30%) */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <span className="block font-mono text-[10px] uppercase tracking-[0.22em] opacity-75">
              ATELIER VÉRITÉ · {kind === 'freeship' ? 'VẬN CHUYỂN' : kind === 'fixed' ? 'ĐẶC QUYỀN' : 'ƯU ĐÃI'}
            </span>
            <span className="mt-0.5 block truncate font-serif text-base sm:text-lg font-normal">
              {cardTitle}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {remainingUses !== undefined && remainingUses > 0 && remainingUses <= 10 && !inactive && (
              <span className="rounded-full bg-amber-500/20 border border-amber-400/40 px-2 py-0.5 font-mono text-[10px] font-semibold tracking-wider">
                Còn {remainingUses} lượt
              </span>
            )}
            {isSaved && !inactive && (
              <span
                title="Đã lưu trong ví"
                className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-current/35 bg-current/10"
              >
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
            )}
          </div>
        </div>

        {/* Center value */}
        <div className="my-auto flex items-baseline justify-between gap-3 pt-2">
          <strong className="font-serif text-4xl sm:text-5xl font-light tracking-tight leading-none">
            {shortVal}
          </strong>
          <code className="font-mono text-xs sm:text-sm tracking-[0.2em] uppercase opacity-90">
            {voucher.code}
          </code>
        </div>

        {/* Bottom strip */}
        <div className="flex items-center justify-between gap-2 text-[11px] font-sans">
          {missingAmount > 0 && !inactive ? (
            <span className="rounded bg-black/25 px-2 py-0.5 font-medium text-[#FAF8F3]">
              Mua thêm {formatCurrency(missingAmount)} để mở khóa
            </span>
          ) : (
            <span className="opacity-75 truncate">
              {(voucher.minOrder ?? voucher.minOrderValue ?? 0) > 0
                ? `Đơn từ ${formatCurrency(voucher.minOrder ?? voucher.minOrderValue ?? 0)}`
                : 'Không yêu cầu đơn tối thiểu'}
            </span>
          )}
          <span className="font-mono text-[10px] uppercase tracking-widest opacity-70">
            {isActive ? 'Đang xem' : 'Chạm để rút'}
          </span>
        </div>
      </div>

      {/* Slanted stamp for expired / used */}
      {inactive && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute right-5 top-1/2 z-20 -translate-y-1/2 -rotate-12 rounded border-2 border-red-400/80 bg-black/55 px-3 py-1 font-mono text-xs font-bold uppercase tracking-[0.2em] text-red-200"
        >
          {isUsed ? 'ĐÃ DÙNG' : 'HẾT HẠN'}
        </span>
      )}
    </button>
  );
}
