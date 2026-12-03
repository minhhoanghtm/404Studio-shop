import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowUpRight, Bell, Clock } from 'lucide-react';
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
  productId: string; price: number; salePrice: number; discountPercent: number; savings: number;
  saleEndAt: string; saleStock: number | null; saleSold: number | null; inStock: boolean; product: unknown;
}
interface Campaign {
  _id: string; name: string; startAt: string; endAt: string; description?: string;
  bannerUrl?: string; discountRule?: { discountType: string; discountValue: number };
}
interface SaleData {
  products: Offer[]; endingSoon: Offer[]; upcoming: Campaign[]; running: Campaign[];
  categories: { _id: string; name: string }[]; sizes: string[];
  stats: { count: number; maxDiscount: number; maxSavings: number; endsAt: string | null };
  pagination: { page: number; total: number; totalPages: number; limit: number };
  serverTime: string;
  vouchers?: Array<{ _id: string; title: string; code: string; eligibleProduct?: string }>;
}
const control = 'min-h-11 rounded border border-[var(--border)] bg-[var(--bg-card)] px-3 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent)]';
const dateFormat = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh' });

function remaining(target: string | null | undefined, now: number) {
  const seconds = Math.max(0, Math.ceil(((target ? Date.parse(target) : now) - now) / 1000));
  return [Math.floor(seconds / 86400), Math.floor(seconds / 3600) % 24, Math.floor(seconds / 60) % 60, seconds % 60];
}
function readable(target: string, now: number) {
  const [days, hours, minutes, seconds] = remaining(target, now);
  if (!(days || hours || minutes || seconds)) return 'Đã kết thúc';
  return days ? `Còn ${days} ngày ${hours} giờ` : hours ? `Còn ${hours} giờ ${minutes} phút` : `Còn ${minutes} phút ${seconds} giây`;
}
function Countdown({ target, now }: { target: string; now: number }) {
  const units = remaining(target, now);
  if (Date.parse(target) <= now) return <p role="timer" aria-live="off">Đã kết thúc</p>;
  return <div role="timer" aria-live="off" aria-label={readable(target, now)} className="grid max-w-[26rem] grid-cols-4 gap-2 sm:gap-3">
    {['Ngày', 'Giờ', 'Phút', 'Giây'].map((unit, i) => <div key={unit} className="text-center">
      <div className={`overflow-hidden rounded-md border border-white/20 bg-white/5 font-serif text-3xl tabular-nums sm:text-5xl ${i === 3 && Date.parse(target) - now < 3600000 ? 'text-[#f2cf93]' : ''}`}>
        <span key={units[i]} className="av-sale-page-digit block py-1.5">{String(units[i]).padStart(2, '0')}</span>
      </div>
      <p className="mt-1 text-xs text-[#ded5c5]">{unit}</p>
    </div>)}
  </div>;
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
    return () => { observer.disconnect(); cancelAnimationFrame(frame); };
  }, [from, to]);
  return <strong ref={ref} className="block text-base text-[var(--accent)] tabular-nums sm:text-lg" aria-label={`Giá sale ${formatCurrency(to)}`}>{formatCurrency(shown)}</strong>;
}
function SaleCard({ offer, now, priority = false }: { offer: Offer; now: number; priority?: boolean }) {
  const product = useMemo(() => adaptBackendProduct(offer.product), [offer.product]);
  const stock = offer.saleStock;
  const sold = offer.saleSold;
  return <ProductCard product={product} priority={priority} enableScrollImages={false} enableQuickAdd={offer.inStock}
    className="av-sale-product" salePriceTag={<div className="mt-1 space-y-1">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <s className="av-sale-strike text-xs text-[var(--text-muted)]">{formatCurrency(offer.price)}</s>
        <span className="rounded bg-[#681e29] px-1.5 py-0.5 text-xs font-bold" style={{ color: '#fff' }}>−{offer.discountPercent}%</span>
      </div>
      <PriceMotion from={offer.price} to={offer.salePrice} />
      <p className="text-xs text-[var(--text-secondary)]">Tiết kiệm {formatCurrency(offer.savings)}</p>
      <p className="flex items-center gap-1 text-xs font-medium"><Clock size={13} className="shrink-0" aria-hidden="true" />{readable(offer.saleEndAt, now)}</p>
      {!offer.inStock && <p className="text-xs font-semibold">Tạm hết hàng</p>}
      {stock !== null && <div className="text-xs">
        <p>Còn {stock} sản phẩm{stock > 0 && stock <= 10 && ' · Sắp hết'}</p>
        {sold !== null && stock + sold > 0 && <progress value={stock} max={stock + sold} aria-label="Tỷ lệ sản phẩm sale còn lại" className="h-1.5 w-full accent-[var(--accent)]" />}
      </div>}
    </div>} />;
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
  const [mobileFilters, setMobileFilters] = useState(false);
  const [saved, setSaved] = useState<string[]>([]);
  const [reminderError, setReminderError] = useState('');
  const [progress, setProgress] = useState(1);
  const [copied, setCopied] = useState('');
  const expiryFetch = useRef<string | null>(null);
  const results = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const oldPositions = useRef(new Map<string, DOMRect>());
  const filterDialog = useRef<HTMLDialogElement>(null);
  const time = now + offset;

  useEffect(() => {
    if (mobileFilters) filterDialog.current?.showModal();
  }, [mobileFilters]);

  useEffect(() => {
    let live = true;
    const load = () => {
      api.get<{ data: SaleData }>(`/sales${query ? '?' + query : ''}`)
        .then(({ data: next }) => {
          if (!live) return;
          if (loadedQuery !== null && loadedQuery !== query && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            oldPositions.current = new Map(Array.from(listRef.current?.querySelectorAll<HTMLElement>('[data-sale-product]') ?? [],
              (node) => [node.dataset.saleProduct ?? '', node.getBoundingClientRect()]));
          }
          const received = Date.now();
          setNow(received);
          setOffset(Date.parse(next.serverTime) - received);
          setData(next);
          setLoadedQuery(query);
          setError(false);
        }).catch(() => { if (live) setError(true); });
    };
    load();
    const sync = window.setInterval(() => { if (!document.hidden) load(); }, 60_000);
    const onVisible = () => { if (!document.hidden) load(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { live = false; clearInterval(sync); document.removeEventListener('visibilitychange', onVisible); };
  }, [query, retry]);
  useLayoutEffect(() => {
    if (!oldPositions.current.size) return;
    listRef.current?.querySelectorAll<HTMLElement>('[data-sale-product]').forEach((node) => {
      const before = oldPositions.current.get(node.dataset.saleProduct ?? '');
      if (!before) return;
      const after = node.getBoundingClientRect();
      const x = before.left - after.left;
      const y = before.top - after.top;
      if (x || y) node.animate([{ transform: `translate(${x}px,${y}px)` }, { transform: 'translate(0,0)' }],
        { duration: 300, easing: 'ease-out' });
    });
    oldPositions.current.clear();
  }, [data]);
  useEffect(() => {
    const timer = window.setInterval(() => { if (!document.hidden) setNow(Date.now()); }, 1000);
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
    if (!authenticated) { setSaved([]); return; }
    let live = true;
    api.get<{ data: Campaign[] }>('/sales/reminders').then(({ data: reminders }) => {
      if (live) setSaved(reminders.map((entry) => entry._id));
    }).catch(() => {});
    return () => { live = false; };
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
    if (value) next.set(key, value); else next.delete(key);
    if (key !== 'page') next.delete('page');
    setParams(next);
    if (key === 'page') results.current?.scrollIntoView({ block: 'start' });
  }
  async function remind(campaign: Campaign) {
    if (!authenticated) { navigate('/login?redirect=%2Fsale'); return; }
    setReminderError('');
    try {
      await api.post(`/sales/${campaign._id}/reminder`, {});
      setSaved((current) => [...current, campaign._id]);
    } catch { setReminderError('Chưa lưu được nhắc nhở. Vui lòng thử lại.'); }
  }

  const filters = <>
    <label className="sr-only" htmlFor="sale-size">Size</label>
    <select id="sale-size" className={control} value={params.get('size') ?? ''} onChange={(e) => update('size', e.target.value)}>
      <option value="">Mọi size</option>{data?.sizes.map((size) => <option key={size}>{size}</option>)}
    </select>
    <label className="sr-only" htmlFor="sale-price">Khoảng giá</label>
    <select id="sale-price" className={control} value={`${params.get('minPrice') ?? ''}:${params.get('maxPrice') ?? ''}`}
      onChange={(e) => {
        const [min, max] = e.target.value.split(':');
        const next = new URLSearchParams(params);
        next.delete('page'); next.delete('minPrice'); next.delete('maxPrice');
        if (min) next.set('minPrice', min);
        if (max) next.set('maxPrice', max);
        setParams(next);
      }}>
      <option value=":">Mọi mức giá</option><option value=":1000000">Đến 1 triệu</option>
      <option value="1000001:3000000">1–3 triệu</option><option value="3000001:">Trên 3 triệu</option>
    </select>
    <label className="inline-flex min-h-11 items-center gap-1.5 text-sm">
      <input type="checkbox" checked={params.get('stock') === '1'} onChange={(e) => update('stock', e.target.checked ? '1' : '')} />
      Còn hàng
    </label>
  </>;
  const active = (rows: Offer[]) => rows.filter((row) => Date.parse(row.saleEndAt) > time);
  const products = active(data?.products ?? []);
  const soon = active(data?.endingSoon ?? []);
  const loading = !error && loadedQuery !== query;
  const campaign = data?.running[0];
  const grid = 'grid grid-cols-2 items-start gap-x-3 gap-y-8 md:grid-cols-3 lg:grid-cols-5 lg:gap-x-5';

  return <main className="min-h-screen bg-[var(--bg-page)] text-[var(--text-primary)]">
    <header className="overflow-hidden bg-[#151412] text-[#faf8f3]">
      <div className="mx-auto grid max-w-7xl gap-6 px-5 py-10 sm:px-8 lg:min-h-[48svh] lg:grid-cols-[1.45fr_1fr] lg:items-center lg:py-16">
        <div className="min-w-0 [container-type:inline-size]">
          <h1 title={campaign?.name} style={{ fontSize: `clamp(1rem, ${Math.min(13, 173 / (campaign?.name.length || 12))}cqw, 5.5rem)` }}
            className="truncate font-serif leading-tight">{campaign?.name || 'Sale Atelier'}</h1>
          <p className="mt-2 text-sm text-[#ded5c5]">Giá ưu đãi theo từng thiết kế và thời gian áp dụng.</p>
          {!!data?.stats.count && <dl className="mt-6 flex flex-wrap gap-x-5 gap-y-2">
            {[['Giảm đến', `${Math.round(data.stats.maxDiscount * progress)}%`], ['Sản phẩm', Math.round(data.stats.count * progress)],
              ['Tiết kiệm đến', formatCurrency(Math.round(data.stats.maxSavings * progress))]].map(([label, value]) =>
              <div key={label} className="flex flex-col-reverse"><dt className="text-xs text-[#ded5c5]">{label}</dt><dd className="font-serif text-2xl tabular-nums sm:text-3xl">{value}</dd></div>)}
          </dl>}
        </div>
        {(endsAt || startsAt) && <div>
          <p className="mb-2 text-sm text-[#ded5c5]">{endsAt ? 'Ưu đãi gần nhất kết thúc sau' : 'Đợt tiếp theo bắt đầu sau'}</p>
          <Countdown target={endsAt ?? startsAt!} now={time} />
        </div>}
      </div>
      {!!soon.length && <div aria-hidden="true" className="av-sale-marquee overflow-hidden border-t border-white/15 py-2 text-[#edcf9a]">
        <div className="av-sale-marquee-track flex w-max justify-around gap-8 text-xs">
          {Array.from({ length: 2 }, (_, index) => <span key={index} className="min-w-[100vw] text-center tracking-widest">{[...new Set(soon.map((offer) => offer.discountPercent))].map((percent) => `−${percent}%`).join('　·　')}</span>)}
        </div>
      </div>}
    </header>
    <div className="mx-auto max-w-7xl space-y-10 px-5 py-8 sm:px-8 sm:py-12">
      {!!soon.length && <section aria-labelledby="sale-ending">
        <h2 id="sale-ending" className="mb-4 font-serif text-3xl sm:text-4xl">Sắp kết thúc</h2>
        <div className={grid}>{soon.map((offer, i) => <SaleCard key={offer.productId} offer={offer} now={time} priority={i === 0} />)}</div>
      </section>}
      <section aria-labelledby="sale-list">
        <h2 id="sale-list" className="mb-4 font-serif text-3xl sm:text-4xl">Sản phẩm đang sale</h2>
        <div ref={results} className="sticky top-[var(--header-h,108px)] z-20 scroll-mt-[var(--header-h,108px)] space-y-2 border-y border-[var(--border)] bg-[var(--bg-page)] py-2">
          <div className="flex gap-2 overflow-x-auto pb-1">
            {[{ _id: '', name: 'Tất cả danh mục' }, ...(data?.categories ?? [])].map((category) => <button type="button" key={category._id}
              aria-pressed={(params.get('category') ?? '') === category._id} onClick={() => update('category', category._id)}
              className={`${control} shrink-0 aria-pressed:border-[var(--accent)] aria-pressed:font-semibold`}>{category.name}</button>)}
            {[['', 'Mọi mức giảm'], ['10-20', '10–20%'], ['20-30', '20–30%'], ['30+', '30%+']].map(([id, text]) => <button type="button" key={id}
              aria-pressed={(params.get('discount') ?? '') === id} onClick={() => update('discount', id)}
              className={`${control} shrink-0 aria-pressed:border-[var(--accent)] aria-pressed:font-semibold`}>{text}</button>)}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => setMobileFilters(true)} className={`${control} md:hidden`}>Bộ lọc</button>
            <div className="hidden items-center gap-2 md:flex">{!mobileFilters && filters}</div>
            <select aria-label="Sắp xếp" className={control} value={params.get('sort') ?? ''} onChange={(e) => update('sort', e.target.value)}>
              <option value="">Sắp kết thúc</option><option value="discount">Giảm nhiều nhất</option><option value="popular">Bán chạy</option><option value="price">Giá thấp đến cao</option>
            </select>
            {endsAt && <span className="ml-auto text-xs font-semibold text-[var(--accent)]" aria-hidden="true">{readable(endsAt, time)}</span>}
          </div>
        </div>
        {mobileFilters && <dialog ref={filterDialog} aria-label="Bộ lọc sale"
          className="fixed inset-x-0 bottom-0 top-auto m-0 w-full max-w-none rounded-t-xl bg-[var(--bg-card)] p-5 text-[var(--text-primary)] backdrop:bg-black/45"
          onCancel={() => setMobileFilters(false)}>
            <div className="mb-3 flex items-center justify-between"><h3 className="font-serif text-2xl">Bộ lọc</h3><button autoFocus type="button" className={control} onClick={() => { filterDialog.current?.close(); setMobileFilters(false); }}>Xong</button></div>
            <div className="flex flex-wrap items-center gap-2">{filters}</div>
          </dialog>}
        {error && <p role="alert" className="py-5">Chưa tải được sản phẩm sale. <button type="button" className="underline" onClick={() => { setError(false); setRetry((n) => n + 1); }}>Thử lại</button></p>}
        {loading && !products.length && <div className={`mt-5 ${grid}`} aria-label="Đang tải sản phẩm sale">{Array.from({ length: 5 }, (_, index) => <ProductCardSkeleton key={index} />)}</div>}
        {!error && !!data && (!loading || !!products.length) && <>
          {products.length ? <>
            <p className="my-4 text-sm" aria-live="polite">Hiển thị {(data.pagination.page - 1) * data.pagination.limit + 1}–{(data.pagination.page - 1) * data.pagination.limit + products.length} trên {data.pagination.total} sản phẩm</p>
            <div ref={listRef} aria-busy={loading} inert={loading} className={`${grid} motion-safe:transition-opacity motion-safe:duration-150 ${loading ? 'opacity-35' : ''}`}>
              {products.map((offer, index) => <div key={offer.productId} data-sale-product={offer.productId}>
                <div className="av-sale-list-item" style={{ animationDelay: `${Math.min(index, 9) * 50}ms` }}><SaleCard offer={offer} now={time} /></div>
              </div>)}
            </div>
            {!loading && data.pagination.totalPages > 1 && <nav aria-label="Phân trang sale" className="mt-8 flex flex-wrap justify-center gap-2">
              <button className={control} disabled={data.pagination.page <= 1} onClick={() => update('page', String(data.pagination.page - 1))}>Trước</button>
              {getPaginationItems(data.pagination.page, data.pagination.totalPages).map((page, i) => page === 'ellipsis' ? <span key={i} className="self-center">…</span> :
                <button type="button" className={control} key={`page-${page}`} aria-current={page === data.pagination.page ? 'page' : undefined} disabled={page === data.pagination.page} onClick={() => update('page', String(page))}>{page}</button>)}
              <button className={control} disabled={data.pagination.page >= data.pagination.totalPages} onClick={() => update('page', String(data.pagination.page + 1))}>Sau</button>
            </nav>}
          </> : <div className="py-8"><p className="font-serif text-2xl">{data.stats.count ? 'Không có kết quả phù hợp. Hãy bỏ bớt bộ lọc.' : 'Hiện chưa có đợt sale nào'}</p>
            {data.stats.count ? <button type="button" className="mt-3 min-h-11 underline" onClick={() => setParams({})}>Bỏ bộ lọc</button>
              : <Link to="/products?sort=newest" className="mt-3 inline-flex min-h-11 items-center underline">Xem sản phẩm mới</Link>}
          </div>}
        </>}
      </section>
      {!!data?.upcoming.length && <section aria-labelledby="sale-upcoming">
        <h2 id="sale-upcoming" className="mb-4 font-serif text-3xl">Sắp diễn ra</h2>
        {data.upcoming.filter((entry) => Date.parse(entry.startAt) > time).map((entry) => <article key={entry._id} className="mb-3 flex flex-wrap items-center gap-4 rounded-xl border border-[var(--border)] bg-[var(--bg-card)] p-4">
          {entry.bannerUrl && <img width={128} height={96} className="aspect-[4/3] w-24 rounded object-cover sm:w-32" src={entry.bannerUrl} alt="" loading="lazy" />}
          <div className="min-w-0 flex-1"><h3 className="font-serif text-2xl">{entry.name}</h3>
            {entry.description && <p className="text-sm">{entry.description}</p>}
            {entry.discountRule && <p className="text-sm">Giảm dự kiến {entry.discountRule.discountType === 'percentage' ? `${entry.discountRule.discountValue}%` : formatCurrency(entry.discountRule.discountValue)}</p>}
            <p className="text-sm" role="timer" aria-live="off">Bắt đầu sau {readable(entry.startAt, time).replace(/^Còn /, '')} · {dateFormat.format(Date.parse(entry.startAt))}</p>
          </div>
          <button type="button" disabled={saved.includes(entry._id)} onClick={() => void remind(entry)} className={`inline-flex items-center gap-2 ${control}`}>
            <Bell size={16} aria-hidden="true" />{saved.includes(entry._id) ? 'Đã lưu nhắc nhở' : 'Nhắc tôi'}
          </button>
        </article>)}
        {reminderError && <p role="alert">{reminderError}</p>}
      </section>}
      <section aria-labelledby="sale-vouchers">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 id="sale-vouchers" className="font-serif text-3xl">{data?.stats.count && data?.vouchers?.length ? 'Ưu đãi cộng thêm' : 'Ví ưu đãi'}</h2>
          <Link to="/vouchers" className="inline-flex min-h-11 items-center gap-2 underline underline-offset-4">Xem ví ưu đãi <ArrowUpRight size={16} aria-hidden="true" /></Link>
        </div>
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {data?.vouchers?.map((voucher) => <VoucherTicket key={voucher._id} copying={copied === voucher.code}>
            <div className="av-wallet-stub grid place-content-center p-2 text-[var(--accent)]"><VoucherBarcode code={voucher.code} /></div>
            <div className="min-w-0 p-3"><h3 className="font-serif text-lg">{voucher.title}</h3>
              {voucher.eligibleProduct && <p className="text-xs">Dùng được với {voucher.eligibleProduct}</p>}
              <p className="break-all font-mono text-sm">{voucher.code}</p>
              <button type="button" className="min-h-11 text-sm underline" aria-label={`Sao chép mã ${voucher.code}`} onClick={async () => {
                try {
                  await navigator.clipboard.writeText(voucher.code);
                  rememberPreferredVoucherCode(voucher.code, 'copied');
                  setCopied(voucher.code);
                } catch { setCopied('Không sao chép được'); }
              }}>{copied === voucher.code ? 'Đã sao chép' : 'Sao chép'}</button>
            </div>
          </VoucherTicket>)}
        </div>
        <p role="status" className="sr-only">{copied && (copied === 'Không sao chép được' ? copied : `Đã sao chép ${copied}`)}</p>
      </section>
    </div>
  </main>;
}
