import React, { useCallback, useEffect, useState } from 'react';
import { ShieldCheck, Sparkles, EyeOff, RotateCcw, CheckCircle2, Loader2 } from 'lucide-react';
import { aiIntelligenceApi } from '@/shared/api/aiIntelligenceApi';
import { useToastStore } from '@/shared/stores/useToastStore';

const FILTER_LABELS: Record<string, string> = {
  all: 'Tất cả',
  High: 'Rủi ro cao',
  Medium: 'Trung bình',
  Complaint: 'Khiếu nại',
  Negative: 'Tiêu cực',
  Spam: 'Tin rác (Spam)',
  Toxic: 'Độc hại',
  'Fake Review': 'Đánh giá giả',
  Positive: 'Tích cực',
};

const RISK_LABEL: Record<string, string> = {
  High: 'Cao',
  Medium: 'Trung bình',
  Low: 'Thấp',
};

const DB_STATUS_LABEL: Record<string, string> = {
  approved: 'Đã duyệt',
  hidden: 'Đang ẩn',
  pending: 'Chờ duyệt',
  rejected: 'Từ chối',
};

export const ReviewModerationTab: React.FC = () => {
  const { addToast } = useToastStore();
  const [filter, setFilter] = useState('all');
  const [data, setData] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [deepResults, setDeepResults] = useState<Record<string, any>>({});
  const [analyzingId, setAnalyzingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await aiIntelligenceApi.getModerationReviews(filter, 40);
      setData(res.data);
    } catch {
      addToast('Không thể tải danh sách đánh giá kiểm duyệt', 'error');
    } finally {
      setLoading(false);
    }
  }, [filter, addToast]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleDeepAnalyze = async (reviewId: string) => {
    setAnalyzingId(reviewId);
    try {
      const res = await aiIntelligenceApi.analyzeReview(reviewId);
      setDeepResults((prev) => ({ ...prev, [reviewId]: res.data }));
    } catch (err: any) {
      addToast(err?.message || 'Lỗi phân tích đánh giá', 'error');
    } finally {
      setAnalyzingId(null);
    }
  };

  const handleModerate = async (reviewId: string, action: 'approve' | 'hide' | 'restore') => {
    try {
      await aiIntelligenceApi.moderateReviewAction(
        reviewId,
        action,
        action === 'hide' ? 'Vi phạm chính sách nội dung (Admin xác nhận)' : 'Admin duyệt hiển thị'
      );
      addToast(`Đã cập nhật trạng thái đánh giá (${action}) và ghi audit log`, 'success');
      void load();
    } catch (err: any) {
      addToast(err?.message || 'Lỗi cập nhật kiểm duyệt', 'error');
    }
  };

  return (
    <div className="space-y-5">
      {/* Stats Strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-3">
        {[
          { label: 'Tổng đánh giá', value: data?.stats?.total ?? 0 },
          { label: 'Tích cực', value: data?.stats?.positive ?? 0, tone: 'text-emerald-600' },
          { label: 'Tiêu cực', value: data?.stats?.negative ?? 0, tone: 'text-amber-600' },
          { label: 'Khiếu nại', value: data?.stats?.complaint ?? 0, tone: 'text-orange-600' },
          { label: 'Tin rác / Giả mạo', value: (data?.stats?.spam ?? 0) + (data?.stats?.fake ?? 0), tone: 'text-purple-600' },
          { label: 'Ưu tiên (Rủi ro cao)', value: data?.stats?.highRiskQueue ?? 0, tone: 'text-red-600' },
        ].map((s) => (
          <div key={s.label} className="p-3 rounded-xl bg-[var(--bg-card)] border border-[var(--border)]">
            <div className="text-[10px] font-mono text-[var(--text-muted)] uppercase">{s.label}</div>
            <div className={`text-xl font-bold font-mono mt-1 ${s.tone || 'text-[var(--text)]'}`}>{s.value}</div>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-2 p-3.5 rounded-xl bg-[var(--bg-card)] border border-[var(--border)]">
        <div className="flex flex-wrap gap-1.5">
          {['all', 'High', 'Medium', 'Complaint', 'Negative', 'Spam', 'Toxic', 'Fake Review', 'Positive'].map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={`px-2.5 py-1 rounded text-[11px] font-mono border cursor-pointer ${
                filter === f
                  ? 'bg-[var(--accent)] text-[var(--accent-contrast)] border-[var(--accent)]'
                  : 'bg-[var(--surface)] border-[var(--border)] text-[var(--text-muted)]'
              }`}
            >
              {FILTER_LABELS[f] || f}
            </button>
          ))}
        </div>
        <div className="text-[11px] text-[var(--text-muted)] flex items-center gap-1">
          <ShieldCheck className="w-3.5 h-3.5 text-[var(--accent)]" />
          <span>Không tự xóa đánh giá tiêu cực hợp lệ · Có thể khôi phục & lưu nhật ký kiểm duyệt</span>
        </div>
      </div>

      {/* Queue */}
      <div className="space-y-3">
        {loading && !data ? (
          <div className="p-10 text-center text-xs text-[var(--text-muted)]">Đang phân tích đánh giá...</div>
        ) : !data?.reviews?.length ? (
          <div className="p-10 text-center text-xs text-[var(--text-muted)] bg-[var(--bg-card)] border border-[var(--border)] rounded-xl">
            Không có đánh giá nào phù hợp bộ lọc.
          </div>
        ) : (
          data.reviews.map((r: any) => {
            const deep = deepResults[r.reviewId];
            return (
              <div key={r.reviewId} className="p-4 rounded-xl bg-[var(--bg-card)] border border-[var(--border)] space-y-2.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <strong className="text-[var(--text)]">{r.customerName}</strong>
                    <span className="font-mono text-amber-500">{'★'.repeat(r.rating)}{'☆'.repeat(5 - r.rating)}</span>
                    <span className="text-[var(--text-muted)]">· {r.productName}</span>
                    <span className="px-2 py-0.5 rounded bg-[var(--surface)] border border-[var(--border)] font-mono text-[10px]">
                      {deep?.category || r.category}
                    </span>
                    <span className={`px-2 py-0.5 rounded font-mono text-[10px] border ${
                      (deep?.riskLevel || r.riskLevel) === 'High'
                        ? 'bg-red-500/15 text-red-600 border-red-500/30'
                        : (deep?.riskLevel || r.riskLevel) === 'Medium'
                          ? 'bg-amber-500/15 text-amber-700 border-amber-500/30'
                          : 'bg-emerald-500/15 text-emerald-700 border-emerald-500/30'
                    }`}>
                      Mức rủi ro: {RISK_LABEL[deep?.riskLevel || r.riskLevel] || deep?.riskLevel || r.riskLevel}
                    </span>
                  </div>
                  <span className="font-mono text-[10px] text-[var(--text-muted)]">Trạng thái: {DB_STATUS_LABEL[r.status] || r.status}</span>
                </div>

                <p className="text-[var(--text)] bg-[var(--surface)] p-3 rounded-lg border border-[var(--border)]">{r.comment}</p>

                {(deep?.suggestedReply || r.suggestedReply) && (
                  <div className="p-2.5 rounded-lg bg-[var(--accent)]/10 border border-[var(--accent)]/30 text-[11px]">
                    <strong>Gợi ý phản hồi:</strong> {deep?.suggestedReply || r.suggestedReply}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    disabled={analyzingId === r.reviewId}
                    onClick={() => handleDeepAnalyze(r.reviewId)}
                    className="px-2.5 py-1 rounded border border-[var(--border)] hover:border-[var(--accent)] text-[11px] inline-flex items-center gap-1 cursor-pointer"
                  >
                    {analyzingId === r.reviewId ? <Loader2 className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3 text-[var(--accent)]" />}
                    <span>Phân tích AI & Soạn phản hồi</span>
                  </button>
                  <div className="flex items-center gap-2">
                    {r.status !== 'approved' ? (
                      <button type="button" onClick={() => handleModerate(r.reviewId, 'restore')} className="px-2.5 py-1 rounded border border-emerald-500/40 text-emerald-600 text-[11px] inline-flex items-center gap-1 cursor-pointer">
                        <RotateCcw className="w-3 h-3" /> Khôi phục hiển thị
                      </button>
                    ) : (
                      <button type="button" onClick={() => handleModerate(r.reviewId, 'approve')} className="px-2.5 py-1 rounded border border-emerald-500/40 text-emerald-600 text-[11px] inline-flex items-center gap-1 cursor-pointer">
                        <CheckCircle2 className="w-3 h-3" /> Giữ hiển thị
                      </button>
                    )}
                    {r.status !== 'hidden' && (
                      <button type="button" onClick={() => handleModerate(r.reviewId, 'hide')} className="px-2.5 py-1 rounded border border-red-500/40 text-red-600 text-[11px] inline-flex items-center gap-1 cursor-pointer">
                        <EyeOff className="w-3 h-3" /> Ẩn vi phạm
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
