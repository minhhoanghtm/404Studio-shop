import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowUpRight,
  Bookmark,
  BookmarkCheck,
  Check,
  ChevronDown,
  Clock,
  Copy,
  CreditCard,
  Percent,
  Scissors,
  ShoppingBag,
  Sparkles,
  Tag,
  Ticket,
} from 'lucide-react';
import { vouchersApi, ordersApi, type PublicVoucherItem } from '@/shared/api';
import { api } from '@/shared/api/client';
import { useAuthStore } from '@/shared/stores/useAuthStore';
import { useCartStore } from '@/shared/stores/useCartStore';
import { useToastStore } from '@/shared/stores/useToastStore';
import { ProductCard } from '@/shared/components/ProductCard';
import { adaptBackendProduct } from '@/shared/utils/productAdapter';
import { formatCurrency } from '@/shared/utils/formatters';
import { rememberPreferredVoucherCode } from '@/shared/utils/voucherStorage';
import { Product } from '@/shared/types';
import { formatShortVoucherValue, VoucherBarcode, WalletCard } from './VoucherTicket';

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

interface EligibleProductItem {
  product: Product;
  priceAfterVoucher: number;
  voucherDiscount: number;
}

const FILTERS: [Filter, string][] = [
  ['all', 'Tất cả'],
  ['freeship', 'Freeship'],
  ['percent', 'Giảm %'],
  ['fixed', 'Giảm tiền'],
  ['ending', 'Sắp hết hạn'],
  ['mine', 'Của tôi'],
];

const BASE_ROTATIONS = [-1.4, 1.2, -0.8, 1.5, 0];

const dateFmt = new Intl.DateTimeFormat('vi-VN', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  timeZone: 'Asia/Ho_Chi_Minh',
});
const timeFmt = new Intl.DateTimeFormat('vi-VN', {
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
  timeZone: 'Asia/Ho_Chi_Minh',
});

const formatExpiryLine = (ts: number) => {
  if (!Number.isFinite(ts)) return 'Không giới hạn thời hạn';
  const d = new Date(ts);
  return `Hết hạn ${dateFmt.format(d)} lúc ${timeFmt.format(d)}`;
};

const getErrMsg = (error: unknown, fallback: string) =>
  error instanceof Error && error.message ? error.message : fallback;

const dotColorFor = (type?: string) =>
  type === 'freeship' ? 'bg-[#3B4C39]' : type === 'fixed' ? 'bg-[#1A1A17]' : 'bg-[#C69E52]';

export function VouchersPage() {
  const navigate = useNavigate();
  const authenticated = useAuthStore((s) => s.isAuthenticated);
  const cart = useCartStore((s) => s.items);
  const cartLines = useMemo(
    () => cart.map((item) => ({ product_id: item.productId, variant_id: item.variantId, quantity: item.quantity })),
    [cart]
  );
  const addToast = useToastStore((s) => s.addToast);

  // Data state
  const [items, setItems] = useState<PublicVoucherItem[]>([]);
  const [wallet, setWallet] = useState<WalletEntry[]>([]);
  const [offer, setOffer] = useState<CartOffers | null>(null);
  const [catalogCount, setCatalogCount] = useState(0);
  const [total, setTotal] = useState(0);
  const [filter, setFilter] = useState<Filter>('all');
  const [page, setPage] = useState(1);
  const [revision, reload] = useState(0);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');

  // Wallet deck & selection state
  const [deckIds, setDeckIds] = useState<string[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mobileOpenId, setMobileOpenId] = useState<string | null>(null);
  const [slidInId, setSlidInId] = useState<string | null>(null);
  const [injectedVouchers, setInjectedVouchers] = useState<Record<string, PublicVoucherItem>>({});

  // Hero code slot
  const [input, setInput] = useState('');
  const [validation, setValidation] = useState<{ text: string; ok: boolean } | null>(null);
  const [validating, setValidating] = useState(false);
  const [slotShake, setSlotShake] = useState(false);

  // Detail & copy/save state
  const [copied, setCopied] = useState('');
  const [saving, setSaving] = useState<string | null>(null);
  const [eligibleProducts, setEligibleProducts] = useState<EligibleProductItem[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(false);
  const [now, setNow] = useState(Date.now);
  const [countProgress, setCountProgress] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const [howDrawn, setHowDrawn] = useState(false);

  const walletSectionRef = useRef<HTMLElement>(null);
  const howSectionRef = useRef<HTMLElement>(null);
  const pendingFilterRef = useRef<number | undefined>(undefined);
  const filterTabsRef = useRef<HTMLDivElement>(null);
  const [underlineStyle, setUnderlineStyle] = useState<{ left: number; width: number }>({ left: 0, width: 0 });

  useEffect(() => () => window.clearTimeout(pendingFilterRef.current), []);

  // Count-up animation for hero KPIs
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setCountProgress(1);
      return;
    }
    let frame = 0;
    let start = 0;
    const tick = (t: number) => {
      start ||= t;
      const p = Math.min(1, (t - start) / 500);
      setCountProgress(p);
      if (p < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);

  // Draw connecting line in "Cách dùng" when scrolled into view
  useEffect(() => {
    const el = howSectionRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setHowDrawn(true);
      return;
    }
    const obs = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setHowDrawn(true);
          obs.disconnect();
        }
      },
      { threshold: 0.25 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  // Fetch public / filtered vouchers
  useEffect(() => {
    let active = true;
    const query = new URLSearchParams({ page: String(page), limit: '12' });
    if (filter === 'mine') query.set('scope', 'mine');
    else if (filter === 'ending') query.set('sort', 'ending');
    else if (filter !== 'all') query.set('type', filter);

    api
      .get<{ data: PublicVoucherItem[]; pagination: { total: number } }>(`/vouchers?${query}`)
      .then((res) => {
        if (!active) return;
        const nextRows = Array.isArray(res.data) ? res.data : [];
        setItems((current) =>
          page === 1
            ? nextRows
            : [...current, ...nextRows.filter((row) => !current.some((old) => old._id === row._id))]
        );
        const t = Number(res.pagination?.total ?? nextRows.length);
        setTotal(t);
        if (filter === 'all') setCatalogCount(t);
        setStatus('ready');
      })
      .catch(() => {
        if (active) setStatus('error');
      });

    return () => {
      active = false;
    };
  }, [filter, page, revision]);

  // Fetch user wallet + best-for-cart
  useEffect(() => {
    let active = true;
    if (authenticated) {
      api
        .get<{ data: WalletEntry[] }>('/me/vouchers')
        .then(({ data }) => {
          if (active) setWallet(Array.isArray(data) ? data : []);
        })
        .catch(() => {
          if (active) setWallet([]);
        });
    } else {
      setWallet([]);
    }

    const query = new URLSearchParams({ items: JSON.stringify(cartLines) });
    api
      .get<{ data: CartOffers }>(`/vouchers/best-for-cart?${query}`)
      .then(({ data }) => {
        if (active) setOffer(data);
      })
      .catch(() => {
        if (active) setOffer(null);
      });

    return () => {
      active = false;
    };
  }, [authenticated, cartLines, revision]);

  // Live 1s clock for <24h countdown
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(''), 1500);
    return () => window.clearTimeout(timer);
  }, [copied]);

  // Sliding underline for filter chips
  useEffect(() => {
    const container = filterTabsRef.current;
    if (!container) return;
    const activeBtn = container.querySelector<HTMLButtonElement>(`[data-filter="${filter}"]`);
    if (activeBtn) {
      setUnderlineStyle({ left: activeBtn.offsetLeft, width: activeBtn.offsetWidth });
    }
  }, [filter, catalogCount]);

  // Merge catalog + wallet + injected vouchers into a lookup map
  const allVoucherMap = useMemo(() => {
    const map = new Map<string, PublicVoucherItem>();
    for (const v of items) map.set(v._id, v);
    for (const w of wallet) {
      if (w.voucherId?._id && !map.has(w.voucherId._id)) map.set(w.voucherId._id, w.voucherId);
    }
    if (offer?.best?.voucher?._id) map.set(offer.best.voucher._id, offer.best.voucher);
    if (offer?.featured?._id) map.set(offer.featured._id, offer.featured);
    Object.values(injectedVouchers).forEach((v) => map.set(v._id, v));
    return map;
  }, [items, wallet, offer, injectedVouchers]);

  const walletStateById = useMemo(() => {
    const map = new Map<string, WalletState>();
    for (const entry of wallet) {
      if (entry.voucherId?._id) map.set(entry.voucherId._id, entry.status);
    }
    return map;
  }, [wallet]);

  // Build default priority order for the 5-card wallet
  const prioritizedIds = useMemo(() => {
    const candidates = Array.from(allVoucherMap.values());
    const bestId = offer?.best?.voucher?._id;
    const featuredId = offer?.featured?._id;

    const scoreOf = (v: PublicVoucherItem) => {
      const wState = walletStateById.get(v._id);
      const endMs = Date.parse(v.endAt ?? v.endDate ?? '');
      const expired = wState === 'EXPIRED' || (Number.isFinite(endMs) && endMs <= now);
      const inactive = expired || wState === 'USED';
      if (inactive) return -100;
      if (v._id === bestId) return 1000;
      if (v._id === featuredId && !bestId) return 900;
      if ((offer?.eligible?.[v._id] ?? 0) > 0) return 500 + (offer?.eligible?.[v._id] ?? 0) / 1000;
      if (wState === 'CLAIMED') return 200;
      return 50;
    };

    return candidates
      .sort((a, b) => scoreOf(b) - scoreOf(a))
      .slice(0, 5)
      .map((v) => v._id);
  }, [allVoucherMap, offer, walletStateById, now]);

  // Keep deckIds initialized & updated when prioritizedIds arrive
  useEffect(() => {
    if (!prioritizedIds.length) return;
    setDeckIds((prev) => {
      if (!prev.length) return prioritizedIds;
      const validPrev = prev.filter((id) => allVoucherMap.has(id));
      const extras = prioritizedIds.filter((id) => !validPrev.includes(id));
      return [...validPrev, ...extras].slice(0, 5);
    });
  }, [prioritizedIds, allVoucherMap]);

  // Default selectedId to top card of deck
  useEffect(() => {
    if (!selectedId && deckIds.length > 0) {
      setSelectedId(deckIds[0]);
    } else if (selectedId && !allVoucherMap.has(selectedId) && deckIds.length > 0) {
      setSelectedId(deckIds[0]);
    }
  }, [deckIds, selectedId, allVoucherMap]);

  const deckVouchers = useMemo(
    () => deckIds.map((id) => allVoucherMap.get(id)).filter((v): v is PublicVoucherItem => Boolean(v)),
    [deckIds, allVoucherMap]
  );

  // Pull a card to the front/top of the stacked wallet
  const pullCardToTop = useCallback((id: string, isSlideIn = false) => {
    setSelectedId(id);
    setDeckIds((prev) => {
      const rest = prev.filter((x) => x !== id);
      return [id, ...rest].slice(0, 5);
    });
    if (isSlideIn) {
      setSlidInId(id);
      window.setTimeout(() => setSlidInId((curr) => (curr === id ? null : curr)), 700);
    }
  }, []);

  const selectedVoucher = useMemo(
    () => (selectedId ? allVoucherMap.get(selectedId) ?? deckVouchers[0] ?? null : deckVouchers[0] ?? null),
    [selectedId, allVoucherMap, deckVouchers]
  );

  // Fetch eligible products when selected voucher changes (desktop or mobile open)
  const activeDetailId = selectedVoucher?._id || mobileOpenId || null;
  useEffect(() => {
    if (!activeDetailId) {
      setEligibleProducts([]);
      return;
    }
    let active = true;
    setLoadingProducts(true);
    vouchersApi
      .getEligibleProducts(activeDetailId)
      .then((res) => {
        if (!active) return;
        const list = Array.isArray(res?.data?.products) ? res.data.products : [];
        const mapped: EligibleProductItem[] = list.slice(0, 6).map((raw: any) => ({
          product: adaptBackendProduct(raw),
          priceAfterVoucher: Number(raw.priceAfterVoucher ?? raw.new_price ?? 0),
          voucherDiscount: Number(raw.voucherDiscount ?? 0),
        }));
        setEligibleProducts(mapped);
      })
      .catch(() => {
        if (active) setEligibleProducts([]);
      })
      .finally(() => {
        if (active) setLoadingProducts(false);
      });
    return () => {
      active = false;
    };
  }, [activeDetailId]);

  const login = () => navigate('/login?redirect=%2Fvouchers');

  async function copyCode(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      rememberPreferredVoucherCode(code, 'copied');
      setCopied(code);
      addToast(`Đã sao chép mã ${code}`, 'success');
    } catch {
      addToast('Không sao chép được. Bạn có thể chọn và sao chép mã trên thẻ.', 'error');
    }
  }

  async function toggleSave(voucher: PublicVoucherItem, saved: boolean) {
    if (!authenticated) {
      addToast('Vui lòng đăng nhập để lưu voucher vào ví', 'info');
      login();
      return;
    }
    setSaving(voucher._id);
    try {
      const url = `/vouchers/${encodeURIComponent(voucher._id)}/save`;
      if (saved) await api.delete(url);
      else await api.post(url, {});
      addToast(saved ? 'Đã bỏ lưu voucher' : `Đã lưu mã ${voucher.code} vào ví`, 'success');
      reload((v) => v + 1);
    } catch (error) {
      addToast(getErrMsg(error, 'Không cập nhật được ví ưu đãi.'), 'error');
    } finally {
      setSaving(null);
    }
  }

  async function handleValidateCode(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const code = input.trim().toUpperCase();
    if (!code || validating) return;
    setValidation(null);
    setValidating(true);

    try {
      let matchedVoucher: PublicVoucherItem | undefined = Array.from(allVoucherMap.values()).find(
        (v) => v.code?.toUpperCase() === code
      );

      if (cartLines.length > 0) {
        const { data } = await ordersApi.quote({ items: cartLines, voucher_code: code });
        if (!matchedVoucher) {
          const valRes = await vouchersApi.applyVoucher(code, 0).catch(() => null);
          const d: any = valRes?.data;
          if (d?.voucherId) {
            matchedVoucher = {
              _id: String(d.voucherId),
              code: d.code || code,
              name: d.code || code,
              type: d.voucherType === 'shipping' ? 'freeship' : d.discountType === 'percentage' ? 'percent' : 'fixed',
              discountType: d.discountType || 'fixed',
              discountValue: d.discountValue ?? 0,
              voucherType: d.voucherType || 'order',
              maxDiscountAmount: d.maxDiscountAmount ?? 0,
              minOrderValue: d.minOrderValue ?? 0,
            };
          }
        }
        setValidation({
          ok: true,
          text: `Đã thêm vào ví · Tiết kiệm ${formatCurrency(data?.discount ?? 0)} cho giỏ hiện tại.`,
        });
      } else {
        const res = await vouchersApi.applyVoucher(code, 0);
        if (!matchedVoucher && res?.data?.voucherId) {
          const d: any = res.data;
          matchedVoucher = {
            _id: String(d.voucherId),
            code: d.code || code,
            name: d.code || code,
            type: d.voucherType === 'shipping' ? 'freeship' : d.discountType === 'percentage' ? 'percent' : 'fixed',
            discountType: d.discountType || 'fixed',
            discountValue: d.discountValue ?? 0,
            voucherType: d.voucherType || 'order',
            maxDiscountAmount: d.maxDiscountAmount ?? 0,
            minOrderValue: d.minOrderValue ?? 0,
          };
        }
        setValidation({
          ok: true,
          text: 'Đã thêm vào ví. Thêm sản phẩm vào giỏ để xem mức tiết kiệm.',
        });
      }

      if (matchedVoucher?._id) {
        setInjectedVouchers((prev) => ({ ...prev, [matchedVoucher!._id]: matchedVoucher! }));
        pullCardToTop(matchedVoucher._id, true);
        setMobileOpenId(matchedVoucher._id);
      }
      rememberPreferredVoucherCode(code, 'copied');
      addToast(`Đã thêm vào ví: ${code}`, 'success');
    } catch (error) {
      setValidation({ ok: false, text: getErrMsg(error, 'Mã không hợp lệ hoặc đã hết hạn.') });
      setSlotShake(true);
      window.setTimeout(() => setSlotShake(false), 400);
    } finally {
      setValidating(false);
    }
  }

  const selectFilter = (nextFilter: Filter) => {
    if (nextFilter === 'mine' && !authenticated) {
      login();
      return;
    }
    if (nextFilter === filter) return;
    window.clearTimeout(pendingFilterRef.current);
    const apply = () => {
      setItems([]);
      setStatus('loading');
      setFilter(nextFilter);
      setPage(1);
      setLeaving(false);
    };
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || !items.length) {
      apply();
      return;
    }
    setLeaving(true);
    pendingFilterRef.current = window.setTimeout(apply, 150);
  };

  const savedCount = wallet.filter((w) => w.status === 'CLAIMED').length;
  const best = offer?.best ?? null;

  const getVoucherMeta = (v: PublicVoucherItem) => {
    const wState = walletStateById.get(v._id);
    const isSaved = wState === 'CLAIMED';
    const isUsed = wState === 'USED';
    const endMs = Date.parse(v.endAt ?? v.endDate ?? '');
    const isExpired = wState === 'EXPIRED' || (Number.isFinite(endMs) && endMs <= now);
    const inactive = isExpired || isUsed;
    const remainingUses = v.remainingUses ?? v.remainingQuantity;
    const limit = v.totalQuantity ?? v.usageLimit ?? 0;
    const used = v.usedCount ?? v.usedQuantity ?? 0;
    const minimum = v.minOrder ?? v.minOrderValue ?? 0;
    const cap = v.maxDiscountAmount ?? v.maxDiscount ?? 0;
    const missing = offer?.gaps?.[v._id] ?? 0;
    const secsLeft = Number.isFinite(endMs) ? Math.max(0, Math.ceil((endMs - now) / 1000)) : Infinity;
    const countdown = Number.isFinite(secsLeft)
      ? `${String(Math.floor(secsLeft / 3600)).padStart(2, '0')}:${String(Math.floor(secsLeft / 60) % 60).padStart(
          2,
          '0'
        )}:${String(secsLeft % 60).padStart(2, '0')}`
      : '';
    return { isSaved, isUsed, isExpired, inactive, remainingUses, limit, used, minimum, cap, missing, endMs, secsLeft, countdown };
  };

  const handleCardKeyDown = (idx: number, e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
      e.preventDefault();
      const next = deckVouchers[(idx + 1) % deckVouchers.length];
      if (next) pullCardToTop(next._id);
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const prev = deckVouchers[(idx - 1 + deckVouchers.length) % deckVouchers.length];
      if (prev) pullCardToTop(prev._id);
    } else if (e.key === 'Enter' && selectedVoucher) {
      e.preventDefault();
      rememberPreferredVoucherCode(selectedVoucher.code, 'copied');
      navigate('/cart');
    }
  };

  const renderDetailPanel = (voucher: PublicVoucherItem) => {
    const meta = getVoucherMeta(voucher);
    const shortVal = formatShortVoucherValue(voucher);
    const isCopyingThis = copied === voucher.code;

    return (
      <div
        key={voucher._id}
        className="av-detail-fade rounded-2xl border border-[var(--border)] bg-[var(--bg-card)] p-5 sm:p-7 shadow-sm space-y-6"
      >
        {/* Title & Value */}
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--border)] pb-5">
          <div className="space-y-1.5">
            <span className="inline-block font-mono text-[10px] uppercase tracking-[0.22em] text-[var(--accent)] font-semibold">
              {voucher.type === 'freeship' ? 'ƯU ĐÃI VẬN CHUYỂN' : voucher.type === 'fixed' ? 'ĐẶC QUYỀN GIẢM TRỰC TIẾP' : 'ƯU ĐÃI PHẦN TRĂM'}
            </span>
            <h2 className="font-serif text-2xl sm:text-3xl text-[var(--text-primary)] leading-tight">
              {voucher.title || voucher.name || voucher.code}
            </h2>
            {voucher.description && (
              <p className="text-sm text-[var(--text-secondary)] leading-relaxed">{voucher.description}</p>
            )}
          </div>
          <div className="text-right shrink-0">
            <span className="font-serif text-3xl sm:text-4xl font-light text-[var(--text-primary)]">{shortVal}</span>
          </div>
        </div>

        {/* Conditions with SVG icons */}
        <ul className="space-y-2.5 text-sm text-[var(--text-secondary)]">
          <li className="flex items-center gap-2.5">
            <ShoppingBag className="w-4 h-4 text-[var(--accent)] shrink-0" aria-hidden="true" />
            <span>
              {meta.minimum > 0 ? `Đơn tối thiểu ${formatCurrency(meta.minimum)}` : 'Không yêu cầu giá trị đơn tối thiểu'}
            </span>
          </li>
          {meta.cap > 0 && (
            <li className="flex items-center gap-2.5">
              <Percent className="w-4 h-4 text-[var(--accent)] shrink-0" aria-hidden="true" />
              <span>Giảm tối đa {formatCurrency(meta.cap)}</span>
            </li>
          )}
          <li className="flex items-center gap-2.5">
            <Tag className="w-4 h-4 text-[var(--accent)] shrink-0" aria-hidden="true" />
            <span>
              {voucher.categoryNames?.length
                ? `Áp dụng cho: ${voucher.categoryNames.join(', ')}`
                : voucher.applicableCategories?.length || voucher.applicableProducts?.length
                  ? 'Áp dụng cho sản phẩm và danh mục được chọn'
                  : 'Áp dụng cho toàn bộ bộ sưu tập hiện hành'}
            </span>
          </li>
          {Number.isFinite(meta.endMs) && (
            <li className="flex flex-wrap items-center gap-2.5">
              <Clock className="w-4 h-4 text-[var(--accent)] shrink-0" aria-hidden="true" />
              <time dateTime={new Date(meta.endMs).toISOString()}>{formatExpiryLine(meta.endMs)}</time>
              {!meta.inactive && meta.secsLeft < 86400 && (
                <span className="rounded bg-amber-500/15 px-2 py-0.5 font-mono text-xs font-semibold text-[var(--accent)] tabular-nums">
                  Còn {meta.countdown}
                </span>
              )}
            </li>
          )}
        </ul>

        {/* Real usage progress bar ONLY when usageLimit > 0 */}
        {meta.limit > 0 && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
              <span>Lượt sử dụng thực tế</span>
              <span className="font-mono font-medium tabular-nums">
                Đã có {Math.min(meta.used, meta.limit)}/{meta.limit} lượt
              </span>
            </div>
            <progress
              className="h-1.5 w-full overflow-hidden rounded-full accent-[var(--accent)]"
              value={Math.min(meta.used, meta.limit)}
              max={meta.limit}
              aria-label="Lượt sử dụng voucher"
            />
          </div>
        )}

        {/* Code block with tear-off stub + barcode */}
        <div
          data-copying={isCopyingThis}
          className="av-detail-tear-box grid grid-cols-[76px_1fr] overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--bg-alt)]"
        >
          <div className="av-detail-tear-stub flex flex-col items-center justify-center border-r border-dashed border-[var(--border)] bg-[var(--bg-page)] p-2 text-[var(--accent)]">
            <Scissors className="w-4 h-4 opacity-70" aria-hidden="true" />
            <span className="mt-1 font-mono text-[9px] uppercase tracking-widest opacity-70">ATELIER</span>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="min-w-0">
              <span className="block font-mono text-[10px] uppercase tracking-widest text-[var(--text-muted)]">
                Mã ưu đãi
              </span>
              <code className="block font-mono text-lg sm:text-xl font-semibold tracking-[0.18em] text-[var(--text-primary)] break-all">
                {voucher.code}
              </code>
              <VoucherBarcode code={voucher.code} className="mt-1 text-[var(--text-primary)]" />
            </div>
          </div>
        </div>

        {/* Actions: 1 primary CTA + 2 compact icon buttons */}
        {!meta.inactive ? (
          <div className="flex flex-wrap items-center gap-3">
            <Link
              to="/cart"
              onClick={() => rememberPreferredVoucherCode(voucher.code, 'copied')}
              className="inline-flex min-h-11 flex-1 min-w-[140px] items-center justify-center gap-2 rounded-full bg-[var(--inverse-bg)] px-5 py-2.5 font-mono text-xs font-semibold uppercase tracking-[0.14em] text-[var(--inverse-text)] hover:bg-[var(--accent)] hover:text-[var(--accent-contrast)] transition-colors whitespace-nowrap"
            >
              <span>Dùng ngay</span>
              <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
            </Link>

            <button
              type="button"
              onClick={() => void copyCode(voucher.code)}
              aria-label={`Sao chép mã ${voucher.code}`}
              title="Sao chép mã"
              className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--bg-page)] px-4 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent)] transition-colors cursor-pointer"
            >
              {isCopyingThis ? <Check className="w-4 h-4 text-emerald-600" aria-hidden="true" /> : <Copy className="w-4 h-4" aria-hidden="true" />}
              <span>{isCopyingThis ? 'Đã sao chép ✓' : 'Sao chép'}</span>
            </button>

            <button
              type="button"
              disabled={saving !== null}
              onClick={() => void toggleSave(voucher, meta.isSaved)}
              aria-label={meta.isSaved ? 'Bỏ lưu voucher' : 'Lưu vào ví'}
              title={meta.isSaved ? 'Đã lưu trong ví' : 'Lưu vào ví'}
              className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border px-3.5 text-xs font-medium transition-colors cursor-pointer ${
                meta.isSaved
                  ? 'border-[var(--accent)] bg-[var(--accent)]/12 text-[var(--accent)]'
                  : 'border-[var(--border)] bg-[var(--bg-page)] text-[var(--text-primary)] hover:border-[var(--accent)]'
              }`}
            >
              {meta.isSaved ? <BookmarkCheck className="w-4 h-4" aria-hidden="true" /> : <Bookmark className="w-4 h-4" aria-hidden="true" />}
              <span className="sr-only sm:not-sr-only sm:ml-1.5">
                {saving === voucher._id ? 'Đang lưu…' : meta.isSaved ? 'Đã lưu' : 'Lưu vào ví'}
              </span>
            </button>
          </div>
        ) : (
          <p className="rounded-lg border border-[var(--border)] bg-[var(--bg-alt)] px-4 py-3 text-xs font-mono uppercase tracking-wider text-[var(--text-muted)]">
            {meta.isUsed ? 'Voucher này đã được sử dụng.' : 'Voucher này đã hết hạn sử dụng.'}
          </p>
        )}

        {/* "Mua gì để dùng" — eligible products carousel (hidden if empty) */}
        {!loadingProducts && eligibleProducts.length > 0 && (
          <div className="space-y-3 border-t border-[var(--border)] pt-5">
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-xl text-[var(--text-primary)]">Mua gì để dùng</h3>
              <Link
                to="/products"
                className="inline-flex items-center gap-1 text-xs font-mono uppercase tracking-wider text-[var(--text-secondary)] hover:text-[var(--accent)]"
              >
                <span>Xem thêm</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </Link>
            </div>
            <div className="flex gap-4 overflow-x-auto pb-2 snap-x snap-mandatory touch-pan-x no-scrollbar">
              {eligibleProducts.map(({ product, priceAfterVoucher, voucherDiscount }) => (
                <div key={product.id} className="w-[180px] sm:w-[205px] shrink-0 snap-start space-y-1.5">
                  <ProductCard product={product} />
                  {voucherDiscount > 0 && (
                    <div className="px-1 flex items-center justify-between text-[11px] font-mono">
                      <span className="text-[var(--text-muted)]">Sau voucher:</span>
                      <span className="font-semibold text-[var(--accent)] tabular-nums">
                        {formatCurrency(priceAfterVoucher)}
                      </span>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  };

  const stackOffsetPx = 68;
  const deckHeightPx = deckVouchers.length > 0 ? 250 + (deckVouchers.length - 1) * stackOffsetPx : 260;

  return (
    <main className="min-h-screen bg-[var(--bg-page)] text-[var(--text-primary)] overflow-x-clip">
      <div className="sr-only" aria-live="polite">
        {copied ? `Đã sao chép mã ${copied}` : validation?.text || ''}
      </div>

      {/* A. HERO (~45vh) — Warm Dark Luxury */}
      <header className="relative overflow-hidden bg-[#151412] text-[#FAF8F3] border-b border-white/10">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-40"
          style={{
            background:
              'radial-gradient(60% 80% at 82% 20%, rgba(198,158,82,0.16) 0%, transparent 70%)',
          }}
        />
        <div className="relative mx-auto grid max-w-7xl gap-8 px-5 py-10 sm:px-8 lg:min-h-[42svh] lg:grid-cols-[1.2fr_1fr] lg:items-center lg:py-12">
          <div className="space-y-4">
            <span className="inline-block font-mono text-[10px] uppercase tracking-[0.26em] text-[#D4AF37]">
              ATELIER PRIVILEGE WALLET
            </span>
            <h1 className="av-wallet-enter font-serif font-light text-4xl sm:text-6xl lg:text-7xl leading-[1.06] tracking-tight text-[#FAF8F3]">
              Ví ưu đãi
            </h1>
            <p className="max-w-xl text-sm text-[#D6CFC2] leading-relaxed">
              Chọn thẻ ưu đãi trong ví hoặc nhập mã riêng để xem điều kiện và áp dụng trực tiếp vào giỏ hàng.
            </p>

            {/* Real-data KPI strip (no blank "—") */}
            <dl className="flex flex-wrap items-center gap-x-8 gap-y-3 pt-2">
              <div className="flex flex-col-reverse">
                <dt className="text-[11px] font-mono uppercase tracking-wider text-[#A9A091]">
                  Voucher đang có
                </dt>
                <dd className="font-serif text-2xl sm:text-3xl text-[#FAF8F3] tabular-nums">
                  {Math.round(catalogCount * countProgress)}
                </dd>
              </div>

              {authenticated ? (
                <>
                  <div className="flex flex-col-reverse">
                    <dt className="text-[11px] font-mono uppercase tracking-wider text-[#A9A091]">
                      Đã lưu trong ví
                    </dt>
                    <dd className="font-serif text-2xl sm:text-3xl text-[#FAF8F3] tabular-nums">
                      {Math.round(savedCount * countProgress)}
                    </dd>
                  </div>
                  {best && best.discount > 0 && (
                    <div className="flex flex-col-reverse">
                      <dt className="text-[11px] font-mono uppercase tracking-wider text-[#A9A091]">
                        Tiết kiệm được
                      </dt>
                      <dd className="font-serif text-2xl sm:text-3xl text-[#E8C97A] tabular-nums">
                        {formatCurrency(Math.round(best.discount * countProgress))}
                      </dd>
                    </div>
                  )}
                </>
              ) : (
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={login}
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-[#D4AF37]/45 px-4 py-1.5 font-mono text-xs uppercase tracking-wider text-[#E8C97A] hover:bg-[#D4AF37]/15 transition-colors cursor-pointer"
                  >
                    <span>Đăng nhập để lưu voucher</span>
                    <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              )}
            </dl>
          </div>

          {/* Card-slot voucher code input */}
          <form
            onSubmit={handleValidateCode}
            className={`rounded-2xl border border-white/15 bg-white/[0.04] p-5 sm:p-6 backdrop-blur-sm ${
              slotShake ? 'av-wallet-shake' : ''
            }`}
          >
            <label htmlFor="voucher-wallet-code" className="block font-serif text-2xl text-[#FAF8F3]">
              Khe nhập mã ưu đãi
            </label>
            <p className="mt-1 text-xs text-[#B8B1A6]">
              Nhập mã để kiểm tra điều kiện và trượt thẻ vào ví ngay bên dưới.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <input
                id="voucher-wallet-code"
                value={input}
                onChange={(e) => {
                  setInput(e.target.value.toUpperCase());
                  setValidation(null);
                }}
                aria-describedby="voucher-validation"
                maxLength={32}
                required
                placeholder="VD: ATELIER10"
                className="min-h-11 min-w-0 flex-1 rounded-lg border border-white/20 bg-[#1A1815] px-3.5 font-mono text-sm uppercase tracking-wider text-[#FAF8F3] placeholder:text-[#8E867A] focus:border-[#D4AF37] focus:outline-none"
              />
              <button
                type="submit"
                disabled={validating}
                className="inline-flex min-h-11 items-center justify-center rounded-lg bg-[#D4AF37] px-5 font-mono text-xs font-semibold uppercase tracking-[0.14em] text-[#151412] hover:bg-[#E4C25E] transition-colors disabled:opacity-60 cursor-pointer"
              >
                {validating ? 'Đang kiểm…' : 'Kiểm tra'}
              </button>
            </div>
            {validation && (
              <p
                id="voucher-validation"
                role="status"
                className={`mt-2.5 text-xs ${validation.ok ? 'text-emerald-300' : 'text-red-300'}`}
              >
                {validation.text}
              </p>
            )}
          </form>
        </div>
      </header>

      <div className="mx-auto max-w-7xl space-y-14 px-5 py-10 sm:px-8 lg:py-12">
        {/* B & C. WALLET MAIN BLOCK */}
        <section ref={walletSectionRef} aria-label="Ví thẻ ưu đãi" className="space-y-6">
          {/* Unlock progress bar when cart is near a threshold */}
          {offer?.near && (
            <div className="rounded-xl border border-[var(--border)] bg-[var(--bg-card)] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <p>
                  Mua thêm <strong>{formatCurrency(offer.near.missing)}</strong> để mở khóa voucher{' '}
                  <strong className="font-mono text-[var(--accent)]">{offer.near.voucher.code}</strong>
                </p>
                <span className="font-mono text-xs text-[var(--text-muted)] tabular-nums">
                  {Math.min(100, Math.round(((offer.near.minimum - offer.near.missing) / Math.max(1, offer.near.minimum)) * 100))}%
                </span>
              </div>
              <progress
                className="mt-2 h-2 w-full overflow-hidden rounded-full accent-[var(--accent)]"
                aria-label="Tiến độ đạt đơn tối thiểu"
                value={Math.max(0, offer.near.minimum - offer.near.missing)}
                max={Math.max(1, offer.near.minimum)}
              />
            </div>
          )}

          {/* G. Loading / Empty / Error States */}
          {status === 'loading' && deckVouchers.length === 0 && (
            <div className="grid gap-8 md:grid-cols-[minmax(320px,430px)_1fr]">
              <div className="aspect-[1.586/1] w-full animate-pulse rounded-2xl bg-[var(--bg-alt)] border border-[var(--border)]" />
              <div className="h-80 animate-pulse rounded-2xl bg-[var(--bg-alt)] border border-[var(--border)]" />
            </div>
          )}

          {status === 'error' && deckVouchers.length === 0 && (
            <div role="alert" className="rounded-2xl border border-dashed border-[var(--border)] p-8 text-center space-y-3">
              <p className="text-sm text-[var(--text-secondary)]">Chưa tải được danh sách ưu đãi lúc này.</p>
              <button
                type="button"
                onClick={() => {
                  setStatus('loading');
                  reload((v) => v + 1);
                }}
                className="inline-flex min-h-11 items-center rounded-full border border-[var(--border)] px-5 text-xs font-mono uppercase tracking-wider hover:border-[var(--accent)] cursor-pointer"
              >
                Thử lại
              </button>
            </div>
          )}

          {status === 'ready' && deckVouchers.length === 0 && (
            <div className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--bg-alt)]/50 p-10 text-center space-y-3">
              <Ticket className="mx-auto h-8 w-8 text-[var(--text-muted)]" aria-hidden="true" />
              <p className="font-serif text-2xl text-[var(--text-primary)]">Chưa có ưu đãi lúc này</p>
              <p className="text-sm text-[var(--text-secondary)]">
                Các đặc quyền mới sẽ xuất hiện tại đây khi có chương trình.
              </p>
              <Link
                to="/products"
                className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[var(--inverse-bg)] px-6 text-xs font-mono uppercase tracking-wider text-[var(--inverse-text)]"
              >
                <span>Về cửa hàng</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          )}

          {/* Desktop 2-col wallet + Mobile accordion */}
          {deckVouchers.length > 0 && (
            <>
              {/* Desktop (md+) */}
              <div className="hidden md:grid md:grid-cols-[minmax(320px,410px)_minmax(0,1fr)] md:items-start gap-8 lg:gap-12">
                {/* Left sticky stacked cards */}
                <div className="md:sticky md:top-24 space-y-3">
                  <div className="flex items-center justify-between text-xs font-mono uppercase tracking-wider text-[var(--text-muted)]">
                    <span>Ví thẻ ({deckVouchers.length} ưu đãi hàng đầu)</span>
                    <span>Phím ↑ ↓ chọn</span>
                  </div>
                  <div className="relative" style={{ height: `${deckHeightPx}px` }}>
                    {deckVouchers.map((voucher, idx) => {
                      const meta = getVoucherMeta(voucher);
                      const isFront = selectedVoucher?._id === voucher._id || idx === 0;
                      // Render back cards higher (smaller top) and front card at bottom of stack so each back card shows ~30% top strip
                      const visualOrder = deckVouchers.length - 1 - idx;
                      const topPx = visualOrder * stackOffsetPx;
                      const rot = isFront ? 0 : BASE_ROTATIONS[idx % BASE_ROTATIONS.length];
                      return (
                        <div
                          key={voucher._id}
                          style={{
                            position: 'absolute',
                            left: 0,
                            right: 0,
                            top: `${topPx}px`,
                            zIndex: isFront ? 30 : 10 + visualOrder,
                            transition: 'top 500ms cubic-bezier(0.22, 1, 0.36, 1)',
                          }}
                        >
                          <WalletCard
                            voucher={voucher}
                            isActive={isFront}
                            isSaved={meta.isSaved}
                            isExpired={meta.isExpired}
                            isUsed={meta.isUsed}
                            missingAmount={meta.missing}
                            remainingUses={meta.remainingUses}
                            baseRotationDeg={rot}
                            dropDelayMs={idx * 90}
                            isNewSlideIn={slidInId === voucher._id}
                            onSelect={() => pullCardToTop(voucher._id)}
                            onKeyDown={(e) => handleCardKeyDown(idx, e)}
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Right detail panel */}
                <div className="min-w-0">{selectedVoucher && renderDetailPanel(selectedVoucher)}</div>
              </div>

              {/* Mobile (<768px): vertical stack with inline accordion details */}
              <div className="space-y-4 md:hidden">
                {deckVouchers.map((voucher, idx) => {
                  const meta = getVoucherMeta(voucher);
                  const isOpen = mobileOpenId === voucher._id;
                  return (
                    <div key={voucher._id} className="space-y-3">
                      <WalletCard
                        voucher={voucher}
                        isActive={isOpen}
                        isSaved={meta.isSaved}
                        isExpired={meta.isExpired}
                        isUsed={meta.isUsed}
                        missingAmount={meta.missing}
                        remainingUses={meta.remainingUses}
                        baseRotationDeg={0}
                        dropDelayMs={idx * 70}
                        isNewSlideIn={slidInId === voucher._id}
                        onSelect={() => setMobileOpenId((curr) => (curr === voucher._id ? null : voucher._id))}
                      />
                      {isOpen && (
                        <div className="pb-16">
                          {renderDetailPanel(voucher)}
                          {!meta.inactive && (
                            <div className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--border)] bg-[var(--bg-page)]/95 p-3 backdrop-blur-md">
                              <Link
                                to="/cart"
                                onClick={() => rememberPreferredVoucherCode(voucher.code, 'copied')}
                                className="flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-[var(--inverse-bg)] font-mono text-xs font-semibold uppercase tracking-[0.16em] text-[var(--inverse-text)]"
                              >
                                <span>Dùng mã {voucher.code} ngay</span>
                                <ArrowUpRight className="w-4 h-4" />
                              </Link>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </section>

        {/* D. ALL VOUCHERS COMPACT LIST — only rendered when total catalog > 5 */}
        {catalogCount > 5 && (
          <section aria-labelledby="voucher-catalog" className="space-y-5 border-t border-[var(--border)] pt-10">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 id="voucher-catalog" className="font-serif text-3xl">
                Tất cả voucher
              </h2>
              <Link
                to="/sale"
                className="inline-flex items-center gap-1 text-xs font-mono uppercase tracking-wider underline underline-offset-4 hover:text-[var(--accent)]"
              >
                <span>Sản phẩm đang sale</span>
                <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
              </Link>
            </div>

            {/* Filter chips with sliding underline */}
            <div
              ref={filterTabsRef}
              role="group"
              aria-label="Lọc theo loại voucher"
              className="relative flex gap-5 overflow-x-auto border-b border-[var(--border)] pb-2.5 no-scrollbar"
            >
              {FILTERS.map(([id, name]) => (
                <button
                  key={id}
                  type="button"
                  data-filter={id}
                  aria-pressed={filter === id}
                  onClick={() => selectFilter(id)}
                  className={`shrink-0 whitespace-nowrap pb-1 text-sm transition-colors cursor-pointer ${
                    filter === id
                      ? 'font-medium text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {name}
                </button>
              ))}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute bottom-0 h-0.5 bg-[var(--accent)] transition-all duration-200"
                style={{ left: `${underlineStyle.left}px`, width: `${underlineStyle.width}px` }}
              />
            </div>

            {/* Compact 1-line rows */}
            <div className={`divide-y divide-[var(--border)] rounded-xl border border-[var(--border)] bg-[var(--bg-card)] transition-opacity duration-150 ${leaving ? 'opacity-0' : 'opacity-100'}`}>
              {items.map((voucher, idx) => {
                const meta = getVoucherMeta(voucher);
                return (
                  <button
                    key={voucher._id}
                    type="button"
                    onClick={() => {
                      pullCardToTop(voucher._id, true);
                      setMobileOpenId(voucher._id);
                      walletSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }}
                    style={{ animationDelay: `${Math.min(idx, 11) * 40}ms` }}
                    className="av-wallet-enter flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left hover:bg-[var(--bg-alt)]/70 transition-colors cursor-pointer"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${dotColorFor(voucher.type)}`} aria-hidden="true" />
                      <span className="truncate font-serif text-base text-[var(--text-primary)]">
                        {voucher.title || voucher.name || voucher.code}
                      </span>
                      <code className="hidden sm:inline font-mono text-xs text-[var(--text-muted)]">
                        {voucher.code}
                      </code>
                    </div>

                    <div className="flex shrink-0 items-center gap-4 text-xs">
                      <strong className="font-mono font-semibold text-[var(--accent)]">
                        {formatShortVoucherValue(voucher)}
                      </strong>
                      {Number.isFinite(meta.endMs) && (
                        <span className="hidden md:inline text-[var(--text-muted)] tabular-nums">
                          {dateFmt.format(new Date(meta.endMs))}
                        </span>
                      )}
                      <span className="min-w-[82px] text-right font-mono text-[11px] text-[var(--text-secondary)]">
                        {meta.isUsed
                          ? 'Đã dùng'
                          : meta.isExpired
                            ? 'Hết hạn'
                            : meta.isSaved
                              ? 'Đã lưu ✓'
                              : meta.missing > 0
                                ? 'Chưa đủ ĐK'
                                : 'Có thể dùng'}
                      </span>
                    </div>
                  </button>
                );
              })}

              {status === 'ready' && !items.length && (
                <div className="p-6 text-center text-sm text-[var(--text-secondary)]">
                  Không có voucher nào thuộc bộ lọc này.
                </div>
              )}
            </div>

            {items.length < total && (
              <button
                type="button"
                disabled={status === 'loading'}
                onClick={() => {
                  setStatus('loading');
                  setPage((p) => p + 1);
                }}
                className="inline-flex min-h-11 items-center rounded-full border border-[var(--border)] px-5 text-xs font-mono uppercase tracking-wider hover:border-[var(--accent)] cursor-pointer"
              >
                {status === 'loading' ? 'Đang tải…' : 'Tải thêm 12 voucher'}
              </button>
            )}
          </section>
        )}

        {/* E. HOW TO USE (4 horizontal steps + drawn connector + accordion) */}
        <section ref={howSectionRef} aria-labelledby="voucher-guide" className="space-y-8 border-t border-[var(--border)] pt-12">
          <h2 id="voucher-guide" className="font-serif text-3xl">
            Cách dùng voucher
          </h2>

          <div className="relative">
            <svg
              aria-hidden="true"
              viewBox="0 0 900 4"
              preserveAspectRatio="none"
              className="pointer-events-none absolute left-[8%] right-[8%] top-6 hidden h-1 w-[84%] lg:block"
            >
              <line
                x1="0"
                y1="2"
                x2="900"
                y2="2"
                stroke="currentColor"
                strokeWidth="1.5"
                className="av-how-line text-[var(--accent)]/40"
                data-drawn={howDrawn}
              />
            </svg>

            <ol className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {[
                { num: '01', title: 'Chọn thẻ', desc: 'Nhấn thẻ trong ví để xem điều kiện và sản phẩm áp dụng.', Icon: CreditCard },
                { num: '02', title: 'Sao chép hoặc Lưu', desc: 'Lưu vào ví cá nhân hoặc sao chép nhanh mã ưu đãi.', Icon: Bookmark },
                { num: '03', title: 'Dán ở giỏ hàng', desc: 'Nhập hoặc chọn mã ngay tại khung thanh toán giỏ hàng.', Icon: Tag },
                { num: '04', title: 'Áp dụng', desc: 'Hệ thống kiểm tra và khấu trừ trực tiếp trước khi đặt đơn.', Icon: Sparkles },
              ].map(({ num, title, desc, Icon }) => (
                <li
                  key={num}
                  className="relative rounded-2xl border border-[var(--border)] bg-[var(--bg-card)] p-5 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--bg-page)] text-[var(--accent)]">
                      <Icon className="h-4 w-4 stroke-[1.5]" aria-hidden="true" />
                    </span>
                    <span className="font-serif text-3xl font-light text-[var(--text-muted)]/35 select-none">
                      {num}
                    </span>
                  </div>
                  <h3 className="font-serif text-lg text-[var(--text-primary)]">{title}</h3>
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{desc}</p>
                </li>
              ))}
            </ol>
          </div>

          <details className="group rounded-xl border border-[var(--border)] bg-[var(--bg-card)]">
            <summary className="flex cursor-pointer list-none items-center justify-between px-5 py-4 text-sm font-medium text-[var(--text-primary)]">
              <span>Điều khoản sử dụng ưu đãi</span>
              <ChevronDown className="h-4 w-4 text-[var(--text-muted)] transition-transform group-open:rotate-180" aria-hidden="true" />
            </summary>
            <div className="border-t border-[var(--border)] px-5 py-4 text-sm text-[var(--text-secondary)] leading-relaxed">
              Mỗi mã ưu đãi có thời hạn, giới hạn lượt sử dụng và điều kiện giá trị đơn tối thiểu riêng. Mọi kiểm tra hợp lệ và số tiền được giảm cuối cùng đều được máy chủ tính lại tại thời điểm tạo đơn hàng.
            </div>
          </details>
        </section>
      </div>
    </main>
  );
}
