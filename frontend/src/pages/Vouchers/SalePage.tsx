import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowUpRight, Bell, Check, ChevronDown, Clock, Copy, Eye, SlidersHorizontal, Sparkles, X } from 'lucide-react';
import { api } from '../../shared/api/client';
import { productsApi } from '../../shared/api';
import { Product } from '../../shared/types';
import { ProductCard, ProductCardSkeleton } from '../../shared/components/ProductCard';
import { QuickViewModal } from '../../shared/components/QuickViewModal';
import { useAuthStore } from '../../shared/stores/useAuthStore';
import { useToastStore } from '../../shared/stores/useToastStore';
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
  colors?: Array<{ name: string; hex: string }>;
  stats: { count: number; maxDiscount: number; maxSavings: number; endsAt: string | null };
  pagination: { page: number; total: number; totalPages: number; limit: number };
  serverTime: string;
  vouchers?: Array<{ _id: string; title: string; code: string; eligibleProduct?: string }>;
}

const selectClass =
  'appearance-none h-9 rounded-full border border-[#EAE5DB] dark:border-[var(--border)] bg-[#FDFCF9] dark:bg-[var(--bg-card)] pl-3.5 pr-8 font-sans text-[13px] tracking-[0.01em] text-[#34483B] dark:text-[var(--text-primary)] hover:border-[#536B5B] focus:border-[#536B5B] focus:outline-none cursor-pointer transition-colors';
const btnControl =
  'inline-flex h-9 items-center justify-center gap-1.5 rounded-full border border-[#EAE5DB] dark:border-[var(--border)] bg-[#FDFCF9] dark:bg-[var(--bg-card)] px-3.5 font-sans text-[13px] tracking-[0.01em] text-[#34483B] dark:text-[var(--text-primary)] hover:border-[#536B5B] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#536B5B] transition-colors cursor-pointer whitespace-nowrap';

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
    <div role="timer" aria-live="off" aria-label={readable(target, now)} className="grid max-w-[24rem] grid-cols-4 gap-2 sm:gap-2.5">
      {['Ngày', 'Giờ', 'Phút', 'Giây'].map((unit, i) => (
        <div key={unit} className="text-center">
          <div
            className={`overflow-hidden rounded-lg border border-[#EAE5DB] bg-[#FDFCF9] font-serif text-2xl tabular-nums text-[#34483B] sm:text-3xl ${
              i === 3 && Date.parse(target) - now < 3600000 ? 'text-[#536B5B]' : ''
            }`}
          >
            <span key={units[i]} className="av-sale-page-digit block py-1.5">
              {String(units[i]).padStart(2, '0')}
            </span>
          </div>
          <p className="mt-1 text-[11px] text-[var(--text-muted)]">{unit}</p>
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
    <strong ref={ref} className="block text-base font-bold text-[#34483B] dark:text-[var(--accent)] tabular-nums sm:text-lg" aria-label={`Giá sale ${formatCurrency(to)}`}>
      {formatCurrency(shown)}
    </strong>
  );
}

function SaleCard({
  offer,
  now,
  priority = false,
  onQuickView,
}: {
  offer: Offer;
  now: number;
  priority?: boolean;
  onQuickView?: (product: Product) => void;
}) {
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
            <span className="rounded-md bg-[#536B5B] px-2 py-0.5 text-[11px] font-semibold text-[#FDFCF9]">
              −{offer.discountPercent}%
            </span>
          </div>
          <PriceMotion from={offer.price} to={offer.salePrice} />
          <p className="text-xs text-[var(--text-secondary)]">Tiết kiệm {formatCurrency(offer.savings)}</p>
          <div className="flex items-center justify-between gap-2 pt-0.5">
            <p className="flex items-center gap-1 text-xs text-[var(--text-secondary)] min-w-0">
              <Clock size={12} className="shrink-0 text-[#536B5B]" aria-hidden="true" />
              <span className="truncate">{readable(offer.saleEndAt, now)}</span>
            </p>
            {onQuickView && (
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onQuickView(product);
                }}
                aria-label={`Xem nhanh ${product.name}`}
                className="shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-full border border-[#EAE5DB] bg-[#F7F5EF] hover:border-[#536B5B] hover:bg-[#536B5B] hover:text-[#FDFCF9] text-[11px] font-medium text-[#34483B] transition-colors cursor-pointer"
              >
                <Eye size={12} aria-hidden="true" />
                <span>Xem nhanh</span>
              </button>
            )}
          </div>
          {!offer.inStock && <p className="text-xs font-semibold text-[var(--status-warning)]">Tạm hết hàng</p>}
          {hasLimit && (
            <div className="space-y-1 pt-0.5">
              <div className="flex items-center justify-between gap-1 text-[11px]">
                <span className={isLow ? 'font-medium text-[var(--status-warning)]' : 'text-[var(--text-secondary)]'}>
                  Còn {stock} sản phẩm
                </span>
                {stock > 0 && stock <= 5 && (
                  <span className="rounded bg-[var(--status-warning)]/15 px-1.5 py-0.5 text-[10px] font-semibold text-[var(--status-warning)]">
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
                  className={`av-sale-stock-fill h-full rounded-full ${isLow ? 'bg-[var(--status-warning)]' : 'bg-[#536B5B]'}`}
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
  const { addToast } = useToastStore();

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
  const [quickViewProduct, setQuickViewProduct] = useState<Product | null>(null);
  const [suggestedProducts, setSuggestedProducts] = useState<Product[]>([]);

  // Draft state inside Filter Drawer so users can adjust & click "Áp dụng"
  const [draftSize, setDraftSize] = useState(params.get('size') ?? '');
  const [draftColor, setDraftColor] = useState(params.get('color') ?? '');
  const [draftMinPrice, setDraftMinPrice] = useState(params.get('minPrice') ?? '');
  const [draftMaxPrice, setDraftMaxPrice] = useState(params.get('maxPrice') ?? '');
  const [draftStock, setDraftStock] = useState(params.get('stock') === '1');

  const expiryFetch = useRef<string | null>(null);
  const stickySentinelRef = useRef<HTMLDivElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const oldPositions = useRef(new Map<string, DOMRect>());
  const latestReqIdRef = useRef(0);
  const copyTimerRef = useRef<number | null>(null);
  const time = now + offset;

  // SEO metadata
  useEffect(() => {
    const prevTitle = document.title;
    document.title = 'Sale Atelier | 404 Studio';
    const metaDesc = document.querySelector('meta[name="description"]');
    const prevDesc = metaDesc?.getAttribute('content') || '';
    if (metaDesc) {
      metaDesc.setAttribute(
        'content',
        'Ưu đãi đặc biệt cho những thiết kế được yêu thích nhất tại Sale Atelier – 404 Studio / Atelier Vérité.'
      );
    }
    return () => {
      document.title = prevTitle;
      if (metaDesc && prevDesc) metaDesc.setAttribute('content', prevDesc);
    };
  }, []);

  // Sync drawer draft state when opening
  useEffect(() => {
    if (!filterOpen) return;
    setDraftSize(params.get('size') ?? '');
    setDraftColor(params.get('color') ?? '');
    setDraftMinPrice(params.get('minPrice') ?? '');
    setDraftMaxPrice(params.get('maxPrice') ?? '');
    setDraftStock(params.get('stock') === '1');
  }, [filterOpen, params]);

  // Detect sticky bar
  useEffect(() => {
    const sentinel = stickySentinelRef.current;
    if (!sentinel || typeof IntersectionObserver === 'undefined') return;
    const obs = new IntersectionObserver(([entry]) => setIsStuck(!entry.isIntersecting), { threshold: 0 });
    obs.observe(sentinel);
    return () => obs.disconnect();
  }, []);

  // Close drawer on Escape
  useEffect(() => {
    if (!filterOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFilterOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [filterOpen]);

  useEffect(() => {
    let live = true;
    const reqId = ++latestReqIdRef.current;
    const load = () => {
      api
        .get<{ data: SaleData }>(`/sales${query ? '?' + query : ''}`)
        .then(({ data: next }) => {
          if (!live || reqId !== latestReqIdRef.current) return;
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
          if (live && reqId === latestReqIdRef.current) setError(true);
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

  // Load real suggested products ONLY when Sale really has 0 active items
  useEffect(() => {
    if (error || !data || data.stats.count > 0 || suggestedProducts.length > 0) return;
    let active = true;
    productsApi
      .getProducts({ limit: 8, sort: 'popular' })
      .then((res: any) => {
        if (!active) return;
        const raw = Array.isArray(res?.data?.products)
          ? res.data.products
          : Array.isArray(res?.data)
            ? res.data
            : [];
        setSuggestedProducts(raw.map(adaptBackendProduct).slice(0, 8));
      })
      .catch(() => {
        if (active) setSuggestedProducts([]);
      });
    return () => {
      active = false;
    };
  }, [data, error, suggestedProducts.length]);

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

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    };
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

  function applyDrawerFilters() {
    setError(false);
    const next = new URLSearchParams(params);
    next.delete('page');
    if (draftSize) next.set('size', draftSize); else next.delete('size');
    if (draftColor) next.set('color', draftColor); else next.delete('color');
    if (draftMinPrice) next.set('minPrice', draftMinPrice); else next.delete('minPrice');
    if (draftMaxPrice) next.set('maxPrice', draftMaxPrice); else next.delete('maxPrice');
    if (draftStock) next.set('stock', '1'); else next.delete('stock');
    setParams(next);
    setFilterOpen(false);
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
  const activeColor = params.get('color') ?? '';
  const activeMinPrice = params.get('minPrice') ?? '';
  const activeMaxPrice = params.get('maxPrice') ?? '';
  const activeStock = params.get('stock') === '1';
  const activeSort = params.get('sort') ?? '';

  const drawerFilterCount =
    (activeSize ? 1 : 0) +
    (activeColor ? 1 : 0) +
    (activeMinPrice || activeMaxPrice ? 1 : 0) +
    (activeStock ? 1 : 0);
  const totalFilterCount =
    (activeCategory ? 1 : 0) + (activeDiscount ? 1 : 0) + (activeSort ? 1 : 0) + drawerFilterCount;

  const active = (rows: Offer[]) => rows.filter((row) => Date.parse(row.saleEndAt) > time);
  const products = active(data?.products ?? []);
  const soon = active(data?.endingSoon ?? []);
  const loading = !error && loadedQuery !== query;
  const campaign = data?.running[0];
  const grid = 'grid grid-cols-2 items-start gap-4 md:grid-cols-3 lg:grid-cols-4 lg:gap-5';

  const availableSizes = data?.sizes?.length ? data.sizes : ['XS', 'S', 'M', 'L', 'XL'];
  const availableColors = data?.colors ?? [];

  return (
    <main className="min-h-screen bg-[#FDFCF9] dark:bg-[var(--bg-page)] text-[var(--text-primary)]">
      {/* Phase 3: Compact Editorial Sale Hero Banner (260–320px) */}
      <header className="overflow-hidden bg-gradient-to-br from-[#FDFCF9] via-[#F7F5EF] to-[#DCE8DC]/60 dark:bg-[var(--bg-sage-tint)] border-b border-[#EAE5DB] dark:border-[var(--border)]">
        <div className="mx-auto grid max-w-7xl gap-6 px-5 py-8 sm:px-8 lg:min-h-[280px] lg:max-h-[320px] lg:grid-cols-[1.35fr_1fr] lg:items-center lg:py-8">
          <div className="min-w-0 space-y-3">
            <div className="inline-flex items-center gap-2.5 text-[11px] font-mono uppercase tracking-[0.22em] text-[#536B5B]">
              <span className="w-7 h-px bg-[#C5AD7A]" aria-hidden="true" />
              <span>ATELIER VÉRITÉ · 404 STUDIO</span>
            </div>
            <h1
              title={campaign?.name}
              className="font-serif text-[clamp(2.25rem,4vw,3.5rem)] font-light leading-[1.08] tracking-[-0.015em] text-[#34483B] dark:text-[var(--text-heading)]"
            >
              {campaign?.name || 'Sale Atelier'}
            </h1>
            <p className="font-sans text-sm sm:text-[15px] text-[var(--text-secondary)] leading-relaxed max-w-xl">
              Ưu đãi đặc biệt cho những thiết kế được yêu thích nhất, tận hưởng phong cách tinh tế với mức giá hấp dẫn.
            </p>
            {!!data?.stats.count && (
              <dl className="pt-1 flex flex-wrap gap-x-6 gap-y-2">
                {[
                  ['Giảm đến', `${Math.round(data.stats.maxDiscount * progress)}%`],
                  ['Sản phẩm', Math.round(data.stats.count * progress)],
                  ['Tiết kiệm đến', formatCurrency(Math.round(data.stats.maxSavings * progress))],
                ].map(([label, value]) => (
                  <div key={label} className="flex flex-col-reverse">
                    <dt className="text-[11px] font-mono uppercase tracking-wider text-[var(--text-muted)]">{label}</dt>
                    <dd className="font-serif text-xl sm:text-2xl tabular-nums text-[#34483B] dark:text-[var(--text-heading)]">{value}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>

          <div className="flex items-center justify-end gap-5">
            {(endsAt || startsAt) && (
              <div className="w-full lg:w-auto">
                <p className="mb-2 text-xs font-mono uppercase tracking-wider text-[#536B5B]">
                  {endsAt ? 'Ưu đãi gần nhất kết thúc sau' : 'Đợt tiếp theo bắt đầu sau'}
                </p>
                <Countdown target={endsAt ?? startsAt!} now={time} />
              </div>
            )}
            <div className="hidden lg:block relative w-64 aspect-[4/3] rounded-2xl overflow-hidden border border-[#C5AD7A]/50 shadow-sm shrink-0">
              <img
                src={
                  campaign?.bannerUrl ||
                  'https://images.unsplash.com/photo-1490481651871-ab68de25d43d?auto=format&fit=crop&fm=webp&w=720&h=540&q=82'
                }
                alt="Sale Atelier Editorial"
                width={720}
                height={540}
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>
        {!!soon.length && (
          <div aria-hidden="true" className="av-sale-marquee overflow-hidden border-t border-[#EAE5DB] bg-[#F7F5EF] py-2 text-[#536B5B]">
            <div className="av-sale-marquee-track flex w-max justify-around gap-8 text-xs font-mono">
              {Array.from({ length: 2 }, (_, index) => (
                <span key={index} className="min-w-[100vw] text-center tracking-widest">
                  {[...new Set(soon.map((o) => o.discountPercent))].map((percent) => `−${percent}%`).join('　·　')}
                </span>
              ))}
            </div>
          </div>
        )}
      </header>

      <div className="mx-auto max-w-7xl space-y-12 px-5 py-8 sm:px-8 sm:py-10">
        {!!soon.length && (
          <section aria-labelledby="sale-ending">
            <h2 id="sale-ending" className="mb-5 font-serif text-3xl text-[#34483B] dark:text-[var(--text-heading)]">
              Sắp kết thúc
            </h2>
            <div className={grid}>
              {soon.map((offer, i) => (
                <div key={offer.productId} className="min-w-0">
                  <SaleCard offer={offer} now={time} priority={i === 0} onQuickView={setQuickViewProduct} />
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Phase 4: Sale Product Section */}
        <section aria-labelledby="sale-list" className="space-y-5">
          <div className="space-y-1">
            <h2 id="sale-list" className="font-serif text-3xl sm:text-4xl font-light text-[#34483B] dark:text-[var(--text-heading)]">
              Sản phẩm đang sale
            </h2>
            <p className="text-sm text-[var(--text-secondary)]">
              Khám phá những thiết kế được ưu đãi đặc biệt từ Atelier.
            </p>
          </div>

          <div ref={stickySentinelRef} className="h-px w-full" aria-hidden="true" />

          {/* Control Bar */}
          <div
            data-stuck={isStuck}
            className="sale-filter-bar -mx-5 px-5 py-2 sm:-mx-8 sm:px-8"
          >
            <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2.5">
              {/* Left: Category Pills */}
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
                          ? 'border-[#536B5B] bg-[#536B5B] font-medium text-[#FDFCF9]'
                          : 'border-[#EAE5DB] bg-[#FDFCF9] text-[#34483B] hover:border-[#536B5B]'
                      }`}
                    >
                      {category.name}
                    </button>
                  );
                })}
              </div>

              {/* Right: Discount, Filter Drawer Trigger, Sort */}
              <div className="flex shrink-0 items-center gap-2">
                <div className="relative hidden md:block">
                  <select
                    aria-label="Mức giảm giá"
                    className={selectClass}
                    value={activeDiscount}
                    onChange={(e) => update('discount', e.target.value)}
                  >
                    <option value="">Mức giảm giá</option>
                    <option value="under-20">Dưới 20%</option>
                    <option value="20-30">20–30%</option>
                    <option value="30-50">30–50%</option>
                    <option value="50+">Trên 50%</option>
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
                </div>

                <button
                  type="button"
                  aria-expanded={filterOpen}
                  aria-haspopup="dialog"
                  onClick={() => setFilterOpen(true)}
                  className={`${btnControl} ${
                    drawerFilterCount > 0 ? 'border-[#536B5B] bg-[#536B5B] text-[#FDFCF9]' : ''
                  }`}
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Bộ lọc{drawerFilterCount > 0 ? ` (${drawerFilterCount})` : ''}</span>
                </button>

                <div className="relative hidden sm:block">
                  <select
                    aria-label="Sắp xếp"
                    className={selectClass}
                    value={activeSort}
                    onChange={(e) => update('sort', e.target.value)}
                  >
                    <option value="">Sắp xếp</option>
                    <option value="discount">Giảm giá nhiều nhất</option>
                    <option value="price_asc">Giá tăng dần</option>
                    <option value="price_desc">Giá giảm dần</option>
                    <option value="newest">Mới nhất</option>
                    <option value="popular">Bán chạy</option>
                    <option value="rating">Đánh giá cao</option>
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
                </div>

                {totalFilterCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setParams({})}
                    className="hidden h-9 items-center gap-1 rounded-full px-2.5 font-sans text-[12px] text-[#536B5B] hover:text-[#34483B] underline underline-offset-4 sm:inline-flex cursor-pointer"
                  >
                    <span>Xóa ({totalFilterCount})</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Product Grid Anchor */}
          <div ref={resultsRef} style={{ scrollMarginTop: 'calc(var(--header-visible-h, 0px) + 72px)' }}>
            {error && (
              <div role="alert" className="py-8 px-5 rounded-2xl border border-[#EAE5DB] bg-[#F7F5EF] text-center space-y-3">
                <p className="text-sm text-[#34483B]">Chưa tải được sản phẩm sale lúc này. Vui lòng thử lại.</p>
                <button
                  type="button"
                  className="px-5 py-2 rounded-full bg-[#536B5B] text-[#FDFCF9] text-xs font-mono uppercase tracking-wider cursor-pointer"
                  onClick={() => {
                    setError(false);
                    setRetry((n) => n + 1);
                  }}
                >
                  Thử lại
                </button>
              </div>
            )}

            {loading && !products.length && (
              <div className={`mt-2 ${grid}`} aria-label="Đang tải sản phẩm sale">
                {Array.from({ length: 4 }, (_, index) => (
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
                          <div className="av-sale-list-item" style={{ animationDelay: `${Math.min(index, 9) * 55}ms` }}>
                            <SaleCard offer={offer} now={time} onQuickView={setQuickViewProduct} />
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
                            <span key={i} className="self-center">…</span>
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
                  <div className="space-y-8">
                    <div className="p-8 sm:p-10 rounded-2xl bg-[#F7F5EF] border border-[#EAE5DB] text-center space-y-3">
                      <Sparkles className="w-6 h-6 text-[#536B5B] mx-auto stroke-[1.4]" aria-hidden="true" />
                      <h3 className="font-serif text-2xl sm:text-3xl font-light text-[#34483B]">
                        {data.stats.count
                          ? 'Không có kết quả phù hợp với bộ lọc hiện tại'
                          : 'Hiện chưa có sản phẩm ưu đãi'}
                      </h3>
                      <p className="text-sm text-[var(--text-secondary)] max-w-md mx-auto">
                        {data.stats.count
                          ? 'Hãy thử điều chỉnh hoặc bỏ bớt bộ lọc để xem thêm thiết kế đang giảm giá.'
                          : 'Các thiết kế mới nhất và bộ sưu tập nổi bật của Atelier Vérité vẫn luôn sẵn sàng cho bạn khám phá.'}
                      </p>
                      <div className="pt-2">
                        {data.stats.count ? (
                          <button
                            type="button"
                            className="px-6 py-2.5 rounded-full bg-[#536B5B] text-[#FDFCF9] text-xs font-mono uppercase tracking-wider cursor-pointer"
                            onClick={() => setParams({})}
                          >
                            Bỏ bộ lọc
                          </button>
                        ) : (
                          <Link
                            to="/products?sort=newest"
                            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-[#536B5B] hover:bg-[#34483B] text-[#FDFCF9] text-xs font-mono uppercase tracking-wider transition-colors"
                          >
                            <span>Khám phá sản phẩm mới</span>
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          </Link>
                        )}
                      </div>
                    </div>

                    {/* Real Suggested Products when no active sale */}
                    {!data.stats.count && suggestedProducts.length > 0 && (
                      <div className="space-y-4">
                        <div className="flex items-center justify-between">
                          <h3 className="font-serif text-2xl text-[#34483B]">Thiết kế được yêu thích</h3>
                          <Link to="/products" className="text-xs font-mono uppercase tracking-wider text-[#536B5B] hover:underline">
                            Xem tất cả ↗
                          </Link>
                        </div>
                        <div className={grid}>
                          {suggestedProducts.map((prod) => (
                            <ProductCard key={prod.id} product={prod} enableScrollImages={false} />
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        </section>

        {!!data?.upcoming.length && (
          <section aria-labelledby="sale-upcoming">
            <h2 id="sale-upcoming" className="mb-4 font-serif text-3xl text-[#34483B]">
              Sắp diễn ra
            </h2>
            {data.upcoming
              .filter((entry) => Date.parse(entry.startAt) > time)
              .map((entry) => (
                <article
                  key={entry._id}
                  className="mb-3 flex flex-wrap items-center gap-4 rounded-xl border border-[#EAE5DB] bg-[#F7F5EF] p-4"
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

        {/* Phase 10: Luxury Ticket Voucher Section */}
        <section aria-labelledby="sale-vouchers" className="pt-4 border-t border-[#EAE5DB]">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
            <h2 id="sale-vouchers" className="font-serif text-3xl font-light text-[#34483B]">
              {data?.stats.count && data?.vouchers?.length ? 'Ưu đãi cộng thêm' : 'Ví ưu đãi'}
            </h2>
            <Link to="/vouchers" className="inline-flex min-h-11 items-center gap-1.5 text-xs font-mono uppercase tracking-wider text-[#536B5B] hover:text-[#34483B] underline underline-offset-4">
              <span>Xem ví ưu đãi</span>
              <ArrowUpRight size={15} aria-hidden="true" />
            </Link>
          </div>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {data?.vouchers?.map((voucher) => {
              const isCopied = copied === voucher.code;
              return (
                <VoucherTicket
                  key={voucher._id}
                  copying={isCopied}
                  className="hover:border-[#A8BFA9] hover:-translate-y-1 transition-all duration-300"
                >
                  <div className="av-wallet-stub grid place-content-center p-3 text-[#536B5B]">
                    <VoucherBarcode code={voucher.code} />
                  </div>
                  <div className="min-w-0 p-3.5 flex flex-col justify-between gap-2">
                    <div>
                      <h3 className="font-serif text-lg text-[#34483B] truncate">{voucher.title}</h3>
                      {voucher.eligibleProduct && (
                        <p className="text-xs text-[var(--text-secondary)] truncate">
                          Dùng được với {voucher.eligibleProduct}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <code className="px-2 py-0.5 rounded bg-[#F7F5EF] border border-[#EAE5DB] font-mono text-xs font-semibold text-[#34483B]">
                        {voucher.code}
                      </code>
                      <button
                        type="button"
                        className="inline-flex items-center gap-1 text-xs font-medium text-[#536B5B] hover:text-[#34483B] cursor-pointer"
                        aria-label={`Sao chép mã ${voucher.code}`}
                        onClick={async () => {
                          try {
                            await navigator.clipboard?.writeText(voucher.code);
                          } catch {
                            // fallback
                          }
                          rememberPreferredVoucherCode(voucher.code, 'copied');
                          setCopied(voucher.code);
                          addToast({
                            type: 'success',
                            title: 'Đã sao chép mã ưu đãi',
                            message: `Mã ${voucher.code} đã sẵn sàng tại giỏ hàng.`,
                          });
                          if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
                          copyTimerRef.current = window.setTimeout(() => setCopied(''), 1800);
                        }}
                      >
                        {isCopied ? <Check className="w-3.5 h-3.5 text-[#536B5B]" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{isCopied ? 'Đã sao chép' : 'Sao chép'}</span>
                      </button>
                    </div>
                  </div>
                </VoucherTicket>
              );
            })}
          </div>
          <p role="status" className="sr-only">
            {copied ? `Đã sao chép mã ưu đãi ${copied}` : ''}
          </p>
        </section>
      </div>

      {/* Phase 5.7: Slide-over Filter Drawer (Desktop right / Mobile bottom sheet) */}
      {filterOpen && (
        <div className="fixed inset-0 z-[1200]">
          <div
            className="av-sale-backdrop absolute inset-0 bg-black/45 backdrop-blur-[2px]"
            onClick={() => setFilterOpen(false)}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Bộ lọc sản phẩm sale"
            className="av-sale-drawer-bottom md:av-sale-drawer-right absolute inset-x-0 bottom-0 md:inset-y-0 md:left-auto md:right-0 md:w-96 rounded-t-2xl md:rounded-none border-t md:border-l border-[#EAE5DB] bg-[#FDFCF9] p-6 shadow-2xl flex flex-col justify-between max-h-[88vh] md:max-h-none overflow-y-auto text-[#34483B]"
          >
            <div className="space-y-5">
              <div className="flex items-center justify-between border-b border-[#EAE5DB] pb-3">
                <h3 className="font-serif text-2xl font-light">Bộ lọc sản phẩm</h3>
                <button
                  type="button"
                  onClick={() => setFilterOpen(false)}
                  aria-label="Đóng bộ lọc"
                  className="w-8 h-8 rounded-full border border-[#EAE5DB] flex items-center justify-center text-[#536B5B] hover:bg-[#F7F5EF] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Size Pills */}
              <div className="space-y-2">
                <span className="block text-xs font-mono uppercase tracking-wider text-[#536B5B]">Kích thước</span>
                <div className="flex flex-wrap gap-2">
                  {availableSizes.map((sz) => {
                    const selected = draftSize === sz;
                    return (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => setDraftSize(selected ? '' : sz)}
                        className={`px-3 py-1.5 rounded-full border text-xs font-mono cursor-pointer transition-colors ${
                          selected
                            ? 'bg-[#536B5B] border-[#536B5B] text-[#FDFCF9]'
                            : 'bg-white border-[#EAE5DB] text-[#34483B] hover:border-[#536B5B]'
                        }`}
                      >
                        {sz}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Color Swatches (only real variant colors) */}
              {availableColors.length > 0 && (
                <div className="space-y-2">
                  <span className="block text-xs font-mono uppercase tracking-wider text-[#536B5B]">Màu sắc</span>
                  <div className="flex flex-wrap gap-2">
                    {availableColors.map((c) => {
                      const selected = draftColor === c.name;
                      return (
                        <button
                          key={c.name}
                          type="button"
                          onClick={() => setDraftColor(selected ? '' : c.name)}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs cursor-pointer ${
                            selected ? 'border-[#536B5B] bg-[#DCE8DC]/60 font-medium' : 'border-[#EAE5DB] bg-white'
                          }`}
                        >
                          <span className="w-3.5 h-3.5 rounded-full border border-black/15" style={{ backgroundColor: c.hex }} />
                          <span>{c.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Price Range */}
              <div className="space-y-2">
                <span className="block text-xs font-mono uppercase tracking-wider text-[#536B5B]">Khoảng giá (VND)</span>
                <div className="grid grid-cols-2 gap-2.5">
                  <input
                    type="number"
                    min={0}
                    step={50000}
                    placeholder="Giá thấp nhất"
                    value={draftMinPrice}
                    onChange={(e) => setDraftMinPrice(e.target.value)}
                    className="px-3 py-2 rounded-lg border border-[#EAE5DB] bg-white text-xs text-[#34483B]"
                  />
                  <input
                    type="number"
                    min={0}
                    step={50000}
                    placeholder="Giá cao nhất"
                    value={draftMaxPrice}
                    onChange={(e) => setDraftMaxPrice(e.target.value)}
                    className="px-3 py-2 rounded-lg border border-[#EAE5DB] bg-white text-xs text-[#34483B]"
                  />
                </div>
                <input
                  type="range"
                  min={0}
                  max={10000000}
                  step={100000}
                  aria-label="Chọn giá tối đa"
                  value={Number(draftMaxPrice || 10000000)}
                  onChange={(e) => setDraftMaxPrice(e.target.value)}
                  className="w-full accent-[#536B5B]"
                />
              </div>

              {/* Mobile Discount & Sort */}
              <div className="grid grid-cols-2 gap-2.5 md:hidden">
                <select
                  aria-label="Mức giảm"
                  className={selectClass}
                  value={activeDiscount}
                  onChange={(e) => update('discount', e.target.value)}
                >
                  <option value="">Mọi mức giảm</option>
                  <option value="under-20">Dưới 20%</option>
                  <option value="20-30">20–30%</option>
                  <option value="30-50">30–50%</option>
                  <option value="50+">Trên 50%</option>
                </select>
                <select
                  aria-label="Sắp xếp"
                  className={selectClass}
                  value={activeSort}
                  onChange={(e) => update('sort', e.target.value)}
                >
                  <option value="">Sắp xếp</option>
                  <option value="discount">Giảm nhiều nhất</option>
                  <option value="price_asc">Giá tăng dần</option>
                  <option value="price_desc">Giá giảm dần</option>
                  <option value="popular">Bán chạy</option>
                </select>
              </div>

              {/* Stock Toggle */}
              <div className="flex items-center justify-between pt-2 border-t border-[#EAE5DB]">
                <span className="text-xs font-medium text-[#34483B]">Chỉ hiện sản phẩm còn hàng</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={draftStock}
                  onClick={() => setDraftStock((v) => !v)}
                  className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors cursor-pointer ${
                    draftStock ? 'border-[#536B5B] bg-[#536B5B]' : 'border-[#EAE5DB] bg-[#F7F5EF]'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
                      draftStock ? 'translate-x-5' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
            </div>

            <div className="pt-5 mt-5 border-t border-[#EAE5DB] grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  setDraftSize('');
                  setDraftColor('');
                  setDraftMinPrice('');
                  setDraftMaxPrice('');
                  setDraftStock(false);
                  setParams({});
                  setFilterOpen(false);
                }}
                className="py-2.5 rounded-full border border-[#EAE5DB] text-xs font-medium text-[#536B5B] hover:border-[#536B5B] cursor-pointer"
              >
                Xóa bộ lọc
              </button>
              <button
                type="button"
                onClick={applyDrawerFilters}
                className="py-2.5 rounded-full bg-[#536B5B] hover:bg-[#34483B] text-[#FDFCF9] text-xs font-mono uppercase tracking-wider cursor-pointer"
              >
                Áp dụng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick View Modal */}
      <QuickViewModal
        product={quickViewProduct}
        isOpen={Boolean(quickViewProduct)}
        onClose={() => setQuickViewProduct(null)}
      />
    </main>
  );
}
