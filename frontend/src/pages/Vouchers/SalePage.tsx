import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowUpRight, Bell, ChevronDown, Clock, SlidersHorizontal, X } from 'lucide-react';
import { api } from '../../shared/api/client';
import { ProductCard, ProductCardSkeleton } from '../../shared/components/ProductCard';
import { useAuthStore } from '../../shared/stores/useAuthStore';
import { formatCurrency } from '../../shared/utils/formatters';
import { adaptBackendProduct } from '../../shared/utils/productAdapter';
import { getPaginationItems } from '../Products/components/ProductGrid';
import { VoucherBarcode, VoucherTicket } from './VoucherTicket';
import { rememberPreferredVoucherCode } from '../../shared/utils/voucherStorage';
import './SalePage.css';

interface Offer {
  productId: string;
  price: number;
  salePrice: number;
  discountPercent: number;
  savings: number;
  saleEndAt: string;
  saleStock: number | null;
  saleSold: number | null;
  saleStockTotal?: number | null;
  inStock: boolean;
  product: unknown;
}
interface Campaign {
  _id: string;
  name: string;
  startAt: string;
  endAt: string;
  description?: string;
  bannerUrl?: string;
  discountRule?: { discountType: string; discountValue: number };
}
interface SaleData {
  products: Offer[];
  endingSoon: Offer[];
  upcoming: Campaign[];
  running: Campaign[];
  categories: { _id: string; name: string }[];
  sizes: string[];
  stats: { count: number; maxDiscount: number; maxSavings: number; endsAt: string | null };
  pagination: { page: number; total: number; totalPages: number; limit: number };
  serverTime: string;
  vouchers?: Array<{ _id: string; title: string; code: string; eligibleProduct?: string }>;
}

const selectClass =
  'appearance-none h-9 rounded-full border border-[var(--border)] bg-[var(--bg-card)] pl-3.5 pr-8 font-sans text-[13px] tracking-[0.01em] text-[var(--text-primary)] hover:border-[var(--accent)] focus:border-[var(--accent)] focus:outline-none cursor-pointer';
const btnControl =
  'inline-flex h-9 items-center justify-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--bg-card)] px-3.5 font-sans text-[13px] tracking-[0.01em] text-[var(--text-primary)] hover:border-[var(--accent)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent)] transition-colors cursor-pointer whitespace-nowrap';

const dateFormat = new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: 'Asia/Ho_Chi_Minh',
});

function remaining(target: string | null | undefined, now: number) {
  const seconds = Math.max(0, Math.ceil(((target ? Date.parse(target) : now) - now) / 1000));
  return [
    Math.floor(seconds / 86400),
    Math.floor(seconds / 3600) % 24,
    Math.floor(seconds / 60) % 60,
    seconds % 60,
  ];
}

function readable(target: string, now: number) {
  const [days, hours, minutes, seconds] = remaining(target, now);
  if (!(days || hours || minutes || seconds)) return 'Đã kết thúc';
  return days
    ? `Còn ${days} ngày ${hours} giờ`
    : hours
      ? `Còn ${hours} giờ ${minutes} phút`
      : `Còn ${minutes} phút ${seconds} giây`;
}

function Countdown({ target, now }: { target: string; now: number }) {
  const units = remaining(target, now);
  if (Date.parse(target) <= now) return <p role="timer" aria-live="off">Đã kết thúc</p>;
  return (
    <div role="timer" aria-live="off" aria-label={readable(target, now)} className="grid max-w-[26rem] grid-cols-4 gap-2 sm:gap-3">
      {['Ngày', 'Giờ', 'Phút', 'Giây'].map((unit, i) => (
        <div key={unit} className="text-center">
          <div
            className={`overflow-hidden rounded-md border border-white/20 bg-white/5 font-serif text-3xl tabular-nums sm:text-5xl ${
              i === 3 && Date.parse(target) - now < 3600000 ? 'text-[#f2cf93]' : ''
            }`}
          >
            <span key={units[i]} className="av-sale-page-digit block py-1.5">
              {String(units[i]).padStart(2, '0')}
            </span>
          </div>
          <p className="mt-1 text-xs text-[#ded5c5]">{unit}</p>
        </div>
      ))}
    </div>
  );
}

function PriceMotion({ from, to }: { from: number; to: number }) {
  const ref = useRef<HTMLElement>(null);
  const [shown, setShown] = useState(to);
  useEffect(() => {
    setShown(to);
    const node = ref.current;
    if (!node || !('IntersectionObserver' in window) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let frame = 0;
    let start = 0;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      const tick = (time: number) => {
        start ||= time;
        const t = Math.min(1, (time - start) / 800);
        setShown(Math.round(to + (from - to) * (1 - t) ** 3));
        if (t < 1) frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    });
    observer.observe(node);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [from, to]);
  return (
    <strong ref={ref} className="block text-base text-[var(--accent)] tabular-nums sm:text-lg" aria-label={`Giá sale ${formatCurrency(to)}`}>
      {formatCurrency(shown)}
    </strong>
  );
}

function SaleCard({ offer, now, priority = false }: { offer: Offer; now: number; priority?: boolean }) {
  const product = useMemo(() => adaptBackendProduct(offer.product), [offer.product]);
  const stock = offer.saleStock;
  const sold = offer.saleSold ?? 0;
  const total = offer.saleStockTotal ?? (stock !== null ? stock + sold : 0);
  const hasLimit = stock !== null && total > 0;
  const pct = hasLimit ? Math.max(4, Math.min(100, Math.round((stock / total) * 100))) : 0;
  const isLow = stock !== null && stock > 0 && stock <= 10;

  return (
    <ProductCard
      product={product}
      priority={priority}
      enableScrollImages={false}
      enableQuickAdd={offer.inStock}
      className="av-sale-product"
      salePriceTag={
        <div className="mt-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <s className="av-sale-strike text-xs text-[var(--text-muted)]">{formatCurrency(offer.price)}</s>
            <span className="rounded bg-[var(--accent)] px-1.5 py-0.5 text-[11px] font-bold text-[var(--accent-contrast)]">
              −{offer.discountPercent}%
            </span>
          </div>
          <PriceMotion from={offer.price} to={offer.salePrice} />
          <p className="text-xs text-[var(--text-secondary)]">Tiết kiệm {formatCurrency(offer.savings)}</p>
          <p className="flex items-center gap-1 text-xs text-[var(--text-secondary)]">
            <Clock size={12} className="shrink-0" aria-hidden="true" />
            <span className="truncate">{readable(offer.saleEndAt, now)}</span>
          </p>
          {!offer.inStock && <p className="text-xs font-semibold text-[#8B5E3C]">Tạm hết hàng</p>}
          {hasLimit && (
            <div className="space-y-1 pt-0.5">
              <div className="flex items-center justify-between gap-1 text-[11px]">
                <span className={isLow ? 'font-medium text-[#8B5E3C]' : 'text-[var(--text-secondary)]'}>
                  Còn {stock} sản phẩm
                </span>
                {stock > 0 && stock <= 5 && (
                  <span className="rounded bg-[#8B5E3C]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[#8B5E3C]">
                    Sắp hết
                  </span>
                )}
              </div>
              <div
                role="progressbar"
                aria-label="Tỷ lệ sản phẩm sale còn lại"
                aria-valuenow={stock}
                aria-valuemin={0}
                aria-valuemax={total}
                className="h-[3px] w-full overflow-hidden rounded-full bg-[var(--border)]"
              >
                <div
                  className={`av-sale-stock-fill h-full rounded-full ${isLow ? 'bg-[#8B5E3C]' : 'bg-[var(--accent)]'}`}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          )}
        </div>
      }
    />
  );
}

export function SalePage() {
  const [params, setParams] = useSearchParams();
  const query = params.toString();
  const navigate = useNavigate();
  const authenticated = useAuthStore((state) => state.isAuthenticated);
  const [data, setData] = useState<SaleData | null>(null);
  const [loadedQuery, setLoadedQuery] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [now, setNow] = useState(Date.now);
  const [offset, setOffset] = useState(0);
  const [filterOpen, setFilterOpen] = useState(false);
  const [isStuck, setIsStuck] = useState(false);
  const [saved, setSaved] = useState<string[]>([]);
  const [reminderError, setReminderError] = useState('');
  const [progress, setProgress] = useState(1);
  const [copied, setCopied] = useState('');

  const expiryFetch = useRef<string | null>(null);
  const stickySentinelRef = useRef<HTMLDivElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const filterPopoverRef = useRef<HTMLDivElement>(null);
  const oldPositions = useRef(new Map<string, DOMRect>());
  const time = now + offset;

  // Detect when sticky bar transitions from natural flow to stuck
  useEffect(() => {
    const sentinel = stickySentinelRef.current;
    if (!sentinel || typeof IntersectionObserver === 'undefined') return;
    const obs = new IntersectionObserver(
      ([entry]) => setIsStuck(!entry.isIntersecting),
      { threshold: 0 }
    );
    obs.observe(sentinel);
    return () => obs.disconnect();
  }, []);

  // Close desktop filter popover on Escape or outside click
  useEffect(() => {
    if (!filterOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFilterOpen(false);
    };
    const onClick = (e: MouseEvent) => {
      if (filterPopoverRef.current && !filterPopoverRef.current.contains(e.target as Node)) {
        setFilterOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onClick);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onClick);
    };
  }, [filterOpen]);

  useEffect(() => {
    let live = true;
    const load = () => {
      api
        .get<{ data: SaleData }>(`/sales${query ? '?' + query : ''}`)
        .then(({ data: next }) => {
          if (!live) return;
          if (loadedQuery !== null && loadedQuery !== query && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            oldPositions.current = new Map(
              Array.from(listRef.current?.querySelectorAll<HTMLElement>('[data-sale-product]') ?? [], (node) => [
                node.dataset.saleProduct ?? '',
                node.getBoundingClientRect(),
              ])
            );
          }
          const received = Date.now();
          setNow(received);
          setOffset(Date.parse(next.serverTime) - received);
          setData(next);
          setLoadedQuery(query);
          setError(false);
        })
        .catch(() => {
          if (live) setError(true);
        });
    };
    load();
    const sync = window.setInterval(() => {
      if (!document.hidden) load();
    }, 60_000);
    const onVisible = () => {
      if (!document.hidden) load();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      live = false;
      clearInterval(sync);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [query, retry]);

  useLayoutEffect(() => {
    if (!oldPositions.current.size) return;
    listRef.current?.querySelectorAll<HTMLElement>('[data-sale-product]').forEach((node) => {
      const before = oldPositions.current.get(node.dataset.saleProduct ?? '');
      if (!before) return;
      const after = node.getBoundingClientRect();
      const x = before.left - after.left;
      const y = before.top - after.top;
      if (x || y)
        node.animate([{ transform: `translate(${x}px,${y}px)` }, { transform: 'translate(0,0)' }], {
          duration: 300,
          easing: 'ease-out',
        });
    });
    oldPositions.current.clear();
  }, [data]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (!document.hidden) setNow(Date.now());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const endsAt = data?.stats.endsAt;
  const startsAt = data?.upcoming[0]?.startAt;
  useEffect(() => {
    const boundary = [endsAt, startsAt].find((value) => value && Date.parse(value) <= time && expiryFetch.current !== value);
    if (!boundary) return;
    expiryFetch.current = boundary;
    setRetry((value) => value + 1);
  }, [endsAt, startsAt, time]);

  useEffect(() => {
    if (!authenticated) {
      setSaved([]);
      return;
    }
    let live = true;
    api
      .get<{ data: Campaign[] }>('/sales/reminders')
      .then(({ data: reminders }) => {
        if (live) setSaved(reminders.map((entry) => entry._id));
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [authenticated]);

  useEffect(() => {
    if (!data?.stats.count || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let frame = 0;
    let started = 0;
    setProgress(0);
    const tick = (value: number) => {
      started ||= value;
      const ratio = Math.min(1, (value - started) / 500);
      setProgress(ratio);
      if (ratio < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [data?.stats.count]);

  function update(key: string, value: string) {
    setError(false);
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== 'page') next.delete('page');
    setParams(next);
    if (key === 'page') resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async function remind(campaign: Campaign) {
    if (!authenticated) {
      navigate('/login?redirect=%2Fsale');
      return;
    }
    setReminderError('');
    try {
      await api.post(`/sales/${campaign._id}/reminder`, {});
      setSaved((current) => [...current, campaign._id]);
    } catch {
      setReminderError('Chưa lưu được nhắc nhở. Vui lòng thử lại.');
    }
  }

  const activeCategory = params.get('category') ?? '';
  const activeDiscount = params.get('discount') ?? '';
  const activeSize = params.get('size') ?? '';
  const activeMinPrice = params.get('minPrice') ?? '';
  const activeMaxPrice = params.get('maxPrice') ?? '';
  const activeStock = params.get('stock') === '1';
  const activeSort = params.get('sort') ?? '';

  const popoverFilterCount =
    (activeSize ? 1 : 0) + (activeMinPrice || activeMaxPrice ? 1 : 0) + (activeStock ? 1 : 0) + (activeSort ? 1 : 0);
  const totalFilterCount =
    (activeCategory ? 1 : 0) + (activeDiscount ? 1 : 0) + popoverFilterCount;

  const renderFilterFields = () => (
    <div className="space-y-4 font-sans text-[13px]">
      <div className="space-y-1.5">
        <label htmlFor="sale-size" className="block text-xs font-medium text-[var(--text-secondary)]">
          Kích cỡ
        </label>
        <div className="relative">
          <select
            id="sale-size"
            aria-label="Kích cỡ"
            className={`${selectClass} w-full`}
            value={activeSize}
            onChange={(e) => update('size', e.target.value)}
          >
            <option value="">Mọi size</option>
            {data?.sizes.map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
        </div>
      </div>

      <div className="space-y-1.5">
        <label htmlFor="sale-price" className="block text-xs font-medium text-[var(--text-secondary)]">
          Mức giá
        </label>
        <div className="relative">
          <select
            id="sale-price"
            aria-label="Mức giá"
            className={`${selectClass} w-full`}
            value={`${activeMinPrice}:${activeMaxPrice}`}
            onChange={(e) => {
              const [min, max] = e.target.value.split(':');
              const next = new URLSearchParams(params);
              next.delete('page');
              next.delete('minPrice');
              next.delete('maxPrice');
              if (min) next.set('minPrice', min);
              if (max) next.set('maxPrice', max);
              setParams(next);
            }}
          >
            <option value=":">Mọi mức giá</option>
            <option value=":1000000">Đến 1 triệu</option>
            <option value="1000001:3000000">1–3 triệu</option>
            <option value="3000001:">Trên 3 triệu</option>
          </select>
          <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
        </div>
      </div>

      <div className="space-y-1.5">
        <label htmlFor="sale-sort" className="block text-xs font-medium text-[var(--text-secondary)]">
          Sắp xếp
        </label>
        <div className="relative">
          <select
            id="sale-sort"
            aria-label="Sắp xếp"
            className={`${selectClass} w-full`}
            value={activeSort}
            onChange={(e) => update('sort', e.target.value)}
          >
            <option value="">Sắp kết thúc</option>
            <option value="discount">Giảm nhiều nhất</option>
            <option value="popular">Bán chạy</option>
            <option value="price">Giá thấp đến cao</option>
          </select>
          <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
        </div>
      </div>

      {/* Custom toggle switch (not raw browser checkbox) */}
      <div className="flex items-center justify-between pt-1">
        <span id="sale-stock-label" className="text-[13px] font-medium text-[var(--text-primary)]">
          Chỉ hiện còn hàng
        </span>
        <button
          type="button"
          role="switch"
          aria-checked={activeStock}
          aria-labelledby="sale-stock-label"
          onClick={() => update('stock', activeStock ? '' : '1')}
          className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors cursor-pointer ${
            activeStock
              ? 'border-[#1A1A17] bg-[#1A1A17] dark:border-[#D4AF37] dark:bg-[#D4AF37]'
              : 'border-[var(--border)] bg-[var(--bg-alt)]'
          }`}
        >
          <span
            className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
              activeStock ? 'translate-x-5' : 'translate-x-1'
            }`}
          />
        </button>
      </div>
    </div>
  );

  const active = (rows: Offer[]) => rows.filter((row) => Date.parse(row.saleEndAt) > time);
  const products = active(data?.products ?? []);
  const soon = active(data?.endingSoon ?? []);
  const loading = !error && loadedQuery !== query;
  const campaign = data?.running[0];
  const grid = 'grid grid-cols-2 items-start gap-x-3 gap-y-8 md:grid-cols-3 lg:grid-cols-5 lg:gap-x-5';

  return (
    <main className="min-h-screen bg-[var(--bg-page)] text-[var(--text-primary)]">
      <header className="overflow-hidden bg-[#151412] text-[#faf8f3]">
        <div className="mx-auto grid max-w-7xl gap-6 px-5 py-10 sm:px-8 lg:min-h-[44svh] lg:grid-cols-[1.45fr_1fr] lg:items-center lg:py-14">
          <div className="min-w-0 [container-type:inline-size]">
            <h1
              title={campaign?.name}
              style={{ fontSize: `clamp(1rem, ${Math.min(13, 173 / (campaign?.name.length || 12))}cqw, 5.5rem)` }}
              className="truncate font-serif leading-tight"
            >
              {campaign?.name || 'Sale Atelier'}
            </h1>
            <p className="mt-2 text-sm text-[#ded5c5]">Giá ưu đãi theo từng thiết kế và thời gian áp dụng.</p>
            {!!data?.stats.count && (
              <dl className="mt-6 flex flex-wrap gap-x-5 gap-y-2">
                {[
                  ['Giảm đến', `${Math.round(data.stats.maxDiscount * progress)}%`],
                  ['Sản phẩm', Math.round(data.stats.count * progress)],
                  ['Tiết kiệm đến', formatCurrency(Math.round(data.stats.maxSavings * progress))],
                ].map(([label, value]) => (
                  <div key={label} className="flex flex-col-reverse">
                    <dt className="text-xs text-[#ded5c5]">{label}</dt>
                    <dd className="font-serif text-2xl tabular-nums sm:text-3xl">{value}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
          {(endsAt || startsAt) && (
            <div>
              <p className="mb-2 text-sm text-[#ded5c5]">
                {endsAt ? 'Ưu đãi gần nhất kết thúc sau' : 'Đợt tiếp theo bắt đầu sau'}
              </p>
              <Countdown target={endsAt ?? startsAt!} now={time} />
            </div>
          )}
        </div>
        {!!soon.length && (
          <div aria-hidden="true" className="av-sale-marquee overflow-hidden border-t border-white/15 py-2 text-[#edcf9a]">
            <div className="av-sale-marquee-track flex w-max justify-around gap-8 text-xs">
              {Array.from({ length: 2 }, (_, index) => (
                <span key={index} className="min-w-[100vw] text-center tracking-widest">
                  {[...new Set(soon.map((o) => o.discountPercent))].map((percent) => `−${percent}%`).join('　·　')}
                </span>
              ))}
            </div>
          </div>
        )}
      </header>

      <div className="mx-auto max-w-7xl space-y-10 px-5 py-8 sm:px-8 sm:py-10">
        {!!soon.length && (
          <section aria-labelledby="sale-ending">
            <h2 id="sale-ending" className="mb-4 font-serif text-3xl sm:text-4xl">
              Sắp kết thúc
            </h2>
            <div className={grid}>
              {soon.map((offer, i) => (
                <div key={offer.productId} className="min-w-0">
                  <SaleCard offer={offer} now={time} priority={i === 0} />
                </div>
              ))}
            </div>
          </section>
        )}

        <section aria-labelledby="sale-list" className="space-y-5">
          <h2 id="sale-list" className="font-serif text-3xl sm:text-4xl">
            Sản phẩm đang sale
          </h2>

          {/* Sentinel to toggle sticky shadow */}
          <div ref={stickySentinelRef} className="h-px w-full" aria-hidden="true" />

          {/* 1-Row Sticky Filter Bar (natural flow, <= 64px desktop, <= 56px mobile) */}
          <div
            data-stuck={isStuck}
            className="sale-filter-bar -mx-5 px-5 py-1.5 sm:-mx-8 sm:px-8 sm:py-2"
          >
            <div className="mx-auto flex max-w-7xl items-center gap-2.5">
              {/* Left: scrollable category chips */}
              <div className="sale-chip-scroll flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto no-scrollbar pr-4">
                {[{ _id: '', name: 'Tất cả danh mục' }, ...(data?.categories ?? [])].map((category) => {
                  const selected = activeCategory === category._id;
                  return (
                    <button
                      key={category._id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => update('category', category._id)}
                      className={`inline-flex h-9 shrink-0 items-center rounded-full border px-3.5 font-sans text-[13px] tracking-[0.01em] transition-colors whitespace-nowrap cursor-pointer ${
                        selected
                          ? 'border-[#1A1A17] bg-[#1A1A17] font-medium text-[#FAF8F3] dark:border-[#FAF8F3] dark:bg-[#FAF8F3] dark:text-[#1A1A17]'
                          : 'border-[var(--border)] bg-[var(--bg-card)] text-[var(--text-primary)] hover:border-[var(--accent)]'
                      }`}
                    >
                      {category.name}
                    </button>
                  );
                })}
              </div>

              {/* Middle/Right: Discount select (desktop), Filter popover trigger, Clear button, Mini timer */}
              <div ref={filterPopoverRef} className="relative flex shrink-0 items-center gap-2">
                <div className="relative hidden md:block">
                  <select
                    aria-label="Mức giảm"
                    className={selectClass}
                    value={activeDiscount}
                    onChange={(e) => update('discount', e.target.value)}
                  >
                    <option value="">Mọi mức giảm</option>
                    <option value="10-20">10–20%</option>
                    <option value="20-30">20–30%</option>
                    <option value="30+">30%+</option>
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
                </div>

                <button
                  type="button"
                  aria-expanded={filterOpen}
                  aria-haspopup="dialog"
                  onClick={() => setFilterOpen((v) => !v)}
                  className={`${btnControl} ${
                    popoverFilterCount > 0
                      ? 'border-[#1A1A17] bg-[#1A1A17] text-[#FAF8F3] dark:border-[#FAF8F3] dark:bg-[#FAF8F3] dark:text-[#1A1A17]'
                      : ''
                  }`}
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Bộ lọc{popoverFilterCount > 0 ? ` (${popoverFilterCount})` : ''}</span>
                </button>

                {totalFilterCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setParams({})}
                    className="hidden h-9 items-center gap-1 rounded-full px-2.5 font-sans text-[13px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] underline underline-offset-4 sm:inline-flex cursor-pointer"
                  >
                    <span>Xóa ({totalFilterCount})</span>
                  </button>
                )}

                {endsAt && (
                  <span className="hidden lg:inline-flex items-center gap-1 pl-2 font-sans text-[13px] font-medium text-[var(--accent)] tabular-nums whitespace-nowrap">
                    <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{readable(endsAt, time)}</span>
                  </span>
                )}

                {/* Desktop Popover */}
                {filterOpen && (
                  <div
                    role="dialog"
                    aria-label="Bộ lọc sản phẩm sale"
                    className="hidden md:block absolute right-0 top-[calc(100%+8px)] z-40 w-72 rounded-2xl border border-[var(--border)] bg-[var(--bg-card)] p-4 shadow-xl"
                  >
                    <div className="mb-3 flex items-center justify-between border-b border-[var(--border)] pb-2">
                      <span className="font-serif text-lg text-[var(--text-primary)]">Bộ lọc</span>
                      <button
                        type="button"
                        onClick={() => setFilterOpen(false)}
                        aria-label="Đóng bộ lọc"
                        className="rounded-full p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                    {renderFilterFields()}
                    {totalFilterCount > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setParams({});
                          setFilterOpen(false);
                        }}
                        className="mt-4 w-full rounded-full border border-[var(--border)] py-2 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--accent)] cursor-pointer"
                      >
                        Xóa tất cả bộ lọc ({totalFilterCount})
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Mobile Bottom Sheet (< 768px) */}
          {filterOpen && (
            <div className="fixed inset-0 z-[1200] md:hidden">
              <div className="absolute inset-0 bg-black/45" onClick={() => setFilterOpen(false)} />
              <div
                role="dialog"
                aria-label="Bộ lọc sale"
                className="absolute inset-x-0 bottom-0 rounded-t-2xl border-t border-[var(--border)] bg-[var(--bg-card)] p-5 shadow-2xl space-y-4"
              >
                <div className="flex items-center justify-between">
                  <h3 className="font-serif text-2xl">Bộ lọc</h3>
                  <button type="button" className={btnControl} onClick={() => setFilterOpen(false)}>
                    Xong
                  </button>
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="sale-discount-mobile" className="block text-xs font-medium text-[var(--text-secondary)]">
                    Mức giảm
                  </label>
                  <select
                    id="sale-discount-mobile"
                    aria-label="Mức giảm"
                    className={`${selectClass} w-full`}
                    value={activeDiscount}
                    onChange={(e) => update('discount', e.target.value)}
                  >
                    <option value="">Mọi mức giảm</option>
                    <option value="10-20">10–20%</option>
                    <option value="20-30">20–30%</option>
                    <option value="30+">30%+</option>
                  </select>
                </div>
                {renderFilterFields()}
                {totalFilterCount > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setParams({});
                      setFilterOpen(false);
                    }}
                    className="w-full rounded-full border border-[var(--border)] py-2.5 text-xs font-medium"
                  >
                    Xóa bộ lọc ({totalFilterCount})
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Product Grid Anchor */}
          <div
            ref={resultsRef}
            style={{ scrollMarginTop: 'calc(var(--header-visible-h, 0px) + 72px)' }}
          >
            {error && (
              <p role="alert" className="py-5">
                Chưa tải được sản phẩm sale.{' '}
                <button
                  type="button"
                  className="underline"
                  onClick={() => {
                    setError(false);
                    setRetry((n) => n + 1);
                  }}
                >
                  Thử lại
                </button>
              </p>
            )}

            {loading && !products.length && (
              <div className={`mt-2 ${grid}`} aria-label="Đang tải sản phẩm sale">
                {Array.from({ length: 5 }, (_, index) => (
                  <ProductCardSkeleton key={index} />
                ))}
              </div>
            )}

            {!error && !!data && (!loading || !!products.length) && (
              <>
                {products.length ? (
                  <>
                    <p className="mb-4 text-sm text-[var(--text-secondary)]" aria-live="polite">
                      Hiển thị {(data.pagination.page - 1) * data.pagination.limit + 1}–
                      {(data.pagination.page - 1) * data.pagination.limit + products.length} trên{' '}
                      {data.pagination.total} sản phẩm
                    </p>
                    <div
                      ref={listRef}
                      aria-busy={loading}
                      inert={loading}
                      className={`${grid} motion-safe:transition-opacity motion-safe:duration-150 ${
                        loading ? 'opacity-35' : ''
                      }`}
                    >
                      {products.map((offer, index) => (
                        <div key={offer.productId} data-sale-product={offer.productId} className="min-w-0">
                          <div className="av-sale-list-item" style={{ animationDelay: `${Math.min(index, 9) * 50}ms` }}>
                            <SaleCard offer={offer} now={time} />
                          </div>
                        </div>
                      ))}
                    </div>
                    {!loading && data.pagination.totalPages > 1 && (
                      <nav aria-label="Phân trang sale" className="mt-8 flex flex-wrap justify-center gap-2">
                        <button
                          className={btnControl}
                          disabled={data.pagination.page <= 1}
                          onClick={() => update('page', String(data.pagination.page - 1))}
                        >
                          Trước
                        </button>
                        {getPaginationItems(data.pagination.page, data.pagination.totalPages).map((page, i) =>
                          page === 'ellipsis' ? (
                            <span key={i} className="self-center">
                              …
                            </span>
                          ) : (
                            <button
                              type="button"
                              className={btnControl}
                              key={`page-${page}`}
                              aria-current={page === data.pagination.page ? 'page' : undefined}
                              disabled={page === data.pagination.page}
                              onClick={() => update('page', String(page))}
                            >
                              {page}
                            </button>
                          )
                        )}
                        <button
                          className={btnControl}
                          disabled={data.pagination.page >= data.pagination.totalPages}
                          onClick={() => update('page', String(data.pagination.page + 1))}
                        >
                          Sau
                        </button>
                      </nav>
                    )}
                  </>
                ) : (
                  <div className="py-8">
                    <p className="font-serif text-2xl">
                      {data.stats.count
                        ? 'Không có kết quả phù hợp. Hãy bỏ bớt bộ lọc.'
                        : 'Hiện chưa có đợt sale nào'}
                    </p>
                    {data.stats.count ? (
                      <button type="button" className="mt-3 min-h-11 underline" onClick={() => setParams({})}>
                        Bỏ bộ lọc
                      </button>
                    ) : (
                      <Link to="/products?sort=newest" className="mt-3 inline-flex min-h-11 items-center underline">
                        Xem sản phẩm mới
                      </Link>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </section>

        {!!data?.upcoming.length && (
          <section aria-labelledby="sale-upcoming">
            <h2 id="sale-upcoming" className="mb-4 font-serif text-3xl">
              Sắp diễn ra
            </h2>
            {data.upcoming
              .filter((entry) => Date.parse(entry.startAt) > time)
              .map((entry) => (
                <article
                  key={entry._id}
                  className="mb-3 flex flex-wrap items-center gap-4 rounded-xl border border-[var(--border)] bg-[var(--bg-card)] p-4"
                >
                  {entry.bannerUrl && (
                    <img
                      width={128}
                      height={96}
                      className="aspect-[4/3] w-24 rounded object-cover sm:w-32"
                      src={entry.bannerUrl}
                      alt=""
                      loading="lazy"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <h3 className="font-serif text-2xl">{entry.name}</h3>
                    {entry.description && <p className="text-sm">{entry.description}</p>}
                    {entry.discountRule && (
                      <p className="text-sm">
                        Giảm dự kiến{' '}
                        {entry.discountRule.discountType === 'percentage'
                          ? `${entry.discountRule.discountValue}%`
                          : formatCurrency(entry.discountRule.discountValue)}
                      </p>
                    )}
                    <p className="text-sm" role="timer" aria-live="off">
                      Bắt đầu sau {readable(entry.startAt, time).replace(/^Còn /, '')} ·{' '}
                      {dateFormat.format(Date.parse(entry.startAt))}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={saved.includes(entry._id)}
                    onClick={() => void remind(entry)}
                    className={`inline-flex items-center gap-2 ${btnControl}`}
                  >
                    <Bell size={16} aria-hidden="true" />
                    {saved.includes(entry._id) ? 'Đã lưu nhắc nhở' : 'Nhắc tôi'}
                  </button>
                </article>
              ))}
            {reminderError && <p role="alert">{reminderError}</p>}
          </section>
        )}

        <section aria-labelledby="sale-vouchers">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 id="sale-vouchers" className="font-serif text-3xl">
              {data?.stats.count && data?.vouchers?.length ? 'Ưu đãi cộng thêm' : 'Ví ưu đãi'}
            </h2>
            <Link to="/vouchers" className="inline-flex min-h-11 items-center gap-2 underline underline-offset-4">
              Xem ví ưu đãi <ArrowUpRight size={16} aria-hidden="true" />
            </Link>
          </div>
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {data?.vouchers?.map((voucher) => (
              <VoucherTicket key={voucher._id} copying={copied === voucher.code}>
                <div className="av-wallet-stub grid place-content-center p-2 text-[var(--accent)]">
                  <VoucherBarcode code={voucher.code} />
                </div>
                <div className="min-w-0 p-3">
                  <h3 className="font-serif text-lg">{voucher.title}</h3>
                  {voucher.eligibleProduct && <p className="text-xs">Dùng được với {voucher.eligibleProduct}</p>}
                  <p className="break-all font-mono text-sm">{voucher.code}</p>
                  <button
                    type="button"
                    className="min-h-11 text-sm underline"
                    aria-label={`Sao chép mã ${voucher.code}`}
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(voucher.code);
                        rememberPreferredVoucherCode(voucher.code, 'copied');
                        setCopied(voucher.code);
                      } catch {
                        setCopied('Không sao chép được');
                      }
                    }}
                  >
                    {copied === voucher.code ? 'Đã sao chép' : 'Sao chép'}
                  </button>
                </div>
              </VoucherTicket>
            ))}
          </div>
          <p role="status" className="sr-only">
            {copied && (copied === 'Không sao chép được' ? copied : `Đã sao chép ${copied}`)}
          </p>
        </section>
      </div>
    </main>
  );
}
