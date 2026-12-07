import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw, AlertTriangle, Package, TrendingDown, Loader2 } from 'lucide-react';
import { aiIntelligenceApi } from '@/shared/api/aiIntelligenceApi';
import { IntelligenceCharts } from '../components/IntelligenceCharts';
import { SafeMarkdown } from '@/shared/components/adminAi/SafeMarkdown';
import { useToastStore } from '@/shared/stores/useToastStore';
import { translateConfidence } from '@/shared/utils/formatters';

const SEVERITY_LABEL: Record<string, string> = {
  Critical: 'Nghiêm trọng',
  Warning: 'Cảnh báo',
  Normal: 'Ổn định',
};

const SEVERITY_BADGE: Record<string, string> = {
  Critical: 'bg-red-500/15 text-red-600 dark:text-red-400 border-red-500/30',
  Warning: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
  Normal: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30',
};

export const InventoryForecastTab: React.FC = () => {
  const { addToast } = useToastStore();
  const [leadTimeDays, setLeadTimeDays] = useState(7);
  const [data, setData] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async (refresh = false) => {
    setLoading(true);
    setError('');
    try {
      const res = await aiIntelligenceApi.getInventoryForecast(leadTimeDays, refresh);
      setData(res.data);
    } catch (err: any) {
      setError(err?.message || 'Không thể tải dữ liệu dự báo tồn kho');
      addToast('Lỗi tải dự báo tồn kho', 'error');
    } finally {
      setLoading(false);
    }
  }, [leadTimeDays, addToast]);

  useEffect(() => {
    void load(false);
  }, [load]);

  if (loading && !data) {
    return (
      <div className="p-12 text-center text-xs text-[var(--text-muted)] flex flex-col items-center gap-2">
        <Loader2 className="w-6 h-6 animate-spin text-[var(--accent)]" />
        <span>Đang tính toán dự báo tồn kho 7 / 14 / 30 ngày từ MongoDB...</span>
      </div>
    );
  }

  if (error && !data) {
    return <div className="p-6 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-600">{error}</div>;
  }

  return (
    <div className="space-y-5">
      {/* Controls & Confidence */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-[var(--bg-card)] border border-[var(--border)]">
        <div className="text-xs space-y-0.5">
          <div className="font-bold text-[var(--text)]">Dự Báo Tồn Kho 7 / 14 / 30 Ngày</div>
          <div className="font-mono text-[11px] text-[var(--text-muted)]">
            Độ tin cậy: <strong className="uppercase text-[var(--text)]">{translateConfidence(data?.overallConfidence)}</strong> ·{' '}
            Dựa trên <strong>{data?.totalDataPointsUsed || 0}</strong> lượt bán thực tế (90 ngày)
          </div>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <label className="text-[var(--text-muted)]">Thời gian nhập hàng (ngày):</label>
          <input
            type="number"
            min={1}
            max={60}
            value={leadTimeDays}
            onChange={(e) => setLeadTimeDays(Math.max(1, Number(e.target.value) || 7))}
            className="w-16 px-2 py-1.5 rounded bg-[var(--surface)] border border-[var(--border)] text-center font-mono"
          />
          <button
            type="button"
            disabled={loading}
            onClick={() => load(true)}
            className="px-3 py-1.5 rounded-lg bg-[var(--accent)] text-[var(--accent-contrast)] font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Tính lại</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {[
          { label: 'Sản phẩm hoạt động', value: data?.summary?.totalActiveProducts ?? 0 },
          { label: 'Tổng tồn kho', value: (data?.summary?.totalCurrentStock ?? 0).toLocaleString('vi-VN') },
          { label: 'Nghiêm trọng (Nhập gấp)', value: data?.summary?.criticalCount ?? 0, tone: 'text-red-500' },
          { label: 'Cảnh báo', value: data?.summary?.warningCount ?? 0, tone: 'text-amber-500' },
          { label: 'Bán chậm / Xả kho', value: data?.summary?.slowMovingCount ?? 0, tone: 'text-blue-500' },
        ].map((kpi) => (
          <div key={kpi.label} className="p-3.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border)]">
            <div className="text-[11px] font-mono text-[var(--text-muted)]">{kpi.label}</div>
            <div className={`text-xl font-bold font-mono mt-1 ${kpi.tone || 'text-[var(--text)]'}`}>{kpi.value}</div>
          </div>
        ))}
      </div>

      {/* Executive Summary + Projection Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 p-4 rounded-xl bg-[var(--bg-card)] border border-[var(--border)] space-y-2">
          <div className="text-xs font-mono uppercase tracking-wider text-[var(--accent)]">Nhận Xét Dự Báo AI</div>
          <div className="text-xs text-[var(--text)] leading-relaxed">
            <SafeMarkdown content={data?.executiveSummary || ''} />
          </div>
        </div>
        <div className="lg:col-span-7 p-4 rounded-xl bg-[var(--bg-card)] border border-[var(--border)]">
          <IntelligenceCharts
            type="area"
            title="Biểu đồ tổng tồn kho dự kiến (Hiện tại → +30 ngày)"
            rows={data?.projectionCurve || []}
          />
        </div>
      </div>

      {/* Restock Needed Table */}
      <div className="p-4 rounded-xl bg-[var(--bg-card)] border border-[var(--border)] space-y-3">
        <div className="flex items-center gap-2 text-xs font-bold text-[var(--text)]">
          <AlertTriangle className="w-4 h-4 text-red-500" />
          <span>Danh Sách Sản Phẩm Cần Nhập Bổ Sung ({data?.restockList?.length || 0})</span>
        </div>
        {!data?.restockList?.length ? (
          <p className="text-xs text-[var(--text-muted)]">Chưa có sản phẩm nào cần nhập hàng khẩn cấp.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-[var(--surface)] border-b border-[var(--border)] text-[10px] font-mono uppercase text-[var(--text-muted)]">
                <tr>
                  <th className="p-2.5">Sản phẩm</th>
                  <th className="p-2.5 text-right">Tồn hiện tại</th>
                  <th className="p-2.5 text-right">Tốc độ/ngày</th>
                  <th className="p-2.5 text-right">Dự kiến 7/14/30d</th>
                  <th className="p-2.5 text-right">Đề xuất nhập</th>
                  <th className="p-2.5">Mức độ</th>
                  <th className="p-2.5">Lý do & Độ tin cậy</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {data.restockList.map((item: any) => (
                  <tr key={item.productId} className="hover:bg-[var(--table-row-hover)]">
                    <td className="p-2.5 font-medium text-[var(--text)]">
                      {item.name}
                      <div className="text-[10px] text-[var(--text-muted)]">{item.category}</div>
                    </td>
                    <td className="p-2.5 text-right font-mono">{item.currentStock}</td>
                    <td className="p-2.5 text-right font-mono">{item.dailyVelocity}</td>
                    <td className="p-2.5 text-right font-mono">{item.forecast7d} / {item.forecast14d} / {item.forecast30d}</td>
                    <td className="p-2.5 text-right font-mono font-bold text-[var(--accent)]">+{item.suggestedRestockQty}</td>
                    <td className="p-2.5">
                      <span className={`px-2 py-0.5 rounded border text-[10px] font-mono ${SEVERITY_BADGE[item.severity] || ''}`}>
                        {SEVERITY_LABEL[item.severity] || item.severity}
                      </span>
                    </td>
                    <td className="p-2.5 text-[11px] text-[var(--text-muted)] max-w-xs">
                      {item.reason} <span className="font-mono">(Độ tin cậy: {translateConfidence(item.confidence)}, n={item.dataPointsUsed})</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Slow Moving / Clearance Table */}
      <div className="p-4 rounded-xl bg-[var(--bg-card)] border border-[var(--border)] space-y-3">
        <div className="flex items-center gap-2 text-xs font-bold text-[var(--text)]">
          <TrendingDown className="w-4 h-4 text-amber-500" />
          <span>Sản Phẩm Bán Chậm / Cân Nhắc Xả Kho ({data?.slowMovingList?.length || 0})</span>
        </div>
        {!data?.slowMovingList?.length ? (
          <p className="text-xs text-[var(--text-muted)]">Không phát hiện sản phẩm tồn đọng bán chậm.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {data.slowMovingList.slice(0, 12).map((item: any) => (
              <div key={item.productId} className="p-3 rounded-lg bg-[var(--surface)] border border-[var(--border)] text-xs space-y-1">
                <div className="font-semibold text-[var(--text)] flex items-center justify-between gap-2">
                  <span className="truncate">{item.name}</span>
                  <Package className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                </div>
                <div className="font-mono text-[11px] text-[var(--text-muted)]">
                  Tồn: <strong>{item.currentStock}</strong> · Bán 30 ngày: <strong>{item.qty30d}</strong> · Bán 90 ngày: <strong>{item.qty90d}</strong>
                </div>
                <div className="text-[11px] text-[var(--text-muted)]">{item.reason}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
