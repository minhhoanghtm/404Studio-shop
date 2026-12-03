import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowUpRight, Check, Clock, Copy } from 'lucide-react';
import { vouchersApi, ordersApi, type PublicVoucherItem } from '@/shared/api';
import { api } from '@/shared/api/client';
import { useAuthStore } from '@/shared/stores/useAuthStore';
import { useCartStore } from '@/shared/stores/useCartStore';
import { useToastStore } from '@/shared/stores/useToastStore';
import { formatCurrency } from '@/shared/utils/formatters';
import { rememberPreferredVoucherCode } from '@/shared/utils/voucherStorage';
import { VoucherBarcode, VoucherTicket } from './VoucherTicket';

type Filter = 'all' | 'freeship' | 'percent' | 'fixed' | 'ending' | 'mine';
type WalletState = 'CLAIMED' | 'USED' | 'EXPIRED';
type WalletEntry = { voucherId: PublicVoucherItem; status: WalletState };
interface CartOffers {
  best: { voucher: PublicVoucherItem; discount: number } | null;
  near: { voucher: PublicVoucherItem; missing: number; minimum: number } | null;
  featured: PublicVoucherItem | null;
  eligible: Record<string, number>;
  gaps: Record<string, number>;
  subtotal: number;
}
const filters: [Filter, string][] = [['all', 'Tất cả'], ['freeship', 'Freeship'], ['percent', 'Giảm %'],
  ['fixed', 'Giảm tiền'], ['ending', 'Sắp hết hạn'], ['mine', 'Của tôi']];
const walletTabs: [WalletState, string][] = [['CLAIMED', 'Đã lưu'], ['USED', 'Đã dùng'], ['EXPIRED', 'Hết hạn']];
const dates = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh' });
const plainButton = 'inline-flex min-h-11 items-center justify-center gap-1.5 rounded border border-[var(--border)] px-3 text-xs font-medium';
const filledButton = 'inline-flex min-h-11 items-center justify-center gap-1.5 rounded bg-[var(--accent)] px-3 text-xs font-semibold text-[var(--accent-contrast)]';
const label = (voucher: PublicVoucherItem) => voucher.type === 'freeship' ? 'Freeship'
  : voucher.type === 'percent' ? `${voucher.value}%` : formatCurrency(voucher.value ?? voucher.discountValue ?? 0);
const message = (error: unknown, fallback: string) => error instanceof Error ? error.message : fallback;

export function VouchersPage() {
  const navigate = useNavigate();
  const authenticated = useAuthStore((state) => state.isAuthenticated);
  const cart = useCartStore((state) => state.items);
  const cartLines = useMemo(() => cart.map((item) => ({ product_id: item.productId, variant_id: item.variantId, quantity: item.quantity })), [cart]);
  const addToast = useToastStore((state) => state.addToast);
  const [items, setItems] = useState<PublicVoucherItem[]>([]);
  const [wallet, setWallet] = useState<WalletEntry[]>([]);
  const [offer, setOffer] = useState<CartOffers | null>(null);
  const [catalogCount, setCatalogCount] = useState(0);
  const [total, setTotal] = useState(0);
  const [filter, setFilter] = useState<Filter>('all');
  const [tab, setTab] = useState<WalletState>('CLAIMED');
  const [page, setPage] = useState(1);
  const [revision, reload] = useState(0);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [copied, setCopied] = useState('');
  const [saving, setSaving] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [validation, setValidation] = useState('');
  const [validating, setValidating] = useState(false);
  const [now, setNow] = useState(Date.now);
  const [countProgress, setCountProgress] = useState(0);
  const grid = useRef<HTMLDivElement>(null);
  const pendingFilter = useRef<number | undefined>(undefined);
  const previousPositions = useRef(new Map<string, DOMRect>());
  const [leaving, setLeaving] = useState(false);

  useEffect(() => () => window.clearTimeout(pendingFilter.current), []);
  useLayoutEffect(() => {
    const before = previousPositions.current;
    if (!before.size || status !== 'ready') return;
    grid.current?.querySelectorAll<HTMLElement>('[data-ticket-id]').forEach((node) => {
      const old = before.get(node.dataset.ticketId ?? '');
      if (!old) return;
      const next = node.getBoundingClientRect();
      const x = old.left - next.left;
      const y = old.top - next.top;
      if (x || y) node.animate([{ transform: `translate(${x}px,${y}px)` }, { transform: 'translate(0,0)' }],
        { duration: 320, easing: 'ease-out' });
    });
    before.clear();
  }, [items, status]);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setCountProgress(1);
      return;
    }
    let frame = 0;
    let start = 0;
    const tick = (time: number) => {
      start ||= time;
      const progress = Math.min(1, (time - start) / 450);
      setCountProgress(progress);
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    let active = true;
    const query = new URLSearchParams({ page: String(page), limit: '12' });
    if (filter === 'mine') query.set('scope', 'mine');
    else if (filter === 'ending') query.set('sort', 'ending');
    else if (filter !== 'all') query.set('type', filter);
    api.get<{ data: PublicVoucherItem[]; pagination: { total: number } }>(`/vouchers?${query}`)
      .then((response) => {
        if (!active) return;
        setItems((current) => page === 1 ? response.data : [...current, ...response.data.filter((row) =>
          !current.some((old) => old._id === row._id))]);
        setTotal(response.pagination.total);
        if (filter === 'all') setCatalogCount(response.pagination.total);
        setStatus('ready');
      })
      .catch(() => { if (active) setStatus('error'); });
    return () => { active = false; };
  }, [filter, page, revision]);

  useEffect(() => {
    let active = true;
    if (authenticated) api.get<{ data: WalletEntry[] }>('/me/vouchers')
      .then(({ data }) => { if (active) setWallet(data); })
      .catch(() => { if (active) setWallet([]); });
    else setWallet([]);
    const query = new URLSearchParams({ items: JSON.stringify(cartLines) });
    setOffer(null);
    api.get<{ data: CartOffers }>(`/vouchers/best-for-cart?${query}`)
      .then(({ data }) => { if (active) setOffer(data); })
      .catch(() => { if (active) setOffer(null); });
    return () => { active = false; };
  }, [authenticated, cartLines, revision]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(''), 1500);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const login = () => navigate('/login?redirect=%2Fvouchers');

  async function copy(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      rememberPreferredVoucherCode(code, 'copied');
      setCopied(code);
      addToast(`Đã sao chép mã ${code}`, 'success');
    } catch {
      addToast('Không sao chép được. Bạn có thể chọn và sao chép mã trên vé.', 'error');
    }
  }

  async function toggleSave(voucher: PublicVoucherItem, saved: boolean) {
    if (!authenticated) { login(); return; }
    setSaving(voucher._id);
    try {
      const url = `/vouchers/${encodeURIComponent(voucher._id)}/save`;
      if (saved) await api.delete(url);
      else await api.post(url, {});
      addToast(saved ? 'Đã bỏ lưu voucher' : `Đã lưu mã ${voucher.code}`, 'success');
      setPage(1);
      reload((value) => value + 1);
    } catch (error) {
      addToast(message(error, 'Không cập nhật được ví ưu đãi.'), 'error');
    } finally { setSaving(null); }
  }

  async function validate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const code = input.trim();
    if (!code || validating) return;
    setValidation('');
    setValidating(true);
    try {
      if (cartLines.length) {
        const { data } = await ordersApi.quote({ items: cartLines, voucher_code: code });
        setValidation(`Mã hợp lệ cho giỏ hàng. Bạn tiết kiệm ${formatCurrency(data?.discount ?? 0)}.`);
      } else {
        await vouchersApi.applyVoucher(code, 0);
        setValidation('Mã hợp lệ. Thêm sản phẩm vào giỏ để kiểm tra mức tiết kiệm.');
      }
    } catch (error) { setValidation(message(error, 'Chưa kiểm tra được mã.')); }
    finally { setValidating(false); }
  }

  const savedCount = wallet.filter((row) => row.status === 'CLAIMED').length;
  const best = offer?.best;
  const featured = best?.voucher ?? (!cartLines.length ? offer?.featured : null);
  const showTicket = (voucher: PublicVoucherItem, state?: WalletState) => {
    const id = voucher._id;
    const saved = state === 'CLAIMED' || wallet.some((row) => row.voucherId._id === id && row.status === 'CLAIMED');
    const end = Date.parse(voucher.endAt ?? voucher.endDate ?? '');
    const expired = state === 'EXPIRED' || end <= now;
    const inactive = expired || state === 'USED';
    const left = voucher.remainingUses ?? voucher.remainingQuantity;
    const cap = voucher.maxDiscountAmount ?? voucher.maxDiscount ?? 0;
    const minimum = voucher.minOrder ?? voucher.minOrderValue ?? 0;
    const used = voucher.usedCount ?? voucher.usedQuantity ?? 0;
    const limit = voucher.totalQuantity ?? voucher.usageLimit ?? 0;
    const missing = offer?.gaps?.[id] ?? 0;
    const remaining = Math.max(0, Math.ceil((end - now) / 1000));
    const countdown = `${Math.floor(remaining / 3600)}:${String(Math.floor(remaining / 60) % 60).padStart(2, '0')}:${String(remaining % 60).padStart(2, '0')}`;
    return (
      <VoucherTicket key={id || voucher.code} copying={copied === voucher.code} className={inactive ? 'opacity-75' : ''}>
        <div className={`av-wallet-stub flex min-w-0 flex-col items-center justify-center gap-2 px-1.5 py-4 text-center ${voucher.type === 'fixed' ? 'av-wallet-stub-dark' : 'text-[var(--accent)]'}`}>
          <span className="text-[10px] uppercase tracking-widest">{voucher.type === 'freeship' ? 'Vận chuyển' : 'Giảm giá'}</span>
          <strong className="max-w-full break-words font-serif text-xl leading-tight sm:text-3xl">{label(voucher)}</strong>
        </div>
        <div className="min-w-0 space-y-2 p-3 sm:p-5">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-semibold text-[var(--accent)]">
            {inactive ? (state === 'USED' ? 'ĐÃ DÙNG' : 'HẾT HẠN') : (
              <>{saved && <span>Đã lưu</span>}{(offer?.eligible[id] ?? 0) > 0 && <span>Có thể dùng</span>}
                {missing > 0 && <span>Chưa đủ điều kiện · Thiếu {formatCurrency(missing)}</span>}
                {left !== undefined && left > 0 && left <= 10 && <span>Sắp hết · Còn {left} lượt</span>}</>
            )}
          </div>
          <h3 className="font-serif text-xl leading-tight sm:text-2xl">{voucher.title || voucher.name || voucher.code}</h3>
          {voucher.description && <p className="text-sm text-[var(--text-secondary)]">{voucher.description}</p>}
          <p className="text-xs text-[var(--text-secondary)]">
            {minimum > 0 ? `Đơn từ ${formatCurrency(minimum)}` : 'Không yêu cầu giá trị đơn tối thiểu'}
            {cap > 0 && ` · Giảm tối đa ${formatCurrency(cap)}`}
          </p>
          {!!(voucher.categoryNames?.length || voucher.applicableCategories?.length || voucher.applicableProducts?.length) &&
            <p className="text-xs text-[var(--text-secondary)]">Áp dụng cho {voucher.categoryNames?.join(', ') || 'sản phẩm và danh mục được chọn'}.</p>}
          {Number.isFinite(end) && <p className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--text-secondary)]">
            <Clock size={14} aria-hidden="true" />
            <time dateTime={new Date(end).toISOString()}>{dates.format(end)}</time>
            {!inactive && remaining < 86400 && <span className="font-semibold tabular-nums">· Còn {countdown}</span>}
          </p>}
          {limit > 0 && <div>
            <p className="text-xs text-[var(--text-secondary)]">Đã dùng {Math.min(100, Math.round(used * 100 / limit))}%</p>
            <progress className="h-1 w-full accent-[var(--accent)]" value={Math.min(used, limit)} max={limit} aria-label="Tỷ lệ voucher đã dùng" />
          </div>}
          <div className="flex flex-wrap items-center gap-2 border-t border-[var(--border)] pt-2">
            <div className="mr-auto min-w-0">
              <code className="block break-all text-sm font-semibold">{voucher.code}</code>
              <VoucherBarcode code={voucher.code} />
            </div>
            {!inactive && <button type="button" aria-label={`Sao chép mã ${voucher.code}`} onClick={() => void copy(voucher.code)} className={filledButton}>
              {copied === voucher.code ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
              {copied === voucher.code ? 'Đã sao chép' : 'Sao chép'}
            </button>}
          </div>
          {!inactive && <div className="flex flex-wrap gap-2">
            <button type="button" disabled={saving !== null} onClick={() => void toggleSave(voucher, saved)} className={plainButton}>
              {saving === id ? 'Đang xử lý…' : saved ? 'Bỏ lưu' : 'Lưu vào ví'}
            </button>
            <Link to="/cart" onClick={() => rememberPreferredVoucherCode(voucher.code, 'copied')} className={plainButton}>Dùng ngay</Link>
          </div>}
        </div>
      </VoucherTicket>
    );
  };

  const selectFilter = (selected: Filter) => {
    if (selected === 'mine' && !authenticated) { login(); return; }
    if (selected === filter) return;
    window.clearTimeout(pendingFilter.current);
    const switchFilter = () => {
      setItems([]);
      setStatus('loading');
      setFilter(selected);
      setPage(1);
      setLeaving(false);
    };
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || !items.length) {
      switchFilter();
      return;
    }
    previousPositions.current = new Map(Array.from(grid.current?.querySelectorAll<HTMLElement>('[data-ticket-id]') ?? [],
      (node) => [node.dataset.ticketId ?? '', node.getBoundingClientRect()]));
    setLeaving(true);
    pendingFilter.current = window.setTimeout(switchFilter, 150);
  };

  return (
    <main className="min-h-screen bg-[var(--bg-page)] text-[var(--text-primary)]">
      <div className="sr-only" aria-live="polite">{copied && `Đã sao chép mã ${copied}`}</div>
      <header className="border-b border-[var(--border)] bg-[var(--bg-alt)]">
        <div className="mx-auto grid max-w-7xl gap-8 px-5 py-10 sm:px-8 lg:grid-cols-[1.2fr_1fr] lg:items-center lg:py-14">
          <div>
            <h1 className="av-wallet-enter font-serif text-5xl leading-tight sm:text-7xl">Ví ưu đãi</h1>
            <p className="mt-2 text-sm text-[var(--text-secondary)]">Tìm voucher phù hợp và kiểm tra mức tiết kiệm cho giỏ hàng.</p>
            <dl className="mt-6 flex flex-wrap gap-x-6 gap-y-3">
              {[
                ['Voucher công khai', Math.round(catalogCount * countProgress)],
                ['Đã lưu', authenticated ? Math.round(savedCount * countProgress) : '—'],
                ['Có thể tiết kiệm', best ? formatCurrency(Math.round(best.discount * countProgress)) : '—'],
              ].map(([name, value]) => <div key={name} className="flex flex-col-reverse">
                <dt className="text-xs text-[var(--text-secondary)]">{name}</dt>
                <dd className="font-serif text-2xl tabular-nums sm:text-3xl">{value}</dd>
              </div>)}
            </dl>
          </div>
          <form onSubmit={validate} className="rounded-xl border border-[var(--border)] bg-[var(--bg-card)] p-4 sm:p-5">
            <label htmlFor="voucher-wallet-code" className="font-serif text-2xl">Nhập mã</label>
            <div className="mt-3 flex flex-wrap gap-2">
              <input id="voucher-wallet-code" value={input} onChange={(event) => { setInput(event.target.value.toUpperCase()); setValidation(''); }}
                aria-describedby="voucher-validation" maxLength={32} required placeholder="Mã voucher" className="min-h-11 min-w-0 flex-1 rounded border border-[var(--border)] bg-[var(--bg-page)] px-3 font-mono text-sm" />
              <button type="submit" disabled={validating} className={filledButton}>{validating ? 'Đang kiểm tra…' : 'Kiểm tra'}</button>
            </div>
            <p id="voucher-validation" role="status" className="mt-2 text-sm text-[var(--text-secondary)]">{validation}</p>
          </form>
        </div>
      </header>
      <div className="mx-auto max-w-7xl space-y-10 px-5 py-8 sm:px-8 sm:py-12">
        {(featured || offer?.near) && <section aria-labelledby="voucher-featured">
          <h2 id="voucher-featured" className="mb-3 font-serif text-3xl sm:text-4xl">{best ? 'Tiết kiệm nhất cho giỏ hàng của bạn' : featured ? 'Voucher nổi bật' : 'Voucher gần mở khóa'}</h2>
          {best && <p className="mb-3 text-sm font-semibold text-[var(--accent)]">Tiết kiệm {formatCurrency(best.discount)} cho giỏ hiện tại</p>}
          {featured && <div className="max-w-3xl">{showTicket(featured)}</div>}
          {offer?.near && <div className="mt-4 max-w-3xl rounded-lg border border-[var(--border)] p-4">
            <p className="text-sm">Mua thêm <strong>{formatCurrency(offer.near.missing)}</strong> để đủ mức đơn tối thiểu của mã <strong>{offer.near.voucher.code}</strong>.</p>
            <progress className="mt-2 h-2 w-full accent-[var(--accent)]" aria-label="Tiến độ đạt đơn tối thiểu" value={offer.near.minimum - offer.near.missing} max={offer.near.minimum} />
          </div>}
        </section>}
        <section aria-labelledby="voucher-catalog">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="voucher-catalog" className="font-serif text-3xl">Tất cả voucher</h2>
            <Link to="/sale" className="inline-flex items-center gap-1 text-sm underline underline-offset-4">Sản phẩm đang sale <ArrowUpRight size={14} aria-hidden="true" /></Link>
          </div>
          <div aria-label="Loại voucher" role="group" className="mb-4 flex gap-2 overflow-x-auto pb-2">
            {filters.map(([id, name]) => <button key={id} type="button" aria-pressed={filter === id} onClick={() => selectFilter(id)}
              className={`min-h-11 shrink-0 rounded-full border px-4 text-sm ${filter === id ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-contrast)]' : 'border-[var(--border)] bg-[var(--bg-card)]'}`}>{name}</button>)}
          </div>
          {status === 'error' && <p role="alert">Chưa tải được voucher. <button type="button" className="min-h-11 underline" onClick={() => { setStatus('loading'); reload((value) => value + 1); }}>Thử lại</button></p>}
          {status === 'ready' && !items.length && <div><p>Hiện chưa có ưu đãi phù hợp.</p><Link to="/products" className="mt-2 inline-block underline">Về cửa hàng</Link></div>}
          <div ref={grid} className={`grid items-start gap-4 transition-opacity duration-150 lg:grid-cols-2 ${leaving ? 'opacity-0' : 'opacity-100'}`}>
            {items.map((voucher, index) => <div key={voucher._id} data-ticket-id={voucher._id}>
              <div className="av-wallet-enter" style={{ animationDelay: `${Math.min(index, 11) * 60}ms` }}>{showTicket(voucher)}</div>
            </div>)}
            {status === 'loading' && Array.from({ length: 2 }, (_, index) => <VoucherTicket key={index}>
              <div className="av-wallet-stub min-h-44" /><div className="m-4 h-24 animate-pulse rounded bg-[var(--bg-alt)]" />
            </VoucherTicket>)}
          </div>
          {items.length < total && <button type="button" disabled={status === 'loading'} className={`mt-4 ${plainButton}`} onClick={() => { setStatus('loading'); setPage((value) => value + 1); }}>Tải thêm voucher</button>}
        </section>
        {authenticated && <section aria-labelledby="voucher-wallet">
          <h2 id="voucher-wallet" className="font-serif text-3xl">Ví của tôi</h2>
          <div role="group" aria-label="Trạng thái voucher" className="my-3 flex flex-wrap gap-2">
            {walletTabs.map(([id, name]) => <button key={id} type="button" onClick={() => setTab(id)} aria-pressed={tab === id} className={tab === id ? filledButton : plainButton}>{name}</button>)}
          </div>
          <div className="grid gap-4 lg:grid-cols-2">{wallet.filter((item) => item.status === tab).map((item) => showTicket(item.voucherId, item.status))}</div>
          {!wallet.some((item) => item.status === tab) && <p className="text-sm text-[var(--text-secondary)]">Chưa có voucher trong mục này.</p>}
        </section>}
        <section aria-labelledby="voucher-guide" className="border-t border-[var(--border)] pt-5">
          <h2 id="voucher-guide" className="font-serif text-3xl">Cách dùng voucher</h2>
          <ol className="my-3 list-decimal space-y-1 pl-5 text-sm">
            <li>Chọn voucher phù hợp với đơn hàng.</li><li>Sao chép hoặc lưu mã vào ví.</li>
            <li>Nhập mã trong giỏ hàng và bấm Áp dụng.</li>
          </ol>
          <details className="rounded border border-[var(--border)] p-3">
            <summary className="cursor-pointer text-sm font-semibold">Điều khoản sử dụng</summary>
            <p className="mt-2 text-sm text-[var(--text-secondary)]">Mỗi mã có thời hạn, lượt dùng và điều kiện riêng trên vé. Khả năng kết hợp ưu đãi và số tiền giảm được kiểm tra lại khi thanh toán.</p>
          </details>
        </section>
      </div>
    </main>
  );
}
