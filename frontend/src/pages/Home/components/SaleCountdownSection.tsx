import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, ShoppingBag, Check } from 'lucide-react';
import { salesApi } from '@/shared/api';
import { formatCurrency } from '@/shared/utils/formatters';
import { useCartStore } from '@/shared/stores/useCartStore';
import { useToastStore } from '@/shared/stores/useToastStore';
import { MaskHeading } from '@/shared/motion';

export interface SaleProductItem {
  productId: string;
  _id: string;
  variantId?: string | null;
  defaultVariantId?: string | null;
  defaultColor?: string | null;
  defaultColorHex?: string | null;
  defaultSize?: string | null;
  name: string;
  slug: string;
  image?: string | null;
  price: number;
  salePrice: number;
  discountPercent: number;
  saleStock?: number | null;
  saleStartAt: string;
  saleEndAt: string;
}

export interface SaleCampaignMeta {
  _id: string | null;
  id: string | null;
  name: string;
  slug: string;
  description?: string;
  status?: string;
  saleStartAt: string;
  saleEndAt: string;
}

interface TimeParts {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  totalSeconds: number;
}

const FALLBACK_IMAGE =
  'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?auto=format&fit=crop&fm=webp&w=600&q=80';

function toWebpUrl(url?: string | null): string {
  if (!url) return FALLBACK_IMAGE;
  let next = url.trim();
  if (!next) return FALLBACK_IMAGE;
  if (next.includes('images.unsplash.com') && !next.includes('fm=webp')) {
    next += next.includes('?') ? '&fm=webp' : '?fm=webp';
  }
  return next;
}

function splitSeconds(totalSec: number): TimeParts {
  const safe = Math.max(0, Math.floor(totalSec));
  const days = Math.floor(safe / 86400);
  const hours = Math.floor((safe % 86400) / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  return { days, hours, minutes, seconds, totalSeconds: safe };
}

function pad2(n: number): string {
  return String(Math.max(0, Math.floor(n))).padStart(2, '0');
}

function formatReadableRemaining(parts: TimeParts, phase: 'upcoming' | 'active' | 'ended'): string {
  if (phase === 'ended') return 'Chương trình ưu đãi đã kết thúc';
  const prefix = phase === 'upcoming' ? 'Bắt đầu sau' : 'Còn';
  const chunks: string[] = [];
  if (parts.days > 0) chunks.push(`${parts.days} ngày`);
  if (parts.hours > 0 || parts.days > 0) chunks.push(`${parts.hours} giờ`);
  chunks.push(`${parts.minutes} phút`, `${parts.seconds} giây`);
  return `${prefix} ${chunks.join(' ')}`;
}

/**
 * Single animated digit cell: old digit slides up & fades out while new digit slides in from below (300ms).
 * Uses transform & opacity only + fixed width with tabular-nums to prevent layout shift.
 */
const AnimatedDigit: React.FC<{
  value: string;
  reducedMotion: boolean;
  highlight?: boolean;
}> = ({ value, reducedMotion, highlight = false }) => {
  const [current, setCurrent] = useState(value);
  const [previous, setPrevious] = useState<string | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (value === current) return;
    if (reducedMotion) {
      setCurrent(value);
      setPrevious(null);
      return;
    }
    setPrevious(current);
    setCurrent(value);
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      setPrevious(null);
      timerRef.current = null;
    }, 310);
  }, [value, current, reducedMotion]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  return (
    <span className="av-sale-digit-slot">
      {previous !== null && (
        <span
          aria-hidden="true"
          className={`av-sale-digit av-sale-digit--exit ${highlight ? 'text-[var(--accent)]' : ''}`}
        >
          {previous}
        </span>
      )}
      <span
        key={current}
        className={`av-sale-digit ${previous !== null ? 'av-sale-digit--enter' : ''} ${highlight ? 'text-[var(--accent)]' : ''
          }`}
      >
        {current}
      </span>
    </span>
  );
};

const CountdownUnit: React.FC<{
  label: string;
  value: number;
  reducedMotion: boolean;
  highlight?: boolean;
}> = ({ label, value, reducedMotion, highlight = false }) => {
  const formatted = pad2(value);
  return (
    <div className="av-sale-unit">
      <div className="av-sale-digits" aria-hidden="true">
        {formatted.split('').map((ch, idx) => (
          <AnimatedDigit
            key={idx}
            value={ch}
            reducedMotion={reducedMotion}
            highlight={highlight}
          />
        ))}
      </div>
      <span className="av-sale-unit-label">{label}</span>
    </div>
  );
};

export const SaleCountdownSection: React.FC = () => {
  const sectionRef = useRef<HTMLElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const hideTimerRef = useRef<number | null>(null);
  const addedTimerRef = useRef<number | null>(null);
  const expiryAnnouncedRef = useRef(false);

  const [loading, setLoading] = useState(true);
  const [campaign, setCampaign] = useState<SaleCampaignMeta | null>(null);
  const [products, setProducts] = useState<SaleProductItem[]>([]);
  const [isFadingOut, setIsFadingOut] = useState(false);

  // Server clock anchoring (immune to client system clock changes)
  const serverAnchorMsRef = useRef<number>(Date.now());
  const perfAnchorMsRef = useRef<number>(
    typeof performance !== 'undefined' ? performance.now() : 0
  );
  const offsetAnchorMsRef = useRef<number>(0);

  const [remaining, setRemaining] = useState<TimeParts>({
    days: 0,
    hours: 0,
    minutes: 0,
    seconds: 0,
    totalSeconds: 0,
  });
  const [phase, setPhase] = useState<'upcoming' | 'active' | 'ended'>('active');
  const [isInView, setIsInView] = useState(true);
  const [hasEntered, setHasEntered] = useState(false);
  const [isCarouselPaused, setIsCarouselPaused] = useState(false);
  const [addedId, setAddedId] = useState<string | null>(null);

  const [reducedMotion, setReducedMotion] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false
  );

  const { addItem } = useCartStore();
  const { addToast } = useToastStore();

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const getServerNowMs = useCallback(() => {
    if (typeof performance !== 'undefined' && perfAnchorMsRef.current > 0) {
      return serverAnchorMsRef.current + (performance.now() - perfAnchorMsRef.current);
    }
    return Date.now() + offsetAnchorMsRef.current;
  }, []);

  const clearSale = useCallback(() => {
    setCampaign(null);
    setProducts([]);
    setPhase('ended');
    setIsFadingOut(false);
  }, []);

  const scheduleSaleHide = useCallback(
    (announceExpiry: boolean) => {
      if (announceExpiry && !expiryAnnouncedRef.current) {
        expiryAnnouncedRef.current = true;
        window.dispatchEvent(new CustomEvent('atelier:sale-expired'));
      }

      if (hideTimerRef.current !== null) {
        window.clearTimeout(hideTimerRef.current);
        hideTimerRef.current = null;
      }

      if (reducedMotion) {
        clearSale();
        return;
      }

      setIsFadingOut(true);
      setPhase('ended');
      hideTimerRef.current = window.setTimeout(() => {
        clearSale();
        hideTimerRef.current = null;
      }, 460);
    },
    [clearSale, reducedMotion]
  );

  useEffect(
    () => () => {
      if (hideTimerRef.current !== null) window.clearTimeout(hideTimerRef.current);
      if (addedTimerRef.current !== null) window.clearTimeout(addedTimerRef.current);
    },
    []
  );

  const computeRemaining = useCallback(
    (camp: SaleCampaignMeta | null): { parts: TimeParts; nextPhase: 'upcoming' | 'active' | 'ended' } => {
      if (!camp) {
        return { parts: splitSeconds(0), nextPhase: 'ended' };
      }
      const nowMs = getServerNowMs();
      const startMs = new Date(camp.saleStartAt).getTime();
      const endMs = new Date(camp.saleEndAt).getTime();

      if (Number.isFinite(startMs) && startMs > nowMs) {
        return {
          parts: splitSeconds(Math.ceil((startMs - nowMs) / 1000)),
          nextPhase: 'upcoming',
        };
      }
      if (Number.isFinite(endMs) && endMs > nowMs) {
        return {
          parts: splitSeconds(Math.ceil((endMs - nowMs) / 1000)),
          nextPhase: 'active',
        };
      }
      return { parts: splitSeconds(0), nextPhase: 'ended' };
    },
    [getServerNowMs]
  );

  const fetchActiveSale = useCallback(
    async (isInitial = false) => {
      try {
        const res = await salesApi.getActiveSale();
        const payload = (res as any)?.data ?? res;
        const serverIso = payload?.serverTime;
        const parsedServerMs = serverIso ? new Date(serverIso).getTime() : NaN;
        const nowPerf = typeof performance !== 'undefined' ? performance.now() : 0;
        const nowWall = Date.now();

        if (Number.isFinite(parsedServerMs)) {
          serverAnchorMsRef.current = parsedServerMs;
          perfAnchorMsRef.current = nowPerf;
          offsetAnchorMsRef.current = parsedServerMs - nowWall;
        } else {
          serverAnchorMsRef.current = nowWall;
          perfAnchorMsRef.current = nowPerf;
          offsetAnchorMsRef.current = 0;
        }

        const nextCampaign: SaleCampaignMeta | null = payload?.campaign || null;
        const nextProducts: SaleProductItem[] = Array.isArray(payload?.products)
          ? payload.products
          : [];

        const computed = computeRemaining(nextCampaign);
        if (!nextCampaign || nextProducts.length === 0 || computed.nextPhase === 'ended') {
          if (isInitial) clearSale();
          else scheduleSaleHide(true);
          return;
        }

        if (hideTimerRef.current !== null) {
          window.clearTimeout(hideTimerRef.current);
          hideTimerRef.current = null;
        }
        expiryAnnouncedRef.current = false;
        setIsFadingOut(false);
        setCampaign(nextCampaign);
        setProducts(nextProducts);
        setRemaining(computed.parts);
        setPhase(computed.nextPhase);
      } catch {
        if (isInitial) clearSale();
      } finally {
        if (isInitial) setLoading(false);
      }
    },
    [clearSale, computeRemaining, scheduleSaleHide]
  );

  // Initial fetch
  useEffect(() => {
    void fetchActiveSale(true);
  }, [fetchActiveSale]);

  // Re-sync every 60s & when tab becomes visible again
  useEffect(() => {
    const syncTimer = window.setInterval(() => {
      void fetchActiveSale(false);
    }, 60_000);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void fetchActiveSale(false);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      window.clearInterval(syncTimer);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [fetchActiveSale]);

  // Observe section visibility: tick countdown ONLY while visible in viewport
  useEffect(() => {
    const node = sectionRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setIsInView(true);
      setHasEntered(true);
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        setIsInView(entry.isIntersecting);
        if (entry.isIntersecting) {
          setHasEntered(true);
        }
      },
      { threshold: 0.12 }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [loading, campaign, phase]);

  // 1-second tick loop (pauses when off-screen, cleans up on unmount)
  useEffect(() => {
    if (!campaign || !isInView || phase === 'ended') return;
    let expiryFetched = false;

    const tick = () => {
      const { parts, nextPhase } = computeRemaining(campaign);
      setRemaining(parts);
      if (nextPhase === 'ended' && !expiryFetched) {
        expiryFetched = true;
        scheduleSaleHide(true);
        void fetchActiveSale(false);
        return;
      }
      setPhase(nextPhase);
    };

    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [campaign, isInView, phase, computeRemaining, fetchActiveSale, scheduleSaleHide]);

  // Slow auto-scroll carousel when > 4 products (pauses on hover/focus/reduced-motion)
  useEffect(() => {
    const track = trackRef.current;
    if (!track || products.length <= 4 || isCarouselPaused || !isInView || reducedMotion) return;

    let rafId = 0;
    let lastTs = 0;
    const step = (ts: number) => {
      if (!lastTs) lastTs = ts;
      const dt = Math.min(48, ts - lastTs);
      lastTs = ts;
      const maxScroll = Math.max(0, track.scrollWidth - track.clientWidth);
      if (maxScroll > 0) {
        if (track.scrollLeft >= maxScroll - 1) {
          track.scrollLeft = 0;
        } else {
          track.scrollLeft += dt * 0.035;
        }
      }
      rafId = window.requestAnimationFrame(step);
    };
    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, [products.length, isCarouselPaused, isInView, reducedMotion]);

  const titleLines = useMemo(() => {
    const raw = (campaign?.name || 'Ưu đãi giới hạn').trim();
    const words = raw.split(/\s+/);
    return [words.length > 5 ? words.slice(0, 5).join(' ') : raw];
  }, [campaign?.name]);

  const handleQuickAdd = async (item: SaleProductItem) => {
    const ok = await addItem({
      productId: item.productId || item._id,
      variantId: item.defaultVariantId || item.variantId || undefined,
      productSlug: item.slug,
      name: item.name,
      price: item.salePrice,
      quantity: 1,
      selectedColor: item.defaultColor || 'Mặc định',
      selectedColorHex: item.defaultColorHex || '#1A1A17',
      selectedSize: item.defaultSize || 'M',
      image: toWebpUrl(item.image),
    });

    if (ok) {
      setAddedId(item.productId);
      addToast({
        type: 'success',
        title: 'Đã thêm vào giỏ hàng',
        message: `${item.name} — ${formatCurrency(item.salePrice)}`,
      });
      if (addedTimerRef.current !== null) window.clearTimeout(addedTimerRef.current);
      addedTimerRef.current = window.setTimeout(() => {
        setAddedId((prev) => (prev === item.productId ? null : prev));
        addedTimerRef.current = null;
      }, 1800);
    }
  };

  if (loading || !campaign || products.length === 0) return null;

  const isUnderOneHour = phase === 'active' && remaining.totalSeconds > 0 && remaining.totalSeconds < 3600;
  const isCarousel = products.length > 4;

  return (
    <section
      ref={sectionRef}
      data-testid="section-sale-countdown"
      aria-labelledby="sale-countdown-heading"
      className={`av-sale-section av-soft-bg-transition relative w-full bg-[var(--bg-sage-tint)] text-[var(--text-primary)] border-y border-[var(--border)] overflow-hidden ${isFadingOut ? 'is-fading-out -translate-y-2' : ''
        }`}
    >
      <div className="av-sale-section-inner">
        <div className="w-full max-w-[1360px] mx-auto px-5 sm:px-8 lg:px-12 py-10 lg:py-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-center">
            {/* LEFT (~35% = 4 cols): Serif Title, 1-line description, 4-box Countdown, CTA */}
            <div className="lg:col-span-4 space-y-[clamp(14px,2.2vh,26px)]">
              <div className="space-y-2">
                <span className="inline-block text-[10px] font-mono uppercase tracking-[0.26em] text-[var(--accent)] font-semibold">
                  {phase === 'upcoming' ? 'Bắt đầu sau' : 'ĐẶC QUYỀN ATELIER · THỜI GIAN CÓ HẠN'}
                </span>

                <MaskHeading
                  as="h2"
                  id="sale-countdown-heading"
                  lines={titleLines}
                  className="section-title--compact font-serif font-light text-[var(--text-heading)]"
                />

                <p className="section-subtitle text-[13px] sm:text-[14px] text-[var(--text-secondary)] leading-relaxed">
                  {campaign.description ||
                    'Ưu đãi đặc quyền dành riêng cho những thiết kế tuyển chọn.'}
                </p>
              </div>

              {/* 4-Box Countdown Clock */}
              <div
                role="timer"
                aria-live="off"
                aria-label={formatReadableRemaining(remaining, phase)}
                data-testid="sale-countdown-clock"
                className={`av-sale-clock-wrap ${hasEntered || reducedMotion ? 'is-entered' : ''
                  }`}
              >
                <div className="av-sale-clock-grid">
                  <CountdownUnit
                    label="Ngày"
                    value={remaining.days}
                    reducedMotion={reducedMotion}
                  />
                  <span className="av-sale-divider" aria-hidden="true" />
                  <CountdownUnit
                    label="Giờ"
                    value={remaining.hours}
                    reducedMotion={reducedMotion}
                  />
                  <span className="av-sale-divider" aria-hidden="true" />
                  <CountdownUnit
                    label="Phút"
                    value={remaining.minutes}
                    reducedMotion={reducedMotion}
                  />
                  <span className="av-sale-divider" aria-hidden="true" />
                  <CountdownUnit
                    label="Giây"
                    value={remaining.seconds}
                    reducedMotion={reducedMotion}
                    highlight={isUnderOneHour}
                  />
                </div>
              </div>

              {/* CTA */}
              <div>
                <Link
                  to="/sale"
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-[var(--accent)] text-[var(--accent-contrast)] text-xs font-mono uppercase tracking-[0.16em] font-semibold hover:bg-[var(--color-accent-hover)] transition-colors"
                >
                  <span>Xem tất cả ưu đãi</span>
                  <ArrowUpRight className="w-4 h-4 stroke-[1.6]" aria-hidden="true" />
                </Link>
              </div>
            </div>

            {/* RIGHT (~65% = 8 cols): 3-4 cards grid OR horizontal auto-scrolling carousel if > 4 */}
            <div
              className="lg:col-span-8"
              onMouseEnter={() => setIsCarouselPaused(true)}
              onMouseLeave={() => setIsCarouselPaused(false)}
              onFocusCapture={() => setIsCarouselPaused(true)}
              onBlurCapture={() => setIsCarouselPaused(false)}
            >
              <div
                ref={trackRef}
                className={`av-sale-cards-track ${isCarousel ? 'av-sale-cards-track--carousel' : 'av-sale-cards-track--grid'
                  }`}
              >
                {products.map((item, idx) => {
                  const showLowStock =
                    typeof item.saleStock === 'number' &&
                    item.saleStock > 0 &&
                    item.saleStock <= 10;
                  const stockPct = showLowStock
                    ? Math.min(100, Math.max(12, Math.round((item.saleStock! / 10) * 100)))
                    : 0;
                  const isJustAdded = addedId === item.productId;

                  return (
                    <article
                      key={item.productId || item._id}
                      style={{ '--sale-stagger': `${Math.min(idx, 5) * 70}ms` } as React.CSSProperties}
                      className={`av-sale-card group ${hasEntered || reducedMotion ? 'is-entered' : ''
                        }`}
                    >
                      <div className="av-sale-card-media">
                        <Link
                          to={`/products/${item.slug}`}
                          className="block w-full h-full focus:outline-none"
                        >
                          <img
                            src={toWebpUrl(item.image)}
                            alt={item.name}
                            width={600}
                            height={800}
                            loading="lazy"
                            decoding="async"
                            className="av-sale-card-img"
                          />
                        </Link>

                        {item.discountPercent > 0 && (
                          <span className="av-sale-discount-badge">
                            -{item.discountPercent}%
                          </span>
                        )}

                        <button
                          type="button"
                          onClick={() => handleQuickAdd(item)}
                          className="av-sale-quick-add"
                        >
                          {isJustAdded ? (
                            <Check className="w-3.5 h-3.5" aria-hidden="true" />
                          ) : (
                            <ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" />
                          )}
                          <span>{isJustAdded ? 'Đã thêm' : 'Thêm nhanh'}</span>
                        </button>
                      </div>

                      <div className="pt-2.5 space-y-1">
                        <Link
                          to={`/products/${item.slug}`}
                          className="block text-[13px] font-medium text-[var(--text-heading)] hover:text-[var(--accent)] transition-colors truncate"
                        >
                          {item.name}
                        </Link>

                        <div className="flex items-baseline gap-2">
                          <span className="text-[15px] font-semibold text-[var(--accent)] tabular-nums">
                            {formatCurrency(item.salePrice)}
                          </span>
                          <span className="text-[11px] text-[var(--text-muted)] line-through tabular-nums">
                            {formatCurrency(item.price)}
                          </span>
                        </div>

                        {showLowStock && (
                          <div className="pt-1 space-y-1">
                            <div className="h-[2px] w-full rounded-full bg-[var(--color-sage-light)] overflow-hidden">
                              <div
                                className="h-full bg-[var(--accent)] rounded-full"
                                style={{ width: `${stockPct}%` }}
                              />
                            </div>
                            <p className="text-[10px] font-mono text-[var(--text-muted)]">
                              còn {item.saleStock} sản phẩm
                            </p>
                          </div>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
