import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Star,
  ShieldCheck,
  MessageSquare,
  ArrowUpDown,
  Plus,
  Image as ImageIcon,
  CheckCircle2,
  Maximize2,
  Sparkles,
} from 'lucide-react';
import { reviewsApi } from '@/shared/api';
import { useAuthStore } from '@/shared/stores/useAuthStore';
import { formatDate } from '@/shared/utils/formatters';
import { ReviewModal } from '@/shared/components/ReviewModal';
import { ReviewLightbox } from '@/shared/components/ReviewLightbox';
import { AiReviewSummaryCard } from './AiReviewSummaryCard';

interface ReviewItem {
  _id?: string;
  id?: string;
  product_id?: string;
  user?: {
    id?: string;
    name?: string;
    avatar?: string;
  };
  user_id?: {
    fullName?: string;
    avatar_url?: string;
  } | string;
  author?: string;
  rating: number;
  content?: {
    text?: string;
    images?: string[];
  } | string;
  comment?: string;
  images?: string[];
  createdAt?: string;
  date?: string;
  verified?: boolean;
}

interface ProductReviewsSectionProps {
  productId: string;
  productName: string;
  initialRating?: number;
  initialReviewCount?: number;
}

export const ProductReviewsSection: React.FC<ProductReviewsSectionProps> = ({
  productId,
  productName,
  initialRating = 5.0,
  initialReviewCount = 0,
}) => {
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterRating, setFilterRating] = useState<number | null>(null);
  const [filterHasImage, setFilterHasImage] = useState(false);
  const [sortBy, setSortBy] = useState<'newest' | 'highest' | 'lowest'>('newest');

  // Purchase Eligibility State
  const [canWriteReview, setCanWriteReview] = useState(false);
  const [eligibleOrderId, setEligibleOrderId] = useState<string>('');

  // Write Review Modal
  const [isWriteModalOpen, setIsWriteModalOpen] = useState(false);

  // Lightbox State
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxImages, setLightboxImages] = useState<string[]>([]);
  const [lightboxIndex, setLightboxIndex] = useState(0);
  const [lightboxAuthor, setLightboxAuthor] = useState('');
  const [lightboxRating, setLightboxRating] = useState(5);

  const { isAuthenticated } = useAuthStore();

  const loadReviews = useCallback(() => {
    if (!productId) return;
    setLoading(true);

    reviewsApi
      .getProductReviews(productId)
      .then((res: any) => {
        const data = res?.data || res;
        const list = data?.reviews || (Array.isArray(data) ? data : data?.items || []);
        setReviews(Array.isArray(list) ? list : []);
        setLoading(false);
      })
      .catch(() => {
        setLoading(false);
      });
  }, [productId]);

  useEffect(() => {
    loadReviews();
  }, [loadReviews]);

  // Check if authenticated user has purchased this product in a delivered order
  useEffect(() => {
    let active = true;
    if (!isAuthenticated || !productId) {
      setCanWriteReview(false);
      setEligibleOrderId('');
      return;
    }

    reviewsApi
      .checkCanReview(productId)
      .then((res) => {
        if (!active) return;
        setCanWriteReview(res.canReview);
        setEligibleOrderId(res.orderId || '');
      })
      .catch(() => {
        if (!active) return;
        setCanWriteReview(false);
        setEligibleOrderId('');
      });

    return () => {
      active = false;
    };
  }, [isAuthenticated, productId]);

  // Extract author name
  const getAuthorName = (r: ReviewItem): string => {
    if (r.user?.name) return r.user.name;
    if (typeof r.user_id === 'object' && r.user_id?.fullName) return r.user_id.fullName;
    if (r.author) return r.author;
    return 'Hội viên Atelier';
  };

  // Extract comment text
  const getReviewText = (r: ReviewItem): string => {
    if (r.comment) return r.comment;
    if (typeof r.content === 'object' && r.content?.text) return r.content.text;
    if (typeof r.content === 'string') return r.content;
    return '';
  };

  // Extract review images
  const getReviewImages = (r: ReviewItem): string[] => {
    if (Array.isArray(r.images) && r.images.length > 0) {
      return r.images;
    }
    if (typeof r.content === 'object' && Array.isArray(r.content?.images)) {
      return r.content.images;
    }
    return [];
  };

  // Metrics calculation
  const totalCount = reviews.length > 0 ? reviews.length : initialReviewCount;
  const avgRating = useMemo(() => {
    if (reviews.length === 0) return initialRating;
    const sum = reviews.reduce((acc, r) => acc + (r.rating || 5), 0);
    return Number((sum / reviews.length).toFixed(1));
  }, [reviews, initialRating]);

  // Distribution
  const distribution = useMemo(() => {
    const counts = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
    if (reviews.length === 0 && initialReviewCount > 0) {
      counts[5] = initialReviewCount;
      return counts;
    }
    reviews.forEach((r) => {
      const star = Math.min(5, Math.max(1, Math.round(r.rating || 5)));
      counts[star as keyof typeof counts] = (counts[star as keyof typeof counts] || 0) + 1;
    });
    return counts;
  }, [reviews, initialReviewCount]);

  // Filtered & Sorted list
  const filteredReviews = useMemo(() => {
    let result = [...reviews];

    if (filterRating !== null) {
      result = result.filter((r) => Math.round(r.rating) === filterRating);
    }

    if (filterHasImage) {
      result = result.filter((r) => getReviewImages(r).length > 0);
    }

    if (sortBy === 'newest') {
      result.sort(
        (a, b) =>
          new Date(b.createdAt || b.date || 0).getTime() - new Date(a.createdAt || a.date || 0).getTime()
      );
    } else if (sortBy === 'highest') {
      result.sort((a, b) => (b.rating || 0) - (a.rating || 0));
    } else if (sortBy === 'lowest') {
      result.sort((a, b) => (a.rating || 0) - (b.rating || 0));
    }

    return result;
  }, [reviews, filterRating, filterHasImage, sortBy]);

  const handleOpenLightbox = (imgs: string[], index: number, author: string, stars: number) => {
    setLightboxImages(imgs);
    setLightboxIndex(index);
    setLightboxAuthor(author);
    setLightboxRating(stars);
    setLightboxOpen(true);
  };

  return (
    <section
      id="customer-reviews"
      aria-label="Đánh giá từ giới mộ điệu"
      className="w-full pt-16 pb-20 border-t border-[var(--border)] transition-colors duration-300"
    >
      <div className="space-y-12">
        {/* Section Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-6 border-b border-[var(--border)]">
          <div>
            <span className="text-xs uppercase font-mono tracking-[0.22em] text-[var(--accent)] font-semibold block mb-2">
              DẤU ẤN TINH HOA · PHẢN HỒI KHÁCH HÀNG
            </span>
            <h2 className="font-serif text-3xl sm:text-4xl text-[var(--text-primary)]">
              Đánh Giá &amp; Cảm Nhận Quý Khách
            </h2>
            <button
              type="button"
              onClick={() =>
                window.dispatchEvent(
                  new CustomEvent('open-stylist-ai', {
                    detail: { prompt: `Tóm tắt đánh giá sản phẩm ${productName} giúp tôi`, autoSend: true },
                  })
                )
              }
              className="mt-3 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[var(--accent)]/40 bg-[var(--accent)]/10 hover:bg-[var(--accent)] hover:text-[var(--accent-contrast)] text-[var(--accent)] text-xs font-mono uppercase tracking-[0.12em] transition-colors cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>AI Tóm tắt đánh giá</span>
            </button>
          </div>

          {/* "Viết đánh giá" button: ONLY visible if the customer has purchased this product in a delivered order */}
          {canWriteReview ? (
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-mono text-[11px] uppercase border border-emerald-500/20">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                <span>Đã mua &amp; nhận hàng</span>
              </span>
              <button
                type="button"
                onClick={() => setIsWriteModalOpen(true)}
                className="inline-flex items-center gap-2 px-6 py-3.5 bg-[var(--text-primary)] text-[var(--bg-page)] text-xs uppercase tracking-[0.2em] font-medium hover:opacity-90 transition-opacity cursor-pointer shadow-md rounded-xl"
              >
                <Plus className="w-4 h-4" />
                <span>Viết Đánh Giá Của Quý Khách</span>
              </button>
            </div>
          ) : (
            <div className="inline-flex items-center gap-2 text-xs text-[var(--text-muted)] font-mono border border-[var(--border)] px-4 py-2.5 rounded-xl bg-[var(--bg-card)]">
              <ShieldCheck className="w-4 h-4 text-[var(--accent)] shrink-0" />
              <span>Đánh giá dành riêng cho khách hàng đã mua &amp; nhận sản phẩm thành công</span>
            </div>
          )}
        </div>

        {/* Inline Cached AI Review Summary Card */}
        <AiReviewSummaryCard productId={productId} productName={productName} />

        {/* Rating Overview Grid */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-center bg-[var(--bg-card)] p-6 sm:p-8 border border-[var(--border)] rounded-2xl shadow-sm">
          {/* Average Score */}
          <div className="md:col-span-4 text-center md:text-left space-y-2 border-b md:border-b-0 md:border-r border-[var(--border)] pb-6 md:pb-0 md:pr-8">
            <span className="font-mono text-5xl sm:text-6xl text-[var(--text-primary)] font-bold tracking-tight">
              {avgRating.toFixed(1)}
            </span>
            <div className="flex items-center justify-center md:justify-start gap-1 text-[var(--accent)]">
              {[...Array(5)].map((_, i) => (
                <Star
                  key={i}
                  className={`w-4 h-4 ${
                    i < Math.round(avgRating)
                      ? 'fill-[var(--accent)] text-[var(--accent)]'
                      : 'text-neutral-300 dark:text-neutral-700'
                  }`}
                />
              ))}
            </div>
            <p className="text-xs text-[var(--text-muted)] font-mono uppercase tracking-wider">
              Dựa trên {totalCount} lượt thẩm định độc lập
            </p>
          </div>

          {/* Star Distribution Bars */}
          <div className="md:col-span-8 space-y-2.5">
            {[5, 4, 3, 2, 1].map((star) => {
              const count = distribution[star as keyof typeof distribution] || 0;
              const pct = totalCount > 0 ? Math.round((count / totalCount) * 100) : 0;
              return (
                <div key={star} className="flex items-center gap-3 text-xs">
                  <span className="w-12 font-mono text-[var(--text-muted)] flex items-center gap-1 shrink-0">
                    {star} <Star className="w-3 h-3 fill-current text-[var(--accent)]" />
                  </span>
                  <div className="flex-1 h-2 bg-[var(--bg-page)] border border-[var(--border)] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[var(--accent)] transition-all duration-500 rounded-full"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <span className="w-12 text-right font-mono text-[var(--text-muted)] text-[11px] shrink-0">
                    {count} ({pct}%)
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Filter & Sort Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[var(--border)]">
          {/* Star & Image filters */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-[var(--text-muted)] uppercase tracking-wider font-mono mr-2">
              Bộ lọc:
            </span>
            <button
              onClick={() => {
                setFilterRating(null);
                setFilterHasImage(false);
              }}
              className={`px-3 py-1.5 text-xs rounded-lg transition-colors cursor-pointer border ${
                filterRating === null && !filterHasImage
                  ? 'bg-[var(--text-primary)] text-[var(--bg-page)] border-[var(--text-primary)] font-semibold'
                  : 'bg-[var(--bg-card)] text-[var(--text-secondary)] border-[var(--border)] hover:border-[var(--accent)]'
              }`}
            >
              Tất cả ({reviews.length})
            </button>
            {[5, 4, 3].map((star) => (
              <button
                key={star}
                onClick={() => setFilterRating(filterRating === star ? null : star)}
                className={`px-3 py-1.5 text-xs rounded-lg transition-colors cursor-pointer border flex items-center gap-1 ${
                  filterRating === star
                    ? 'bg-[var(--text-primary)] text-[var(--bg-page)] border-[var(--text-primary)] font-semibold'
                    : 'bg-[var(--bg-card)] text-[var(--text-secondary)] border-[var(--border)] hover:border-[var(--accent)]'
                }`}
              >
                <span>{star}</span>
                <Star className="w-3 h-3 fill-[var(--accent)] text-[var(--accent)]" />
              </button>
            ))}
            <button
              onClick={() => setFilterHasImage((prev) => !prev)}
              className={`px-3 py-1.5 text-xs rounded-lg transition-colors cursor-pointer border flex items-center gap-1.5 ${
                filterHasImage
                  ? 'bg-[var(--text-primary)] text-[var(--bg-page)] border-[var(--text-primary)] font-semibold'
                  : 'bg-[var(--bg-card)] text-[var(--text-secondary)] border-[var(--border)] hover:border-[var(--accent)]'
              }`}
            >
              <ImageIcon className="w-3.5 h-3.5 text-[var(--accent)]" />
              <span>Có hình ảnh</span>
            </button>
          </div>

          {/* Sort order */}
          <div className="flex items-center gap-2 text-xs">
            <ArrowUpDown className="w-3.5 h-3.5 text-[var(--text-muted)]" />
            <span className="text-[var(--text-muted)] font-mono uppercase text-[11px]">Sắp xếp:</span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              className="bg-[var(--bg-card)] border border-[var(--border)] text-[var(--text-primary)] px-2.5 py-1 text-xs rounded-lg focus:outline-none focus:border-[var(--accent)] cursor-pointer"
            >
              <option value="newest">Mới nhất</option>
              <option value="highest">Đánh giá cao nhất</option>
              <option value="lowest">Đánh giá thấp nhất</option>
            </select>
          </div>
        </div>

        {/* Reviews List */}
        {loading ? (
          <div className="space-y-4">
            {[1, 2].map((i) => (
              <div
                key={i}
                className="p-6 border border-[var(--border)] bg-[var(--bg-card)] rounded-2xl animate-pulse space-y-3"
              >
                <div className="h-4 bg-neutral-200 dark:bg-neutral-800 w-1/4 rounded" />
                <div className="h-3 bg-neutral-200 dark:bg-neutral-800 w-3/4 rounded" />
              </div>
            ))}
          </div>
        ) : filteredReviews.length === 0 ? (
          <div className="text-center py-16 px-4 border border-[var(--border)] bg-[var(--bg-card)] rounded-2xl space-y-4">
            <MessageSquare className="w-10 h-10 mx-auto text-[var(--accent)] opacity-40" />
            <h4 className="font-serif text-xl text-[var(--text-primary)]">
              Chưa có đánh giá nào phù hợp với bộ lọc
            </h4>
            <p className="text-sm text-[var(--text-secondary)] font-light max-w-md mx-auto leading-relaxed">
              Các bài đánh giá kèm hình ảnh thực tế từ khách hàng đã mua sẽ xuất hiện tại đây sau khi ban kiểm duyệt phê chuẩn.
            </p>
            {canWriteReview && (
              <button
                type="button"
                onClick={() => setIsWriteModalOpen(true)}
                className="inline-flex items-center gap-2 px-6 py-3 bg-[var(--text-primary)] text-[var(--bg-page)] text-xs uppercase tracking-widest font-semibold hover:opacity-90 transition-opacity rounded-xl cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Gửi Đánh Giá Đầu Tiên Của Quý Khách</span>
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-6">
            {filteredReviews.map((r, idx) => {
              const author = getAuthorName(r);
              const text = getReviewText(r);
              const imgs = getReviewImages(r);
              const dateStr = r.createdAt ? formatDate(r.createdAt) : r.date || 'Gần đây';

              return (
                <article
                  key={r._id || r.id || idx}
                  className="p-6 sm:p-8 border border-[var(--border)] bg-[var(--bg-card)] rounded-2xl space-y-4 transition-colors shadow-sm"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[var(--border)]">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-[var(--text-primary)] text-[var(--bg-page)] flex items-center justify-center font-serif text-xs font-semibold uppercase shrink-0">
                        {author.slice(0, 2)}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-[15px] sm:text-base text-[var(--text-primary)]">
                            {author}
                          </span>
                          <span className="inline-flex items-center gap-1 text-xs font-mono text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full uppercase tracking-wider border border-emerald-500/20">
                            <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                            Đã Mua Hàng
                          </span>
                        </div>
                        <span className="text-xs text-[var(--text-muted)] font-mono">
                          {dateStr}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 text-[var(--accent)]">
                      {[...Array(5)].map((_, i) => (
                        <Star
                          key={i}
                          className={`w-3.5 h-3.5 ${
                            i < (r.rating || 5)
                              ? 'fill-[var(--accent)] text-[var(--accent)]'
                              : 'text-neutral-300 dark:text-neutral-700'
                          }`}
                        />
                      ))}
                    </div>
                  </div>

                  <p className="text-[15px] sm:text-base text-[var(--text-secondary)] leading-relaxed whitespace-pre-line">
                    {text}
                  </p>

                  {/* Review Images with Lightbox Trigger */}
                  {imgs.length > 0 && (
                    <div className="pt-2">
                      <div className="flex flex-wrap gap-3">
                        {imgs.map((src, i) => (
                          <button
                            key={i}
                            type="button"
                            onClick={() => handleOpenLightbox(imgs, i, author, r.rating || 5)}
                            className="relative group rounded-xl overflow-hidden border border-[var(--border)] hover:border-[var(--accent)] transition-all cursor-pointer shadow-sm"
                            aria-label={`Xem ảnh ${i + 1} phóng to`}
                          >
                            <img
                              src={src}
                              alt={`Ảnh đánh giá của ${author}`}
                              className="w-20 h-20 sm:w-24 sm:h-24 object-cover transition-transform group-hover:scale-105"
                              loading="lazy"
                            />
                            <div className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                              <Maximize2 className="w-5 h-5 drop-shadow" />
                            </div>
                          </button>
                        ))}
                      </div>
                      <span className="text-[10px] text-[var(--text-muted)] font-mono block mt-1.5">
                        * Bấm vào ảnh để xem kích thước lớn
                      </span>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Write Review Modal */}
      <ReviewModal
        isOpen={isWriteModalOpen}
        onClose={() => setIsWriteModalOpen(false)}
        productId={productId}
        productName={productName}
        orderId={eligibleOrderId}
        onSuccess={loadReviews}
      />

      {/* Review Lightbox */}
      <ReviewLightbox
        isOpen={lightboxOpen}
        onClose={() => setLightboxOpen(false)}
        images={lightboxImages}
        initialIndex={lightboxIndex}
        authorName={lightboxAuthor}
        rating={lightboxRating}
      />
    </section>
  );
};
