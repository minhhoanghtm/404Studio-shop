import React, { useCallback, useEffect, useState } from 'react';
import { ShieldAlert, RefreshCw, CheckCircle2, Flag, Loader2 } from 'lucide-react';
import { aiIntelligenceApi } from '@/shared/api/aiIntelligenceApi';
import { useToastStore } from '@/shared/stores/useToastStore';
import { translateFraudReviewStatus } from '@/shared/utils/formatters';

const RISK_LABELS: Record<string, string> = {
  all: 'Tất cả',
  Critical: 'Nghiêm trọng',
  High: 'Cao',
  Medium: 'Trung bình',
  Low: 'Thấp',
};

const RISK_STYLE: Record<string, string> = {
  Critical: 'bg-red-500/15 text-red-600 dark:text-red-400 border-red-500/30',
  High: 'bg-orange-500/15 text-orange-600 dark:text-orange-400 border-orange-500/30',
  Medium: 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
  Low: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30',
};

export const FraudDetectionTab: React.FC = () => {
  const { addToast } = useToastStore();
  const [riskFilter, setRiskFilter] = useState('all');
  const [data, setData] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionId, setActionId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await aiIntelligenceApi.getFraudMonitor(riskFilter, 40);
      setData(res.data);
    } catch {
      addToast('Không thể tải dữ liệu giám sát gian lận', 'error');
    } finally {
      setLoading(false);
    }
  }, [riskFilter, addToast]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleReview = async (orderId: string, decision: 'clear' | 'flag') => {
    setActionId(orderId);
    try {
      await aiIntelligenceApi.reviewFraudOrder(
        orderId,
        decision,
        decision === 'clear' ? 'Admin xác nhận hợp lệ' : 'Admin gắn cờ cần xác minh thêm'
      );
      addToast(decision === 'clear' ? 'Đã đánh dấu đơn hợp lệ' : 'Đã gắn cờ cảnh báo đơn hàng', 'success');
      void load();
    } catch (err: any) {
      addToast(err?.message || 'Lỗi lưu trạng thái kiểm tra', 'error');
    } finally {
      setActionId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-[var(--bg-card)] border border-[var(--border)]">
        <div className="text-xs">
          <div className="font-bold text-[var(--text)] flex items-center gap-1.5">
            <ShieldAlert className="w-4 h-4 text-red-500" />
            <span>Bảng Giám Sát Gian Lận (8 Dấu Hiệu Rủi Ro)</span>
          </div>
          <div className="text-[11px] text-[var(--text-muted)] mt-0.5">
            Hệ thống KHÔNG tự hủy đơn hoặc khóa tài khoản — mọi quyết định đều do Admin xác nhận.
          </div>
        </div>
        <div className="flex items-center gap-2 text-xs">
          {['all', 'Critical', 'High', 'Medium', 'Low'].map((lvl) => (
            <button
              key={lvl}
              type="button"
              onClick={() => setRiskFilter(lvl)}
              className={`px-2.5 py-1 rounded-md font-mono text-[11px] border cursor-pointer ${
                riskFilter === lvl
                  ? 'bg-[var(--accent)] text-[var(--accent-contrast)] border-[var(--accent)]'
                  : 'bg-[var(--surface)] border-[var(--border)] text-[var(--text-muted)]'
              }`}
            >
              {lvl === 'all' ? 'Tất cả' : RISK_LABELS[lvl] || lvl}
            </button>
          ))}
          <button type="button" onClick={load} className="p-1.5 rounded border border-[var(--border)] cursor-pointer">
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {(['Critical', 'High', 'Medium', 'Low'] as const).map((lvl) => (
          <div key={lvl} className="p-3.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border)]">
            <div className="text-[11px] font-mono text-[var(--text-muted)]">Mức {RISK_LABELS[lvl] || lvl}</div>
            <div className="text-2xl font-bold font-mono text-[var(--text)] mt-1">{data?.summary?.[lvl] ?? 0}</div>
          </div>
        ))}
      </div>

      {data?.aiInsight && (
        <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-800 dark:text-amber-200">
          <strong>Nhận định AI:</strong> {data.aiInsight}
        </div>
      )}

      {/* Orders List */}
      <div className="p-4 rounded-xl bg-[var(--bg-card)] border border-[var(--border)] space-y-3">
        {loading && !data ? (
          <div className="py-10 text-center text-xs text-[var(--text-muted)] flex justify-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin" /> Đang quét đơn hàng từ MongoDB...
          </div>
        ) : !data?.orders?.length ? (
          <div className="py-10 text-center text-xs text-[var(--text-muted)]">
            Không có đơn hàng nào khớp bộ lọc rủi ro hiện tại.
          </div>
        ) : (
          <div className="space-y-3">
            {data.orders.map((order: any) => (
              <div key={order.orderId} className="p-3.5 rounded-lg bg-[var(--surface)] border border-[var(--border)] space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono font-bold text-[var(--text)]">#{order.orderId.slice(-8)}</span>
                    <span className={`px-2 py-0.5 rounded border font-mono text-[10px] font-bold ${RISK_STYLE[order.riskLevel] || ''}`}>
                      {RISK_LABELS[order.riskLevel] || order.riskLevel} · Điểm rủi ro {order.riskScore}/100
                    </span>
                    <span className="text-[var(--text-muted)]">{order.customerName} ({order.customerPhone || 'Chưa có'})</span>
                  </div>
                  <div className="font-mono font-semibold text-[var(--text)]">
                    {Number(order.totalPrice || 0).toLocaleString('vi-VN')}₫ · {order.totalQuantity} SP · {order.paymentMethod?.toUpperCase()}
                  </div>
                </div>

                {order.signals?.length > 0 ? (
                  <ul className="list-disc pl-5 space-y-0.5 text-[11px] text-[var(--text-muted)]">
                    {order.signals.map((sig: any, i: number) => (
                      <li key={i}>
                        <strong className="text-[var(--text)]">[+{sig.weight}]</strong> {sig.detail}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-[11px] text-emerald-600 dark:text-emerald-400">Không phát hiện dấu hiệu bất thường.</p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[var(--border)]">
                  <span className="text-[11px] text-[var(--text-muted)]">
                    Đề xuất: <strong className="text-[var(--text)]">{order.recommendedAction}</strong>
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[10px] text-[var(--text-muted)]">Trạng thái duyệt: {translateFraudReviewStatus(order.reviewStatus)}</span>
                    <button
                      type="button"
                      disabled={actionId === order.orderId}
                      onClick={() => handleReview(order.orderId, 'clear')}
                      className="px-2.5 py-1 rounded border border-emerald-500/40 text-emerald-600 dark:text-emerald-400 text-[11px] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3 h-3" /> Xác nhận an toàn
                    </button>
                    <button
                      type="button"
                      disabled={actionId === order.orderId}
                      onClick={() => handleReview(order.orderId, 'flag')}
                      className="px-2.5 py-1 rounded border border-red-500/40 text-red-600 dark:text-red-400 text-[11px] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Flag className="w-3 h-3" /> Gắn cờ xác minh
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
