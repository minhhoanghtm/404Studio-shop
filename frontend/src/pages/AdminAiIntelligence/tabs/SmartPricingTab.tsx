import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw, Tag, Layers, Zap, Loader2 } from 'lucide-react';
import { aiIntelligenceApi } from '@/shared/api/aiIntelligenceApi';
import { SafeMarkdown } from '@/shared/components/adminAi/SafeMarkdown';
import { useToastStore } from '@/shared/stores/useToastStore';

const STRATEGY_BADGE: Record<string, { label: string; cls: string }> = {
  CLEARANCE: { label: 'Xả kho', cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30' },
  FLASH_SALE: { label: 'Flash Sale', cls: 'bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/30' },
  OPTIMIZE_UP: { label: 'Tối ưu tăng giá', cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30' },
  HOLD: { label: 'Giữ nguyên', cls: 'bg-neutral-500/15 text-[var(--text-muted)] border-[var(--border)]' },
};

export const SmartPricingTab: React.FC = () => {
  const { addToast } = useToastStore();
  const [minMargin, setMinMargin] = useState(20);
  const [data, setData] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (refresh = false) => {
    setLoading(true);
    try {
      const res = await aiIntelligenceApi.getSmartPricing(minMargin, refresh);
      setData(res.data);
    } catch {
      addToast('Không thể tải đề xuất định giá & khuyến mãi', 'error');
    } finally {
      setLoading(false);
    }
  }, [minMargin, addToast]);

  useEffect(() => {
    void load(false);
  }, [load]);

  if (loading && !data) {
    return (
      <div className="p-12 text-center text-xs text-[var(--text-muted)] flex flex-col items-center gap-2">
        <Loader2 className="w-6 h-6 animate-spin text-[var(--accent)]" />
        <span>Đang phân tích giá vốn, biên lợi nhuận, tốc độ bán & sản phẩm mua kèm...</span>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Margin Floor Control */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-[var(--bg-card)] border border-[var(--border)]">
        <div className="text-xs">
          <div className="font-bold text-[var(--text)] flex items-center gap-1.5">
            <Tag className="w-4 h-4 text-[var(--accent)]" />
            <span>AI Định Giá &amp; Khuyến Mãi Thông Minh (Chỉ Đề Xuất — Không Tự Đổi Giá)</span>
          </div>
          <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
            Đảm bảo không đề xuất giá thấp hơn biên lợi nhuận tối thiểu do Admin quy định.
          </div>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <label className="text-[var(--text-muted)]">Biên lợi nhuận tối thiểu (%):</label>
          <input
            type="number"
            min={5}
            max={80}
            value={minMargin}
            onChange={(e) => setMinMargin(Math.min(80, Math.max(5, Number(e.target.value) || 20)))}
            className="w-16 px-2 py-1.5 rounded bg-[var(--surface)] border border-[var(--border)] text-center font-mono"
          />
          <button
            type="button"
            disabled={loading}
            onClick={() => load(true)}
            className="px-3 py-1.5 rounded-lg bg-[var(--accent)] text-[var(--accent-contrast)] font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Phân tích lại</span>
          </button>
        </div>
      </div>

      {/* Strategy Summary */}
      {data?.strategySummary && (
        <div className="p-4 rounded-xl bg-[var(--bg-card)] border border-[var(--border)] text-xs text-[var(--text)]">
          <SafeMarkdown content={data.strategySummary} />
        </div>
      )}

      {/* Pricing Proposals Table */}
      <div className="p-4 rounded-xl bg-[var(--bg-card)] border border-[var(--border)] space-y-3">
        <div className="flex items-center gap-2 text-xs font-bold text-[var(--text)]">
          <Zap className="w-4 h-4 text-[var(--accent)]" />
          <span>So Sánh Giá Hiện Tại &amp; Đề Xuất Cùng Lợi Nhuận Dự Kiến ({data?.proposals?.length || 0})</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-[var(--surface)] border-b border-[var(--border)] text-[10px] font-mono uppercase text-[var(--text-muted)]">
              <tr>
                <th className="p-2.5">Sản phẩm</th>
                <th className="p-2.5">Chiến lược</th>
                <th className="p-2.5 text-right">Giá hiện tại</th>
                <th className="p-2.5 text-right">Giá đề xuất</th>
                <th className="p-2.5 text-right">Biên LN mới</th>
                <th className="p-2.5 text-right">Chênh lệch LN/tháng</th>
                <th className="p-2.5">Cơ sở & Rủi ro</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {(data?.proposals || []).map((p: any) => {
                const badge = STRATEGY_BADGE[p.strategy] || STRATEGY_BADGE.HOLD;
                const delta = Number(p.comparison?.profitDelta || 0);
                return (
                  <tr key={p.productId} className="hover:bg-[var(--table-row-hover)]">
                    <td className="p-2.5 font-medium text-[var(--text)]">
                      {p.name}
                      <div className="text-[10px] font-mono text-[var(--text-muted)]">
                        Tồn: {p.currentStock} · Bán 60d: {p.qty60d}
                      </div>
                    </td>
                    <td className="p-2.5">
                      <span className={`px-2 py-0.5 rounded border text-[10px] font-mono ${badge.cls}`}>
                        {badge.label} {p.discountPercent > 0 ? `(-${p.discountPercent}%)` : ''}
                      </span>
                    </td>
                    <td className="p-2.5 text-right font-mono">{Number(p.currentPrice).toLocaleString('vi-VN')}₫</td>
                    <td className="p-2.5 text-right font-mono font-bold text-[var(--accent)]">
                      {Number(p.proposedPrice).toLocaleString('vi-VN')}₫
                    </td>
                    <td className="p-2.5 text-right font-mono">{p.proposedMarginPct}%</td>
                    <td className={`p-2.5 text-right font-mono font-semibold ${delta >= 0 ? 'text-emerald-600' : 'text-red-500'}`}>
                      {delta >= 0 ? '+' : ''}{delta.toLocaleString('vi-VN')}₫
                    </td>
                    <td className="p-2.5 text-[11px] text-[var(--text-muted)] max-w-xs">
                      <div>{p.rationale}</div>
                      <div className="text-[10px] italic mt-0.5">{p.riskNote}</div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Co-Purchased Combo Bundles */}
      <div className="p-4 rounded-xl bg-[var(--bg-card)] border border-[var(--border)] space-y-3">
        <div className="flex items-center gap-2 text-xs font-bold text-[var(--text)]">
          <Layers className="w-4 h-4 text-[var(--accent)]" />
          <span>Gợi Ý Combo Từ Dữ Liệu Mua Kèm Thực Tế ({data?.comboBundles?.length || 0})</span>
        </div>
        {!data?.comboBundles?.length ? (
          <p className="text-xs text-[var(--text-muted)]">Chưa đủ đơn hàng có từ 2 sản phẩm trở lên trong 60 ngày để tạo combo.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {data.comboBundles.map((combo: any, idx: number) => (
              <div key={idx} className="p-3.5 rounded-lg bg-[var(--surface)] border border-[var(--border)] text-xs space-y-1.5">
                <div className="font-semibold text-[var(--text)]">
                  {combo.products[0]?.name} + {combo.products[1]?.name}
                </div>
                <div className="flex items-center justify-between font-mono text-[11px]">
                  <span className="text-[var(--text-muted)] line-through">{Number(combo.combinedPrice).toLocaleString('vi-VN')}₫</span>
                  <span className="font-bold text-[var(--accent)]">
                    Combo -{combo.suggestedComboDiscount}%: {Number(combo.comboPrice).toLocaleString('vi-VN')}₫
                  </span>
                </div>
                <div className="text-[11px] text-[var(--text-muted)]">{combo.rationale}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
