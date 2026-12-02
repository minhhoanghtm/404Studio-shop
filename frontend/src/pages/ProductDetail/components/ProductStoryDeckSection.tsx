import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  CheckCircle2,
  Image as ImageIcon,
  Maximize2,
  MessageSquare,
  Plus,
  RefreshCw,
  ShieldCheck,
  Star,
  Truck,
} from 'lucide-react';
import { Product } from '@/shared/types';
import { reviewsApi } from '@/shared/api';
import { useAuthStore } from '@/shared/stores/useAuthStore';
import { formatDate } from '@/shared/utils/formatters';
import { ReviewModal } from '@/shared/components/ReviewModal';
import { ReviewLightbox } from '@/shared/components/ReviewLightbox';

gsap.registerPlugin(ScrollTrigger);

interface SizeRow {
  code: string;
  label: string;
  bust: [number, number];
  waist: [number, number];
  hips: [number, number];
  height: [number, number];
}

const SIZE_ROWS: SizeRow[] = [
  { code: 'XS', label: 'XS (34)', bust: [80, 84], waist: [60, 64], hips: [86, 90], height: [155, 162] },
  { code: 'S', label: 'S (36)', bust: [84, 88], waist: [64, 68], hips: [90, 94], height: [158, 165] },
  { code: 'M', label: 'M (38)', bust: [88, 92], waist: [68, 72], hips: [94, 98], height: [162, 170] },
  { code: 'L', label: 'L (40)', bust: [92, 96], waist: [72, 76], hips: [98, 102], height: [165, 175] },
  { code: 'XL', label: 'XL (42)', bust: [96, 100], waist: [76, 80], hips: [102, 106], height: [168, 178] },
];

const RETURN_STEPS = [
  { num: '01', title: 'Gửi yêu cầu', desc: 'Liên hệ Concierge hoặc mục Đơn hàng trong vòng 07 ngày từ lúc nhận.' },
  { num: '02', title: 'Xác nhận nhanh', desc: 'Đội ngũ kiểm tra tình trạng tem mác và giữ size/mẫu đổi cho bạn.' },
  { num: '03', title: 'Thu hồi tận nơi', desc: 'Shipper đến nhận sản phẩm tận nhà hoàn toàn miễn phí đổi size lần đầu.' },
  { num: '04', title: 'Giao mới / Hoàn tiền', desc: 'Giao thiết kế mới trong 24–48h hoặc hoàn tiền về tài khoản trong 2–3 ngày.' },
];

const REVIEWS_PER_PAGE = 4;

interface ReviewItem {
  _id?: string;
  id?: string;
  user?: { id?: string; name?: string; avatar?: string };
  user_id?: { fullName?: string; avatar_url?: string } | string;
  author?: string;
  rating: number;
  content?: { text?: string; images?: string[] } | string;
  comment?: string;
  images?: string[];
  createdAt?: string;
  date?: string;
  verified?: boolean;
}

export interface ProductStoryDeckSectionProps {
  product: Product;
  galleryImages: string[];
  selectedSize: string;
}

function formatRange([min, max]: [number, number], unit: 'cm' | 'inch'): string {
  if (unit === 'cm') return `${min} – ${max}`;
  return `${(min / 2.54).toFixed(1)} – ${(max / 2.54).toFixed(1)}`;
}

function shortenAuthorName(rawName: string): string {
  const parts = rawName.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return parts[0] || 'Khách Atelier';
  const last = parts[parts.length - 1];
  return `${parts.slice(0, -1).join(' ')} ${last.charAt(0).toUpperCase()}.`;
}

function EdgeProgressRail({ activeStep }: { activeStep: number }) {
  return (
    <div className="av-s2-edge-rail" aria-hidden="true">
      {[0, 1, 2, 3].map((idx) => (
        <span
          key={idx}
          className={`av-s2-edge-dot ${idx === activeStep ? 'is-active' : ''}`}
        />
      ))}
    </div>
  );
}

export const ProductStoryDeckSection: React.FC<ProductStoryDeckSectionProps> = ({
  product,
  galleryImages,
  selectedSize,
}) => {
  const rootRef = useRef<HTMLDivElement>(null);
  const refreshTimerRef = useRef<number | null>(null);

  const [sizeUnit, setSizeUnit] = useState<'cm' | 'inch'>('cm');

  // Reviews state (preserved from ProductReviewsSection)
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [loadingReviews, setLoadingReviews] = useState(true);
  const [filterRating, setFilterRating] = useState<number | null>(null);
  const [filterHasImage, setFilterHasImage] = useState(false);
  const [visibleReviewsCount, setVisibleReviewsCount] = useState(REVIEWS_PER_PAGE);
  const [canWriteReview, setCanWriteReview] = useState(false);
  const [eligibleOrderId, setEligibleOrderId] = useState('');
  const [isWriteModalOpen, setIsWriteModalOpen] = useState(false);

  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxImages, setLightboxImages] = useState<string[]>([]);
  const [lightboxIndex, setLightboxIndex] = useState(0);
  const [lightboxAuthor, setLightboxAuthor] = useState('');
  const [lightboxRating, setLightboxRating] = useState(5);

  const { isAuthenticated } = useAuthStore();

  const scheduleRefresh = useCallback(() => {
    if (typeof window === 'undefined') return;
    if (refreshTimerRef.current !== null) {
      window.clearTimeout(refreshTimerRef.current);
    }
    refreshTimerRef.current = window.setTimeout(() => {
      ScrollTrigger.refresh();
    }, 120);
  }, []);

  useEffect(() => {
    return () => {
      if (refreshTimerRef.current !== null) {
        window.clearTimeout(refreshTimerRef.current);
      }
    };
  }, []);

  // Load approved product reviews
  const loadReviews = useCallback(() => {
    if (!product.id) return;
    setLoadingReviews(true);
    reviewsApi
      .getProductReviews(product.id)
      .then((res: any) => {
        const data = res?.data || res;
        const list = data?.reviews || (Array.isArray(data) ? data : data?.items || []);
        setReviews(Array.isArray(list) ? list : []);
      })
      .catch(() => {
        setReviews([]);
      })
      .finally(() => {
        setLoadingReviews(false);
      });
  }, [product.id]);

  useEffect(() => {
    loadReviews();
  }, [loadReviews]);

  useEffect(() => {
    let active = true;
    if (!isAuthenticated || !product.id) {
      setCanWriteReview(false);
      setEligibleOrderId('');
      return;
    }

    reviewsApi
      .checkCanReview(product.id)
      .then((res) => {
        if (!active) return;
        setCanWriteReview(Boolean(res.canReview));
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
  }, [isAuthenticated, product.id]);

  // Reset pagination when filters change
  useEffect(() => {
    setVisibleReviewsCount(REVIEWS_PER_PAGE);
  }, [filterRating, filterHasImage, product.id]);

  // Distinct block images & focal crops if fewer than 4 images
  const blockMedia = useMemo(() => {
    const pool = galleryImages.length > 0 ? galleryImages : [product.featuredImage || ''];
    const crops = ['center 18%', 'center 52%', 'center 78%', 'center 32%'];
    return [0, 1, 2, 3].map((idx) => ({
      src: pool[idx % pool.length] || '',
      objectPosition: crops[idx],
    }));
  }, [galleryImages, product.featuredImage]);

  const careItems = useMemo(() => {
    const list = Array.isArray(product.careInstructions)
      ? product.careInstructions
      : product.careInstructions
      ? [product.careInstructions]
      : [
          'Giặt tay nước lạnh hoặc giặt khô chuyên nghiệp',
          'Là hơi nước nhiệt độ thấp, không tẩy clo',
          'Phơi bóng râm thoáng khí, tránh nắng gắt trực tiếp',
        ];
    return list.slice(0, 3);
  }, [product.careInstructions]);

  const getAuthorName = (r: ReviewItem): string => {
    const raw =
      r.user?.name ||
      (typeof r.user_id === 'object' && r.user_id?.fullName) ||
      r.author ||
      'Hội viên Atelier';
    return shortenAuthorName(raw);
  };

  const getReviewText = (r: ReviewItem): string => {
    if (r.comment) return r.comment;
    if (typeof r.content === 'object' && r.content?.text) return r.content.text;
    if (typeof r.content === 'string') return r.content;
    return '';
  };

  const getReviewImages = (r: ReviewItem): string[] => {
    if (Array.isArray(r.images) && r.images.length > 0) return r.images;
    if (typeof r.content === 'object' && Array.isArray(r.content?.images)) return r.content.images;
    return [];
  };

  const totalCount = reviews.length > 0 ? reviews.length : Math.max(0, product.reviewCount || 0);
  const avgRating = useMemo(() => {
    if (reviews.length === 0) return Number((product.avgRating ?? product.rating) || 0);
    const sum = reviews.reduce((acc, r) => acc + (r.rating || 5), 0);
    return Number((sum / reviews.length).toFixed(1));
  }, [reviews, product.avgRating, product.rating]);

  const distribution = useMemo(() => {
    const counts: Record<number, number> = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
    if (reviews.length === 0 && totalCount > 0) {
      counts[5] = totalCount;
      return counts;
    }
    reviews.forEach((r) => {
      const star = Math.min(5, Math.max(1, Math.round(r.rating || 5)));
      counts[star] = (counts[star] || 0) + 1;
    });
    return counts;
  }, [reviews, totalCount]);

  const filteredReviews = useMemo(() => {
    return reviews
      .filter((r) => (filterRating === null ? true : Math.round(r.rating) === filterRating))
      .filter((r) => (filterHasImage ? getReviewImages(r).length > 0 : true))
      .sort(
        (a, b) =>
          new Date(b.createdAt || b.date || 0).getTime() -
          new Date(a.createdAt || a.date || 0).getTime()
      );
  }, [reviews, filterRating, filterHasImage]);

  const visibleReviews = filteredReviews.slice(0, visibleReviewsCount);

  // GSAP ScrollTrigger: Sticky paper-pile overlap scrub + in-block reveals + parallax
  useEffect(() => {
    const root = rootRef.current;
    if (!root || typeof window === 'undefined') return;

    const mm = gsap.matchMedia();

    mm.add('(min-width: 1024px) and (prefers-reduced-motion: no-preference)', () => {
      const blocks = gsap.utils.toArray<HTMLElement>('.av-s2-block', root);
      const deckParent = root.closest('.av-pd-deck-stack');
      const heroEl = deckParent?.querySelector<HTMLElement>('.av-pd-hero') || null;
      const stackTargets: HTMLElement[] = heroEl ? [heroEl, ...blocks] : [...blocks];

      // 1. Paper-pile overlap scrub: when block[i] slides up over stackTargets[i-1]
      for (let i = 1; i < stackTargets.length; i++) {
        const prevEl = stackTargets[i - 1];
        const nextEl = stackTargets[i];
        const prevShell = prevEl.querySelector<HTMLElement>('.av-s2-card-shell') || prevEl;
        const prevScrim = prevEl.querySelector<HTMLElement>('.av-s2-dim-scrim');
        const tiltDeg = i % 2 === 1 ? -0.6 : 0.6;

        const overlapTl = gsap.timeline({
          defaults: { ease: 'none' },
          scrollTrigger: {
            id: `s2-overlap-${product.id}-${i}`,
            trigger: nextEl,
            start: 'top bottom',
            end: 'top top+=108',
            scrub: true,
            invalidateOnRefresh: true,
          },
        });

        overlapTl.to(prevShell, { scale: 0.94, rotation: tiltDeg }, 0);
        if (prevScrim) {
          overlapTl.to(prevScrim, { opacity: 0.3 }, 0);
        }
      }

      // 2. Per-block entrance reveals, media clip-path + parallax, and background numeral drift
      blocks.forEach((block, idx) => {
        const titleLines = gsap.utils.toArray<HTMLElement>('.av-s2-title-line', block);
        const staggers = gsap.utils.toArray<HTMLElement>('.av-s2-stagger', block);
        const mediaReveal = block.querySelector<HTMLElement>('.av-s2-media-reveal');
        const mediaParallax = block.querySelector<HTMLElement>('.av-s2-media-parallax');
        const bgNum = block.querySelector<HTMLElement>('.av-s2-bg-num');

        if (titleLines.length > 0) {
          gsap.fromTo(
            titleLines,
            { yPercent: 105, opacity: 0 },
            {
              yPercent: 0,
              opacity: 1,
              duration: 0.65,
              stagger: 0.08,
              ease: 'power3.out',
              scrollTrigger: {
                id: `s2-title-${product.id}-${idx}`,
                trigger: block,
                start: 'top 78%',
                once: true,
              },
            }
          );
        }

        if (staggers.length > 0) {
          gsap.fromTo(
            staggers,
            { y: 20, opacity: 0 },
            {
              y: 0,
              opacity: 1,
              duration: 0.55,
              stagger: 0.08,
              ease: 'power2.out',
              scrollTrigger: {
                id: `s2-stagger-${product.id}-${idx}`,
                trigger: block,
                start: 'top 76%',
                once: true,
              },
            }
          );
        }

        if (mediaReveal) {
          gsap.fromTo(
            mediaReveal,
            { clipPath: 'inset(100% 0% 0% 0%)' },
            {
              clipPath: 'inset(0% 0% 0% 0%)',
              duration: 0.85,
              ease: 'power3.out',
              scrollTrigger: {
                id: `s2-clip-${product.id}-${idx}`,
                trigger: block,
                start: 'top 80%',
                once: true,
              },
            }
          );
        }

        if (mediaParallax) {
          gsap.fromTo(
            mediaParallax,
            { scale: 1.12 },
            {
              scale: 1,
              duration: 1.0,
              ease: 'power3.out',
              scrollTrigger: {
                id: `s2-scale-${product.id}-${idx}`,
                trigger: block,
                start: 'top 80%',
                once: true,
              },
            }
          );

          gsap.fromTo(
            mediaParallax,
            { yPercent: -6 },
            {
              yPercent: 6,
              ease: 'none',
              scrollTrigger: {
                id: `s2-parallax-${product.id}-${idx}`,
                trigger: block,
                start: 'top bottom',
                end: 'bottom top',
                scrub: true,
                invalidateOnRefresh: true,
              },
            }
          );
        }

        if (bgNum) {
          gsap.fromTo(
            bgNum,
            { yPercent: -12 },
            {
              yPercent: 12,
              ease: 'none',
              scrollTrigger: {
                id: `s2-num-${product.id}-${idx}`,
                trigger: block,
                start: 'top bottom',
                end: 'bottom top',
                scrub: true,
                invalidateOnRefresh: true,
              },
            }
          );
        }
      });

      const raf = window.requestAnimationFrame(() => ScrollTrigger.refresh());
      return () => {
        window.cancelAnimationFrame(raf);
      };
    });

    // Mobile simple fade-up without sticky overlap
    mm.add('(max-width: 1023px) and (prefers-reduced-motion: no-preference)', () => {
      const blocks = gsap.utils.toArray<HTMLElement>('.av-s2-block', root);
      blocks.forEach((block, idx) => {
        const items = gsap.utils.toArray<HTMLElement>('.av-s2-stagger', block);
        if (items.length > 0) {
          gsap.fromTo(
            items,
            { y: 16, opacity: 0 },
            {
              y: 0,
              opacity: 1,
              duration: 0.48,
              stagger: 0.06,
              ease: 'power2.out',
              scrollTrigger: {
                id: `s2-mob-${product.id}-${idx}`,
                trigger: block,
                start: 'top 86%',
                once: true,
              },
            }
          );
        }
      });
    });

    return () => {
      mm.revert();
    };
  }, [product.id]);

  const normalizedSelectedSize = (selectedSize || '').trim().toUpperCase();

  return (
    <div ref={rootRef} data-testid="section-2-story-deck">
      {/* =======================================================================
          KHỐI 01: KÍCH THƯỚC (Trái = nội dung, Phải = ảnh)
          ======================================================================= */}
      <section
        id="product-size-guide-section"
        aria-labelledby="s2-size-heading"
        style={{ zIndex: 10, scrollMarginTop: 'var(--header-h, 108px)' }}
        className="av-s2-block av-s2-block--sticky av-s2-block--elevated"
      >
        <div className="av-s2-dim-scrim" aria-hidden="true" />
        <EdgeProgressRail activeStep={0} />
        <div className="av-s2-card-shell">
          <span className="av-s2-bg-num" aria-hidden="true">01</span>
          <div className="av-s2-grid">
            {/* Left: Content */}
            <div className="av-s2-content-col">
              <div className="max-w-xl space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <span className="av-s2-stagger text-[10px] font-mono uppercase tracking-[0.22em] text-[var(--accent)] font-semibold">
                    01 · KÍCH THƯỚC
                  </span>
                  <div
                    role="group"
                    aria-label="Chọn đơn vị đo"
                    className="av-s2-stagger inline-flex rounded-full border border-[var(--border)] bg-[var(--bg-card)] p-0.5 text-[11px] font-mono"
                  >
                    {(['cm', 'inch'] as const).map((unit) => (
                      <button
                        key={unit}
                        type="button"
                        onClick={() => setSizeUnit(unit)}
                        aria-pressed={sizeUnit === unit}
                        className={`px-3 py-1 rounded-full uppercase transition-colors cursor-pointer ${
                          sizeUnit === unit
                            ? 'bg-[var(--text-primary)] text-[var(--bg-page)] font-semibold'
                            : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {unit}
                      </button>
                    ))}
                  </div>
                </div>

                <h2
                  id="s2-size-heading"
                  className="font-serif text-[clamp(26px,3.4vh,42px)] leading-[1.12] tracking-[-0.015em] text-[var(--text-primary)]"
                >
                  <span className="av-s2-title-mask">
                    <span className="av-s2-title-line">Hướng dẫn</span>
                  </span>
                  <span className="av-s2-title-mask">
                    <span className="av-s2-title-line">chọn size</span>
                  </span>
                </h2>

                <div className="av-s2-stagger overflow-x-auto rounded-[10px] border border-[var(--border)] bg-[var(--bg-card)]">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-[var(--bg-alt)] border-b border-[var(--border)] text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
                      <tr>
                        <th className="py-2.5 px-3">Size</th>
                        <th className="py-2.5 px-3">Ngực ({sizeUnit})</th>
                        <th className="py-2.5 px-3">Eo ({sizeUnit})</th>
                        <th className="py-2.5 px-3">Mông ({sizeUnit})</th>
                        <th className="py-2.5 px-3">Chiều cao ({sizeUnit})</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border)]">
                      {SIZE_ROWS.map((row) => {
                        const isHighlighted =
                          normalizedSelectedSize !== '' &&
                          (normalizedSelectedSize === row.code ||
                            normalizedSelectedSize.startsWith(`${row.code} `));
                        return (
                          <tr
                            key={row.code}
                            data-size-highlighted={isHighlighted ? 'true' : 'false'}
                            className={`transition-colors ${
                              isHighlighted
                                ? 'bg-[var(--accent)]/12 font-semibold text-[var(--text-primary)]'
                                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-alt)]/45'
                            }`}
                          >
                            <td className="py-2.5 px-3 font-mono tabular-nums text-[var(--text-primary)]">
                              <span className="inline-flex items-center gap-1.5">
                                {isHighlighted && (
                                  <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)]" aria-hidden="true" />
                                )}
                                <span>{row.label}</span>
                              </span>
                            </td>
                            <td className="py-2.5 px-3 tabular-nums">{formatRange(row.bust, sizeUnit)}</td>
                            <td className="py-2.5 px-3 tabular-nums">{formatRange(row.waist, sizeUnit)}</td>
                            <td className="py-2.5 px-3 tabular-nums">{formatRange(row.hips, sizeUnit)}</td>
                            <td className="py-2.5 px-3 tabular-nums">{formatRange(row.height, sizeUnit)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <p className="av-s2-stagger text-xs sm:text-[13px] leading-relaxed text-[var(--text-secondary)]">
                  Mẹo chọn size: Chiều cao 1m65, nặng 55kg nên chọn M. Nếu số đo nằm giữa hai cỡ, hãy chọn cỡ lớn hơn để thoải mái cử động.
                </p>
              </div>
            </div>

            {/* Right: Editorial Image */}
            <div className="av-s2-media-col av-cover-frame">
              <div className="av-s2-media-reveal">
                <div className="av-s2-media-parallax">
                  <img
                    src={blockMedia[0].src}
                    alt={`Phom dáng & số đo ${product.name}`}
                    width={900}
                    height={1125}
                    loading="lazy"
                    decoding="async"
                    onLoad={scheduleRefresh}
                    style={{ objectPosition: blockMedia[0].objectPosition }}
                    className="av-cover-media"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =======================================================================
          KHỐI 02: THÔNG TIN SẢN PHẨM (Trái = ảnh chất liệu, Phải = nội dung)
          ======================================================================= */}
      <section
        aria-labelledby="s2-info-heading"
        style={{ zIndex: 20 }}
        className="av-s2-block av-s2-block--alt av-s2-block--sticky av-s2-block--elevated"
      >
        <div className="av-s2-dim-scrim" aria-hidden="true" />
        <EdgeProgressRail activeStep={1} />
        <div className="av-s2-card-shell">
          <span className="av-s2-bg-num" aria-hidden="true">02</span>
          <div className="av-s2-grid">
            {/* Left: Detail Image */}
            <div className="av-s2-media-col av-cover-frame">
              <div className="av-s2-media-reveal">
                <div className="av-s2-media-parallax">
                  <img
                    src={blockMedia[1].src}
                    alt={`Chi tiết chất liệu ${product.name}`}
                    width={900}
                    height={1125}
                    loading="lazy"
                    decoding="async"
                    onLoad={scheduleRefresh}
                    style={{ objectPosition: blockMedia[1].objectPosition }}
                    className="av-cover-media"
                  />
                </div>
              </div>
            </div>

            {/* Right: Content */}
            <div className="av-s2-content-col">
              <div className="max-w-xl space-y-4">
                <span className="av-s2-stagger block text-[10px] font-mono uppercase tracking-[0.22em] text-[var(--accent)] font-semibold">
                  02 · THÔNG TIN SẢN PHẨM
                </span>

                <h2
                  id="s2-info-heading"
                  className="font-serif text-[clamp(26px,3.4vh,42px)] leading-[1.12] tracking-[-0.015em] text-[var(--text-primary)]"
                >
                  <span className="av-s2-title-mask">
                    <span className="av-s2-title-line">Thông tin</span>
                  </span>
                  <span className="av-s2-title-mask">
                    <span className="av-s2-title-line">sản phẩm</span>
                  </span>
                </h2>

                <p className="av-s2-stagger text-[13px] sm:text-sm leading-relaxed text-[var(--text-secondary)] line-clamp-3">
                  {product.description}
                </p>

                <div className="av-s2-stagger grid grid-cols-2 gap-3 py-3 border-y border-[var(--border)] text-xs">
                  <div>
                    <span className="block text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)] mb-1">
                      Chất liệu
                    </span>
                    <span className="font-medium text-[var(--text-primary)]">
                      {product.composition || 'Sợi tự nhiên cao cấp tuyển chọn'}
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)] mb-1">
                      Xuất xứ
                    </span>
                    <span className="font-medium text-[var(--text-primary)]">
                      {product.origin || 'Atelier Vérité'}
                    </span>
                  </div>
                </div>

                {/* Care Instructions with thin SVG icons */}
                <div className="av-s2-stagger space-y-2">
                  <span className="block text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
                    Hướng dẫn bảo quản
                  </span>
                  <ul className="space-y-1.5 text-xs text-[var(--text-secondary)]">
                    {careItems.map((item, idx) => (
                      <li key={idx} className="flex items-center gap-2.5">
                        {idx === 0 ? (
                          <svg className="w-4 h-4 shrink-0 text-[var(--accent)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                            <path d="M3 8c1.5 1.5 3.5 1.5 5 0 1.5 1.5 3.5 1.5 5 0 1.5 1.5 3.5 1.5 5 0 1.5 1.5 3 1.5 3 1.5" />
                            <path d="M4 9l1.8 9.2A2 2 0 0 0 7.8 20h8.4a2 2 0 0 0 2-1.8L20 9" />
                          </svg>
                        ) : idx === 1 ? (
                          <svg className="w-4 h-4 shrink-0 text-[var(--accent)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                            <path d="M4 17h16l-1.5-6.5A4.5 4.5 0 0 0 14.1 7H9" />
                            <path d="M4 17a5 5 0 0 1 5-5h10" />
                            <circle cx="11" cy="14.5" r="0.8" fill="currentColor" />
                          </svg>
                        ) : (
                          <svg className="w-4 h-4 shrink-0 text-[var(--accent)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                            <rect x="4" y="4" width="16" height="16" rx="2" />
                            <path d="M4 10l6-6M4 15l11-11" />
                          </svg>
                        )}
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Highlights */}
                {product.details && product.details.length > 0 && (
                  <ul className="av-s2-stagger grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1 text-xs text-[var(--text-primary)]">
                    {product.details.slice(0, 4).map((detail, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="mt-1.5 w-1 h-1 rounded-full bg-[var(--accent)] shrink-0" aria-hidden="true" />
                        <span className="leading-snug">{detail}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =======================================================================
          KHỐI 03: ĐỔI TRẢ & GIAO HÀNG (Trái = nội dung, Phải = ảnh)
          ======================================================================= */}
      <section
        aria-labelledby="s2-shipping-heading"
        style={{ zIndex: 30 }}
        className="av-s2-block av-s2-block--sticky av-s2-block--elevated"
      >
        <div className="av-s2-dim-scrim" aria-hidden="true" />
        <EdgeProgressRail activeStep={2} />
        <div className="av-s2-card-shell">
          <span className="av-s2-bg-num" aria-hidden="true">03</span>
          <div className="av-s2-grid">
            {/* Left: Content */}
            <div className="av-s2-content-col">
              <div className="max-w-xl space-y-4">
                <span className="av-s2-stagger block text-[10px] font-mono uppercase tracking-[0.22em] text-[var(--accent)] font-semibold">
                  03 · ĐỔI TRẢ &amp; GIAO HÀNG
                </span>

                <h2
                  id="s2-shipping-heading"
                  className="font-serif text-[clamp(26px,3.4vh,42px)] leading-[1.12] tracking-[-0.015em] text-[var(--text-primary)]"
                >
                  <span className="av-s2-title-mask">
                    <span className="av-s2-title-line">Đổi trả &amp;</span>
                  </span>
                  <span className="av-s2-title-mask">
                    <span className="av-s2-title-line">giao hàng</span>
                  </span>
                </h2>

                <div className="av-s2-stagger grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="p-3.5 rounded-[10px] border border-[var(--border)] bg-[var(--bg-card)] space-y-1">
                    <div className="flex items-center gap-2 font-semibold text-[var(--text-primary)]">
                      <RefreshCw className="w-3.5 h-3.5 text-[var(--accent)]" aria-hidden="true" />
                      <span>Đổi trả 07 ngày</span>
                    </div>
                    <p className="text-[var(--text-secondary)] leading-relaxed">
                      Hỗ trợ đổi size hoặc hoàn tiền trong 07 ngày với sản phẩm còn nguyên tem mác, chưa qua sử dụng.
                    </p>
                  </div>
                  <div className="p-3.5 rounded-[10px] border border-[var(--border)] bg-[var(--bg-card)] space-y-1">
                    <div className="flex items-center gap-2 font-semibold text-[var(--text-primary)]">
                      <Truck className="w-3.5 h-3.5 text-[var(--accent)]" aria-hidden="true" />
                      <span>Giao nhanh bảo đảm</span>
                    </div>
                    <p className="text-[var(--text-secondary)] leading-relaxed">
                      Miễn phí vận chuyển đơn từ 500.000₫. Nội thành 24–48h, toàn quốc 2–4 ngày làm việc.
                    </p>
                  </div>
                </div>

                {/* 4 Numbered Return Steps */}
                <div className="av-s2-stagger grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                  {RETURN_STEPS.map((step) => (
                    <div
                      key={step.num}
                      className="flex items-start gap-2.5 p-2.5 rounded-[8px] bg-[var(--bg-alt)]/70 border border-[var(--border)]/70"
                    >
                      <span className="font-mono text-[11px] font-semibold text-[var(--accent)] shrink-0 mt-0.5">
                        {step.num}
                      </span>
                      <div className="space-y-0.5 text-xs">
                        <h3 className="font-semibold text-[var(--text-primary)]">{step.title}</h3>
                        <p className="text-[11px] text-[var(--text-secondary)] leading-snug">{step.desc}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Right: Image */}
            <div className="av-s2-media-col av-cover-frame">
              <div className="av-s2-media-reveal">
                <div className="av-s2-media-parallax">
                  <img
                    src={blockMedia[2].src}
                    alt={`Đóng gói & giao hàng ${product.name}`}
                    width={900}
                    height={1125}
                    loading="lazy"
                    decoding="async"
                    onLoad={scheduleRefresh}
                    style={{ objectPosition: blockMedia[2].objectPosition }}
                    className="av-cover-media"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =======================================================================
          KHỐI 04: BÌNH LUẬN / ĐÁNH GIÁ (Không sticky, chiều cao tự động để đọc hết)
          ======================================================================= */}
      <section
        id="customer-reviews"
        aria-labelledby="s2-reviews-heading"
        style={{ zIndex: 40, scrollMarginTop: 'var(--header-h, 108px)' }}
        className="av-s2-block av-s2-block--alt av-s2-block--flow av-s2-block--elevated"
      >
        <EdgeProgressRail activeStep={3} />
        <div className="av-s2-card-shell py-12 lg:py-16 px-5 sm:px-8 lg:px-14">
          <span className="av-s2-bg-num" aria-hidden="true">04</span>

          <div className="relative z-10 max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
            {/* Left: Rating Summary & Distribution + Write Review CTA */}
            <div className="lg:col-span-5 space-y-6">
              <div className="space-y-2">
                <span className="av-s2-stagger block text-[10px] font-mono uppercase tracking-[0.22em] text-[var(--accent)] font-semibold">
                  04 · BÌNH LUẬN &amp; ĐÁNH GIÁ
                </span>
                <h2
                  id="s2-reviews-heading"
                  className="font-serif text-[clamp(28px,3.6vh,42px)] leading-[1.12] tracking-[-0.015em] text-[var(--text-primary)]"
                >
                  <span className="av-s2-title-mask">
                    <span className="av-s2-title-line">Đánh giá từ</span>
                  </span>
                  <span className="av-s2-title-mask">
                    <span className="av-s2-title-line">khách hàng</span>
                  </span>
                </h2>
              </div>

              <div className="av-s2-stagger p-5 sm:p-6 rounded-[14px] border border-[var(--border)] bg-[var(--bg-card)] space-y-5">
                <div className="flex items-end justify-between gap-4 border-b border-[var(--border)] pb-4">
                  <div>
                    <span className="font-serif text-5xl font-medium text-[var(--text-primary)] tabular-nums">
                      {totalCount > 0 ? avgRating.toFixed(1) : '—'}
                    </span>
                    <span className="text-xs font-mono text-[var(--text-muted)] ml-1">/ 5.0</span>
                  </div>
                  <div className="text-right space-y-1">
                    <div className="flex items-center justify-end gap-0.5 text-[var(--accent)]">
                      {[1, 2, 3, 4, 5].map((i) => (
                        <Star
                          key={i}
                          className={`w-4 h-4 ${
                            totalCount > 0 && i <= Math.round(avgRating)
                              ? 'fill-current'
                              : 'opacity-25'
                          }`}
                        />
                      ))}
                    </div>
                    <p className="text-xs text-[var(--text-muted)] font-mono">
                      {totalCount > 0 ? `${totalCount} đánh giá đã duyệt` : 'Chưa có đánh giá'}
                    </p>
                  </div>
                </div>

                {/* 5 -> 1 Star Distribution Chart */}
                <div className="space-y-2">
                  {[5, 4, 3, 2, 1].map((star) => {
                    const count = distribution[star] || 0;
                    const pct = totalCount > 0 ? Math.round((count / totalCount) * 100) : 0;
                    return (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setFilterRating(filterRating === star ? null : star)}
                        className="w-full flex items-center gap-3 text-xs group cursor-pointer"
                      >
                        <span className="w-10 font-mono text-left text-[var(--text-secondary)] group-hover:text-[var(--accent)]">
                          {star} sao
                        </span>
                        <span className="flex-1 h-1.5 rounded-full bg-[var(--bg-alt)] overflow-hidden">
                          <span
                            className="block h-full bg-[var(--accent)] origin-left transition-transform duration-300"
                            style={{ transform: `scaleX(${pct / 100})` }}
                          />
                        </span>
                        <span className="w-8 text-right font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Write Review CTA (Verified Buyers Only) */}
                {canWriteReview ? (
                  <div className="pt-2 space-y-2.5">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-emerald-700 dark:text-emerald-400">
                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Đã mua &amp; nhận sản phẩm</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setIsWriteModalOpen(true)}
                      className="w-full h-[42px] rounded-[8px] bg-[var(--text-primary)] text-[var(--bg-page)] text-xs font-mono uppercase tracking-[0.14em] font-semibold inline-flex items-center justify-center gap-2 hover:opacity-90 transition-opacity cursor-pointer"
                    >
                      <Plus className="w-4 h-4" aria-hidden="true" />
                      <span>Viết đánh giá</span>
                    </button>
                  </div>
                ) : (
                  <div className="pt-1 flex items-center gap-2 text-[11px] text-[var(--text-muted)]">
                    <ShieldCheck className="w-4 h-4 text-[var(--accent)] shrink-0" aria-hidden="true" />
                    <span>Nút viết đánh giá chỉ mở cho khách hàng đã mua &amp; nhận sản phẩm.</span>
                  </div>
                )}
              </div>
            </div>

            {/* Right: Filters + Approved Reviews List + Load More */}
            <div className="lg:col-span-7 space-y-5">
              {/* Filter Bar */}
              <div className="av-s2-stagger flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setFilterRating(null);
                    setFilterHasImage(false);
                  }}
                  aria-pressed={filterRating === null && !filterHasImage}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-mono border transition-colors cursor-pointer ${
                    filterRating === null && !filterHasImage
                      ? 'bg-[var(--text-primary)] text-[var(--bg-page)] border-[var(--text-primary)]'
                      : 'bg-[var(--bg-card)] text-[var(--text-secondary)] border-[var(--border)] hover:border-[var(--text-primary)]'
                  }`}
                >
                  Tất cả ({reviews.length})
                </button>
                <button
                  type="button"
                  onClick={() => setFilterHasImage((prev) => !prev)}
                  aria-pressed={filterHasImage}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-mono border transition-colors cursor-pointer ${
                    filterHasImage
                      ? 'bg-[var(--text-primary)] text-[var(--bg-page)] border-[var(--text-primary)]'
                      : 'bg-[var(--bg-card)] text-[var(--text-secondary)] border-[var(--border)] hover:border-[var(--text-primary)]'
                  }`}
                >
                  <ImageIcon className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Có ảnh</span>
                </button>
                {[5, 4, 3].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setFilterRating(filterRating === star ? null : star)}
                    aria-pressed={filterRating === star}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-mono border transition-colors cursor-pointer ${
                      filterRating === star
                        ? 'bg-[var(--text-primary)] text-[var(--bg-page)] border-[var(--text-primary)]'
                        : 'bg-[var(--bg-card)] text-[var(--text-secondary)] border-[var(--border)] hover:border-[var(--text-primary)]'
                    }`}
                  >
                    {star} sao
                  </button>
                ))}
              </div>

              {/* Reviews List */}
              {loadingReviews ? (
                <div className="space-y-3">
                  {[0, 1].map((n) => (
                    <div
                      key={n}
                      className="h-28 rounded-[12px] bg-[var(--bg-card)] border border-[var(--border)] animate-pulse"
                    />
                  ))}
                </div>
              ) : visibleReviews.length === 0 ? (
                <div className="p-8 rounded-[14px] border border-dashed border-[var(--border)] bg-[var(--bg-card)] text-center space-y-2">
                  <MessageSquare className="w-6 h-6 mx-auto text-[var(--text-muted)] opacity-60" aria-hidden="true" />
                  <p className="text-sm font-medium text-[var(--text-primary)]">
                    Chưa có đánh giá phù hợp
                  </p>
                  <p className="text-xs text-[var(--text-muted)]">
                    Các đánh giá đã được duyệt từ khách hàng thực tế sẽ hiển thị tại đây.
                  </p>
                </div>
              ) : (
                <div className="space-y-3.5">
                  {visibleReviews.map((review, idx) => {
                    const author = getAuthorName(review);
                    const text = getReviewText(review);
                    const imgs = getReviewImages(review);
                    const dateStr = review.createdAt || review.date;

                    return (
                      <article
                        key={review._id || review.id || idx}
                        className="p-5 rounded-[12px] border border-[var(--border)] bg-[var(--bg-card)] space-y-3"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="text-sm font-semibold text-[var(--text-primary)]">{author}</p>
                            <div className="flex items-center gap-1 mt-0.5 text-[var(--accent)]">
                              {[1, 2, 3, 4, 5].map((s) => (
                                <Star
                                  key={s}
                                  className={`w-3.5 h-3.5 ${
                                    s <= Math.round(review.rating || 5) ? 'fill-current' : 'opacity-25'
                                  }`}
                                />
                              ))}
                            </div>
                          </div>
                          {dateStr && (
                            <time className="text-[11px] font-mono text-[var(--text-muted)]">
                              {formatDate(dateStr)}
                            </time>
                          )}
                        </div>

                        {text && (
                          <p className="text-[13px] text-[var(--text-secondary)] leading-relaxed">
                            {text}
                          </p>
                        )}

                        {imgs.length > 0 && (
                          <div className="flex flex-wrap gap-2 pt-1">
                            {imgs.map((imgUrl, imgIdx) => (
                              <button
                                key={`${imgUrl}-${imgIdx}`}
                                type="button"
                                onClick={() => {
                                  setLightboxImages(imgs);
                                  setLightboxIndex(imgIdx);
                                  setLightboxAuthor(author);
                                  setLightboxRating(review.rating || 5);
                                  setLightboxOpen(true);
                                }}
                                aria-label={`Xem ảnh đánh giá ${imgIdx + 1} của ${author}`}
                                className="group relative w-16 h-20 rounded-[6px] overflow-hidden border border-[var(--border)] cursor-pointer"
                              >
                                <img
                                  src={imgUrl}
                                  alt={`Ảnh đánh giá từ ${author}`}
                                  width={128}
                                  height={160}
                                  loading="lazy"
                                  decoding="async"
                                  className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                                />
                                <span className="absolute inset-0 bg-black/25 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                                  <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
                                </span>
                              </button>
                            ))}
                          </div>
                        )}
                      </article>
                    );
                  })}

                  {filteredReviews.length > visibleReviewsCount && (
                    <div className="pt-2 text-center">
                      <button
                        type="button"
                        onClick={() => setVisibleReviewsCount((c) => c + REVIEWS_PER_PAGE)}
                        className="px-6 py-2.5 rounded-full border border-[var(--text-primary)] text-xs font-mono uppercase tracking-[0.14em] text-[var(--text-primary)] hover:bg-[var(--text-primary)] hover:text-[var(--bg-page)] transition-colors cursor-pointer"
                      >
                        Tải thêm đánh giá ({filteredReviews.length - visibleReviewsCount})
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Review Submission Modal */}
        <ReviewModal
          isOpen={isWriteModalOpen}
          onClose={() => setIsWriteModalOpen(false)}
          productId={product.id}
          productName={product.name}
          orderId={eligibleOrderId}
          onSuccess={() => {
            setIsWriteModalOpen(false);
            loadReviews();
          }}
        />

        {/* Review Image Lightbox */}
        <ReviewLightbox
          isOpen={lightboxOpen}
          onClose={() => setLightboxOpen(false)}
          images={lightboxImages}
          initialIndex={lightboxIndex}
          authorName={lightboxAuthor}
          rating={lightboxRating}
        />
      </section>
    </div>
  );
};
