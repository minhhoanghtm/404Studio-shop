import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, Bookmark, Check, Clock, Copy } from 'lucide-react';
import { PublicVoucherItem, vouchersApi } from '@/shared/api';
import { useAuthStore } from '@/shared/stores/useAuthStore';
import { useToastStore } from '@/shared/stores/useToastStore';
import { rememberPreferredVoucherCode } from '@/shared/utils/voucherStorage';
import { VoucherTicket } from '../../Vouchers/VoucherTicket';
import { MagneticLink, MaskHeading } from '@/shared/motion';

const COPY_FEEDBACK_MS = 1500;
const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;

export function formatVndCompactLabel(amount: number): string {
  const safe = Math.max(0, Math.round(Number(amount) || 0));
  return `${safe.toLocaleString('vi-VN')}đ`;
}

export function formatShortStubAmount(amount: number): string {
  const safe = Math.max(0, Math.round(Number(amount) || 0));
  if (safe >= 1_000_000) {
    const tr = safe / 1_000_000;
    return Number.isInteger(tr) ? `${tr}TR` : `${tr.toFixed(1).replace('.', ',')}TR`;
  }
  if (safe >= 1_000) {
    return `${Math.round(safe / 1_000)}K`;
  }
  return `${safe}đ`;
}

export function formatCountdownHms(remainingMs: number): string {
  const totalSec = Math.max(0, Math.floor(remainingMs / 1000));
  const hours = Math.floor(totalSec / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
}

function formatExpiryDateVi(isoOrDate?: string): string {
  if (!isoOrDate) return '';
  const d = new Date(isoOrDate);
  if (Number.isNaN(d.getTime())) return '';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function resolveVoucherType(v: PublicVoucherItem): 'percent' | 'fixed' | 'freeship' {
  if (v.type === 'freeship' || v.voucherType === 'shipping') return 'freeship';
  if (v.type === 'percent' || v.discountType === 'percentage') return 'percent';
  return 'fixed';
}

export const CustomerVoucherSection: React.FC = () => {
  const [vouchers, setVouchers] = useState<PublicVoucherItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasError, setHasError] = useState(false);
  const [hasEntered, setHasEntered] = useState(() =>
    typeof window !== 'undefined' && typeof IntersectionObserver === 'undefined'
  );
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [savedIds, setSavedIds] = useState<Set<string>>(() => new Set());
  const [savingId, setSavingId] = useState<string | null>(null);
  const [liveAnnouncement, setLiveAnnouncement] = useState('');

  const sectionRef = useRef<HTMLElement>(null);
  const copyTimerRef = useRef<number | null>(null);
  const savingLockRef = useRef<string | null>(null);

  const { isAuthenticated, user } = useAuthStore();
  const { addToast } = useToastStore();

  useEffect(() => {
    let mounted = true;
    const fetchPublic = async () => {
      try {
        const res = await vouchersApi.getPublicHomeVouchers();
        const raw = res?.data ?? res;
        const list = Array.isArray(raw) ? raw : [];
        if (mounted) {
          setVouchers(list.slice(0, 4));
          setHasError(false);
        }
      } catch {
        if (mounted) {
          setVouchers([]);
          setHasError(true);
        }
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    };

    void fetchPublic();
    return () => {
      mounted = false;
    };
  }, []);

  // Load saved wallet IDs for logged-in customers so already-claimed vouchers show "Đã lưu"
  useEffect(() => {
    if (!isAuthenticated || user?.role === 'admin') {
      setSavedIds(new Set());
      return;
    }
    let mounted = true;
    void vouchersApi
      .getMyVouchers('CLAIMED')
      .then((res) => {
        if (!mounted) return;
        const list = Array.isArray(res?.data) ? res.data : [];
        const nextSet = new Set<string>();
        list.forEach((entry: any) => {
          const id = String(entry?.voucherId?._id || entry?.voucherId || '');
          if (id) nextSet.add(id);
        });
        setSavedIds(nextSet);
      })
      .catch(() => {
        // Ignore wallet lookup errors on homepage
      });
    return () => {
      mounted = false;
    };
  }, [isAuthenticated, user?.role]);

  // Trigger stagger entrance when scrolling into view
  useEffect(() => {
    if (loading || hasEntered) return;
    const node = sectionRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setHasEntered(true);
      return;
    }
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setHasEntered(true);
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setHasEntered(true);
          observer.disconnect();
        }
      },
      { threshold: 0.14 }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [loading, hasEntered, vouchers.length]);

  // Filter out any voucher that has expired or run out of uses in real time
  const visibleVouchers = useMemo(() => {
    return vouchers.filter((v) => {
      const endIso = v.endAt || v.endDate;
      if (endIso) {
        const endTs = new Date(endIso).getTime();
        if (!Number.isNaN(endTs) && endTs <= nowMs) return false;
      }
      const rem = v.remainingUses ?? v.remainingQuantity ?? 1;
      if (Number(rem) <= 0) return false;
      return v.isPublic !== false && v.active !== false;
    });
  }, [vouchers, nowMs]);

  // Run 1-second clock tick whenever there are visible vouchers so <24h countdown & instant expiry stay accurate
  useEffect(() => {
    if (loading || visibleVouchers.length === 0) return;
    const interval = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(interval);
  }, [loading, visibleVouchers.length]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const handleCopyCode = useCallback(
    async (code: string) => {
      const cleanCode = code.trim().toUpperCase();
      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(cleanCode);
        }
      } catch {
        // Fallback if clipboard permission restricted
      }

      rememberPreferredVoucherCode(cleanCode, 'copied');
      setCopiedCode(cleanCode);
      setLiveAnnouncement(`Đã sao chép mã ưu đãi ${cleanCode}`);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        copyTimerRef.current = null;
        setCopiedCode((prev) => (prev === cleanCode ? null : prev));
      }, COPY_FEEDBACK_MS);

      addToast({
        type: 'success',
        title: 'Đã sao chép mã ưu đãi',
        message: `Mã ${cleanCode} sẽ được tự động điền khi thanh toán.`,
      });
    },
    [addToast]
  );

  const handleSaveVoucher = useCallback(
    async (voucher: PublicVoucherItem) => {
      const id = String(voucher._id || '');
      const cleanCode = voucher.code.trim().toUpperCase();
      if (!id || savedIds.has(id) || savingId === id || savingLockRef.current === id) return;

      savingLockRef.current = id;
      setSavingId(id);
      try {
        await vouchersApi.saveVoucher(id);
        setSavedIds((prev) => new Set(prev).add(id));
        rememberPreferredVoucherCode(cleanCode, 'saved');
        setLiveAnnouncement(`Đã lưu mã ưu đãi ${cleanCode} vào ví của bạn`);
        addToast({
          type: 'success',
          title: 'Đã lưu voucher',
          message: `Mã ${cleanCode} đã lưu vào ví ưu đãi của bạn.`,
        });
      } catch (err: any) {
        const msg = String(err?.message || '');
        if (/đã nhận/i.test(msg)) {
          setSavedIds((prev) => new Set(prev).add(id));
          rememberPreferredVoucherCode(cleanCode, 'saved');
          addToast({
            type: 'info',
            title: 'Đã có trong ví',
            message: `Mã ${cleanCode} đã nằm sẵn trong tài khoản của bạn.`,
          });
        } else {
          addToast({
            type: 'error',
            title: 'Không thể lưu voucher',
            message: msg || 'Vui lòng thử sao chép mã để dùng trực tiếp khi thanh toán.',
          });
        }
      } finally {
        savingLockRef.current = null;
        setSavingId(null);
      }
    },
    [savedIds, savingId, addToast]
  );

  if (!loading && (hasError || visibleVouchers.length === 0)) {
    return null;
  }

  return (
    <section
      ref={sectionRef}
      id="home-vouchers"
      data-testid="section-home-vouchers"
      aria-labelledby="home-vouchers-heading"
      className="w-full py-12 sm:py-16 bg-[#F7F5EF] dark:bg-[var(--bg-alt)] text-[var(--text-primary)] border-y border-[#EAE5DB] dark:border-[var(--border)] flex flex-col justify-center"
    >
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {liveAnnouncement}
      </div>

      <div className="w-full max-w-[1360px] mx-auto px-5 sm:px-8 lg:px-12">
        {/* Luxury Editorial Header */}
        <div
          className={`av-voucher-header-enter section-header mb-7 lg:mb-9 ${
            hasEntered ? 'is-visible' : ''
          }`}
        >
          <div className="section-header-copy space-y-2">
            <div className="inline-flex items-center gap-2.5 text-[11px] font-mono uppercase tracking-[0.22em] text-[#536B5B]">
              <span className="w-7 h-px bg-[#C5AD7A]" aria-hidden="true" />
              <span>ATELIER PRIVILÈGE</span>
            </div>
            <MaskHeading
              as="h2"
              id="home-vouchers-heading"
              lines={['Ưu đãi dành cho bạn']}
              className="section-title--compact font-serif font-light text-[#34483B] dark:text-[var(--text-heading)]"
            />
            <p className="section-subtitle font-sans text-[14px] lg:text-[15px] text-[var(--text-secondary)] leading-[1.6]">
              Đặc quyền ưu đãi áp dụng trực tiếp tại giỏ hàng và bước thanh toán Atelier.
            </p>
          </div>

          <div className="section-header-actions">
            <MagneticLink
              to="/vouchers"
              variant="outline-dark"
              className="group !min-h-[42px] h-[42px] !py-2 !px-6 !text-[11px] !tracking-[0.16em] !border-[#536B5B] !text-[#34483B] hover:!bg-[#536B5B] hover:!text-[#FDFCF9] transition-all duration-300 active:scale-[0.98]"
            >
              <span>Xem tất cả ưu đãi</span>
              <ArrowUpRight className="w-3.5 h-3.5 stroke-[1.6] transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </MagneticLink>
          </div>
        </div>

        {/* Loading Skeleton */}
        {loading && (
          <div
            data-testid="voucher-section-skeleton"
            className="flex md:grid md:grid-cols-2 lg:grid-cols-3 gap-4 lg:gap-5 overflow-hidden animate-pulse"
          >
            {[0, 1, 2].map((idx) => (
              <div
                key={idx}
                className="w-[84vw] max-w-[356px] md:w-auto md:max-w-none shrink-0 h-[154px] rounded-[14px] bg-[#FDFCF9] border border-[#EAE5DB]"
              />
            ))}
          </div>
        )}

        {/* Ticket Cards: Mobile horizontal scroll-snap; Tablet 2-col; Desktop 3-col */}
        {!loading && visibleVouchers.length > 0 && (
          <div
            data-testid="voucher-tickets-track"
            className="flex overflow-x-auto snap-x snap-mandatory gap-4 -mx-5 px-5 pb-2 no-scrollbar md:mx-0 md:px-0 md:pb-0 md:overflow-visible md:grid md:grid-cols-2 lg:grid-cols-3 md:gap-5"
          >
            {visibleVouchers.map((voucher, idx) => {
              const id = String(voucher._id || voucher.code);
              const code = voucher.code.trim().toUpperCase();
              const vType = resolveVoucherType(voucher);
              const val = Number(voucher.value ?? voucher.discountValue ?? 0);
              const minOrder = Number(voucher.minOrder ?? voucher.minOrderValue ?? 0);
              const maxDiscount = Number(voucher.maxDiscount ?? voucher.maxDiscountAmount ?? 0);
              const remainingUses = Number(
                voucher.remainingUses ?? voucher.remainingQuantity ?? 99
              );
              const endIso = voucher.endAt || voucher.endDate || '';
              const endTs = endIso ? new Date(endIso).getTime() : NaN;
              const remainingMs = Number.isNaN(endTs) ? Infinity : endTs - nowMs;

              const isLowStock = remainingUses > 0 && remainingUses <= 10;
              const isExpiringUnder24h = remainingMs > 0 && remainingMs < TWENTY_FOUR_HOURS_MS;
              const isCopied = copiedCode === code;
              const isSaved = savedIds.has(String(voucher._id || ''));

              const stubTopLabel = vType === 'freeship' ? 'ƯU ĐÃI' : 'GIẢM';
              const stubMainValue =
                vType === 'freeship'
                  ? 'FREESHIP'
                  : vType === 'percent'
                    ? `${val}%`
                    : formatShortStubAmount(val);

              const conditionParts: string[] = [];
              conditionParts.push(
                minOrder > 0 ? `Đơn từ ${formatVndCompactLabel(minOrder)}` : 'Áp dụng mọi đơn hàng'
              );
              if (vType === 'percent' && maxDiscount > 0) {
                conditionParts.push(`Giảm tối đa ${formatVndCompactLabel(maxDiscount)}`);
              } else if (vType === 'freeship' && val > 0 && val !== 100) {
                conditionParts.push(`Tối đa ${formatVndCompactLabel(val)}`);
              }

              return (
                <div
                  key={id}
                  style={{ '--voucher-stagger': `${Math.min(idx, 5) * 90}ms` } as React.CSSProperties}
                  className={`av-voucher-card-enter w-[84vw] max-w-[356px] shrink-0 snap-start md:w-auto md:max-w-none ${
                    hasEntered ? 'is-visible' : ''
                  }`}
                >
                  <VoucherTicket
                    variant="home"
                    data-testid="voucher-ticket-card"
                    data-voucher-code={code}
                    className="av-voucher-ticket-lift h-full"
                  >
                    {/* GPU opacity hover shadow layer */}
                    <div aria-hidden="true" className="av-voucher-ambient-shadow" />

                    {/* Luxury Ticket Shell with semicircular side punch-outs */}
                    <div className="av-voucher-ticket-shell relative h-full min-h-[146px] rounded-[14px] bg-[#FDFCF9] dark:bg-[var(--bg-card)] border border-[#EAE5DB] dark:border-[var(--border)] overflow-hidden flex items-stretch shadow-[0_4px_14px_rgba(52,72,59,0.05)]">
                      {/* Left & Right semicircular notches */}
                      <span
                        aria-hidden="true"
                        className="absolute -left-2.5 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-[#F7F5EF] dark:bg-[var(--bg-alt)] border border-[#EAE5DB] dark:border-[var(--border)] z-20 pointer-events-none"
                      />
                      <span
                        aria-hidden="true"
                        className="absolute -right-2.5 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-[#F7F5EF] dark:bg-[var(--bg-alt)] border border-[#EAE5DB] dark:border-[var(--border)] z-20 pointer-events-none"
                      />

                      {/* LEFT STUB: Discount Value + Botanical Sage Leaf Decoration */}
                      <div className="relative w-[108px] sm:w-[126px] shrink-0 px-3 py-4 bg-[#DCE8DC]/80 dark:bg-[var(--color-sage-light)] flex flex-col items-center justify-center text-center select-none overflow-hidden">
                        {/* Subtle botanical sage leaf line art */}
                        <svg
                          aria-hidden="true"
                          viewBox="0 0 64 64"
                          className="absolute -bottom-2 -left-2 w-16 h-16 text-[#536B5B]/12 pointer-events-none"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="1.2"
                        >
                          <path d="M10 54 C14 34, 28 20, 52 12 C46 34, 34 48, 10 54 Z" />
                          <path d="M10 54 C24 40, 36 28, 52 12" />
                        </svg>
                        <span className="relative z-10 font-mono text-[10px] tracking-[0.2em] uppercase text-[#536B5B]">
                          {stubTopLabel}
                        </span>
                        <span
                          data-testid="voucher-stub-value"
                          className={`relative z-10 font-serif font-normal text-[#34483B] leading-[1.06] mt-1 ${
                            vType === 'freeship'
                              ? 'text-[18px] sm:text-[20px] tracking-[0.04em]'
                              : 'text-[26px] sm:text-[31px] tracking-[-0.02em]'
                          }`}
                        >
                          {stubMainValue}
                        </span>
                      </div>

                      {/* VERTICAL DOTTED PERFORATION DIVIDER */}
                      <div
                        aria-hidden="true"
                        className="relative w-[10px] shrink-0 overflow-hidden"
                      >
                        <span className="absolute -top-1.5 left-1/2 -translate-x-1/2 w-2.5 h-2.5 rounded-full bg-[var(--bg-alt)] border border-[var(--border)] z-10" />
                        <svg
                          className="av-voucher-perf-dots absolute -top-3 left-1/2 -translate-x-1/2 h-[calc(100%+24px)] w-[2px] text-[var(--color-sage-fresh)]"
                          viewBox="0 0 2 200"
                          preserveAspectRatio="none"
                        >
                          <line
                            x1="1"
                            y1="0"
                            x2="1"
                            y2="200"
                            stroke="currentColor"
                            strokeWidth="1.6"
                            strokeDasharray="3 5"
                            strokeLinecap="round"
                          />
                        </svg>
                        <span className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 w-2.5 h-2.5 rounded-full bg-[var(--bg-alt)] border border-[var(--border)] z-10" />
                      </div>

                      {/* RIGHT BODY: Conditions, Expiry/Countdown, Mono Code & Actions */}
                      <div className="flex-1 min-w-0 pl-3 pr-5 py-3 flex flex-col justify-between gap-2">
                        <div className="space-y-1">
                          <div className="flex items-start justify-between gap-2">
                            <h3 className="font-serif text-[15.5px] sm:text-[17px] font-normal text-[var(--text-heading)] leading-[1.25] truncate">
                              {voucher.title || voucher.name || `Ưu đãi ${code}`}
                            </h3>
                            {isLowStock && (
                              <span
                                data-testid="voucher-low-stock-badge"
                                className="shrink-0 px-2 py-0.5 rounded-[4px] bg-[var(--color-sage-light)] border border-[var(--color-sage-fresh)] font-mono text-[10px] tracking-[0.06em] text-[var(--text-heading)]"
                              >
                                Sắp hết
                              </span>
                            )}
                          </div>

                          <p className="font-sans text-[12px] sm:text-[12.5px] text-[var(--text-secondary)] leading-[1.4] line-clamp-1">
                            {conditionParts.join(' · ')}
                          </p>

                          <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)] font-mono">
                            <Clock className="w-3 h-3 shrink-0 text-[var(--text-muted)]" />
                            {isExpiringUnder24h ? (
                              <span
                                data-testid="voucher-countdown"
                                className="tabular-nums text-[var(--accent)] font-medium"
                              >
                                Còn {formatCountdownHms(remainingMs)}
                              </span>
                            ) : (
                              <span>HSD: {formatExpiryDateVi(endIso)}</span>
                            )}
                          </div>
                        </div>

                        <div className="pt-2.5 border-t border-[#EAE5DB] dark:border-[var(--border)] flex flex-wrap items-center justify-between gap-2">
                          <code
                            data-testid="voucher-code-text"
                            className="av-voucher-code-chip font-mono text-[11.5px] font-semibold tracking-[0.1em] uppercase px-2.5 py-1 rounded-[5px] bg-[#F7F5EF] dark:bg-[var(--bg-alt)] border border-[#EAE5DB] dark:border-[var(--border)] text-[#34483B] dark:text-[var(--text-heading)]"
                          >
                            {code}
                          </code>

                          <div className="flex items-center gap-1.5">
                            {isAuthenticated && (
                              <button
                                type="button"
                                data-testid="voucher-save-btn"
                                aria-label={isSaved ? `Đã lưu voucher ${code}` : `Lưu voucher ${code}`}
                                disabled={isSaved || savingId === String(voucher._id)}
                                onClick={() => void handleSaveVoucher(voucher)}
                                className={`min-h-[34px] px-2.5 py-1 rounded-[6px] border text-[11px] font-sans font-medium inline-flex items-center gap-1 transition-all duration-200 cursor-pointer active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#536B5B] ${
                                  isSaved
                                    ? 'border-[#A8BFA9] bg-[#DCE8DC]/80 text-[#34483B] cursor-default'
                                    : 'border-[#EAE5DB] bg-transparent text-[#34483B] dark:text-[var(--text-heading)] hover:border-[#536B5B] hover:bg-[#DCE8DC]/40'
                                }`}
                              >
                                {isSaved ? (
                                  <>
                                    <Check className="w-3 h-3" />
                                    <span>Đã lưu</span>
                                  </>
                                ) : (
                                  <>
                                    <Bookmark className="w-3 h-3" />
                                    <span>Lưu voucher</span>
                                  </>
                                )}
                              </button>
                            )}

                            <button
                              type="button"
                              data-testid="voucher-copy-btn"
                              aria-label={isCopied ? `Đã sao chép mã ${code}` : `Sao chép mã ${code}`}
                              onClick={() => void handleCopyCode(code)}
                              className={`min-h-[34px] px-3 py-1 rounded-[6px] text-[11px] font-sans font-medium inline-flex items-center gap-1.5 transition-all duration-200 cursor-pointer active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#536B5B] ${
                                isCopied
                                  ? 'bg-[#34483B] text-[#FDFCF9]'
                                  : 'bg-[#536B5B] text-[#FDFCF9] hover:bg-[#34483B]'
                              }`}
                            >
                              {isCopied ? (
                                <>
                                  <Check className="w-3 h-3 stroke-[2]" />
                                  <span>Đã sao chép</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3 h-3" />
                                  <span>Sao chép mã</span>
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  </VoucherTicket>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};

export default CustomerVoucherSection;
