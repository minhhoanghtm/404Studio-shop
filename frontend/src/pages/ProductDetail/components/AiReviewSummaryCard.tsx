import React, { useEffect, useState, useCallback } from 'react';
import {
  Sparkles,
  ThumbsUp,
  AlertTriangle,
  ShieldCheck,
  Clock,
  RefreshCw,
} from 'lucide-react';
import { aiApi } from '@/shared/api';
import { formatDate } from '@/shared/utils/formatters';

interface AspectItem {
  aspect: string;
  label: string;
  mentions: number;
  positiveMentions: number;
  negativeMentions: number;
  sentiment: 'positive' | 'mixed' | 'negative';
  summary?: string;
}

interface ReviewSummaryData {
  productId: string;
  productName: string;
  hasReviews: boolean;
  totalReviews: number;
  verifiedPurchaseCount: number;
  averageRating: number;
  positiveRate: number;
  withImagesCount: number;
  lovedPoints: string[];
  cautionPoints: string[];
  aspectBreakdown: AspectItem[];
  updatedAt?: string;
}

interface AiReviewSummaryCardProps {
  productId: string;
  productName: string;
}

export const AiReviewSummaryCard: React.FC<AiReviewSummaryCardProps> = ({
  productId,
  productName,
}) => {
  const [summary, setSummary] = useState<ReviewSummaryData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadSummary = useCallback(async () => {
    if (!productId) return;
    setIsLoading(true);
    setError(null);
    try {
      const res = await aiApi.getReviewSummary(productId);
      const data = (res as any)?.data ?? res;
      if (data && data.success !== false) {
        setSummary(data);
      } else {
        setSummary(null);
      }
    } catch {
      setError('Chưa thể tải tổng quan đánh giá AI lúc này.');
    } finally {
      setIsLoading(false);
    }
  }, [productId]);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  if (isLoading) {
    return (
      <div
        data-testid="ai-review-summary-loading"
        className="p-5 rounded-[2px] border border-[var(--border)] bg-[var(--bg-card)] space-y-3 animate-pulse"
      >
        <div className="h-3.5 w-48 bg-[var(--skeleton-bg)] rounded" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="h-20 bg-[var(--skeleton-bg)] rounded" />
          <div className="h-20 bg-[var(--skeleton-bg)] rounded" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-4 rounded-[2px] border border-[var(--border)] bg-[var(--bg-card)] flex items-center justify-between gap-3 text-sm text-[var(--text-secondary)]">
        <span>{error}</span>
        <button
          type="button"
          onClick={() => void loadSummary()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[2px] border border-[var(--border)] hover:border-[var(--accent)] text-[var(--text-primary)] font-mono text-xs cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Thử lại</span>
        </button>
      </div>
    );
  }

  if (!summary || !summary.hasReviews || summary.totalReviews === 0) {
    return (
      <div
        data-testid="ai-review-summary-empty"
        className="p-4 sm:p-5 rounded-[2px] border border-dashed border-[var(--border)] bg-[var(--bg-card)]/60 flex flex-wrap items-center justify-between gap-3"
      >
        <div className="flex items-center gap-2.5 text-sm text-[var(--text-secondary)] leading-relaxed">
          <Sparkles className="w-4 h-4 text-[var(--accent)] shrink-0" aria-hidden="true" />
          <span>
            <strong className="text-[var(--text-primary)] font-medium">Tổng quan đánh giá AI</strong> sẽ tự động hiển thị ngay khi sản phẩm có đánh giá thực tế đầu tiên từ khách hàng đã mua.
          </span>
        </div>
      </div>
    );
  }

  return (
    <div
      data-testid="ai-review-summary-card"
      className="p-5 sm:p-6 rounded-[2px] border border-[var(--accent)]/35 bg-[var(--bg-card)] space-y-5 shadow-[0_6px_24px_rgba(26,26,23,0.04)]"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 pb-3.5 border-b border-[var(--border)]">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-[0.18em] text-[var(--accent)] font-semibold">
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>TỔNG QUAN ĐÁNH GIÁ AI</span>
          </div>
          <p className="text-sm text-[var(--text-secondary)]">
            Phân tích từ <strong className="text-[var(--text-primary)]">{summary.totalReviews} đánh giá thực tế</strong>{' '}
            ({summary.averageRating.toFixed(1)}/5★ · {summary.positiveRate}% tích cực)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-[var(--text-muted)]">
          {summary.verifiedPurchaseCount > 0 && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border border-emerald-500/20">
              <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{summary.verifiedPurchaseCount} đã mua hàng</span>
            </span>
          )}
          {summary.updatedAt && (
            <span className="inline-flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Cập nhật: {formatDate(summary.updatedAt)}</span>
            </span>
          )}
        </div>
      </div>

      {/* Loved vs Caution Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="p-4 rounded-[2px] bg-emerald-500/[0.05] border border-emerald-600/20 space-y-2.5">
          <h3 className="text-[13px] font-mono uppercase tracking-[0.1em] font-semibold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
            <ThumbsUp className="w-4 h-4" aria-hidden="true" />
            <span>Điểm được yêu thích</span>
          </h3>
          {summary.lovedPoints.length > 0 ? (
            <ul className="space-y-2 text-sm sm:text-[15px] text-[var(--text-primary)] leading-relaxed">
              {summary.lovedPoints.map((point, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="text-emerald-600 mt-0.5">•</span>
                  <span>{point}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-[var(--text-muted)]">Đang chờ thêm nhận xét chi tiết từ khách hàng.</p>
          )}
        </div>

        <div className="p-4 rounded-[2px] bg-amber-500/[0.05] border border-amber-600/20 space-y-2.5">
          <h3 className="text-[13px] font-mono uppercase tracking-[0.1em] font-semibold text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4" aria-hidden="true" />
            <span>Điểm cần lưu ý</span>
          </h3>
          {summary.cautionPoints.length > 0 ? (
            <ul className="space-y-2 text-sm sm:text-[15px] text-[var(--text-primary)] leading-relaxed">
              {summary.cautionPoints.map((point, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="text-amber-600 mt-0.5">•</span>
                  <span>{point}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-[var(--text-muted)]">
              Chưa ghi nhận phản hồi tiêu cực nổi bật nào trong các đánh giá hiện tại.
            </p>
          )}
        </div>
      </div>

      {/* Aspect Pills */}
      {summary.aspectBreakdown.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 pt-1">
          {summary.aspectBreakdown.map((asp) => (
            <span
              key={asp.aspect}
              title={asp.summary}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-mono border ${
                asp.sentiment === 'positive'
                  ? 'border-emerald-600/25 bg-emerald-500/8 text-emerald-700 dark:text-emerald-300'
                  : asp.sentiment === 'negative'
                    ? 'border-amber-600/30 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                    : 'border-[var(--border)] bg-[var(--bg-alt)] text-[var(--text-secondary)]'
              }`}
            >
              <span>{asp.label}</span>
              <span className="opacity-75">({asp.mentions})</span>
            </span>
          ))}
        </div>
      )}

      {/* Ask AI deeper link */}
      <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-[var(--border)]/60 text-xs sm:text-[13px] text-[var(--text-muted)]">
        <span>Tổng hợp tự động từ đánh giá thật, không tự tạo nhận xét.</span>
        <button
          type="button"
          onClick={() =>
            window.dispatchEvent(
              new CustomEvent('open-stylist-ai', {
                detail: {
                  prompt: `Tóm tắt chi tiết đánh giá của ${productName} và tư vấn xem có phù hợp với tôi không`,
                  autoSend: true,
                },
              })
            )
          }
          className="font-mono text-[var(--accent)] hover:underline underline-offset-4 cursor-pointer shrink-0"
        >
          Hỏi thêm Stylist AI →
        </button>
      </div>
    </div>
  );
};
