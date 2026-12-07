import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowUpRight,
  Bookmark,
  BookmarkCheck,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  CreditCard,
  Loader2,
  Percent,
  RefreshCw,
  ShoppingBag,
  Sparkles,
  Tag,
  Ticket,
  Users,
} from 'lucide-react';
import { vouchersApi, type PublicVoucherItem } from '@/shared/api';
import { api } from '@/shared/api/client';
import { useAuthStore } from '@/shared/stores/useAuthStore';
import { useCartStore } from '@/shared/stores/useCartStore';
import { useToastStore } from '@/shared/stores/useToastStore';
import { ProductCard } from '@/shared/components/ProductCard';
import { adaptBackendProduct } from '@/shared/utils/productAdapter';
import { formatCurrency } from '@/shared/utils/formatters';
import { rememberPreferredVoucherCode } from '@/shared/utils/voucherStorage';
import type { Product } from '@/shared/types';
import { formatShortVoucherValue, VoucherBarcode } from './VoucherTicket';
import './VoucherTicket.css';

type WalletTab = 'all' | 'active' | 'expiring' | 'unused' | 'expired';
type WalletSourceMode = 'wallet' | 'discover';
type WalletState = 'CLAIMED' | 'USED' | 'EXPIRED';

interface WalletEntry {
  voucherId: PublicVoucherItem;
  status: WalletState;
  claimedAt?: string;
  usedAt?: string | null;
}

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

interface EligibleCacheEntry {
  eligible: boolean;
  reason: string | null;
  products: EligibleProductItem[];
}

interface CheckedCodeState {
  voucher: PublicVoucherItem;
  eligible: boolean;
  reason: string | null;
  isSaved: boolean;
  walletStatus: WalletState | null;
}

const WALLET_TABS: Array<{ id: WalletTab; label: string }> = [
  { id: 'all', label: 'Tất cả' },
  { id: 'active', label: 'Đang sử dụng' },
  { id: 'expiring', label: 'Sắp hết hạn' },
  { id: 'unused', label: 'Chưa sử dụng' },
  { id: 'expired', label: 'Đã hết hạn' },
];

const EXPIRING_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

const dateFmt = new Intl.DateTimeFormat('vi-VN', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  timeZone: 'Asia/Ho_Chi_Minh',
});

const dateTimeFmt = new Intl.DateTimeFormat('vi-VN', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
  timeZone: 'Asia/Ho_Chi_Minh',
});

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

function getAudienceLabel(audience?: string): string {
  switch (audience) {
    case 'new':
      return 'Khách hàng mới (chưa từng đặt đơn)';
    case 'member':
      return 'Thành viên đã từng đặt hàng';
    case 'vip':
      return 'Khách hàng VIP (tổng chi tiêu từ 5.000.000₫)';
    default:
      return 'Tất cả khách hàng';
  }
}

function getScopeLabel(voucher: PublicVoucherItem): string {
  if (Array.isArray(voucher.categoryNames) && voucher.categoryNames.length > 0) {
    return `Danh mục: ${voucher.categoryNames.join(', ')}`;
  }
  if (Array.isArray(voucher.applicableCategories) && voucher.applicableCategories.length > 0) {
    return `Áp dụng cho ${voucher.applicableCategories.length} danh mục được chọn`;
  }
  if (Array.isArray(voucher.applicableProducts) && voucher.applicableProducts.length > 0) {
    return `Áp dụng cho ${voucher.applicableProducts.length} sản phẩm được chọn`;
  }
  return 'Tất cả sản phẩm tại Atelier Vérité';
}

function formatDiscountHeadline(voucher: PublicVoucherItem): string {
  if (voucher.type === 'freeship') {
    const val = Number(voucher.value ?? voucher.discountValue ?? 0);
    return val > 0 && voucher.discountType === 'fixed'
      ? `HỖ TRỢ ${formatCurrency(val)} PHÍ VẬN CHUYỂN`
      : 'MIỄN PHÍ VẬN CHUYỂN';
  }
  if (voucher.type === 'percent') {
    return `GIẢM ${voucher.value ?? voucher.discountValue ?? 0}%`;
  }
  return `GIẢM ${formatCurrency(Number(voucher.value ?? voucher.discountValue ?? 0))}`;
}

function formatRemainingDaysLabel(endMs: number, nowMs: number): string {
  if (!Number.isFinite(endMs)) return 'Không giới hạn';
  const diff = endMs - nowMs;
  if (diff <= 0) return 'Đã hết hạn';
  const days = Math.ceil(diff / (24 * 60 * 60 * 1000));
  if (days <= 1) {
    const hours = Math.max(1, Math.ceil(diff / (60 * 60 * 1000)));
    return `Còn ${hours} giờ`;
  }
  if (days <= 7) return `Còn ${days} ngày`;
  return `HSD: ${dateFmt.format(new Date(endMs))}`;
}

async function writeClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function VouchersPage() {
  const navigate = useNavigate();
  const authenticated = useAuthStore((s) => s.isAuthenticated);
  const cart = useCartStore((s) => s.items);
  const addToast = useToastStore((s) => s.addToast);

  const cartLines = useMemo(
    () => cart.map((item) => ({ product_id: item.productId, variant_id: item.variantId, quantity: item.quantity })),
    [cart]
  );

  // Core data state
  const [publicVouchers, setPublicVouchers] = useState<PublicVoucherItem[]>([]);
  const [walletEntries, setWalletEntries] = useState<WalletEntry[]>([]);
  const [offer, setOffer] = useState<CartOffers | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [revision, reload] = useState(0);

  // UI selection & filtering state
  const [sourceMode, setSourceMode] = useState<WalletSourceMode>(authenticated ? 'wallet' : 'discover');
  const [activeTab, setActiveTab] = useState<WalletTab>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Hero code checker state
  const [codeInput, setCodeInput] = useState('');
  const [checkingCode, setCheckingCode] = useState(false);
  const [slotShake, setSlotShake] = useState(false);
  const [codeCheckFeedback, setCodeCheckFeedback] = useState<{
    text: string;
    ok: boolean;
    checked?: CheckedCodeState;
  } | null>(null);
  const [checkedVouchersMap, setCheckedVouchersMap] = useState<Record<string, CheckedCodeState>>({});

  // Action feedback state
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);

  // Eligible products state (cached per voucherId to avoid redundant calls)
  const eligibleCacheRef = useRef<Map<string, EligibleCacheEntry>>(new Map());
  const [eligibleState, setEligibleState] = useState<{
    voucherId: string | null;
    loading: boolean;
    error: string | null;
    products: EligibleProductItem[];
  }>({
    voucherId: null,
    loading: false,
    error: null,
    products: [],
  });
  const [carouselPage, setCarouselPage] = useState(0);

  // Keep sourceMode synced when auth status changes on login/logout
  useEffect(() => {
    setSourceMode(authenticated ? 'wallet' : 'discover');
  }, [authenticated]);

  // Fetch public vouchers + user wallet in parallel
  useEffect(() => {
    let active = true;
    setStatus('loading');
    setLoadError(null);

    Promise.all([
      vouchersApi.getVouchers(),
      authenticated ? vouchersApi.getMyVouchers() : Promise.resolve({ data: [] as WalletEntry[] }),
    ])
      .then(([pubRes, walletRes]) => {
        if (!active) return;
        const pubList = Array.isArray(pubRes?.data) ? pubRes.data : [];
        const walletList = Array.isArray(walletRes?.data)
          ? (walletRes.data as WalletEntry[]).filter((entry) => Boolean(entry?.voucherId?._id))
          : [];
        setPublicVouchers(pubList);
        setWalletEntries(walletList);
        setStatus('ready');
      })
      .catch((error) => {
        if (!active) return;
        setLoadError(getErrorMessage(error, 'Không thể tải danh sách ví ưu đãi. Vui lòng thử lại.'));
        setStatus('error');
      });

    return () => {
      active = false;
    };
  }, [authenticated, revision]);

  // Fetch cart offer threshold progress if cart has items
  useEffect(() => {
    let active = true;
    if (!cartLines.length) {
      setOffer(null);
      return;
    }
    const qs = encodeURIComponent(JSON.stringify(cartLines));
    api
      .get<{ success: boolean; data: CartOffers }>(`/vouchers/best-for-cart?items=${qs}`)
      .then((res) => {
        if (active) setOffer(res.data);
      })
      .catch(() => {
        if (active) setOffer(null);
      });
    return () => {
      active = false;
    };
  }, [cartLines]);

  const nowMs = Date.now();

  const walletById = useMemo(() => {
    const map = new Map<string, WalletEntry>();
    for (const entry of walletEntries) {
      if (entry?.voucherId?._id) {
        map.set(entry.voucherId._id, entry);
      }
    }
    return map;
  }, [walletEntries]);

  const getVoucherMeta = useCallback(
    (voucher: PublicVoucherItem) => {
      const entry = walletById.get(voucher._id);
      const checked = checkedVouchersMap[voucher._id];
      const endMs = voucher.endAt ? Date.parse(voucher.endAt) : voucher.endDate ? Date.parse(voucher.endDate) : Infinity;
      const startMs = voucher.startAt
        ? Date.parse(voucher.startAt)
        : voucher.startDate
          ? Date.parse(voucher.startDate)
          : 0;
      const remainingUses = voucher.remainingUses ?? voucher.remainingQuantity ?? 0;
      const isSaved = entry?.status === 'CLAIMED' || Boolean(checked?.isSaved && checked?.walletStatus === 'CLAIMED');
      const isUsed = entry?.status === 'USED' || checked?.walletStatus === 'USED';
      const isExpired =
        entry?.status === 'EXPIRED' ||
        checked?.walletStatus === 'EXPIRED' ||
        (Number.isFinite(endMs) && endMs <= nowMs) ||
        voucher.active === false;
      const isNotStarted = Number.isFinite(startMs) && startMs > nowMs;
      const isOutOfStock = !isSaved && (voucher.usageLimit ?? voucher.totalQuantity ?? 0) > 0 && remainingUses <= 0;
      const isExpiringSoon = !isExpired && !isUsed && Number.isFinite(endMs) && endMs - nowMs <= EXPIRING_WINDOW_MS;
      const isActive = !isExpired && !isUsed && !isNotStarted && !isOutOfStock;
      const isIneligibleByCheck = checked && checked.eligible === false;
      const canUseNow = isActive && !isIneligibleByCheck;
      const missingAmount = offer?.gaps?.[voucher._id] ?? 0;

      return {
        isSaved,
        isUsed,
        isExpired,
        isNotStarted,
        isOutOfStock,
        isExpiringSoon,
        isActive,
        canUseNow,
        ineligibleReason: checked?.reason ?? null,
        endMs,
        startMs,
        remainingUses,
        missingAmount,
      };
    },
    [walletById, checkedVouchersMap, offer, nowMs]
  );

  // Real KPI stats
  const kpiStats = useMemo(() => {
    if (authenticated) {
      let activeCount = 0;
      let expiredCount = 0;
      for (const entry of walletEntries) {
        const meta = getVoucherMeta(entry.voucherId);
        if (meta.isExpired || meta.isUsed) {
          if (meta.isExpired) expiredCount += 1;
        } else if (meta.isActive) {
          activeCount += 1;
        }
      }
      return {
        totalSaved: walletEntries.length,
        activeCount,
        expiredCount,
      };
    }

    let activePublic = 0;
    let expiredPublic = 0;
    for (const v of publicVouchers) {
      const meta = getVoucherMeta(v);
      if (meta.isExpired) expiredPublic += 1;
      else if (meta.isActive) activePublic += 1;
    }
    return {
      totalSaved: publicVouchers.length,
      activeCount: activePublic,
      expiredCount: expiredPublic,
    };
  }, [authenticated, walletEntries, publicVouchers, getVoucherMeta]);

  // Base list according to wallet/discover mode + any checked code voucher
  const baseVouchers = useMemo(() => {
    const list: PublicVoucherItem[] =
      authenticated && sourceMode === 'wallet'
        ? walletEntries.map((e) => e.voucherId)
        : [...publicVouchers];

    const seen = new Set(list.map((v) => v._id));
    for (const checked of Object.values(checkedVouchersMap)) {
      if (!seen.has(checked.voucher._id)) {
        list.unshift(checked.voucher);
        seen.add(checked.voucher._id);
      }
    }
    return list;
  }, [authenticated, sourceMode, walletEntries, publicVouchers, checkedVouchersMap]);

  // Filtered vouchers by tab (pure client-side, instant, zero extra API calls)
  const filteredVouchers = useMemo(() => {
    return baseVouchers.filter((voucher) => {
      const meta = getVoucherMeta(voucher);
      switch (activeTab) {
        case 'active':
          return meta.isActive;
        case 'expiring':
          return meta.isExpiringSoon;
        case 'unused':
          return meta.isSaved && !meta.isUsed && !meta.isExpired;
        case 'expired':
          return meta.isExpired || meta.isUsed;
        default:
          return true;
      }
    });
  }, [baseVouchers, activeTab, getVoucherMeta]);

  // Ensure a valid voucher is selected when list changes
  useEffect(() => {
    if (filteredVouchers.length === 0) {
      setSelectedId(null);
      return;
    }
    if (!selectedId || !filteredVouchers.some((v) => v._id === selectedId)) {
      setSelectedId(filteredVouchers[0]._id);
    }
  }, [filteredVouchers, selectedId]);

  const selectedVoucher = useMemo(
    () => filteredVouchers.find((v) => v._id === selectedId) || null,
    [filteredVouchers, selectedId]
  );

  // Load eligible products for the selected voucher (with cache)
  const fetchEligibleProducts = useCallback(async (voucherId: string, force = false) => {
    setCarouselPage(0);
    if (!force && eligibleCacheRef.current.has(voucherId)) {
      const cached = eligibleCacheRef.current.get(voucherId)!;
      setEligibleState({
        voucherId,
        loading: false,
        error: null,
        products: cached.products,
      });
      return;
    }

    setEligibleState({
      voucherId,
      loading: true,
      error: null,
      products: [],
    });

    try {
      const res = await vouchersApi.getEligibleProducts(voucherId);
      const rawProducts = Array.isArray(res?.data?.products) ? res.data.products : [];
      const mapped: EligibleProductItem[] = rawProducts.map((p: any) => ({
        product: adaptBackendProduct(p),
        priceAfterVoucher: Number(p.priceAfterVoucher ?? p.new_price ?? p.old_price ?? 0),
        voucherDiscount: Number(p.voucherDiscount ?? 0),
      }));
      const cacheEntry: EligibleCacheEntry = {
        eligible: Boolean(res?.data?.eligible),
        reason: res?.data?.reason ?? null,
        products: mapped,
      };
      eligibleCacheRef.current.set(voucherId, cacheEntry);
      setEligibleState((prev) =>
        prev.voucherId === voucherId
          ? { voucherId, loading: false, error: null, products: mapped }
          : prev
      );
    } catch (error) {
      setEligibleState((prev) =>
        prev.voucherId === voucherId
          ? {
              voucherId,
              loading: false,
              error: getErrorMessage(error, 'Chưa tải được danh sách sản phẩm gợi ý.'),
              products: [],
            }
          : prev
      );
    }
  }, []);

  useEffect(() => {
    if (!selectedVoucher?._id) {
      setEligibleState({ voucherId: null, loading: false, error: null, products: [] });
      return;
    }
    void fetchEligibleProducts(selectedVoucher._id);
  }, [selectedVoucher?._id, fetchEligibleProducts]);

  // Handlers
  const handleCheckCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = codeInput.trim().toUpperCase();
    if (!clean) {
      setSlotShake(true);
      setCodeCheckFeedback({ text: 'Vui lòng nhập mã ưu đãi để kiểm tra.', ok: false });
      setTimeout(() => setSlotShake(false), 380);
      return;
    }

    setCheckingCode(true);
    setCodeCheckFeedback(null);
    try {
      const res = await vouchersApi.checkVoucherByCode(clean);
      const checked = res.data;
      if (!checked?.voucher?._id) {
        throw new Error('Không tìm thấy thông tin mã ưu đãi.');
      }
      setCheckedVouchersMap((prev) => ({
        ...prev,
        [checked.voucher._id]: checked,
      }));
      setActiveTab('all');
      setSelectedId(checked.voucher._id);
      setCodeCheckFeedback({
        ok: checked.eligible,
        text: checked.eligible
          ? `Mã ${checked.voucher.code} hợp lệ — chi tiết đã được hiển thị bên dưới.`
          : checked.reason || 'Mã ưu đãi hiện không đủ điều kiện áp dụng.',
        checked,
      });
    } catch (error) {
      setSlotShake(true);
      setTimeout(() => setSlotShake(false), 380);
      setCodeCheckFeedback({
        ok: false,
        text: getErrorMessage(error, 'Mã giảm giá không tồn tại hoặc không hợp lệ.'),
      });
    } finally {
      setCheckingCode(false);
    }
  };

  const handleCopyCode = async (voucher: PublicVoucherItem) => {
    const ok = await writeClipboard(voucher.code);
    if (ok) {
      rememberPreferredVoucherCode(voucher.code, 'copied');
      setCopiedId(voucher._id);
      addToast(`Đã sao chép mã ${voucher.code}`, 'success');
      setTimeout(() => {
        setCopiedId((curr) => (curr === voucher._id ? null : curr));
      }, 2000);
    } else {
      addToast('Không thể sao chép tự động. Vui lòng chọn và sao chép mã thủ công.', 'error');
    }
  };

  const handleToggleSave = async (voucher: PublicVoucherItem, currentlySaved: boolean) => {
    if (!authenticated) {
      addToast('Vui lòng đăng nhập để lưu voucher vào ví cá nhân.', 'info');
      navigate('/login');
      return;
    }

    setSavingId(voucher._id);
    try {
      if (currentlySaved) {
        await vouchersApi.unsaveVoucher(voucher._id);
        setWalletEntries((prev) => prev.filter((item) => item.voucherId._id !== voucher._id));
        setCheckedVouchersMap((prev) =>
          prev[voucher._id]
            ? {
                ...prev,
                [voucher._id]: { ...prev[voucher._id], isSaved: false, walletStatus: null },
              }
            : prev
        );
        addToast(`Đã bỏ lưu voucher ${voucher.code}`, 'info');
      } else {
        await vouchersApi.saveVoucher(voucher._id);
        setWalletEntries((prev) => {
          if (prev.some((item) => item.voucherId._id === voucher._id)) return prev;
          return [
            {
              voucherId: voucher,
              status: 'CLAIMED',
              claimedAt: new Date().toISOString(),
              usedAt: null,
            },
            ...prev,
          ];
        });
        setCheckedVouchersMap((prev) =>
          prev[voucher._id]
            ? {
                ...prev,
                [voucher._id]: { ...prev[voucher._id], isSaved: true, walletStatus: 'CLAIMED' },
              }
            : prev
        );
        addToast(`Đã lưu voucher ${voucher.code} vào ví`, 'success');
      }
    } catch (error) {
      addToast(getErrorMessage(error, 'Không thể cập nhật trạng thái ví voucher.'), 'error');
    } finally {
      setSavingId(null);
    }
  };

  const handleUseNow = (voucher: PublicVoucherItem) => {
    rememberPreferredVoucherCode(voucher.code, 'copied');
    navigate('/cart');
  };

  // Carousel pagination (4 cards per page on desktop)
  const DESKTOP_PAGE_SIZE = 4;
  const totalCarouselPages = Math.max(1, Math.ceil(eligibleState.products.length / DESKTOP_PAGE_SIZE));
  const safeCarouselPage = Math.min(carouselPage, totalCarouselPages - 1);
  const visibleDesktopProducts = eligibleState.products.slice(
    safeCarouselPage * DESKTOP_PAGE_SIZE,
    safeCarouselPage * DESKTOP_PAGE_SIZE + DESKTOP_PAGE_SIZE
  );

  const selectedMeta = selectedVoucher ? getVoucherMeta(selectedVoucher) : null;
  const isEmptyWalletPrompt =
    status === 'ready' &&
    authenticated &&
    sourceMode === 'wallet' &&
    walletEntries.length === 0 &&
    Object.keys(checkedVouchersMap).length === 0;

  return (
    <main className="min-h-screen bg-[#FDFCF9] text-[#343B35] font-sans overflow-x-clip">
      {/* Live region for screen readers */}
      <div className="sr-only" aria-live="polite">
        {copiedId ? 'Đã sao chép mã ưu đãi vào bộ nhớ tạm' : codeCheckFeedback?.text || ''}
      </div>

      {/* ===================================================================
          1. HERO SECTION — LIGHT SAGE LUXURY
         =================================================================== */}
      <header className="relative overflow-hidden border-b border-[#EAE5DB] bg-gradient-to-br from-[#F7F5EF] via-[#FDFCF9] to-[#DCE8DC]/55">
        <div className="mx-auto grid max-w-7xl gap-8 px-5 py-10 sm:px-8 lg:grid-cols-[1.25fr_1fr] lg:items-center lg:py-14">
          {/* Left Hero Copy + KPIs */}
          <div className="space-y-4">
            <span className="inline-flex items-center gap-2 rounded-full border border-[#A8BFA9]/70 bg-[#DCE8DC]/60 px-3.5 py-1 font-mono text-[11px] font-semibold uppercase tracking-[0.22em] text-[#34483B]">
              VOUCHER ATELIER
            </span>

            <h1 className="av-wallet-enter font-serif text-4xl font-light tracking-tight text-[#34483B] sm:text-5xl lg:text-6xl leading-[1.06]">
              Ví ưu đãi
            </h1>

            <p className="max-w-xl text-sm sm:text-base text-[#536B5B] leading-relaxed">
              Quản lý và sử dụng tất cả voucher của bạn tại Atelier một cách nhanh chóng và tiện lợi.
            </p>

            {/* 3 Real KPI Cards */}
            <dl className="grid max-w-xl grid-cols-3 gap-3 pt-2 sm:gap-4">
              <div className="rounded-2xl border border-[#EAE5DB] bg-white/90 px-4 py-3 shadow-xs">
                <dt className="text-[11px] font-medium uppercase tracking-wider text-[#536B5B]">
                  {authenticated ? 'Tổng đã lưu' : 'Ưu đãi công khai'}
                </dt>
                <dd className="mt-1 font-serif text-2xl sm:text-3xl font-medium text-[#34483B] tabular-nums">
                  {kpiStats.totalSaved}
                </dd>
              </div>
              <div className="rounded-2xl border border-[#A8BFA9]/70 bg-[#DCE8DC]/45 px-4 py-3 shadow-xs">
                <dt className="text-[11px] font-medium uppercase tracking-wider text-[#34483B]">
                  Đang có hiệu lực
                </dt>
                <dd className="mt-1 font-serif text-2xl sm:text-3xl font-medium text-[#34483B] tabular-nums">
                  {kpiStats.activeCount}
                </dd>
              </div>
              <div className="rounded-2xl border border-[#EAE5DB] bg-[#F7F5EF] px-4 py-3 shadow-xs">
                <dt className="text-[11px] font-medium uppercase tracking-wider text-[#536B5B]">
                  Đã hết hạn
                </dt>
                <dd className="mt-1 font-serif text-2xl sm:text-3xl font-medium text-[#536B5B] tabular-nums">
                  {kpiStats.expiredCount}
                </dd>
              </div>
            </dl>
          </div>

          {/* Right: Khe nhập mã ưu đãi */}
          <form
            onSubmit={handleCheckCode}
            className={`rounded-[20px] border border-[#EAE5DB] bg-white p-5 sm:p-6 shadow-[0_10px_30px_-14px_rgba(52,72,59,0.16)] ${
              slotShake ? 'av-wallet-shake' : ''
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="voucher-wallet-code" className="font-serif text-2xl font-medium text-[#34483B]">
                Khe nhập mã ưu đãi
              </label>
              <Ticket className="h-5 w-5 text-[#536B5B]" aria-hidden="true" />
            </div>
            <p className="mt-1 text-xs text-[#536B5B] leading-relaxed">
              Nhập mã khuyến mãi để kiểm tra hiệu lực, điều kiện đơn hàng và lưu ngay vào ví cá nhân.
            </p>

            <div className="mt-4 flex flex-col sm:flex-row gap-2.5">
              <input
                id="voucher-wallet-code"
                value={codeInput}
                onChange={(e) => {
                  setCodeInput(e.target.value.toUpperCase());
                  if (codeCheckFeedback) setCodeCheckFeedback(null);
                }}
                maxLength={32}
                placeholder="Nhập mã ưu đãi..."
                aria-describedby="voucher-code-feedback"
                className="min-h-11 flex-1 rounded-xl border border-[#EAE5DB] bg-[#FDFCF9] px-4 font-mono text-sm uppercase tracking-wider text-[#34483B] placeholder:text-[#536B5B]/60 focus:border-[#536B5B] focus:outline-none focus:ring-2 focus:ring-[#DCE8DC]"
              />
              <button
                type="submit"
                disabled={checkingCode}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#34483B] px-5 font-mono text-xs font-semibold uppercase tracking-[0.14em] text-[#FDFCF9] transition-colors hover:bg-[#536B5B] disabled:opacity-60 cursor-pointer"
              >
                {checkingCode ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Đang kiểm…</span>
                  </>
                ) : (
                  <span>KIỂM TRA</span>
                )}
              </button>
            </div>

            {codeCheckFeedback && (
              <div
                id="voucher-code-feedback"
                role="status"
                className={`mt-3 rounded-xl border px-3.5 py-2.5 text-xs ${
                  codeCheckFeedback.ok
                    ? 'border-[#A8BFA9] bg-[#DCE8DC]/50 text-[#34483B]'
                    : 'border-rose-200 bg-rose-50/90 text-rose-700'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>{codeCheckFeedback.text}</span>
                  {codeCheckFeedback.checked?.eligible &&
                    authenticated &&
                    !codeCheckFeedback.checked.isSaved && (
                      <button
                        type="button"
                        disabled={savingId === codeCheckFeedback.checked.voucher._id}
                        onClick={() =>
                          void handleToggleSave(codeCheckFeedback.checked!.voucher, false)
                        }
                        className="inline-flex items-center gap-1 rounded-lg bg-[#34483B] px-2.5 py-1 font-mono text-[11px] font-semibold uppercase tracking-wider text-white hover:bg-[#536B5B] cursor-pointer"
                      >
                        <Bookmark className="h-3 w-3" aria-hidden="true" />
                        <span>Lưu vào ví</span>
                      </button>
                    )}
                </div>
              </div>
            )}
          </form>
        </div>
      </header>

      <div className="mx-auto max-w-7xl space-y-14 px-5 py-10 sm:px-8 lg:py-12">
        {/* Cart threshold unlock banner (when cart has items near a voucher minOrder) */}
        {offer?.near && (
          <div className="rounded-2xl border border-[#A8BFA9]/70 bg-[#F7F5EF] p-4 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-[#34483B]">
              <p>
                Mua thêm <strong>{formatCurrency(offer.near.missing)}</strong> để mở khóa voucher{' '}
                <strong className="font-mono text-[#536B5B]">{offer.near.voucher.code}</strong>
              </p>
              <span className="font-mono text-xs text-[#536B5B] tabular-nums">
                {Math.min(
                  100,
                  Math.round(
                    ((offer.near.minimum - offer.near.missing) / Math.max(1, offer.near.minimum)) * 100
                  )
                )}
                %
              </span>
            </div>
            <progress
              className="mt-2 h-2 w-full overflow-hidden rounded-full accent-[#536B5B]"
              aria-label="Tiến độ đạt đơn tối thiểu"
              value={Math.max(0, offer.near.minimum - offer.near.missing)}
              max={Math.max(1, offer.near.minimum)}
            />
          </div>
        )}

        {/* ===================================================================
            2. TWO-COLUMN MAIN WALLET SECTION
           =================================================================== */}
        <section aria-label="Quản lý ví voucher">
          {/* Loading State */}
          {status === 'loading' && (
            <div className="grid gap-6 lg:grid-cols-[minmax(300px,360px)_minmax(0,1fr)]">
              <div className="space-y-3 rounded-[20px] border border-[#EAE5DB] bg-white p-4">
                <div className="h-6 w-40 animate-pulse rounded bg-[#F7F5EF]" />
                <div className="h-28 w-full animate-pulse rounded-2xl bg-[#F7F5EF]" />
                <div className="h-28 w-full animate-pulse rounded-2xl bg-[#F7F5EF]" />
                <div className="h-28 w-full animate-pulse rounded-2xl bg-[#F7F5EF]" />
              </div>
              <div className="h-[420px] animate-pulse rounded-[20px] border border-[#EAE5DB] bg-white" />
            </div>
          )}

          {/* Error State */}
          {status === 'error' && (
            <div
              role="alert"
              className="rounded-[20px] border border-rose-200 bg-rose-50/70 p-8 text-center space-y-3"
            >
              <AlertCircle className="mx-auto h-8 w-8 text-rose-600" aria-hidden="true" />
              <p className="font-serif text-2xl text-[#34483B]">Không thể tải ví ưu đãi</p>
              <p className="text-sm text-[#536B5B]">{loadError}</p>
              <button
                type="button"
                onClick={() => reload((n) => n + 1)}
                className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[#34483B] px-6 font-mono text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#536B5B] cursor-pointer"
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                <span>Thử lại</span>
              </button>
            </div>
          )}

          {/* Empty Wallet State */}
          {isEmptyWalletPrompt && (
            <div className="rounded-[22px] border border-dashed border-[#A8BFA9] bg-[#F7F5EF] p-10 text-center space-y-4">
              <Ticket className="mx-auto h-10 w-10 text-[#536B5B]" aria-hidden="true" />
              <div className="space-y-1.5">
                <h2 className="font-serif text-3xl text-[#34483B]">Ví ưu đãi của bạn đang trống.</h2>
                <p className="mx-auto max-w-md text-sm text-[#536B5B]">
                  Hãy khám phá các ưu đãi hiện có từ Atelier Vérité hoặc nhập mã khuyến mãi ở khung phía trên để lưu vào ví.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSourceMode('discover');
                  setActiveTab('all');
                }}
                className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[#34483B] px-7 font-mono text-xs font-semibold uppercase tracking-[0.14em] text-[#FDFCF9] hover:bg-[#536B5B] transition-colors cursor-pointer"
              >
                <span>KHÁM PHÁ ƯU ĐÃI</span>
                <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          )}

          {/* Main 2-Column Workspace */}
          {status === 'ready' && !isEmptyWalletPrompt && (
            <div className="grid gap-6 lg:grid-cols-[minmax(300px,360px)_minmax(0,1fr)] lg:items-start">
              {/* LEFT COLUMN (30-33%): VOUCHER CỦA TÔI */}
              <aside className="rounded-[20px] border border-[#EAE5DB] bg-white p-4 sm:p-5 shadow-[0_8px_24px_-16px_rgba(52,72,59,0.16)] space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-serif text-xl font-medium tracking-wide text-[#34483B] uppercase">
                    VOUCHER CỦA TÔI
                  </h2>
                  {authenticated ? (
                    <div className="inline-flex rounded-full border border-[#EAE5DB] bg-[#F7F5EF] p-0.5 text-[11px] font-medium">
                      <button
                        type="button"
                        onClick={() => {
                          setSourceMode('wallet');
                          setActiveTab('all');
                        }}
                        className={`rounded-full px-2.5 py-1 transition-colors cursor-pointer ${
                          sourceMode === 'wallet'
                            ? 'bg-[#34483B] text-white'
                            : 'text-[#536B5B] hover:text-[#34483B]'
                        }`}
                      >
                        Trong ví ({walletEntries.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSourceMode('discover');
                          setActiveTab('all');
                        }}
                        className={`rounded-full px-2.5 py-1 transition-colors cursor-pointer ${
                          sourceMode === 'discover'
                            ? 'bg-[#34483B] text-white'
                            : 'text-[#536B5B] hover:text-[#34483B]'
                        }`}
                      >
                        Khám phá ({publicVouchers.length})
                      </button>
                    </div>
                  ) : (
                    <Link
                      to="/login"
                      className="text-xs font-medium text-[#536B5B] underline underline-offset-4 hover:text-[#34483B]"
                    >
                      Đăng nhập
                    </Link>
                  )}
                </div>

                {/* Filter Tabs */}
                <div
                  role="tablist"
                  aria-label="Lọc voucher theo trạng thái"
                  className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar"
                >
                  {WALLET_TABS.map((tab) => {
                    const isTabActive = activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={isTabActive}
                        onClick={() => setActiveTab(tab.id)}
                        className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                          isTabActive
                            ? 'bg-[#34483B] text-[#FDFCF9]'
                            : 'bg-[#F7F5EF] text-[#536B5B] hover:bg-[#DCE8DC]/70 hover:text-[#34483B]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                {/* Ticket List */}
                <div className="space-y-3 lg:max-h-[620px] lg:overflow-y-auto lg:pr-1">
                  {filteredVouchers.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-[#EAE5DB] bg-[#F7F5EF]/60 px-4 py-8 text-center space-y-2">
                      <p className="text-sm font-medium text-[#34483B]">
                        Không có voucher nào trong mục này.
                      </p>
                      {activeTab !== 'all' && (
                        <button
                          type="button"
                          onClick={() => setActiveTab('all')}
                          className="text-xs font-medium text-[#536B5B] underline underline-offset-4 hover:text-[#34483B] cursor-pointer"
                        >
                          Xem tất cả voucher
                        </button>
                      )}
                    </div>
                  ) : (
                    filteredVouchers.map((voucher) => {
                      const meta = getVoucherMeta(voucher);
                      const isSelected = selectedVoucher?._id === voucher._id;
                      const isInactive = meta.isExpired || meta.isUsed;

                      return (
                        <button
                          key={voucher._id}
                          type="button"
                          onClick={() => setSelectedId(voucher._id)}
                          aria-pressed={isSelected}
                          className={`av-luxury-ticket w-full border p-3.5 text-left cursor-pointer ${
                            isInactive
                              ? 'border-[#EAE5DB] bg-[#F7F5EF]/80 text-[#536B5B] opacity-80'
                              : isSelected
                                ? 'border-[#536B5B] bg-[#DCE8DC]/75 text-[#34483B] shadow-[0_8px_20px_-10px_rgba(52,72,59,0.28)] ring-1 ring-[#536B5B]'
                                : 'border-[#EAE5DB] bg-[#F7F5EF]/70 text-[#34483B] hover:border-[#A8BFA9] hover:bg-[#DCE8DC]/35'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 space-y-1">
                              <div className="flex items-center gap-1.5">
                                <span className="inline-flex items-center rounded-md bg-[#34483B] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#FDFCF9]">
                                  {formatShortVoucherValue(voucher)}
                                </span>
                                {meta.isSaved && (
                                  <span className="inline-flex items-center rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-medium text-[#536B5B] border border-[#A8BFA9]/70">
                                    Đã lưu
                                  </span>
                                )}
                                {meta.isExpiringSoon && (
                                  <span className="inline-flex items-center rounded-full bg-[#C5AD7A]/25 px-2 py-0.5 text-[10px] font-semibold text-[#34483B]">
                                    Sắp hết hạn
                                  </span>
                                )}
                              </div>
                              <p className="truncate font-serif text-lg font-medium text-[#34483B]">
                                {voucher.title || voucher.name || voucher.code}
                              </p>
                            </div>
                          </div>

                          <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-dashed border-[#A8BFA9]/60 pt-2 text-[11px]">
                            <code className="font-mono font-semibold tracking-wider text-[#536B5B]">
                              {voucher.code}
                            </code>
                            <span
                              className={`font-medium tabular-nums ${
                                isInactive
                                  ? 'text-rose-700'
                                  : meta.isExpiringSoon
                                    ? 'text-[#34483B] font-semibold'
                                    : 'text-[#536B5B]'
                              }`}
                            >
                              {meta.isUsed
                                ? 'Đã sử dụng'
                                : formatRemainingDaysLabel(meta.endMs, nowMs)}
                            </span>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </aside>

              {/* RIGHT COLUMN (67-70%): CHI TIẾT VOUCHER */}
              <div className="min-w-0">
                {selectedVoucher && selectedMeta ? (
                  <article
                    key={selectedVoucher._id}
                    className="av-detail-fade rounded-[22px] border border-[#EAE5DB] bg-white p-5 sm:p-7 shadow-[0_12px_32px_-16px_rgba(52,72,59,0.16)] space-y-6"
                  >
                    {/* Top Row: Eyebrow + Status Pill */}
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EAE5DB] pb-4">
                      <span className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-[#536B5B]">
                        CHI TIẾT VOUCHER
                      </span>
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ${
                          selectedMeta.isUsed
                            ? 'bg-[#F7F5EF] text-[#536B5B] border border-[#EAE5DB]'
                            : selectedMeta.isExpired
                              ? 'bg-rose-50 text-rose-700 border border-rose-200'
                              : selectedMeta.isExpiringSoon
                                ? 'bg-[#C5AD7A]/20 text-[#34483B] border border-[#C5AD7A]/60'
                                : 'bg-[#DCE8DC]/70 text-[#34483B] border border-[#A8BFA9]'
                        }`}
                      >
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          {selectedMeta.isUsed
                            ? 'Đã sử dụng'
                            : selectedMeta.isExpired
                              ? 'Đã hết hạn'
                              : selectedMeta.isOutOfStock
                                ? 'Đã hết lượt'
                                : selectedMeta.isExpiringSoon
                                  ? 'Sắp hết hạn'
                                  : 'Đang có hiệu lực'}
                        </span>
                      </span>
                    </div>

                    {/* Discount Readout & Description */}
                    <div className="space-y-2">
                      <p className="font-serif text-3xl sm:text-4xl font-medium tracking-tight text-[#34483B]">
                        {formatDiscountHeadline(selectedVoucher)}
                      </p>
                      <h3 className="font-serif text-xl text-[#536B5B]">
                        {selectedVoucher.title || selectedVoucher.name}
                      </h3>
                      {selectedVoucher.description && (
                        <p className="text-sm text-[#343B35]/85 leading-relaxed">
                          {selectedVoucher.description}
                        </p>
                      )}
                    </div>

                    {/* Real Conditions Grid (only real attributes) */}
                    <dl className="grid gap-3 rounded-2xl border border-[#EAE5DB] bg-[#FDFCF9] p-4 sm:grid-cols-2">
                      <div className="flex items-start gap-2.5">
                        <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[#536B5B]" aria-hidden="true" />
                        <div>
                          <dt className="text-[11px] font-medium uppercase tracking-wider text-[#536B5B]">
                            Thời hạn sử dụng
                          </dt>
                          <dd className="mt-0.5 text-sm font-medium text-[#34483B] tabular-nums">
                            {Number.isFinite(selectedMeta.endMs)
                              ? `${Number.isFinite(selectedMeta.startMs) && selectedMeta.startMs > 0 ? `${dateFmt.format(new Date(selectedMeta.startMs))} – ` : 'Đến '}${dateTimeFmt.format(new Date(selectedMeta.endMs))}`
                              : 'Không giới hạn thời hạn'}
                          </dd>
                        </div>
                      </div>

                      <div className="flex items-start gap-2.5">
                        <ShoppingBag className="mt-0.5 h-4 w-4 shrink-0 text-[#536B5B]" aria-hidden="true" />
                        <div>
                          <dt className="text-[11px] font-medium uppercase tracking-wider text-[#536B5B]">
                            Đơn tối thiểu
                          </dt>
                          <dd className="mt-0.5 text-sm font-medium text-[#34483B] tabular-nums">
                            {(selectedVoucher.minOrder ?? selectedVoucher.minOrderValue ?? 0) > 0
                              ? formatCurrency(Number(selectedVoucher.minOrder ?? selectedVoucher.minOrderValue))
                              : 'Không yêu cầu tối thiểu'}
                          </dd>
                        </div>
                      </div>

                      {(selectedVoucher.maxDiscount ?? selectedVoucher.maxDiscountAmount ?? 0) > 0 && (
                        <div className="flex items-start gap-2.5">
                          <Percent className="mt-0.5 h-4 w-4 shrink-0 text-[#536B5B]" aria-hidden="true" />
                          <div>
                            <dt className="text-[11px] font-medium uppercase tracking-wider text-[#536B5B]">
                              Giảm tối đa
                            </dt>
                            <dd className="mt-0.5 text-sm font-medium text-[#34483B] tabular-nums">
                              {formatCurrency(
                                Number(selectedVoucher.maxDiscount ?? selectedVoucher.maxDiscountAmount)
                              )}
                            </dd>
                          </div>
                        </div>
                      )}

                      <div className="flex items-start gap-2.5">
                        <Tag className="mt-0.5 h-4 w-4 shrink-0 text-[#536B5B]" aria-hidden="true" />
                        <div>
                          <dt className="text-[11px] font-medium uppercase tracking-wider text-[#536B5B]">
                            Phạm vi áp dụng
                          </dt>
                          <dd className="mt-0.5 text-sm font-medium text-[#34483B]">
                            {getScopeLabel(selectedVoucher)}
                          </dd>
                        </div>
                      </div>

                      <div className="flex items-start gap-2.5">
                        <Users className="mt-0.5 h-4 w-4 shrink-0 text-[#536B5B]" aria-hidden="true" />
                        <div>
                          <dt className="text-[11px] font-medium uppercase tracking-wider text-[#536B5B]">
                            Đối tượng áp dụng
                          </dt>
                          <dd className="mt-0.5 text-sm font-medium text-[#34483B]">
                            {getAudienceLabel(selectedVoucher.targetAudience)}
                          </dd>
                        </div>
                      </div>

                      <div className="flex items-start gap-2.5">
                        <Ticket className="mt-0.5 h-4 w-4 shrink-0 text-[#536B5B]" aria-hidden="true" />
                        <div>
                          <dt className="text-[11px] font-medium uppercase tracking-wider text-[#536B5B]">
                            Giới hạn sử dụng
                          </dt>
                          <dd className="mt-0.5 text-sm font-medium text-[#34483B] tabular-nums">
                            {`${selectedVoucher.perUserLimit ?? 1} lượt/khách`}
                            {(selectedVoucher.usageLimit ?? selectedVoucher.totalQuantity ?? 0) > 0 &&
                              ` • Còn ${selectedMeta.remainingUses}/${
                                selectedVoucher.usageLimit ?? selectedVoucher.totalQuantity
                              } lượt`}
                          </dd>
                        </div>
                      </div>
                    </dl>

                    {selectedMeta.missingAmount > 0 && (
                      <p className="rounded-xl border border-[#C5AD7A]/60 bg-[#F7F5EF] px-4 py-2.5 text-xs text-[#34483B]">
                        Giỏ hàng hiện tại cần mua thêm{' '}
                        <strong className="tabular-nums">
                          {formatCurrency(selectedMeta.missingAmount)}
                        </strong>{' '}
                        để đủ điều kiện áp dụng mã này.
                      </p>
                    )}

                    {selectedMeta.ineligibleReason && (
                      <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-700">
                        {selectedMeta.ineligibleReason}
                      </p>
                    )}

                    {/* Voucher Code Card */}
                    <div className="rounded-2xl border border-[#A8BFA9]/80 bg-gradient-to-r from-[#F7F5EF] via-[#FDFCF9] to-[#DCE8DC]/55 p-4 sm:p-5 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-4">
                        <div className="space-y-1">
                          <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.2em] text-[#536B5B]">
                            MÃ ƯU ĐÃI
                          </span>
                          <div>
                            <code className="font-mono text-2xl sm:text-3xl font-bold tracking-[0.14em] text-[#34483B] select-all">
                              {selectedVoucher.code}
                            </code>
                          </div>
                        </div>
                        <VoucherBarcode code={selectedVoucher.code} className="text-[#34483B]" />
                      </div>

                      {/* Action Buttons */}
                      <div className="flex flex-wrap items-center gap-3 pt-1">
                        <button
                          type="button"
                          disabled={!selectedMeta.canUseNow}
                          onClick={() => handleUseNow(selectedVoucher)}
                          className="inline-flex min-h-11 flex-1 min-w-[150px] items-center justify-center gap-2 rounded-xl bg-[#34483B] px-5 py-2.5 font-mono text-xs font-semibold uppercase tracking-[0.14em] text-[#FDFCF9] transition-colors hover:bg-[#536B5B] disabled:cursor-not-allowed disabled:bg-[#EAE5DB] disabled:text-[#536B5B] cursor-pointer"
                        >
                          <span>DÙNG NGAY</span>
                          <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                        </button>

                        <button
                          type="button"
                          onClick={() => void handleCopyCode(selectedVoucher)}
                          aria-label={`Sao chép mã ${selectedVoucher.code}`}
                          className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[#A8BFA9] bg-white px-4 py-2.5 font-mono text-xs font-semibold uppercase tracking-wider text-[#34483B] transition-colors hover:border-[#34483B] hover:bg-[#F7F5EF] cursor-pointer"
                        >
                          {copiedId === selectedVoucher._id ? (
                            <>
                              <Check className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                              <span>Đã sao chép</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-4 w-4" aria-hidden="true" />
                              <span>SAO CHÉP</span>
                            </>
                          )}
                        </button>

                        {!selectedMeta.isUsed && !selectedMeta.isExpired && (
                          <button
                            type="button"
                            disabled={savingId === selectedVoucher._id}
                            onClick={() =>
                              void handleToggleSave(selectedVoucher, selectedMeta.isSaved)
                            }
                            className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border px-4 py-2.5 font-mono text-xs font-semibold uppercase tracking-wider transition-colors cursor-pointer disabled:opacity-60 ${
                              selectedMeta.isSaved
                                ? 'border-[#536B5B] bg-[#DCE8DC]/75 text-[#34483B] hover:bg-[#DCE8DC]'
                                : 'border-[#EAE5DB] bg-white text-[#34483B] hover:border-[#536B5B]'
                            }`}
                          >
                            {savingId === selectedVoucher._id ? (
                              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                            ) : selectedMeta.isSaved ? (
                              <BookmarkCheck className="h-4 w-4" aria-hidden="true" />
                            ) : (
                              <Bookmark className="h-4 w-4" aria-hidden="true" />
                            )}
                            <span>
                              {savingId === selectedVoucher._id
                                ? 'Đang xử lý…'
                                : selectedMeta.isSaved
                                  ? 'BỎ LƯU'
                                  : 'LƯU VÀO VÍ'}
                            </span>
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                ) : (
                  <div className="rounded-[22px] border border-dashed border-[#EAE5DB] bg-white p-10 text-center text-sm text-[#536B5B]">
                    Chọn một thẻ voucher ở cột bên trái để xem chi tiết điều kiện và sử dụng mã.
                  </div>
                )}
              </div>
            </div>
          )}
        </section>

        {/* ===================================================================
            3. ELIGIBLE PRODUCT RECOMMENDATION CAROUSEL
           =================================================================== */}
        {selectedVoucher && (
          <section aria-labelledby="eligible-products-heading" className="space-y-5 border-t border-[#EAE5DB] pt-10">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2
                  id="eligible-products-heading"
                  className="font-serif text-2xl sm:text-3xl font-light text-[#34483B]"
                >
                  Gợi ý sản phẩm phù hợp
                </h2>
                <p className="text-xs sm:text-sm text-[#536B5B]">
                  Các sản phẩm đủ điều kiện áp dụng mã <strong className="font-mono">{selectedVoucher.code}</strong>
                </p>
              </div>

              <div className="flex items-center gap-3">
                {eligibleState.products.length > DESKTOP_PAGE_SIZE && (
                  <div className="hidden lg:flex items-center gap-1.5">
                    <button
                      type="button"
                      aria-label="Sản phẩm trước"
                      disabled={safeCarouselPage === 0}
                      onClick={() => setCarouselPage((p) => Math.max(0, p - 1))}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#EAE5DB] bg-white text-[#34483B] hover:border-[#536B5B] disabled:opacity-40 cursor-pointer"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      aria-label="Sản phẩm tiếp theo"
                      disabled={safeCarouselPage >= totalCarouselPages - 1}
                      onClick={() => setCarouselPage((p) => Math.min(totalCarouselPages - 1, p + 1))}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#EAE5DB] bg-white text-[#34483B] hover:border-[#536B5B] disabled:opacity-40 cursor-pointer"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                )}

                <Link
                  to={
                    selectedVoucher.applicableCategories?.length === 1
                      ? `/products?category=${encodeURIComponent(String(selectedVoucher.applicableCategories[0]))}`
                      : '/products'
                  }
                  className="inline-flex items-center gap-1 font-mono text-xs font-semibold uppercase tracking-wider text-[#536B5B] hover:text-[#34483B]"
                >
                  <span>Xem thêm</span>
                  <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            </div>

            {eligibleState.loading && (
              <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                {[1, 2, 3, 4].map((skeleton) => (
                  <div
                    key={skeleton}
                    className="h-72 animate-pulse rounded-2xl border border-[#EAE5DB] bg-[#F7F5EF]"
                  />
                ))}
              </div>
            )}

            {!eligibleState.loading && eligibleState.error && (
              <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-6 text-center space-y-2">
                <p className="text-sm text-rose-700">{eligibleState.error}</p>
                <button
                  type="button"
                  onClick={() => void fetchEligibleProducts(selectedVoucher._id, true)}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-rose-300 bg-white px-4 text-xs font-medium text-rose-700 hover:bg-rose-50 cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Thử lại</span>
                </button>
              </div>
            )}

            {!eligibleState.loading && !eligibleState.error && eligibleState.products.length === 0 && (
              <div className="rounded-2xl border border-dashed border-[#EAE5DB] bg-[#F7F5EF]/60 px-6 py-8 text-center text-sm text-[#536B5B]">
                Chưa có sản phẩm khả dụng phù hợp với điều kiện của voucher này.
              </div>
            )}

            {!eligibleState.loading && !eligibleState.error && eligibleState.products.length > 0 && (
              <>
                {/* Desktop 4-column carousel slice */}
                <div className="hidden lg:grid lg:grid-cols-4 lg:gap-5">
                  {visibleDesktopProducts.map(({ product, priceAfterVoucher, voucherDiscount }) => (
                    <div key={product.id} className="space-y-2">
                      <ProductCard product={product} />
                      {voucherDiscount > 0 && (
                        <div className="flex items-center justify-between rounded-xl border border-[#EAE5DB] bg-[#F7F5EF] px-3 py-1.5 text-xs">
                          <span className="text-[#536B5B]">Giá sau voucher</span>
                          <span className="font-mono font-semibold text-[#34483B] tabular-nums">
                            {formatCurrency(priceAfterVoucher)}
                          </span>
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                {/* Mobile / Tablet horizontal snap carousel */}
                <div className="flex gap-4 overflow-x-auto pb-2 snap-x snap-mandatory touch-pan-x no-scrollbar lg:hidden">
                  {eligibleState.products.map(({ product, priceAfterVoucher, voucherDiscount }) => (
                    <div key={product.id} className="w-[210px] sm:w-[240px] shrink-0 snap-start space-y-2">
                      <ProductCard product={product} />
                      {voucherDiscount > 0 && (
                        <div className="flex items-center justify-between rounded-xl border border-[#EAE5DB] bg-[#F7F5EF] px-3 py-1.5 text-xs">
                          <span className="text-[#536B5B]">Sau voucher</span>
                          <span className="font-mono font-semibold text-[#34483B] tabular-nums">
                            {formatCurrency(priceAfterVoucher)}
                          </span>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </>
            )}
          </section>
        )}

        {/* ===================================================================
            4. HOW TO USE GUIDE (4 Horizontal Steps)
           =================================================================== */}
        <section aria-labelledby="voucher-guide-heading" className="space-y-6 border-t border-[#EAE5DB] pt-10">
          <h2 id="voucher-guide-heading" className="font-serif text-2xl sm:text-3xl font-light text-[#34483B]">
            Cách dùng voucher
          </h2>

          <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                num: '01',
                title: '01 – Chọn thẻ',
                desc: 'Nhấn chọn voucher trong danh sách để kiểm tra thời hạn, mức giảm và sản phẩm áp dụng.',
                Icon: CreditCard,
              },
              {
                num: '02',
                title: '02 – Sao chép hoặc Lưu',
                desc: 'Lưu thẻ vào ví ưu đãi cá nhân hoặc sao chép nhanh mã giảm giá chỉ với một chạm.',
                Icon: Bookmark,
              },
              {
                num: '03',
                title: '03 – Dán ở giỏ hàng',
                desc: 'Dán mã ưu đãi tại bước Giỏ hàng hoặc chọn trực tiếp khi tiến hành thanh toán.',
                Icon: Tag,
              },
              {
                num: '04',
                title: '04 – Áp dụng',
                desc: 'Hệ thống kiểm tra điều kiện và tự động khấu trừ ưu đãi trước khi xác nhận đơn hàng.',
                Icon: Sparkles,
              },
            ].map(({ num, title, desc, Icon }) => (
              <li
                key={num}
                className="rounded-2xl border border-[#EAE5DB] bg-white p-5 space-y-3 shadow-xs transition-colors hover:border-[#A8BFA9]"
              >
                <div className="flex items-center justify-between">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[#A8BFA9]/70 bg-[#DCE8DC]/50 text-[#34483B]">
                    <Icon className="h-4 w-4 stroke-[1.5]" aria-hidden="true" />
                  </span>
                  <span className="font-serif text-3xl font-light text-[#C5AD7A] select-none">
                    {num}
                  </span>
                </div>
                <h3 className="font-serif text-lg font-medium text-[#34483B]">{title}</h3>
                <p className="text-xs text-[#536B5B] leading-relaxed">{desc}</p>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </main>
  );
}
