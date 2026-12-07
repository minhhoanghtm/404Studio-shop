import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AdminLayout } from './AdminLayout';
import {
  DollarSign,
  ShoppingBag,
  Users,
  TrendingUp,
  Sparkles,
  RefreshCw,
  ArrowRight as ArrowRightIcon,
  Search,
  AlertTriangle,
  Award,
  X,
} from 'lucide-react';
import { adminApi, adminAiApi, AdminAiInsight } from '@/shared/api';
import {
  formatCurrency,
  formatDate,
  translateOrderStatus,
  translatePaymentStatus,
  translateSeverity,
} from '@/shared/utils/formatters';
import { AnalyticsExportButton } from '@/shared/components/excel/AnalyticsExportButton';
import { StatusBadge } from '@/shared/components/StatusBadge';
import { EmptyState, ErrorState, LoadingState } from '@/shared/components/StatePanel';
import { MEMBERSHIP_TIERS, getTierForPoints } from '@/shared/loyalty';
import { useAdminAiStore } from '@/shared/stores/useAdminAiStore';

type RevenuePeriod = 'week' | 'month' | 'quarter' | 'year' | 'custom';

interface RevenuePoint {
  date: string;
  revenue: number;
  orders?: number;
}

const getVariantStockSum = (p: any): number => {
  if (Array.isArray(p?.variants) && p.variants.length > 0) {
    return p.variants.reduce((sum: number, v: any) => {
      if (Array.isArray(v?.sizes) && v.sizes.length > 0) {
        return sum + v.sizes.reduce((sSum: number, sz: any) => sSum + Number(sz?.stock ?? sz?.stockCount ?? 0), 0);
      }
      return sum + Number(v?.stock ?? 0);
    }, 0);
  }
  return Number(p?.stock ?? 0);
};

export const AdminDashboardPage: React.FC = () => {
  const [kpi, setKpi] = useState({
    totalRevenue: 0,
    totalOrders: 0,
    totalCustomers: 0,
    totalSoldProducts: 0,
    avgOrderValue: 0,
  });
  const [orderStats, setOrderStats] = useState({
    totalOrders: 0,
    deliveredOrders: 0,
    pendingOrders: 0,
    cancelledOrders: 0,
    confirmedOrders: 0,
    shippingOrders: 0,
  });

  // Revenue analytics state (real REST /order/admin/revenue)
  const [period, setPeriod] = useState<RevenuePeriod>('month');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');
  const [revenueSeries, setRevenueSeries] = useState<RevenuePoint[]>([]);
  const [revenueLoading, setRevenueLoading] = useState(true);
  const [revenueLoadError, setRevenueLoadError] = useState(false);
  const [revenueLoadAttempt, setRevenueLoadAttempt] = useState(0);
  const hasRevenueRange = period !== 'custom' || Boolean(customStart && customEnd);
  const [selectedBucketIdx, setSelectedBucketIdx] = useState<number>(0);
  const [showNumericTable, setShowNumericTable] = useState(false);

  // Recent Orders interactive table + inspector
  const [orders, setOrders] = useState<any[]>([]);
  const [orderSearch, setOrderSearch] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState('all');
  const [orderPage, setOrderPage] = useState(1);
  const [orderTotalPages, setOrderTotalPages] = useState(1);
  const [ordersLoading, setOrdersLoading] = useState(true);
  const [inspectedOrder, setInspectedOrder] = useState<any | null>(null);
  const [inspectedOrderItems, setInspectedOrderItems] = useState<any[]>([]);

  // Inventory & Customers (real backend collections)
  const [products, setProducts] = useState<any[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);
  const [overviewLoading, setOverviewLoading] = useState(true);
  const [kpiError, setKpiError] = useState(false);
  const [orderStatsError, setOrderStatsError] = useState(false);
  const [inventoryError, setInventoryError] = useState(false);
  const [customersError, setCustomersError] = useState(false);
  const [overviewAttempt, setOverviewAttempt] = useState(0);
  const [ordersLoadError, setOrdersLoadError] = useState(false);
  const [ordersAttempt, setOrdersAttempt] = useState(0);

  // AI Insights
  const [insights, setInsights] = useState<AdminAiInsight[]>([]);
  const [isScanningInsights, setIsScanningInsights] = useState(false);
  const { openSidebar, sendMessage } = useAdminAiStore();

  const loadInsights = async () => {
    setIsScanningInsights(true);
    try {
      const res = await adminAiApi.getInsights();
      if (Array.isArray(res?.data?.insights)) {
        setInsights(res.data.insights);
      }
    } catch {
      // handled cleanly by empty state
    } finally {
      setIsScanningInsights(false);
    }
  };

  useEffect(() => {
    let active = true;
    setOverviewLoading(true);
    setKpiError(false);
    setOrderStatsError(false);
    setInventoryError(false);
    setCustomersError(false);

    Promise.allSettled([
      adminApi.getStats(),
      adminApi.getOrderStats(),
      adminApi.getProducts({ limit: 100 }),
      adminApi.getCustomers({ limit: 100 }),
    ]).then(([kpiRes, statsRes, prodRes, custRes]) => {
      if (!active) return;

      if (kpiRes.status === 'fulfilled' && kpiRes.value?.data) {
        setKpi((prev) => ({ ...prev, ...kpiRes.value.data }));
      } else {
        setKpiError(true);
      }
      if (statsRes.status === 'fulfilled' && statsRes.value?.data) {
        setOrderStats((prev) => ({ ...prev, ...statsRes.value.data }));
      } else {
        setOrderStatsError(true);
      }
      if (prodRes.status === 'fulfilled') {
        const list = Array.isArray(prodRes.value?.data?.products)
          ? prodRes.value.data.products
          : Array.isArray(prodRes.value?.data)
          ? prodRes.value.data
          : [];
        setProducts(list);
      } else {
        setProducts([]);
        setInventoryError(true);
      }
      if (custRes.status === 'fulfilled') {
        const cList = Array.isArray(custRes.value?.data?.items)
          ? custRes.value.data.items
          : Array.isArray(custRes.value?.data)
          ? custRes.value.data
          : [];
        setCustomers(cList);
      } else {
        setCustomers([]);
        setCustomersError(true);
      }
    }).finally(() => {
      if (active) setOverviewLoading(false);
    });

    void loadInsights();
    return () => {
      active = false;
    };
  }, [overviewAttempt]);

  // Load Revenue Analytics on period or custom date change
  useEffect(() => {
    if (!hasRevenueRange) return;
    let active = true;
    setRevenueLoading(true);
    setRevenueLoadError(false);
    adminApi
      .getRevenue(period, period === 'custom' ? { startDate: customStart, endDate: customEnd } : undefined)
      .then((res) => {
        if (!active) return;
        const pts = Array.isArray(res?.data) ? res.data : [];
        setRevenueSeries(pts);
        setSelectedBucketIdx(Math.max(0, pts.length - 1));
      })
      .catch(() => {
        if (!active) return;
        setRevenueSeries([]);
        setRevenueLoadError(true);
      })
      .finally(() => {
        if (active) setRevenueLoading(false);
      });
    return () => {
      active = false;
    };
  }, [period, customStart, customEnd, hasRevenueRange, revenueLoadAttempt]);

  // Load Orders on filter/search/page change
  useEffect(() => {
    let active = true;
    setOrdersLoading(true);
    setOrdersLoadError(false);
    adminApi
      .getAllOrders({
        page: orderPage,
        limit: 5,
        status: orderStatusFilter,
        search: orderSearch.trim() || undefined,
      })
      .then((res) => {
        if (!active) return;
        const data: any = res?.data;
        const list = Array.isArray(data) ? data : Array.isArray(data?.items) ? data.items : [];
        setOrders(list);
        setOrderTotalPages(data?.pagination?.totalPages || 1);
      })
      .catch(() => {
        if (!active) return;
        setOrders([]);
        setOrdersLoadError(true);
      })
      .finally(() => {
        if (active) setOrdersLoading(false);
      });
    return () => {
      active = false;
    };
  }, [orderPage, orderStatusFilter, orderSearch, ordersAttempt]);

  const handleInspectOrder = async (ord: any) => {
    setInspectedOrder(ord);
    setInspectedOrderItems([]);
    const oid = ord?._id || ord?.id;
    if (!oid) return;
    try {
      const res = await adminApi.getOrderItems(oid);
      setInspectedOrderItems(Array.isArray(res?.data) ? res.data : []);
    } catch {
      setInspectedOrderItems([]);
    }
  };

  const totalSystemOrders = !orderStatsError
    ? orderStats.totalOrders || (!kpiError ? kpi.totalOrders : 0)
    : !kpiError
    ? kpi.totalOrders
    : 0;
  const completionRate =
    !orderStatsError && totalSystemOrders > 0
      ? Math.round((orderStats.deliveredOrders / totalSystemOrders) * 1000) / 10
      : 0;

  const metricCards = [
    {
      label: 'Tổng Doanh Thu Thực Nhận',
      value: overviewLoading ? 'Đang tải...' : kpiError ? 'Chưa xác nhận' : formatCurrency(kpi.totalRevenue),
      sub: overviewLoading
        ? 'Đang đồng bộ số liệu doanh thu...'
        : kpiError
        ? 'Không thể tải số liệu doanh thu từ máy chủ.'
        : `AOV: ${formatCurrency(kpi.avgOrderValue || 0)} · Đơn delivered hợp lệ`,
      unavailable: kpiError,
      icon: DollarSign,
    },
    {
      label: 'Tổng Đơn Hàng Hệ Thống',
      value: overviewLoading
        ? 'Đang tải...'
        : orderStatsError && kpiError
        ? 'Chưa xác nhận'
        : `${totalSystemOrders} đơn`,
      sub: overviewLoading
        ? 'Đang đồng bộ trạng thái đơn...'
        : orderStatsError
        ? !kpiError
          ? 'Đã có tổng đơn; chi tiết trạng thái xử lý chưa khả dụng.'
          : 'Không thể tải thống kê đơn hàng.'
        : `${orderStats.pendingOrders} chờ xử lý · ${orderStats.shippingOrders} đang giao`,
      unavailable: orderStatsError && kpiError,
      icon: ShoppingBag,
    },
    {
      label: 'Khách Hàng & Haute Circle',
      value: overviewLoading
        ? 'Đang tải...'
        : customersError && kpiError
        ? 'Chưa xác nhận'
        : `${!customersError ? customers.length || (!kpiError ? kpi.totalCustomers : 0) : kpi.totalCustomers} khách`,
      sub: overviewLoading
        ? 'Đang đồng bộ hồ sơ khách hàng...'
        : kpiError
        ? 'Danh sách hồ sơ đã tải; số đơn phát sinh chưa xác nhận.'
        : `${kpi.totalCustomers} khách đã phát sinh đơn`,
      unavailable: customersError && kpiError,
      icon: Users,
    },
    {
      label: 'Tỷ Lệ Hoàn Thành Đơn',
      value: overviewLoading ? 'Đang tải...' : orderStatsError ? 'Chưa xác nhận' : `${completionRate}%`,
      sub: overviewLoading
        ? 'Đang tính tỷ lệ hoàn thành...'
        : orderStatsError
        ? 'Chưa có thống kê giao thành công từ máy chủ.'
        : `${orderStats.deliveredOrders} / ${totalSystemOrders} đơn đã giao thành công`,
      unavailable: orderStatsError,
      icon: TrendingUp,
    },
  ];

  // Computed real inventory metrics
  const inventoryMetrics = useMemo(() => {
    const activeCount = products.filter((p) => p?.is_active !== false).length;
    let totalUnits = 0;
    const outOfStockList: any[] = [];
    const lowStockList: any[] = [];

    for (const p of products) {
      const stock = getVariantStockSum(p);
      totalUnits += stock;
      if (stock <= 0) {
        outOfStockList.push({ ...p, computedStock: stock });
      } else if (stock <= 5) {
        lowStockList.push({ ...p, computedStock: stock });
      }
    }

    return {
      activeCount,
      totalUnits,
      outOfStockList,
      lowStockList,
      alertSkus: [...outOfStockList, ...lowStockList].slice(0, 5),
    };
  }, [products]);

  // Real Haute Circle 12-tier family distribution
  const loyaltyDistribution = useMemo(() => {
    const families = {
      bronze: { label: 'Đồng (I–III)', count: 0, tiers: MEMBERSHIP_TIERS.slice(0, 3) },
      silver: { label: 'Bạc (I–III)', count: 0, tiers: MEMBERSHIP_TIERS.slice(3, 6) },
      gold: { label: 'Vàng (I–III)', count: 0, tiers: MEMBERSHIP_TIERS.slice(6, 9) },
      diamond: { label: 'Kim Cương (I–III)', count: 0, tiers: MEMBERSHIP_TIERS.slice(9, 12) },
    };

    for (const c of customers) {
      const pts = Number(c?.loyaltyPoints ?? c?.points ?? Math.floor(Number(c?.totalSpent || 0) / 10000));
      const tier = getTierForPoints(pts);
      if (tier.id.startsWith('diamond')) families.diamond.count += 1;
      else if (tier.id.startsWith('gold')) families.gold.count += 1;
      else if (tier.id.startsWith('silver')) families.silver.count += 1;
      else families.bronze.count += 1;
    }

    return families;
  }, [customers]);

  const maxRev = useMemo(
    () => Math.max(1, ...revenueSeries.map((r) => r.revenue)),
    [revenueSeries]
  );
  const periodTotals = useMemo(() => {
    const revSum = revenueSeries.reduce((s, r) => s + Number(r.revenue || 0), 0);
    const ordSum = revenueSeries.reduce((s, r) => s + Number(r.orders || 0), 0);
    return {
      revSum,
      ordSum,
      aov: ordSum > 0 ? Math.round(revSum / ordSum) : 0,
    };
  }, [revenueSeries]);

  const inspectedBucket = revenueSeries[selectedBucketIdx] || revenueSeries[revenueSeries.length - 1];

  return (
    <AdminLayout
      title="Trung Tâm Điều Hành Thương Hiệu"
      subtitle="Số liệu tài chính, kho vận và AI Business Intelligence đồng bộ trực tiếp máy chủ"
    >
      <div className="space-y-6">
        {/* Top Action Strip */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[var(--border)]">
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
              Dữ Liệu Đối Soát Thời Gian Thực · Đồng Bộ Máy Chủ
            </span>
            {(kpiError || orderStatsError || inventoryError || customersError) && !overviewLoading && (
              <button
                type="button"
                onClick={() => setOverviewAttempt((n) => n + 1)}
                className="min-h-[32px] px-2.5 rounded-[4px] border border-[var(--status-error)]/40 text-[var(--status-error)] hover:bg-[var(--status-error)]/10 font-mono text-[10.5px] uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Tải lại chỉ số lỗi</span>
              </button>
            )}
          </div>
          <AnalyticsExportButton periodLabel={`Báo cáo ${period}`} />
        </div>

        {/* =================================================================
            A. EXECUTIVE KPI OVERVIEW (4 Cards)
            ================================================================= */}
        <section aria-label="Chỉ số điều hành chủ chốt" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {metricCards.map((card) => {
            const Icon = card.icon;
            return (
              <article
                key={card.label}
                className={`p-5 rounded-[6px] bg-[var(--bg-card)] border transition-colors space-y-2.5 ${
                  card.unavailable ? 'border-[var(--status-warning)]/45' : 'border-[var(--border)] hover:border-[var(--accent)]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--text-muted)]">
                    {card.label}
                  </span>
                  <Icon className="w-4 h-4 text-[var(--accent)] shrink-0" />
                </div>
                <strong
                  className={`block font-mono av-num-tabular text-xl sm:text-2xl font-semibold ${
                    card.unavailable ? 'text-[var(--status-warning)] text-base sm:text-lg' : 'text-[var(--text-primary)]'
                  }`}
                >
                  {card.value}
                </strong>
                <p className="text-[11px] text-[var(--text-secondary)] border-t border-[var(--border)] pt-2">
                  {card.sub}
                </p>
              </article>
            );
          })}
        </section>

        {/* =================================================================
            B. REVENUE ANALYTICS (7d / 30d / 90d / 12m / Custom Date Range)
            ================================================================= */}
        <section
          aria-label="Phân tích doanh thu"
          className="p-5 sm:p-6 bg-[var(--bg-card)] border border-[var(--border)] space-y-5"
        >
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[var(--border)] pb-4">
            <div>
              <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--accent)] block">
                DOANH THU &amp; ĐƠN HÀNG ĐÃ GIAO
              </span>
              <h2 className="font-sans text-lg sm:text-xl font-semibold text-[var(--text-heading)] tracking-tight">
                Biểu Đồ Tăng Trưởng Theo Chu Kỳ
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {[
                { id: 'week', label: '7 ngày' },
                { id: 'month', label: '30 ngày' },
                { id: 'quarter', label: '90 ngày' },
                { id: 'year', label: '12 tháng' },
                { id: 'custom', label: 'Tùy chọn' },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  aria-pressed={period === t.id}
                  onClick={() => setPeriod(t.id as RevenuePeriod)}
                  className={`min-h-[36px] px-3 rounded-[4px] font-mono text-[11px] uppercase border transition-colors cursor-pointer ${
                    period === t.id
                      ? 'bg-[var(--accent)] text-[var(--accent-contrast)] border-[var(--accent)] font-semibold'
                      : 'bg-[var(--bg-page)] text-[var(--text-secondary)] border-[var(--border)] hover:border-[var(--accent)]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setShowNumericTable((v) => !v)}
                className="min-h-[36px] px-3 rounded-[4px] font-mono text-[11px] uppercase border border-[var(--border)] bg-[var(--bg-page)] text-[var(--text-primary)] hover:border-[var(--accent)] cursor-pointer"
              >
                {showNumericTable ? 'Ẩn bảng' : 'Xem bảng'}
              </button>
            </div>
          </div>

          {period === 'custom' && (
            <div className="flex flex-wrap items-center gap-3 p-3 bg-[var(--bg-page)] border border-[var(--border)]">
              <label className="text-xs font-mono flex items-center gap-2">
                <span>Từ ngày:</span>
                <input
                  type="date"
                  value={customStart}
                  onChange={(e) => setCustomStart(e.target.value)}
                  className="min-h-[36px] px-2 border border-[var(--border)] bg-[var(--input-bg)]"
                />
              </label>
              <label className="text-xs font-mono flex items-center gap-2">
                <span>Đến ngày:</span>
                <input
                  type="date"
                  value={customEnd}
                  onChange={(e) => setCustomEnd(e.target.value)}
                  className="min-h-[36px] px-2 border border-[var(--border)] bg-[var(--input-bg)]"
                />
              </label>
            </div>
          )}

          {hasRevenueRange && !revenueLoading && !revenueLoadError && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="p-3 bg-[var(--bg-page)] border border-[var(--border)]">
                <span className="font-mono text-[10px] uppercase text-[var(--text-muted)] block">Tổng doanh thu kỳ chọn</span>
                <strong className="font-mono av-num-tabular text-base text-[var(--text-primary)]">
                  {formatCurrency(periodTotals.revSum)}
                </strong>
              </div>
              <div className="p-3 bg-[var(--bg-page)] border border-[var(--border)]">
                <span className="font-mono text-[10px] uppercase text-[var(--text-muted)] block">Số đơn hợp lệ kỳ chọn</span>
                <strong className="font-mono av-num-tabular text-base text-[var(--text-primary)]">
                  {periodTotals.ordSum} đơn
                </strong>
              </div>
              <div className="p-3 bg-[var(--bg-page)] border border-[var(--border)]">
                <span className="font-mono text-[10px] uppercase text-[var(--text-muted)] block">AOV kỳ chọn</span>
                <strong className="font-mono av-num-tabular text-base text-[var(--accent)]">
                  {formatCurrency(periodTotals.aov)}
                </strong>
              </div>
            </div>
          )}

          {!hasRevenueRange ? (
            <EmptyState title="Chọn ngày bắt đầu và ngày kết thúc" />
          ) : revenueLoading ? (
            <LoadingState label="Đang tổng hợp doanh thu từ máy chủ..." />
          ) : revenueLoadError ? (
            <ErrorState
              title="Không thể tải doanh thu"
              message="Chưa có số liệu xác nhận cho kỳ đã chọn. Hãy thử tải lại."
              onRetry={() => setRevenueLoadAttempt((attempt) => attempt + 1)}
            />
          ) : revenueSeries.length === 0 ? (
            <EmptyState
              title="Chưa có dữ liệu doanh thu trong kỳ"
              description="Máy chủ chưa ghi nhận đơn trạng thái Đã giao (delivered) trong khoảng thời gian đang chọn."
            />
          ) : (
            <div className="space-y-4">
              {inspectedBucket && (
                <div className="p-3 bg-[var(--bg-page)] border border-[var(--border)] flex flex-wrap items-center justify-between gap-3 text-xs font-mono">
                  <span className="text-[var(--accent)] font-semibold">Mốc: {inspectedBucket.date}</span>
                  <span className="av-num-tabular text-[var(--text-primary)]">
                    Doanh thu: <strong>{formatCurrency(inspectedBucket.revenue)}</strong>
                  </span>
                  <span className="av-num-tabular text-[var(--text-secondary)]">
                    Số đơn: <strong>{inspectedBucket.orders ?? 0}</strong>
                  </span>
                </div>
              )}

              <div className="flex items-end gap-2 h-48 pt-4 border-b border-[var(--border)] overflow-x-auto pb-1">
                {revenueSeries.map((pt, idx) => {
                  const pct = Math.max(8, Math.round((pt.revenue / maxRev) * 100));
                  const active = idx === selectedBucketIdx;
                  return (
                    <button
                      key={pt.date}
                      type="button"
                      onClick={() => setSelectedBucketIdx(idx)}
                      onMouseEnter={() => setSelectedBucketIdx(idx)}
                      className="flex-1 min-w-[38px] h-full flex flex-col justify-end items-center gap-1.5 group"
                      aria-label={`${pt.date}: ${formatCurrency(pt.revenue)}`}
                    >
                      <div className="w-full max-w-[32px] flex-1 flex items-end">
                        <span
                          className={`w-full transition-all ${
                            active ? 'bg-[var(--accent)]' : 'bg-[var(--accent)]/45 group-hover:bg-[var(--accent)]/75'
                          }`}
                          style={{ height: `${pct}%` }}
                        />
                      </div>
                      <span className="font-mono text-[9.5px] text-[var(--text-muted)] truncate max-w-full">
                        {pt.date.slice(-5)}
                      </span>
                    </button>
                  );
                })}
              </div>

              {showNumericTable && (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead>
                      <tr className="border-b border-[var(--border)] text-[var(--text-muted)] font-mono">
                        <th className="py-2 px-3">Ngày / Tháng</th>
                        <th className="py-2 px-3">Doanh Thu</th>
                        <th className="py-2 px-3">Số Đơn Hợp Lệ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border)]">
                      {revenueSeries.map((row) => (
                        <tr key={row.date}>
                          <td className="py-2 px-3 font-mono">{row.date}</td>
                          <td className="py-2 px-3 font-mono av-num-tabular font-semibold">{formatCurrency(row.revenue)}</td>
                          <td className="py-2 px-3 font-mono av-num-tabular">{row.orders ?? 0}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </section>

        {/* =================================================================
            C. ORDER MANAGEMENT OVERVIEW
            ================================================================= */}
        <section
          aria-label="Quản lý đơn hàng"
          className="p-5 sm:p-6 bg-[var(--bg-card)] border border-[var(--border)] space-y-4"
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--accent)] block">
                ĐỐI SOÁT ĐƠN HÀNG
              </span>
              <h2 className="font-sans text-lg sm:text-xl font-semibold text-[var(--text-heading)] tracking-tight">Sổ Theo Dõi Đơn Hàng</h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={orderSearch}
                  onChange={(e) => {
                    setOrderSearch(e.target.value);
                    setOrderPage(1);
                  }}
                  placeholder="Tìm mã đơn hoặc khách..."
                  aria-label="Tìm kiếm đơn hàng"
                  className="min-h-[38px] pl-8 pr-8 text-xs border border-[var(--border)] bg-[var(--input-bg)]"
                />
                {orderSearch && (
                  <button
                    type="button"
                    onClick={() => {
                      setOrderSearch('');
                      setOrderPage(1);
                    }}
                    aria-label="Xóa từ khóa tìm kiếm đơn hàng"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <Link
                to="/admin/orders"
                className="min-h-[38px] px-3.5 border border-[var(--border)] hover:border-[var(--accent)] font-mono text-[10.5px] uppercase tracking-wider inline-flex items-center gap-1 text-[var(--accent)]"
              >
                <span>Mở Quản Lý Đầy Đủ</span>
                <ArrowRightIcon className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5 pb-2 border-b border-[var(--border)]">
            {[
              { id: 'all', label: 'Tất cả' },
              { id: 'pending', label: 'Chờ xác nhận' },
              { id: 'confirmed', label: 'Đã xác nhận' },
              { id: 'shipping', label: 'Đang giao' },
              { id: 'delivered', label: 'Đã giao' },
              { id: 'cancelled', label: 'Đã hủy' },
            ].map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => {
                  setOrderStatusFilter(st.id);
                  setOrderPage(1);
                }}
                className={`min-h-[34px] px-3 font-mono text-[10.5px] border transition-colors ${
                  orderStatusFilter === st.id
                    ? 'bg-[var(--accent)] text-[var(--accent-contrast)] border-[var(--accent)] font-semibold'
                    : 'bg-[var(--bg-page)] text-[var(--text-secondary)] border-[var(--border)]'
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>

          {ordersLoading ? (
            <LoadingState label="Đang tải danh sách đơn hàng..." />
          ) : ordersLoadError ? (
            <ErrorState
              title="Không thể tải danh sách đơn hàng"
              message="Số liệu đơn hàng theo bộ lọc hiện tại chưa tải được. Vui lòng thử lại."
              onRetry={() => setOrdersAttempt((n) => n + 1)}
            />
          ) : orders.length === 0 ? (
            <EmptyState
              title="Chưa có đơn hàng phù hợp"
              description="Thử thay đổi từ khóa hoặc bộ lọc trạng thái đơn hàng."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--border)] text-[var(--text-muted)] font-mono uppercase text-[10px]">
                    <th className="py-2.5 px-3">Mã Đơn</th>
                    <th className="py-2.5 px-3">Khách Hàng</th>
                    <th className="py-2.5 px-3">Ngày Đặt</th>
                    <th className="py-2.5 px-3">Tổng Tiền</th>
                    <th className="py-2.5 px-3">Thanh Toán</th>
                    <th className="py-2.5 px-3">Trạng Thái</th>
                    <th className="py-2.5 px-3 text-right">Chi Tiết</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {orders.map((o) => {
                    const oid = o._id || o.id;
                    const code = o.orderNumber || o.orderCode || String(oid || '').slice(-8).toUpperCase();
                    return (
                      <tr key={oid} className="hover:bg-[var(--table-row-hover)]">
                        <td className="py-3 px-3 font-mono font-semibold text-[var(--text-primary)]">{code}</td>
                        <td className="py-3 px-3">{o.shipping_address?.full_name || o.user_id?.fullName || 'Khách hàng'}</td>
                        <td className="py-3 px-3 font-mono av-num-tabular text-[var(--text-secondary)]">
                          {formatDate(o.createdAt || new Date().toISOString())}
                        </td>
                        <td className="py-3 px-3 font-mono av-num-tabular font-semibold">
                          {formatCurrency(o.total_price || o.totalAmount || 0)}
                        </td>
                        <td className="py-3 px-3">
                          <StatusBadge
                            variant={o.payment_status === 'paid' ? 'success' : o.payment_status === 'refunded' ? 'danger' : 'warning'}
                            size="sm"
                          >
                            {(o.payment_method || 'cod').toUpperCase()} · {translatePaymentStatus(o.payment_status)}
                          </StatusBadge>
                        </td>
                        <td className="py-3 px-3">
                          <StatusBadge
                            variant={
                              o.status === 'delivered'
                                ? 'success'
                                : o.status === 'cancelled'
                                ? 'danger'
                                : o.status === 'pending'
                                ? 'warning'
                                : 'info'
                            }
                            size="sm"
                          >
                            {translateOrderStatus(o.status)}
                          </StatusBadge>
                        </td>
                        <td className="py-3 px-3 text-right">
                          <button
                            type="button"
                            onClick={() => void handleInspectOrder(o)}
                            className="min-h-[32px] px-3 border border-[var(--border)] hover:border-[var(--accent)] font-mono text-[10px]"
                          >
                            Chi tiết
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {inspectedOrder && (
            <div className="p-4 bg-[var(--bg-page)] border border-[var(--accent)] space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <strong className="font-mono text-[var(--accent)]">
                  INSPECTOR · {inspectedOrder.orderNumber || String(inspectedOrder._id || '').slice(-8).toUpperCase()}
                </strong>
                <button
                  type="button"
                  onClick={() => setInspectedOrder(null)}
                  className="p-1 border border-[var(--border)]"
                  aria-label="Đóng chi tiết đơn hàng"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <p className="text-[var(--text-secondary)]">
                Người nhận: {inspectedOrder.shipping_address?.full_name || '—'} ·{' '}
                {inspectedOrder.shipping_address?.phone || '—'} ·{' '}
                {inspectedOrder.shipping_address?.address_detail || ''}, {inspectedOrder.shipping_address?.city || ''}
              </p>
              {inspectedOrderItems.length > 0 && (
                <ul className="divide-y divide-[var(--border)] border-t border-[var(--border)] pt-2">
                  {inspectedOrderItems.map((it: any, idx: number) => (
                    <li key={idx} className="py-1.5 flex justify-between">
                      <span>{it.product_name || it.product_id?.name || 'Sản phẩm'} × {it.quantity}</span>
                      <span className="font-mono av-num-tabular">{formatCurrency((it.price || 0) * (it.quantity || 1))}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {orderTotalPages > 1 && (
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={orderPage <= 1}
                onClick={() => setOrderPage((p) => Math.max(1, p - 1))}
                className="min-h-[34px] px-3 border border-[var(--border)] font-mono text-xs disabled:opacity-40"
              >
                ← Trước
              </button>
              <span className="font-mono text-xs">
                Trang {orderPage} / {orderTotalPages}
              </span>
              <button
                type="button"
                disabled={orderPage >= orderTotalPages}
                onClick={() => setOrderPage((p) => Math.min(orderTotalPages, p + 1))}
                className="min-h-[34px] px-3 border border-[var(--border)] font-mono text-xs disabled:opacity-40"
              >
                Sau →
              </button>
            </div>
          )}
        </section>

        {/* =================================================================
            D & E. INVENTORY INTELLIGENCE + HAUTE CIRCLE 12-TIER SUMMARY
            ================================================================= */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* D. Inventory Intelligence */}
          <section className="p-5 sm:p-6 rounded-[6px] bg-[var(--bg-card)] border border-[var(--border)] space-y-4">
            <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
              <div>
                <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--accent)] block">
                  KHO HÀNG &amp; SKU (NGƯỠNG CẢNH BÁO 1–5)
                </span>
                <h2 className="font-sans text-lg sm:text-xl font-semibold text-[var(--text-heading)] tracking-tight">Tình Trạng Tồn Kho Thực Tế</h2>
              </div>
              <Link to="/admin/products" className="font-mono text-[10.5px] text-[var(--accent)] hover:underline">
                Quản lý SKU →
              </Link>
            </div>

            {overviewLoading ? (
              <LoadingState label="Đang kiểm tra tồn kho thực tế..." />
            ) : inventoryError ? (
              <ErrorState
                title="Không thể tải dữ liệu tồn kho"
                message="Danh sách SKU và ngưỡng cảnh báo tồn kho chưa được xác nhận từ máy chủ."
                onRetry={() => setOverviewAttempt((n) => n + 1)}
              />
            ) : (
            <>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
              <div className="p-3 bg-[var(--bg-page)] border border-[var(--border)]">
                <span className="font-mono text-[9.5px] uppercase text-[var(--text-muted)] block">SKU Đang Bán</span>
                <strong className="font-mono av-num-tabular text-lg">{inventoryMetrics.activeCount}</strong>
              </div>
              <div className="p-3 bg-[var(--bg-page)] border border-[var(--border)]">
                <span className="font-mono text-[9.5px] uppercase text-[var(--text-muted)] block">Tổng Đơn Vị</span>
                <strong className="font-mono av-num-tabular text-lg">{inventoryMetrics.totalUnits}</strong>
              </div>
              <div className="p-3 bg-[var(--bg-page)] border border-[var(--status-error)]/40">
                <span className="font-mono text-[9.5px] uppercase text-[var(--status-error)] block">Hết Hàng (≤0)</span>
                <strong className="font-mono av-num-tabular text-lg text-[var(--status-error)]">
                  {inventoryMetrics.outOfStockList.length}
                </strong>
              </div>
              <div className="p-3 bg-[var(--bg-page)] border border-[var(--status-warning)]/40">
                <span className="font-mono text-[9.5px] uppercase text-[var(--status-warning)] block">Sắp Hết (1–5)</span>
                <strong className="font-mono av-num-tabular text-lg text-[var(--status-warning)]">
                  {inventoryMetrics.lowStockList.length}
                </strong>
              </div>
            </div>

            {inventoryMetrics.alertSkus.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)] py-3">
                Tất cả sản phẩm hiện có trên hệ thống đều đáp ứng ngưỡng tồn kho an toàn (&gt; 5 đơn vị).
              </p>
            ) : (
              <div className="space-y-2">
                {inventoryMetrics.alertSkus.map((sku) => (
                  <div
                    key={sku._id || sku.id}
                    className="p-3 bg-[var(--bg-page)] border border-[var(--border)] flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <AlertTriangle className="w-3.5 h-3.5 text-[var(--status-warning)] shrink-0" />
                      <span className="truncate font-medium">{sku.name}</span>
                    </div>
                    <StatusBadge variant={sku.computedStock <= 0 ? 'danger' : 'warning'} size="sm">
                      Tồn: {sku.computedStock}
                    </StatusBadge>
                  </div>
                ))}
              </div>
            )}
            </>
            )}
          </section>

          {/* E. Customer & 12-Tier Haute Circle Distribution */}
          <section className="p-5 sm:p-6 rounded-[6px] bg-[var(--bg-card)] border border-[var(--border)] space-y-4">
            <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
              <div>
                <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--accent)] block">
                  HAUTE CIRCLE · 12 BẬC HỘI VIÊN
                </span>
                <h2 className="font-sans text-lg sm:text-xl font-semibold text-[var(--text-heading)] tracking-tight">Phân Tầng Khách Hàng Thực Tế</h2>
              </div>
              <Link to="/admin/loyalty" className="font-mono text-[10.5px] text-[var(--accent)] hover:underline">
                Chi tiết Loyalty →
              </Link>
            </div>

            {overviewLoading ? (
              <LoadingState label="Đang tải phân tầng hội viên..." />
            ) : customersError ? (
              <ErrorState
                title="Không thể tải phân tầng khách hàng"
                message="Danh sách hồ sơ khách hàng chưa đồng bộ được từ máy chủ."
                onRetry={() => setOverviewAttempt((n) => n + 1)}
              />
            ) : (
            <>
            <div className="grid grid-cols-2 gap-3">
              {Object.entries(loyaltyDistribution).map(([key, fam]) => (
                <div key={key} className="p-3.5 bg-[var(--bg-page)] border border-[var(--border)] space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono font-semibold text-[var(--accent)]">{fam.label}</span>
                    <Award className="w-3.5 h-3.5 text-[var(--accent)]" />
                  </div>
                  <strong className="font-mono av-num-tabular text-lg block text-[var(--text-primary)]">
                    {fam.count} hội viên
                  </strong>
                  <span className="text-[10.5px] text-[var(--text-muted)] block">
                    {fam.tiers.map((t) => `${t.nameVi} (${t.minPoints.toLocaleString('vi-VN')})`).join(' · ')}
                  </span>
                </div>
              ))}
            </div>
            <p className="text-[11px] font-mono text-[var(--text-muted)]">
              Quy đổi chính thức: 10.000 ₫ = 1 điểm · Tính trên {customers.length} hồ sơ khách hàng từ máy chủ.
            </p>
            </>
            )}
          </section>
        </div>

        {/* =================================================================
            F. PROACTIVE AI BUSINESS INSIGHTS (Security Level 1-4 Preserved)
            ================================================================= */}
        <section className="bg-[var(--bg-card)] border border-[var(--border)] p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[var(--border)] pb-3">
            <div className="flex items-center gap-2.5">
              <Sparkles className="w-4 h-4 text-[var(--accent)]" />
              <div>
                <h2 className="font-sans text-lg font-semibold text-[var(--text-heading)] tracking-tight flex items-center gap-2">
                  <span>AI Business Insights — Phân Tích Chủ Động</span>
                  <StatusBadge variant="accent" size="sm">{insights.length} Phát Hiện</StatusBadge>
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Nguồn thực thi: Admin AI ToolRegistry &amp; AdminAiAuditLog (L3 yêu cầu xác nhận HMAC)
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={loadInsights}
                disabled={isScanningInsights}
                className="min-h-[38px] px-3 bg-[var(--bg-page)] border border-[var(--border)] text-xs font-mono flex items-center gap-1.5"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isScanningInsights ? 'animate-spin' : ''}`} />
                <span>Quét Lại</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {insights.map((ins, idx) => (
              <div
                key={idx}
                className="p-4 bg-[var(--bg-page)] border border-[var(--border)] flex flex-col justify-between space-y-3"
              >
                <div className="space-y-1.5">
                  <StatusBadge
                    variant={ins.severity === 'high' || ins.severity === 'critical' ? 'danger' : 'warning'}
                    size="sm"
                    uppercase
                  >
                    {translateSeverity(ins.severity)}
                  </StatusBadge>
                  <h3 className="font-semibold text-xs text-[var(--text-primary)]">{ins.title}</h3>
                  <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">{ins.explanation}</p>
                </div>

                {ins.recommendedAction && (
                  <button
                    type="button"
                    onClick={() => {
                      openSidebar();
                      sendMessage(ins.recommendedAction?.suggestedPrompt || ins.title);
                    }}
                    className="w-full min-h-[36px] px-3 border border-[var(--accent)] text-[var(--accent)] hover:bg-[var(--accent)] hover:text-[var(--accent-contrast)] text-xs font-mono font-semibold flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <span>{ins.recommendedAction.label || 'Phân tích cùng AI'}</span>
                    <ArrowRightIcon className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}

            {insights.length === 0 && !isScanningInsights && (
              <div className="col-span-3 py-6 text-center text-xs text-[var(--text-muted)]">
                Hệ thống vận hành ổn định. Chưa ghi nhận cảnh báo bất thường trong kho và đơn hàng.
              </div>
            )}
          </div>
        </section>
      </div>
    </AdminLayout>
  );
};
