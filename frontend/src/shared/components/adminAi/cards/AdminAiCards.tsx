import React, { useState } from 'react';
import {
  TrendingUp,
  DollarSign,
  ShoppingBag,
  Package,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  ExternalLink,
  Download,
  Sparkles,
  ArrowRight,
  ShieldAlert,
  RefreshCw,
  Maximize2,
  AlertCircle,
} from 'lucide-react';
import { useAdminAiStore } from '../../../stores/useAdminAiStore';

// ============================================================================
// 1. KPI METRICS CARD
// ============================================================================

export const AdminAiKpiCard: React.FC<{ data: any }> = ({ data }) => {
  if (!data) return null;

  return (
    <div className="mt-3 p-4 rounded-2xl bg-[#FFFFFF] border border-[#EAE5DB] shadow-[0_2px_12px_rgba(52,72,59,0.04)] space-y-3">
      <div className="flex items-center justify-between border-b border-[#EAE5DB] pb-2.5">
        <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#536B5B] flex items-center gap-1.5">
          <TrendingUp className="w-3.5 h-3.5 text-[#536B5B]" />
          <span>Chỉ số kinh doanh ({data.period || 'Thời gian thực'})</span>
        </span>
        <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-[#DCE8DC]/70 text-[#34483B]">
          Dữ liệu xác thực
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <div className="p-3 bg-[#F7F5EF] border border-[#EAE5DB] rounded-xl">
          <div className="text-[11px] text-[#536B5B] flex items-center gap-1 font-medium">
            <DollarSign className="w-3 h-3 text-[#C5AD7A]" />
            <span>Doanh thu thuần</span>
          </div>
          <div className="mt-1 text-base font-bold text-[#34483B] tabular-nums truncate">
            {data.formattedRevenue || '0 ₫'}
          </div>
        </div>

        <div className="p-3 bg-[#F7F5EF] border border-[#EAE5DB] rounded-xl">
          <div className="text-[11px] text-[#536B5B] flex items-center gap-1 font-medium">
            <ShoppingBag className="w-3 h-3 text-[#536B5B]" />
            <span>Số đơn hàng</span>
          </div>
          <div className="mt-1 text-base font-bold text-[#34483B] tabular-nums">
            {data.totalOrders || 0} <span className="text-xs font-normal text-[#536B5B]">đơn</span>
          </div>
        </div>

        <div className="p-3 bg-[#F7F5EF] border border-[#EAE5DB] rounded-xl">
          <div className="text-[11px] text-[#536B5B] font-medium">AOV đơn đã ghi nhận</div>
          <div className="mt-1 text-sm font-semibold text-[#34483B] tabular-nums truncate">
            {data.formattedAov || '0 ₫'}
          </div>
        </div>

        <div className="p-3 bg-[#F7F5EF] border border-[#EAE5DB] rounded-xl">
          <div className="text-[11px] text-[#536B5B] font-medium">Đơn đã thanh toán</div>
          <div className="mt-1 text-sm font-semibold text-[#536B5B] tabular-nums">
            {data.paidOrders || 0} / {data.totalOrders || 0}
          </div>
        </div>
      </div>
      <p className="text-[11px] text-[#536B5B]/80 leading-relaxed">
        Doanh thu gồm đơn đã giao và đã thanh toán hoặc COD hợp lệ, không tính đơn hoàn tiền. Theo ngày tạo: đã giao {data.deliveredOrders || 0}; đã hủy {data.cancelledOrders || 0}; trạng thái đã hoàn tiền {data.refundedOrders || 0}.
      </p>
    </div>
  );
};

// ============================================================================
// 2. SVG CHART CARD (Line & Bar)
// ============================================================================

export const AdminAiChartCard: React.FC<{ data: any; type?: 'line' | 'bar' | 'pie' | 'comparison' }> = ({ data, type = 'line' }) => {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  // Normalize points from dataPoints (trend), comparison (MoM/WoW), or products (top selling)
  const rawPoints = Array.isArray(data?.dataPoints)
    ? data.dataPoints
    : data?.current && data?.previous
      ? [
          { date: data.previous.period || 'Kỳ trước', revenue: Number(data.previous.revenue || 0), orders: Number(data.previous.orders || 0) },
          { date: data.current.period || 'Kỳ này', revenue: Number(data.current.revenue || 0), orders: Number(data.current.orders || 0) },
        ]
      : Array.isArray(data?.products)
        ? data.products.map((p: any) => ({
            date: String(p.name || 'Sản phẩm').slice(0, 18),
            revenue: Number(p.revenue || p.totalRevenue || 0),
            orders: Number(p.unitsSold || p.totalQuantity || 0),
          }))
        : [];

  if (!rawPoints.length) return null;
  const points = rawPoints;

  const maxRevenue = Math.max(...points.map((p: any) => p.revenue || 0), 1);
  const chartHeight = 130;
  const chartWidth = 340;
  const paddingX = 24;
  const paddingY = 20;

  if (type === 'pie') {
    const total = points.reduce((acc: number, p: any) => acc + Math.max(0, Number(p.revenue || 0)), 0) || 1;
    const palette = ['#536B5B', '#A8BFA9', '#C5AD7A', '#34483B', '#DCE8DC'];
    let cumulative = 0;
    const radius = 44;
    const circumference = 2 * Math.PI * radius;

    return (
      <div className="mt-3 p-4 rounded-2xl bg-[#FFFFFF] border border-[#EAE5DB] shadow-[0_2px_12px_rgba(52,72,59,0.04)] space-y-3">
        <div className="flex items-center justify-between border-b border-[#EAE5DB] pb-2">
          <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#536B5B] flex items-center gap-1.5">
            <TrendingUp className="w-3.5 h-3.5 text-[#536B5B]" />
            <span>Tỷ trọng đóng góp</span>
          </span>
        </div>
        <div className="flex flex-col sm:flex-row items-center gap-4">
          <svg viewBox="0 0 120 120" className="w-28 h-28 shrink-0 -rotate-90">
            {points.slice(0, 5).map((pt: any, idx: number) => {
              const val = Math.max(0, Number(pt.revenue || 0));
              const fraction = val / total;
              const dash = fraction * circumference;
              const offset = -cumulative * circumference;
              cumulative += fraction;
              return (
                <circle
                  key={idx}
                  cx="60"
                  cy="60"
                  r={radius}
                  fill="transparent"
                  stroke={palette[idx % palette.length]}
                  strokeWidth="18"
                  strokeDasharray={`${dash} ${circumference}`}
                  strokeDashoffset={offset}
                />
              );
            })}
          </svg>
          <div className="flex-1 w-full space-y-1.5">
            {points.slice(0, 5).map((pt: any, idx: number) => {
              const pct = Math.round((Math.max(0, Number(pt.revenue || 0)) / total) * 100);
              return (
                <div key={idx} className="flex items-center justify-between text-xs gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: palette[idx % palette.length] }} />
                    <span className="truncate text-[#34483B]">{pt.date}</span>
                  </div>
                  <span className="font-semibold text-[#536B5B] tabular-nums shrink-0">{pct}%</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  if (type === 'bar' || type === 'comparison' || points.length <= 2) {
    const barGap = 16;
    const usableW = chartWidth - paddingX * 2;
    const barW = Math.min(48, Math.max(16, (usableW - barGap * (points.length - 1)) / Math.max(points.length, 1)));
    const totalBarsW = points.length * barW + Math.max(0, points.length - 1) * barGap;
    const startX = (chartWidth - totalBarsW) / 2;

    return (
      <div className="mt-3 p-4 rounded-2xl bg-[#FFFFFF] border border-[#EAE5DB] shadow-[0_2px_12px_rgba(52,72,59,0.04)] space-y-3">
        <div className="flex items-center justify-between text-xs border-b border-[#EAE5DB] pb-2">
          <span className="font-mono font-semibold uppercase tracking-wider text-[var(--accent)] flex items-center gap-1.5">
            <TrendingUp className="w-3.5 h-3.5" />
            <span>Biểu đồ đối chiếu ({data?.period || 'So sánh'})</span>
          </span>
          <span className="text-[10px] font-mono text-[var(--text-muted)]">
            Cao nhất: {new Intl.NumberFormat('vi-VN', { notation: 'compact', currency: 'VND' }).format(maxRevenue)}₫
          </span>
        </div>

        <svg viewBox={`0 0 ${chartWidth} ${chartHeight}`} className="w-full h-32 overflow-visible select-none">
          <line x1={paddingX} y1={chartHeight - paddingY} x2={chartWidth - paddingX} y2={chartHeight - paddingY} stroke="var(--border)" strokeDasharray="3 3" />
          {points.map((pt: any, idx: number) => {
            const h = Math.max(4, ((pt.revenue || 0) / maxRevenue) * (chartHeight - paddingY * 2));
            const x = startX + idx * (barW + barGap);
            const y = chartHeight - paddingY - h;
            return (
              <g key={idx}>
                <rect x={x} y={y} width={barW} height={h} rx="4" fill="var(--accent)" opacity={idx === points.length - 1 ? 1 : 0.72} />
                <text x={x + barW / 2} y={chartHeight - 5} textAnchor="middle" fontSize="9" fill="var(--text-muted)">
                  {pt.date}
                </text>
              </g>
            );
          })}
        </svg>

        <div className="overflow-x-auto border-t border-[var(--border)] pt-2">
          <table className="w-full text-[11px] text-left">
            <thead>
              <tr className="text-[var(--text-muted)] font-mono">
                <th className="py-1">Kỳ / Mục</th>
                <th className="py-1 text-right">Số lượng / Đơn</th>
                <th className="py-1 text-right">Doanh thu</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {points.map((pt: any, idx: number) => (
                <tr key={idx}>
                  <td className="py-1 font-medium text-[var(--text)]">{pt.date}</td>
                  <td className="py-1 text-right font-mono">{Number(pt.orders || 0).toLocaleString('vi-VN')}</td>
                  <td className="py-1 text-right font-mono font-semibold">{new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(pt.revenue || 0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  // Calculate SVG coordinates
  const stepX = (chartWidth - paddingX * 2) / Math.max(points.length - 1, 1);
  const coordinates = points.map((p: any, idx: number) => {
    const x = paddingX + idx * stepX;
    const y = chartHeight - paddingY - (p.revenue / maxRevenue) * (chartHeight - paddingY * 2);
    return { x, y, ...p };
  });

  const linePath = coordinates.reduce(
    (acc: string, curr: any, idx: number) => (idx === 0 ? `M ${curr.x} ${curr.y}` : `${acc} L ${curr.x} ${curr.y}`),
    ''
  );

  const areaPath = `${linePath} L ${coordinates[coordinates.length - 1].x} ${chartHeight - paddingY} L ${coordinates[0].x} ${chartHeight - paddingY} Z`;

  return (
    <div className="mt-3 p-4 rounded-xl bg-[var(--bg-card)] border border-[var(--border)] shadow-md space-y-2">
      <div className="flex items-center justify-between text-xs">
        <span className="font-mono font-semibold uppercase tracking-wider text-[var(--accent)] flex items-center gap-1.5">
          <TrendingUp className="w-3.5 h-3.5" />
          <span>Biểu đồ doanh thu ({data.period || 'Theo chu kỳ'})</span>
        </span>
        <span className="text-[10px] font-mono text-[var(--text-muted)]">
          Cao nhất: {new Intl.NumberFormat('vi-VN', { notation: 'compact', currency: 'VND' }).format(maxRevenue)}₫
        </span>
      </div>

      {/* SVG Canvas */}
      <div className="relative w-full overflow-hidden flex justify-center py-1">
        <svg viewBox={`0 0 ${chartWidth} ${chartHeight}`} className="w-full h-32 overflow-visible select-none">
          <defs>
            <linearGradient id="aiChartGradient" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.32" />
              <stop offset="100%" stopColor="var(--accent)" stopOpacity="0.0" />
            </linearGradient>
          </defs>

          {/* Grid lines */}
          <line
            x1={paddingX}
            y1={chartHeight - paddingY}
            x2={chartWidth - paddingX}
            y2={chartHeight - paddingY}
            stroke="var(--border)"
            strokeDasharray="3 3"
          />
          <line
            x1={paddingX}
            y1={paddingY}
            x2={chartWidth - paddingX}
            y2={paddingY}
            stroke="var(--border)"
            strokeDasharray="3 3"
          />

          {/* Area fill */}
          <path d={areaPath} fill="url(#aiChartGradient)" />

          {/* Main stroke line */}
          <path d={linePath} fill="none" stroke="var(--accent)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />

          {/* Data Points */}
          {coordinates.map((pt: any, idx: number) => (
            <g key={idx} onMouseEnter={() => setHoveredIndex(idx)} onMouseLeave={() => setHoveredIndex(null)}>
              <circle
                cx={pt.x}
                cy={pt.y}
                r={hoveredIndex === idx ? 5 : 3}
                fill={hoveredIndex === idx ? 'var(--color-accent-hover)' : 'var(--accent)'}
                stroke="var(--bg-card)"
                strokeWidth="2"
                className="transition-all cursor-pointer"
              />
            </g>
          ))}
        </svg>

        {/* Hover Tooltip Overlay */}
        {hoveredIndex !== null && coordinates[hoveredIndex] && (
          <div className="absolute top-2 right-3 p-2 bg-[var(--surface)] border border-[var(--accent)] rounded-lg shadow-lg text-[10px] font-mono pointer-events-none">
            <div className="text-[var(--text-muted)]">{coordinates[hoveredIndex].date}</div>
            <div className="font-bold text-[var(--accent)]">
              {new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(coordinates[hoveredIndex].revenue)}
            </div>
            <div className="text-[var(--text)]">{coordinates[hoveredIndex].orders} đơn hàng</div>
          </div>
        )}
      </div>

      <div className="flex justify-between text-[10px] font-mono text-[var(--text-muted)] px-2 pt-1 border-t border-[var(--border)]">
        <span>{points[0]?.date || ''}</span>
        <span>{points[points.length - 1]?.date || ''}</span>
      </div>
    </div>
  );
};

// ============================================================================
// 3. POSTER PREVIEW CARD
// ============================================================================

export const AdminAiPosterCard: React.FC<{ data: any }> = ({ data }) => {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [decodeFailed, setDecodeFailed] = useState(false);
  const regenerateImage = useAdminAiStore((s: any) => s?.regenerateImage);
  const isGlobalLoading = useAdminAiStore((s: any) => Boolean(s?.isLoading));

  if (!data) return null;

  const isFailedGeneration =
    data.generationStatus === 'FAILED' ||
    data.responseMode === 'IMAGE_ERROR' ||
    data.generationType === 'FAILED';

  const bgValue = data.background?.value;
  const isRealBg = typeof bgValue === 'string' && (bgValue.startsWith('http') || bgValue.startsWith('data:') || bgValue.startsWith('/uploads/'));
  const imageSrc = data.imageUrl || (isRealBg ? bgValue : data.previewUrl || '');
  const designId = data._id || data.designId;
  const studioHref = designId
    ? `/admin/ai-assistant?tab=creative&designId=${encodeURIComponent(String(designId))}`
    : '/admin/ai-assistant?tab=creative';

  if (isFailedGeneration || (data.generationType === 'AI_GENERATED_IMAGE' && (!imageSrc || decodeFailed))) {
    return (
      <div
        data-testid="admin-image-error-card"
        className="mt-2 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-600 dark:text-red-300 text-xs flex items-start gap-2"
      >
        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <div className="font-semibold">Tạo ảnh thất bại ({data.errorCode || 'PROVIDER_UNAVAILABLE'})</div>
          {data.errorMessage && <div className="text-[11px] opacity-90">{data.errorMessage}</div>}
        </div>
      </div>
    );
  }

  const isRasterImageOnly =
    Boolean(imageSrc) &&
    (data.generationType === 'AI_GENERATED_IMAGE' ||
      data.responseMode === 'IMAGE_ONLY' ||
      Boolean(data.imageUrl));

  // IMAGE-ONLY CARD: prioritize the generated raster artwork without text essays, dark gradients, or AI_ASSISTED_LAYOUT overlays
  if (isRasterImageOnly) {
    return (
      <div
        data-testid="admin-image-card"
        className="mt-2 p-2.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border)] shadow-md space-y-2 max-w-[340px]"
      >
        <div
          onClick={() => setIsFullscreen(true)}
          className="relative rounded-lg overflow-hidden bg-[var(--surface)] border border-[var(--border)] cursor-zoom-in group"
          title="Nhấp để xem kích thước lớn"
        >
          <img
            src={imageSrc}
            alt={data.name || 'Hình ảnh được tạo'}
            onError={() => setDecodeFailed(true)}
            className="w-full h-auto max-h-[380px] object-contain mx-auto block"
          />
        </div>

        <div className="flex items-center justify-between gap-1.5 pt-0.5">
          <div className="flex items-center gap-1">
            <a
              href={imageSrc}
              download={`${(data.name || 'atelier_image').replace(/[^a-zA-Z0-9_-]/g, '_')}.png`}
              aria-label="Tải ảnh xuống"
              title="Tải ảnh xuống"
              className="p-1.5 rounded-lg bg-[var(--surface)] hover:bg-[var(--bg-alt)] border border-[var(--border)] text-[var(--text)] transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
            </a>
            <button
              type="button"
              onClick={() => setIsFullscreen(true)}
              aria-label="Xem kích thước lớn"
              title="Xem kích thước lớn"
              className="p-1.5 rounded-lg bg-[var(--surface)] hover:bg-[var(--bg-alt)] border border-[var(--border)] text-[var(--text)] transition-colors cursor-pointer"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
            {typeof regenerateImage === 'function' && (
              <button
                type="button"
                disabled={isGlobalLoading}
                onClick={() => void regenerateImage(data)}
                aria-label="Tạo lại ảnh"
                title="Tạo lại ảnh"
                className="p-1.5 rounded-lg bg-[var(--surface)] hover:bg-[var(--bg-alt)] border border-[var(--border)] text-[var(--text)] transition-colors cursor-pointer disabled:opacity-40"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <a
            href={studioHref}
            aria-label="Mở Trong Studio"
            title="Mở Trong Studio Sáng Tạo"
            className="px-2.5 py-1.5 rounded-lg bg-[var(--accent)] hover:bg-[var(--color-accent-hover)] text-[var(--accent-contrast)] text-[11px] font-semibold inline-flex items-center gap-1 transition-colors"
          >
            <span>Mở Studio</span>
            <ArrowRight className="w-3 h-3" />
          </a>
        </div>

        {isFullscreen && (
          <div
            onClick={() => setIsFullscreen(false)}
            className="fixed inset-0 z-[200] bg-black/90 flex items-center justify-center p-4 backdrop-blur-sm cursor-zoom-out"
          >
            <div className="relative max-w-4xl max-h-[90vh] flex flex-col items-center">
              <img
                src={imageSrc}
                alt="Xem toàn màn hình ảnh đã tạo"
                className="max-h-[82vh] w-auto object-contain rounded-xl shadow-2xl border border-white/20"
              />
              <div className="mt-3 flex items-center gap-4 text-white text-xs font-mono">
                <a
                  href={imageSrc}
                  download={`${(data.name || 'atelier_image').replace(/[^a-zA-Z0-9_-]/g, '_')}.png`}
                  onClick={(e) => e.stopPropagation()}
                  className="px-3 py-1 bg-[var(--accent)] text-[var(--accent-contrast)] rounded font-bold hover:bg-[var(--color-accent-hover)]"
                >
                  Tải Về File Gốc
                </a>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // Explicit Studio editable layout preview (only when mode === EDITABLE_LAYOUT / studio gradient draft)
  const fallbackBgStyle =
    data.background?.type === 'gradient'
      ? { background: `linear-gradient(135deg, ${bgValue || '#1a1918'}, ${data.background?.secondaryValue || '#0d0d0c'})` }
      : { backgroundColor: bgValue && !isRealBg ? bgValue : '#1a1918' };

  return (
    <div className="mt-3 p-4 rounded-xl bg-[var(--bg-card)] border border-[var(--border)] shadow-md space-y-3">
      <div className="flex items-center justify-between border-b border-[var(--border)] pb-2">
        <span className="text-xs font-mono font-semibold uppercase tracking-wider text-[var(--accent)] flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5" />
          <span>Bố Cục Studio ({data.preset || 'Instagram 4:5'})</span>
        </span>
        <div className="flex items-center gap-1.5">
          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[var(--accent)]/15 text-[var(--accent)] border border-[var(--accent)]/30 font-bold">
            {data.width} × {data.height}
          </span>
        </div>
      </div>

      <div
        className="relative w-full max-w-[280px] mx-auto rounded-xl overflow-hidden shadow-2xl border border-white/20 bg-neutral-900"
        title={data.name || 'Bố cục Studio'}
      >
        <div className="w-full aspect-[4/5] flex flex-col items-center justify-center p-4 text-center text-white" style={fallbackBgStyle}>
          <span className="text-[10px] font-mono uppercase tracking-widest opacity-80">Bố Cục Có Thể Chỉnh Sửa</span>
          <span className="mt-2 font-sans text-sm font-semibold line-clamp-2">{data.name || 'Áp Phích 404Studio'}</span>
        </div>
        <div className="p-2.5 bg-neutral-950/90 flex items-center justify-between">
          <div className="text-white text-xs font-bold truncate">{data.name || 'Áp Phích 404Studio'}</div>
          <span className="text-[9px] font-mono bg-white/10 text-white/90 px-1.5 py-0.5 rounded">
            {data.layers?.length || 0} lớp
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2 pt-1">
        <a
          href={studioHref}
          className="py-2 px-3 rounded-lg bg-[var(--accent)] hover:bg-[var(--color-accent-hover)] text-[var(--accent-contrast)] text-xs font-semibold text-center flex items-center justify-center gap-1.5 transition-colors shadow-sm"
        >
          <span>Mở Trong Studio</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </a>
      </div>
    </div>
  );
};

// ============================================================================
// 4. CONFIRMATION REQUIRED CARD (LEVEL 3 ACTIONS)
// ============================================================================

export const AdminAiConfirmationCard: React.FC<{ data: any; onEditPrompt?: (prompt: string) => void }> = ({ data, onEditPrompt }) => {
  const { confirmAction, cancelAction, isLoading } = useAdminAiStore();
  const [isDone, setIsDone] = useState(false);

  if (!data) return null;

  const isCampaignOrVoucher =
    String(data.actionType || '').toLowerCase().includes('campaign') ||
    String(data.actionType || '').toLowerCase().includes('voucher') ||
    Boolean(data.payload?.code || data.payload?.discountValue || data.payload?.discountPercent);

  const handleConfirm = async () => {
    const success = await confirmAction(data);
    if (success) setIsDone(true);
  };

  const handleCancel = () => {
    void cancelAction(data.actionId);
  };

  const handleEdit = () => {
    if (onEditPrompt) {
      onEditPrompt(`Chỉnh sửa đề xuất "${data.title || 'chiến dịch'}": `);
    }
  };

  if (data.status === 'cancelled') {
    return (
      <div className="mt-3 p-3.5 rounded-2xl bg-[#F7F5EF] border border-[#EAE5DB] text-xs text-[#536B5B]">
        Đã hủy thao tác đề xuất.
      </div>
    );
  }

  if (isDone || data.status === 'confirmed') {
    return (
      <div className="mt-3 p-4 rounded-2xl bg-[#DCE8DC]/50 border border-[#A8BFA9] text-xs space-y-1.5">
        <div className="flex items-center gap-2 text-[#34483B] font-semibold">
          <CheckCircle2 className="w-4 h-4 text-[#536B5B]" />
          <span>Đã duyệt và thực thi thành công!</span>
        </div>
        <p className="text-[#536B5B] text-[11px]">
          Dữ liệu đã được cập nhật vào cơ sở dữ liệu và ghi nhận Audit Log.
        </p>
      </div>
    );
  }

  return (
    <div className="mt-3 p-4 rounded-2xl bg-[#F7F5EF] border border-[#C5AD7A]/60 shadow-[0_2px_12px_rgba(52,72,59,0.04)] space-y-3">
      <div className="flex items-center justify-between border-b border-[#EAE5DB] pb-2.5">
        <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#34483B] flex items-center gap-1.5">
          <ShieldAlert className="w-4 h-4 text-[#C5AD7A]" />
          <span>{isCampaignOrVoucher ? 'Xem trước chiến dịch / Ưu đãi' : 'AI Action Center — Cần xác nhận'}</span>
        </span>
        <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-[#FFFFFF] border border-[#EAE5DB] text-[#536B5B]">
          Hiệu lực 10 phút
        </span>
      </div>

      <div className="space-y-1.5">
        <div className="text-sm font-semibold text-[#34483B]">{data.title}</div>
        <p className="text-xs text-[#536B5B] leading-relaxed">{data.summary}</p>
        {isCampaignOrVoucher && data.payload && (
          <div className="mt-2 grid grid-cols-2 gap-2 text-[11px] bg-[#FFFFFF] p-2.5 rounded-xl border border-[#EAE5DB]">
            {data.payload.code && (
              <div>
                <span className="text-[#536B5B]/75">Mã ưu đãi: </span>
                <span className="font-semibold text-[#34483B] tabular-nums">{data.payload.code}</span>
              </div>
            )}
            {(data.payload.discountValue ?? data.payload.discountPercent) !== undefined && (
              <div>
                <span className="text-[#536B5B]/75">Mức giảm: </span>
                <span className="font-semibold text-[#34483B] tabular-nums">
                  {data.payload.discountValue ?? data.payload.discountPercent}
                  {data.payload.discountType === 'fixed' ? ' ₫' : '%'}
                </span>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2 pt-1">
        <button
          type="button"
          disabled={isLoading}
          onClick={handleConfirm}
          className="flex-1 min-w-[120px] py-2 px-3 bg-[#536B5B] hover:bg-[#34483B] text-white font-semibold text-xs rounded-xl transition-colors flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
        >
          <CheckCircle2 className="w-3.5 h-3.5" />
          <span>{isLoading ? 'Đang thực hiện...' : isCampaignOrVoucher ? 'Duyệt chiến dịch' : 'Xác nhận áp dụng'}</span>
        </button>

        {onEditPrompt && (
          <button
            type="button"
            disabled={isLoading}
            onClick={handleEdit}
            className="py-2 px-3 bg-[#FFFFFF] hover:bg-[#DCE8DC]/40 border border-[#EAE5DB] text-[#34483B] font-medium text-xs rounded-xl transition-colors cursor-pointer"
          >
            Chỉnh sửa
          </button>
        )}

        <button
          type="button"
          disabled={isLoading}
          onClick={handleCancel}
          className="py-2 px-3 bg-[#FFFFFF] hover:bg-red-50 border border-[#EAE5DB] text-[#536B5B] hover:text-red-700 text-xs rounded-xl transition-colors cursor-pointer"
        >
          Hủy
        </button>
      </div>
    </div>
  );
};

// ============================================================================
// 5. PRODUCT ANALYSIS & TABLE CARD (Horizontally Scrollable)
// ============================================================================

export const AdminAiProductListCard: React.FC<{ data: any }> = ({ data }) => {
  const products = data?.products || [];
  if (products.length === 0) return null;

  return (
    <div className="mt-3 p-4 rounded-2xl bg-[#FFFFFF] border border-[#EAE5DB] shadow-[0_2px_12px_rgba(52,72,59,0.04)] space-y-3">
      <div className="flex items-center justify-between border-b border-[#EAE5DB] pb-2.5 text-xs">
        <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#536B5B] flex items-center gap-1.5">
          <Package className="w-3.5 h-3.5 text-[#536B5B]" />
          <span>Phân tích sản phẩm ({data.totalIdentified || products.length} mẫu)</span>
        </span>
        {data.daysThreshold && (
          <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-[#F7F5EF] border border-[#EAE5DB] text-[#536B5B] tabular-nums">
            &gt; {data.daysThreshold} ngày ít bán
          </span>
        )}
      </div>

      <div className="overflow-x-auto rounded-xl border border-[#EAE5DB]">
        <table className="w-full min-w-[420px] text-left border-collapse text-xs">
          <thead>
            <tr className="bg-[#F7F5EF] border-b border-[#EAE5DB] text-[10px] uppercase tracking-wider text-[#536B5B]">
              <th className="py-2 px-3 font-semibold">Sản phẩm</th>
              <th className="py-2 px-3 font-semibold text-right">Giá bán</th>
              <th className="py-2 px-3 font-semibold text-right">Tồn kho</th>
              <th className="py-2 px-3 font-semibold text-right">Trạng thái</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EAE5DB]">
            {products.map((p: any, idx: number) => (
              <tr key={p.id || p._id || idx} className="hover:bg-[#F7F5EF]/60 transition-colors">
                <td className="py-2.5 px-3">
                  <div className="flex items-center gap-2.5 max-w-[200px]">
                    {p.image ? (
                      <img src={p.image} alt={p.name} className="w-8 h-8 rounded-lg object-cover border border-[#EAE5DB] shrink-0" />
                    ) : (
                      <div className="w-8 h-8 rounded-lg bg-[#DCE8DC] text-[#34483B] flex items-center justify-center text-[10px] font-bold shrink-0">
                        404
                      </div>
                    )}
                    <span className="font-medium text-[#34483B] truncate">{p.name}</span>
                  </div>
                </td>
                <td className="py-2.5 px-3 text-right font-medium text-[#34483B] tabular-nums whitespace-nowrap">
                  {p.formattedPrice || (typeof p.price === 'number' ? `${p.price.toLocaleString('vi-VN')} ₫` : '—')}
                </td>
                <td className="py-2.5 px-3 text-right text-[#536B5B] tabular-nums whitespace-nowrap">
                  {p.stock ?? 0}
                </td>
                <td className="py-2.5 px-3 text-right whitespace-nowrap">
                  <span className={`inline-block text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                    p.clearancePriority === 'high'
                      ? 'bg-red-50 text-red-700 border border-red-200'
                      : 'bg-[#DCE8DC]/70 text-[#34483B]'
                  }`}>
                    {p.clearancePriority === 'high' ? 'Ưu tiên xả' : 'Theo dõi'}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
