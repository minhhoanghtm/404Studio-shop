import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Scale,
  Sparkles,
  X,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ArrowRight,
  Trash2,
} from 'lucide-react';
import { useCompareStore } from '@/shared/stores/useCompareStore';
import { aiApi } from '@/shared/api';
import { formatCurrency } from '@/shared/utils/formatters';
import { Z_INDEX } from '@/shared/config/zIndex';
import { useBehaviorTracking } from '@/shared/tracking/useBehaviorTracking';
import SafeMarkdown from './SafeMarkdown';
import { AtelierButton, AtelierModal } from './AtelierPrimitives';

interface ComparisonProduct {
  id: string;
  name: string;
  slug: string;
  image?: string | null;
  priceFormatted: string;
  oldPriceFormatted?: string;
  hasSale?: boolean;
  discountPercent?: number;
  inStock: boolean;
  totalStock: number;
  pros: string[];
  cons: string[];
}

interface ComparisonRow {
  key: string;
  label: string;
  values: string[];
  hasDifference: boolean;
}

interface ComparisonResult {
  comparedCount: number;
  products: ComparisonProduct[];
  comparisonMatrix: ComparisonRow[];
  verdicts: {
    bestForBudget?: { productId: string | null; productName: string | null; reason: string };
    bestValueQuality?: { productId: string | null; productName: string | null; reason: string };
    bestForNeed?: { need: string; productId: string | null; productName: string | null; reason: string } | null;
    finalRecommendation?: { productId: string | null; productName: string | null; summary: string };
  };
}

export const AiProductComparisonModal: React.FC = () => {
  const { items, isModalOpen, closeModal, removeProduct } = useCompareStore();
  const { trackProductCompared } = useBehaviorTracking();

  const [result, setResult] = useState<ComparisonResult | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needInput, setNeedInput] = useState('');
  const [onlyDifferences, setOnlyDifferences] = useState(false);

  const idsKey = items.map((i) => i.id).join(',');

  const runComparison = useCallback(
    async (customNeed?: string) => {
      const productIds = idsKey ? idsKey.split(',').filter(Boolean) : [];
      if (productIds.length < 2) return;
      setIsLoading(true);
      setError(null);
      try {
        trackProductCompared(productIds);
        const res = await aiApi.compareProducts(productIds, customNeed || undefined);
        const data = (res as any)?.data ?? res;
        if (data && data.success !== false) {
          setResult(data);
        } else {
          setError(data?.message || 'Không thể so sánh các sản phẩm đã chọn.');
        }
      } catch (err: any) {
        setError(err?.message || 'Không thể kết nối dịch vụ so sánh AI lúc này.');
      } finally {
        setIsLoading(false);
      }
    },
    [idsKey, trackProductCompared]
  );

  useEffect(() => {
    if (isModalOpen && items.length >= 2) {
      void runComparison(needInput);
    }
  }, [isModalOpen, idsKey]);

  const visibleRows = (result?.comparisonMatrix || []).filter(
    (row) => !onlyDifferences || row.hasDifference
  );

  return (
    <AtelierModal
      id="ai-product-comparison-modal"
      isOpen={isModalOpen}
      onClose={closeModal}
      maxWidthClass="max-w-5xl"
      mobileVariant="sheet"
      editorialTitle
      title={`So Sánh Chi Tiết (${items.length} Sản Phẩm)`}
      subtitle="SO SÁNH SẢN PHẨM BẰNG AI · DỮ LIỆU THỰC TẾ"
      bodyClassName="!p-0"
      headerIcon={
        <div className="w-10 h-10 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-fresh)]/60 flex items-center justify-center text-[var(--text-heading)]">
          <Sparkles className="w-5 h-5" />
        </div>
      }
    >
      <div data-testid="ai-comparison-modal" className="flex flex-col">
        {/* Need Filter + Diff Toggle */}
        <div className="px-5 py-3 border-b border-[var(--modal-border)] bg-[var(--bg-alt)]/70 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runComparison(needInput);
            }}
            className="flex-1 flex items-center gap-2"
          >
            <input
              type="text"
              value={needInput}
              onChange={(e) => setNeedInput(e.target.value)}
              placeholder="Nhập nhu cầu cụ thể (VD: mặc đi làm mùa hè, vải thoáng, đi tiệc...)"
              className="flex-1 min-w-0 px-3.5 py-2 text-xs bg-[var(--input-bg)] border border-[var(--border)] rounded-xl text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)]"
            />
            <AtelierButton
              type="submit"
              variant="primary"
              size="sm"
              loading={isLoading}
            >
              Phân tích
            </AtelierButton>
          </form>

          <label className="inline-flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer select-none shrink-0">
            <input
              type="checkbox"
              checked={onlyDifferences}
              onChange={(e) => setOnlyDifferences(e.target.checked)}
              className="accent-[var(--accent)]"
            />
            <span>Chỉ hiện điểm khác biệt</span>
          </label>
        </div>

        {/* Body */}
        <div className="p-5 space-y-6">
            {isLoading && (
              <div className="py-16 flex flex-col items-center justify-center gap-3 text-xs text-[var(--text-secondary)]">
                <Loader2 className="w-6 h-6 animate-spin text-[var(--accent)]" />
                <span>AI đang đối chiếu thông số, giá bán, tồn kho và đánh giá thực tế...</span>
              </div>
            )}

            {!isLoading && error && (
              <div role="alert" className="p-4 rounded-xl border border-[var(--status-error)]/30 bg-[var(--status-error)]/10 text-xs text-[var(--status-error)] flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{error}</span>
                </div>
                <AtelierButton
                  variant="destructive"
                  size="sm"
                  onClick={() => void runComparison(needInput)}
                >
                  Thử lại
                </AtelierButton>
              </div>
            )}

            {!isLoading && !error && result && (
              <>
                {/* Comparison Table */}
                <div className="overflow-x-auto border border-[var(--border)] rounded-xl">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-[var(--bg-alt)] border-b border-[var(--border)]">
                        <th className="p-3.5 font-mono text-[10.5px] uppercase tracking-[0.14em] text-[var(--text-muted)] w-44 align-top">
                          Tiêu chí
                        </th>
                        {result.products.map((prod) => (
                          <th key={prod.id} className="p-3.5 align-top min-w-[200px] border-l border-[var(--border)]">
                            <div className="flex items-start justify-between gap-2">
                              <Link
                                to={`/products/${prod.slug}`}
                                onClick={closeModal}
                                className="flex items-center gap-3 group min-w-0"
                              >
                                {prod.image && (
                                  <img
                                    src={prod.image}
                                    alt={prod.name}
                                    className="w-12 h-16 object-cover rounded-[2px] border border-[var(--border)] shrink-0"
                                  />
                                )}
                                <div className="min-w-0 space-y-1">
                                  <span className="font-serif text-sm font-medium text-[var(--text-primary)] group-hover:text-[var(--accent)] line-clamp-2 block">
                                    {prod.name}
                                  </span>
                                  <span className="font-mono text-xs font-semibold text-[var(--accent)] block">
                                    {prod.priceFormatted}
                                  </span>
                                </div>
                              </Link>
                              {items.length > 2 && (
                                <button
                                  type="button"
                                  onClick={() => removeProduct(prod.id)}
                                  title="Bỏ khỏi so sánh"
                                  className="p-1 text-[var(--text-muted)] hover:text-red-500 cursor-pointer"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border)]">
                      {visibleRows.map((row) => (
                        <tr
                          key={row.key}
                          className={row.hasDifference ? 'bg-[var(--accent)]/[0.04]' : ''}
                        >
                          <td className="p-3.5 font-medium text-[var(--text-secondary)] align-top">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span>{row.label}</span>
                              {row.hasDifference && (
                                <span className="px-1.5 py-0.5 text-[9px] font-mono uppercase rounded bg-[var(--accent)]/15 text-[var(--accent)]">
                                  Khác biệt
                                </span>
                              )}
                            </div>
                          </td>
                          {row.values.map((val, idx) => (
                            <td
                              key={idx}
                              className="p-3.5 text-[var(--text-primary)] align-top border-l border-[var(--border)] leading-relaxed"
                            >
                              {val}
                            </td>
                          ))}
                        </tr>
                      ))}

                      {/* Pros */}
                      <tr>
                        <td className="p-3.5 font-medium text-emerald-700 dark:text-emerald-400 align-top">
                          Ưu điểm nổi bật
                        </td>
                        {result.products.map((prod) => (
                          <td
                            key={prod.id}
                            className="p-3.5 align-top border-l border-[var(--border)] space-y-1"
                          >
                            {prod.pros.length > 0 ? (
                              prod.pros.map((pro, i) => (
                                <div key={i} className="flex items-start gap-1.5 text-[var(--text-primary)]">
                                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                                  <span>{pro}</span>
                                </div>
                              ))
                            ) : (
                              <span className="text-[var(--text-muted)]">—</span>
                            )}
                          </td>
                        ))}
                      </tr>

                      {/* Cons */}
                      <tr>
                        <td className="p-3.5 font-medium text-amber-700 dark:text-amber-400 align-top">
                          Lưu ý / Hạn chế
                        </td>
                        {result.products.map((prod) => (
                          <td
                            key={prod.id}
                            className="p-3.5 align-top border-l border-[var(--border)] space-y-1"
                          >
                            {prod.cons.length > 0 ? (
                              prod.cons.map((con, i) => (
                                <div key={i} className="flex items-start gap-1.5 text-[var(--text-secondary)]">
                                  <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                                  <span>{con}</span>
                                </div>
                              ))
                            ) : (
                              <span className="text-[var(--text-muted)]">Không ghi nhận hạn chế đáng chú ý</span>
                            )}
                          </td>
                        ))}
                      </tr>
                    </tbody>
                  </table>
                </div>

                {/* AI Verdicts */}
                <div className="space-y-3">
                  <h3 className="text-xs font-mono uppercase tracking-[0.18em] text-[var(--accent)] font-semibold flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Nhận Định &amp; Gợi Ý Chọn Mua Từ AI</span>
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                    {result.verdicts.bestForBudget && (
                      <div className="p-4 rounded-[2px] border border-[var(--border)] bg-[var(--bg-alt)]/50 space-y-1.5">
                        <span className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)] block">
                          Tối ưu ngân sách
                        </span>
                        <p className="font-serif text-sm font-medium text-[var(--text-primary)]">
                          {result.verdicts.bestForBudget.productName}
                        </p>
                        <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                          {result.verdicts.bestForBudget.reason}
                        </p>
                      </div>
                    )}

                    {result.verdicts.bestValueQuality && (
                      <div className="p-4 rounded-[2px] border border-[var(--border)] bg-[var(--bg-alt)]/50 space-y-1.5">
                        <span className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)] block">
                          Chất lượng / Giá
                        </span>
                        <p className="font-serif text-sm font-medium text-[var(--text-primary)]">
                          {result.verdicts.bestValueQuality.productName || 'Tương đương / Chưa đủ đánh giá'}
                        </p>
                        <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                          {result.verdicts.bestValueQuality.reason}
                        </p>
                      </div>
                    )}

                    {result.verdicts.bestForNeed && (
                      <div className="p-4 rounded-[2px] border border-[var(--accent)]/40 bg-[var(--accent)]/8 space-y-1.5">
                        <span className="text-[10px] font-mono uppercase tracking-wider text-[var(--accent)] block">
                          Phù hợp nhu cầu: {result.verdicts.bestForNeed.need}
                        </span>
                        <p className="font-serif text-sm font-medium text-[var(--text-primary)]">
                          {result.verdicts.bestForNeed.productName}
                        </p>
                        <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                          {result.verdicts.bestForNeed.reason}
                        </p>
                      </div>
                    )}
                  </div>

                  {result.verdicts.finalRecommendation && (
                    <div className="p-4 rounded-xl border border-[var(--accent-fresh)] bg-[var(--bg-sage-tint)] text-xs text-[var(--text-primary)] leading-relaxed">
                      <span className="text-[10px] font-mono uppercase tracking-[0.16em] text-[var(--accent)] font-semibold block mb-1">
                        Đề Xuất Cuối Cùng
                      </span>
                      <SafeMarkdown content={result.verdicts.finalRecommendation.summary} />
                    </div>
                  )}
                </div>
              </>
            )}
        </div>
      </div>
    </AtelierModal>
  );
};

export const ProductCompareBar: React.FC = () => {
  const { items, removeProduct, clearAll, openModal } = useCompareStore();

  if (items.length === 0) return null;

  return (
    <>
      <div
        data-testid="product-compare-bar"
        style={{ zIndex: Z_INDEX.sticky }}
        className="fixed left-4 bottom-5 sm:bottom-6 max-w-[calc(100vw-8rem)] sm:max-w-xl bg-[var(--bg-card)]/95 backdrop-blur-md border border-[var(--accent)]/45 rounded-[2px] shadow-[0_12px_32px_rgba(26,26,23,0.18)] px-3.5 py-2.5 flex flex-wrap items-center gap-2.5"
      >
        <div className="flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-[var(--accent)] font-semibold shrink-0">
          <Scale className="w-3.5 h-3.5" aria-hidden="true" />
          <span>So sánh ({items.length}/3)</span>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {items.map((item) => (
            <span
              key={item.id}
              className="inline-flex items-center gap-1.5 px-2 py-1 rounded-[2px] bg-[var(--bg-alt)] border border-[var(--border)] text-[11px] text-[var(--text-primary)] max-w-[140px]"
            >
              <span className="truncate">{item.name}</span>
              <span className="hidden sm:inline text-[10px] font-mono text-[var(--text-muted)]">
                {formatCurrency(item.price)}
              </span>
              <button
                type="button"
                onClick={() => removeProduct(item.id)}
                aria-label={`Bỏ ${item.name} khỏi so sánh`}
                className="text-[var(--text-muted)] hover:text-red-500 cursor-pointer shrink-0"
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}
        </div>

        <div className="flex items-center gap-1.5 ml-auto">
          <button
            type="button"
            data-testid="open-ai-compare-btn"
            disabled={items.length < 2}
            onClick={openModal}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[2px] bg-[var(--inverse-bg)] hover:bg-[var(--accent)] text-[var(--inverse-text)] hover:text-[var(--accent-contrast)] text-[11px] font-mono font-semibold uppercase tracking-wider transition-colors disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
          >
            <Sparkles className="w-3 h-3" aria-hidden="true" />
            <span>NHỜ AI SO SÁNH</span>
            <ArrowRight className="w-3 h-3" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={clearAll}
            title="Xóa danh sách so sánh"
            aria-label="Xóa danh sách so sánh"
            className="p-1.5 rounded-[2px] border border-[var(--border)] text-[var(--text-muted)] hover:text-red-500 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <AiProductComparisonModal />
    </>
  );
};
