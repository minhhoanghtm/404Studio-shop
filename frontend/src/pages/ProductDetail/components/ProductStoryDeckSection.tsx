import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Gift,
  Image as ImageIcon,
  Maximize2,
  MessageSquare,
  Plus,
  ShieldCheck,
  Sparkles,
  Star,
  Truck,
} from 'lucide-react';
import { Product } from '@/shared/types';
import { reviewsApi } from '@/shared/api';
import { useAuthStore } from '@/shared/stores/useAuthStore';
import { formatDate } from '@/shared/utils/formatters';
import { AiReviewSummaryCard } from './AiReviewSummaryCard';

const ReviewModal = lazy(() =>
  import('@/shared/components/ReviewModal').then((m) => ({ default: m.ReviewModal }))
);
const ReviewLightbox = lazy(() =>
  import('@/shared/components/ReviewLightbox').then((m) => ({ default: m.ReviewLightbox }))
);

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
  {
    num: '1',
    title: 'Gửi yêu cầu trong 07 ngày',
    desc: 'Liên hệ Concierge hoặc mở mục Đơn hàng kể từ lúc nhận kiện hàng.',
  },
  {
    num: '2',
    title: 'Xác nhận & giữ size đổi',
    desc: 'Đội ngũ kiểm tra tình trạng tem mác và giữ ngay size hoặc mẫu đổi mới.',
  },
  {
    num: '3',
    title: 'Thu hồi tận nơi miễn phí',
    desc: 'Shipper đến nhận sản phẩm tại địa chỉ của bạn cho lần đổi size đầu tiên.',
  },
  {
    num: '4',
    title: 'Giao mới hoặc hoàn tiền',
    desc: 'Giao thiết kế mới trong 24–48h hoặc hoàn tiền về tài khoản trong 2–3 ngày.',
  },
];

const REVIEWS_PER_PAGE = 4;

interface ReviewItem {
  _id?: string;
  id?: string;
  user?: { name?: string };
  userName?: string;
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
      {[0, 1, 2, 3, 4].map((idx) => (
        <span
          key={idx}
          className={`av-s2-edge-dot ${idx === activeStep ? 'is-active' : ''}`}
        />
      ))}
    </div>
  );
}

/** Thin-stroke inline SVG icon for care instructions */
function CareIcon({ text }: { text: string }) {
  const lower = text.toLowerCase();
  if (lower.includes('ủi') || lower.includes('là') || lower.includes('iron') || lower.includes('hơi')) {
    return (
      <svg className="w-[18px] h-[18px] mt-0.5 shrink-0 text-[var(--accent)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 17h16l-1.5-6.5A4 4 0 0 0 14.6 7H9" />
        <path d="M4 17a3 3 0 0 1 3-3h12.2" />
        <path d="M8 20h1M12 20h1M16 20h1" />
      </svg>
    );
  }
  if (lower.includes('nắng') || lower.includes('khô') || lower.includes('phơi') || lower.includes('dry')) {
    return (
      <svg className="w-[18px] h-[18px] mt-0.5 shrink-0 text-[var(--accent)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="4" y="4" width="16" height="16" rx="2" />
        <path d="M7 17L17 7" />
      </svg>
    );
  }
  if (lower.includes('tẩy') || lower.includes('bleach')) {
    return (
      <svg className="w-[18px] h-[18px] mt-0.5 shrink-0 text-[var(--accent)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 4L3 19h18L12 4z" />
        <path d="M6 19L18 7M6 7l12 12" />
      </svg>
    );
  }
  return (
    <svg className="w-[18px] h-[18px] mt-0.5 shrink-0 text-[var(--accent)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 8l2 10a2 2 0 0 0 2 1.6h10a2 2 0 0 0 2-1.6L21 8" />
      <path d="M4 10c2 1.2 4 1.2 6 0s4-1.2 6 0 3 .8 4 0" />
    </svg>
  );
}

type ReviewSortOption = 'default' | 'newest' | 'oldest' | 'positive' | 'negative';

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
  const [reviewSort, setReviewSort] = useState<ReviewSortOption>('default');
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

  const scrollTriggerRef = useRef<{ refresh: () => void } | null>(null);

  const scheduleRefresh = useCallback(() => {
    if (typeof window === 'undefined' || !scrollTriggerRef.current) return;
    if (refreshTimerRef.current !== null) {
      window.clearTimeout(refreshTimerRef.current);
    }
    refreshTimerRef.current = window.setTimeout(() => {
      scrollTriggerRef.current?.refresh();
      refreshTimerRef.current = null;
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

  useEffect(() => {
    setVisibleReviewsCount(REVIEWS_PER_PAGE);
  }, [filterRating, filterHasImage, reviewSort, product.id]);

  // Rotate distinct product images across all 5 blocks; when fewer than 5 exist, use distinct close-up crops (objectPosition + scale)
  const blockMedia = useMemo(() => {
    const unique: string[] = [];
    const seen = new Set<string>();
    const pool = [...(galleryImages || []), product.featuredImage].filter(Boolean) as string[];
    for (const src of pool) {
      const key = src.split('?')[0].toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        unique.push(src);
      }
    }
    const fallback = unique[0] || product.featuredImage || '';
    return [0, 1, 2, 3, 4].map((slot) => {
      const src = unique[slot % Math.max(1, unique.length)] || fallback;
      return {
        src,
        objectPosition: '50% 50%',
        cropScale: 1.0,
      };
    });
  }, [galleryImages, product.featuredImage]);

  const normalizedSelectedSize = useMemo(
    () => (selectedSize || '').trim().toUpperCase().split(/\s|\(/)[0],
    [selectedSize]
  );

  // Crafting & silhouette details (Block 01)
  const craftDetails = useMemo(() => {
    if (product.details && product.details.length > 0) return product.details.slice(0, 5);
    return [];
  }, [product.details]);

  // Care instructions (Block 02)
  const careItems = useMemo<string[]>(() => {
    if (Array.isArray(product.careInstructions) && product.careInstructions.length > 0) {
      return product.careInstructions.slice(0, 4);
    }
    if (typeof product.careInstructions === 'string' && product.careInstructions.trim()) {
      return product.careInstructions
        .split(/\r?\n|;|•/)
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 4);
    }
    return [];
  }, [product.careInstructions]);

  const dbSizeRows = useMemo(() => {
    const chart = product.sizeChartId;
    if (chart && typeof chart === 'object' && Array.isArray(chart.rows) && chart.rows.length > 0) {
      return chart.rows.map((r: any) => ({
        code: String(r.size || '').toUpperCase(),
        label: String(r.size || ''),
        bustText: String(r.bust || '—'),
        waistText: String(r.waist || '—'),
        hipsText: String(r.hips || '—'),
        heightText: String(r.height || '—'),
      }));
    }
    return null;
  }, [product.sizeChartId]);

  // Review helpers (Block 05)
  const getReviewText = (r: ReviewItem): string => {
    if (typeof r.content === 'string') return r.content;
    return r.content?.text || r.comment || '';
  };

  const getReviewImages = (r: ReviewItem): string[] => {
    if (r.content && typeof r.content !== 'string' && Array.isArray(r.content.images)) {
      return r.content.images;
    }
    return Array.isArray(r.images) ? r.images : [];
  };

  const getAuthorName = (r: ReviewItem): string => {
    const raw = r.user?.name || r.userName || r.author || 'Khách Atelier';
    return shortenAuthorName(raw);
  };

  const reviewStats = useMemo(() => {
    const counts: Record<number, number> = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
    let sum = 0;
    for (const r of reviews) {
      const star = Math.min(5, Math.max(1, Math.round(r.rating || 5)));
      counts[star] = (counts[star] || 0) + 1;
      sum += r.rating || 5;
    }
    const total = reviews.length || product.reviewCount || 0;
    const avg = reviews.length > 0 ? sum / reviews.length : product.avgRating || product.rating || 0;
    return { counts, total, avg };
  }, [reviews, product.avgRating, product.rating, product.reviewCount]);

  const filteredReviews = useMemo(() => {
    const base = reviews.filter((r) => {
      const star = Math.round(r.rating || 5);
      if (filterRating !== null && star !== filterRating) return false;
      if (filterHasImage && getReviewImages(r).length === 0) return false;
      if (reviewSort === 'positive' && star < 4) return false;
      if (reviewSort === 'negative' && star > 3) return false;
      return true;
    });

    const getTime = (r: ReviewItem) => {
      const raw = r.createdAt || r.date;
      const ms = raw ? new Date(raw).getTime() : 0;
      return Number.isFinite(ms) ? ms : 0;
    };

    if (reviewSort === 'newest') {
      return [...base].sort((a, b) => getTime(b) - getTime(a));
    }
    if (reviewSort === 'oldest') {
      return [...base].sort((a, b) => getTime(a) - getTime(b));
    }
    if (reviewSort === 'positive') {
      return [...base].sort((a, b) => (b.rating || 0) - (a.rating || 0) || getTime(b) - getTime(a));
    }
    if (reviewSort === 'negative') {
      return [...base].sort((a, b) => (a.rating || 0) - (b.rating || 0) || getTime(b) - getTime(a));
    }
    return base;
  }, [reviews, filterRating, filterHasImage, reviewSort]);

  const visibleReviews = useMemo(
    () => filteredReviews.slice(0, visibleReviewsCount),
    [filteredReviews, visibleReviewsCount]
  );

  // GSAP ScrollTrigger: dynamically loaded ONLY on desktop (>= 1024px) so mobile downloads zero GSAP JS
  useEffect(() => {
    const root = rootRef.current;
    if (!root || typeof window === 'undefined') return;
    let cancelled = false;
    let mm: { revert: () => void } | null = null;

    void Promise.all([import('gsap'), import('gsap/ScrollTrigger')]).then(
      ([{ default: gsap }, { ScrollTrigger }]) => {
        if (cancelled) return;
        gsap.registerPlugin(ScrollTrigger);
        scrollTriggerRef.current = ScrollTrigger;

        const matchMedia = gsap.matchMedia();
        mm = matchMedia;

        matchMedia.add('(min-width: 1024px) and (prefers-reduced-motion: no-preference)', () => {
          const blocks = Array.from(root.querySelectorAll<HTMLElement>('.av-s2-block'));
          blocks.forEach((block, idx) => {
            const nextBlock = blocks[idx + 1];
            if (nextBlock) {
              const shell = block.querySelector<HTMLElement>('.av-s2-card-shell');
              const scrim = block.querySelector<HTMLElement>('.av-s2-dim-scrim');
              const tlCover = gsap.timeline({
                scrollTrigger: {
                  trigger: nextBlock,
                  start: 'top bottom',
                  end: () => `top ${getComputedStyle(block).top}`,
                  scrub: true,
                  invalidateOnRefresh: true,
                },
              });
              if (shell) {
                tlCover.to(
                  shell,
                  {
                    scale: 0.95,
                    transformOrigin: 'center top',
                    ease: 'none',
                  },
                  0
                );
              }
              if (scrim) {
                tlCover.to(scrim, { opacity: 0.16, ease: 'none' }, 0);
              }
            }

            // The media frame clips a translated image to reveal it from below.
            const titleLines = block.querySelectorAll<HTMLElement>('.av-s2-title-line');
            const staggerItems = block.querySelectorAll<HTMLElement>('.av-s2-stagger');
            const mediaReveal = block.querySelector<HTMLElement>('.av-s2-media-reveal');
            const mediaParallax = block.querySelector<HTMLElement>('.av-s2-media-parallax');
            const bgNum = block.querySelector<HTMLElement>('.av-s2-bg-num');

            if (titleLines.length > 0) {
              gsap.fromTo(
                titleLines,
                { yPercent: 108, opacity: 0 },
                {
                  yPercent: 0,
                  opacity: 1,
                  duration: 0.72,
                  stagger: 0.08,
                  ease: 'power3.out',
                  scrollTrigger: {
                    trigger: block,
                    start: 'top 78%',
                    once: true,
                  },
                }
              );
            }

            if (staggerItems.length > 0) {
              gsap.fromTo(
                staggerItems,
                { y: 20, opacity: 0 },
                {
                  y: 0,
                  opacity: 1,
                  duration: 0.62,
                  stagger: 0.08,
                  ease: 'power2.out',
                  scrollTrigger: {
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
                { yPercent: 100, scale: 1.12 },
                {
                  yPercent: 0,
                  scale: 1,
                  duration: 0.95,
                  ease: 'power3.out',
                  scrollTrigger: {
                    trigger: block,
                    start: 'top 80%',
                    once: true,
                  },
                }
              );
            }

            // Scrubbed image parallax ±6%
            if (mediaParallax) {
              gsap.fromTo(
                mediaParallax,
                { yPercent: -6 },
                {
                  yPercent: 6,
                  ease: 'none',
                  scrollTrigger: {
                    trigger: block,
                    start: 'top bottom',
                    end: 'bottom top',
                    scrub: true,
                    invalidateOnRefresh: true,
                  },
                }
              );
            }

            // Subtle drifting background numeral
            if (bgNum) {
              gsap.fromTo(
                bgNum,
                { y: -16 },
                {
                  y: 22,
                  ease: 'none',
                  scrollTrigger: {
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
        });
        matchMedia.add('(max-width: 1023px) and (prefers-reduced-motion: no-preference)', () => {
          root.querySelectorAll('.av-s2-block').forEach((block) => {
            gsap.from(block.querySelectorAll('.av-s2-media-col, .av-s2-content-col'), {
              opacity: 0,
              duration: 0.45,
              scrollTrigger: { trigger: block, start: 'top 90%', once: true },
            });
          });
        });
        scheduleRefresh();
      },
      () => {}
    );

    return () => {
      cancelled = true;
      mm?.revert();
      scrollTriggerRef.current = null;
    };
  }, [product.id, scheduleRefresh]);

  return (
    <div ref={rootRef} data-testid="section-2-story-deck">
      {/* =======================================================================
          KHỐI 01: CHI TIẾT CHẾ TÁC & PHOM DÁNG (Ảnh trái · Nội dung phải)
          ======================================================================= */}
      <section
        aria-labelledby="s2-craft-heading"
        style={{ zIndex: 10 }}
        className="av-s2-block av-s2-block--sticky av-s2-block--elevated"
      >
        <div className="av-s2-dim-scrim" aria-hidden="true" />
        <EdgeProgressRail activeStep={0} />
        <div className="av-s2-card-shell">
          <div className="av-s2-grid">
            {/* Left: Image */}
            <div className="av-s2-media-col">
              <div className="av-s2-media-reveal">
                <div className="av-s2-media-parallax">
                  <div
                    className="av-s2-media-crop"
                    style={
                      blockMedia[0].cropScale > 1
                        ? { transform: `scale(${blockMedia[0].cropScale})` }
                        : undefined
                    }
                  >
                    <img
                      src={blockMedia[0].src}
                      alt={`Chi tiết chế tác & phom dáng ${product.name}`}
                      width={900}
                      height={1125}
                      loading="lazy"
                      decoding="async"
                      onLoad={scheduleRefresh}
                      style={{ objectPosition: blockMedia[0].objectPosition }}
                      className="av-s2-media-img"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Right: Content */}
            <div className="av-s2-content-col">
              <div className="max-w-xl space-y-6">
                <span className="av-s2-bg-num" aria-hidden="true">01</span>

                <h2
                  id="s2-craft-heading"
                  className="font-serif text-[clamp(22px,2.3vw,34px)] leading-[1.16] tracking-[-0.015em] text-[var(--text-primary)] flex flex-wrap items-baseline gap-x-[0.26em]"
                >
                  <span className="av-s2-title-mask">
                    <span className="av-s2-title-line">Chi tiết chế tác</span>
                  </span>
                  <span className="av-s2-title-mask">
                    <span className="av-s2-title-line">&amp; phom dáng</span>
                  </span>
                </h2>

                {(product.fitDescription || product.description) && (
                  <p className="av-s2-stagger text-base sm:text-[17px] lg:text-[18px] text-[var(--text-secondary)] leading-[1.75]">
                    {product.fitDescription || product.description}
                  </p>
                )}

                {craftDetails.length > 0 && (
                  <ul className="av-s2-stagger space-y-3 pt-3 border-t border-[var(--border)]/70 text-[15px] sm:text-base text-[var(--text-secondary)]">
                    {craftDetails.map((detail, idx) => (
                      <li key={idx} className="flex items-start gap-3">
                        <span
                          className="mt-2.5 w-1.5 h-1.5 rounded-full bg-[var(--accent)] shrink-0"
                          aria-hidden="true"
                        />
                        <span className="leading-relaxed">{detail}</span>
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
          KHỐI 02: THÀNH PHẦN CHẤT LIỆU & XUẤT XỨ (Nội dung trái · Ảnh phải)
          ======================================================================= */}
      <section
        aria-labelledby="s2-material-heading"
        style={{ zIndex: 20 }}
        className="av-s2-block av-s2-block--alt av-s2-block--sticky av-s2-block--elevated"
      >
        <div className="av-s2-dim-scrim" aria-hidden="true" />
        <EdgeProgressRail activeStep={1} />
        <div className="av-s2-card-shell">
          <div className="av-s2-grid">
            {/* Left: Content */}
            <div className="av-s2-content-col">
              <div className="max-w-xl space-y-6">
                <span className="av-s2-bg-num" aria-hidden="true">02</span>

                <h2
                  id="s2-material-heading"
                  className="font-serif text-[clamp(22px,2.3vw,34px)] leading-[1.16] tracking-[-0.015em] text-[var(--text-primary)] flex flex-wrap items-baseline gap-x-[0.26em]"
                >
                  <span className="av-s2-title-mask">
                    <span className="av-s2-title-line">Thành phần chất liệu</span>
                  </span>
                  <span className="av-s2-title-mask">
                    <span className="av-s2-title-line">&amp; xuất xứ</span>
                  </span>
                </h2>

                {(product.material || product.composition || product.origin) && (
                  <div className="av-s2-stagger grid grid-cols-1 sm:grid-cols-2 gap-5 py-4 border-y border-[var(--border)]/70">
                    {(product.material || product.composition) && (
                      <div className="space-y-1.5">
                        <p className="text-xs font-mono uppercase tracking-[0.16em] text-[var(--text-muted)]">
                          Thành phần chất liệu
                        </p>
                        <p className="text-base sm:text-[17px] font-medium text-[var(--text-primary)] leading-relaxed">
                          {[product.material, product.composition].filter(Boolean).join(' · ')}
                        </p>
                      </div>
                    )}
                    {product.origin && (
                      <div className="space-y-1.5">
                        <p className="text-xs font-mono uppercase tracking-[0.16em] text-[var(--text-muted)]">
                          Xuất xứ chế tác
                        </p>
                        <p className="text-base sm:text-[17px] font-medium text-[var(--text-primary)] leading-relaxed">
                          {product.origin}
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {careItems.length > 0 && (
                  <div className="av-s2-stagger space-y-3">
                    <p className="text-xs font-mono uppercase tracking-[0.16em] text-[var(--text-muted)]">
                      Hướng dẫn bảo quản
                    </p>
                    <ul className="space-y-2.5">
                      {careItems.map((item, idx) => (
                        <li
                          key={idx}
                          className="flex items-start gap-3 text-[15px] sm:text-base text-[var(--text-secondary)]"
                        >
                          <CareIcon text={item} />
                          <span className="leading-relaxed">{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>

            {/* Right: Image */}
            <div className="av-s2-media-col">
              <div className="av-s2-media-reveal">
                <div className="av-s2-media-parallax">
                  <div
                    className="av-s2-media-crop"
                    style={
                      blockMedia[1].cropScale > 1
                        ? { transform: `scale(${blockMedia[1].cropScale})` }
                        : undefined
                    }
                  >
                    <img
                      src={blockMedia[1].src}
                      alt={`Bề mặt chất liệu ${product.name}`}
                      width={900}
                      height={1125}
                      loading="lazy"
                      decoding="async"
                      onLoad={scheduleRefresh}
                      style={{ objectPosition: blockMedia[1].objectPosition }}
                      className="av-s2-media-img"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =======================================================================
          KHỐI 03: BẢNG THÔNG SỐ KÍCH CỠ (Ảnh trái · Nội dung phải)
          ======================================================================= */}
      <section
        id="product-size-guide-section"
        aria-labelledby="s2-size-heading"
        style={{ zIndex: 30, scrollMarginTop: 'var(--header-h, 108px)' }}
        className="av-s2-block av-s2-block--sticky av-s2-block--elevated"
      >
        <div className="av-s2-dim-scrim" aria-hidden="true" />
        <EdgeProgressRail activeStep={2} />
        <div className="av-s2-card-shell">
          <div className="av-s2-grid">
            {/* Left: Image */}
            <div className="av-s2-media-col">
              <div className="av-s2-media-reveal">
                <div className="av-s2-media-parallax">
                  <div
                    className="av-s2-media-crop"
                    style={
                      blockMedia[2].cropScale > 1
                        ? { transform: `scale(${blockMedia[2].cropScale})` }
                        : undefined
                    }
                  >
                    <img
                      src={blockMedia[2].src}
                      alt={`Phom dáng kích cỡ ${product.name}`}
                      width={900}
                      height={1125}
                      loading="lazy"
                      decoding="async"
                      onLoad={scheduleRefresh}
                      style={{ objectPosition: blockMedia[2].objectPosition }}
                      className="av-s2-media-img"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Right: Content */}
            <div className="av-s2-content-col">
              <div className="max-w-2xl w-full space-y-5">
                <div className="flex items-center justify-between gap-3">
                  <span className="av-s2-bg-num" aria-hidden="true">03</span>
                  <div
                    role="group"
                    aria-label="Chọn đơn vị đo"
                    className="av-s2-stagger inline-flex rounded-full border border-[var(--border)] bg-[var(--bg-card)] p-0.5 text-xs font-mono"
                  >
                    <button
                      type="button"
                      onClick={() => setSizeUnit('cm')}
                      aria-pressed={sizeUnit === 'cm'}
                      className={`px-3.5 py-1.5 rounded-full uppercase transition-colors cursor-pointer ${
                        sizeUnit === 'cm'
                          ? 'bg-[var(--text-primary)] text-[var(--bg-page)] font-semibold'
                          : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      cm
                    </button>
                    <button
                      type="button"
                      onClick={() => setSizeUnit('inch')}
                      aria-pressed={sizeUnit === 'inch'}
                      className={`px-3.5 py-1.5 rounded-full uppercase transition-colors cursor-pointer ${
                        sizeUnit === 'inch'
                          ? 'bg-[var(--text-primary)] text-[var(--bg-page)] font-semibold'
                          : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      inch
                    </button>
                  </div>
                </div>

                <h2
                  id="s2-size-heading"
                  className="font-serif text-[clamp(22px,2.3vw,34px)] leading-[1.16] tracking-[-0.015em] text-[var(--text-primary)] flex flex-wrap items-baseline gap-x-[0.26em]"
                >
                  <span className="av-s2-title-mask">
                    <span className="av-s2-title-line">Bảng thông số</span>
                  </span>
                  <span className="av-s2-title-mask">
                    <span className="av-s2-title-line">kích cỡ</span>
                  </span>
                </h2>

                <div className="av-s2-stagger overflow-x-auto border-y border-[var(--border)]/80">
                  <table className="w-full text-sm sm:text-[15px] text-left">
                    <thead className="border-b border-[var(--border)] text-xs font-mono uppercase tracking-wider text-[var(--text-muted)]">
                      <tr>
                        <th className="py-3 pr-3">Kích cỡ</th>
                        <th className="py-3 px-2.5">Ngực ({sizeUnit})</th>
                        <th className="py-3 px-2.5">Eo ({sizeUnit})</th>
                        <th className="py-3 px-2.5">Mông ({sizeUnit})</th>
                        <th className="py-3 pl-2.5">Chiều cao ({sizeUnit})</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border)]/60">
                      {(dbSizeRows || SIZE_ROWS).map((row: any) => {
                        const isSelected =
                          Boolean(normalizedSelectedSize) &&
                          row.code === normalizedSelectedSize;
                        return (
                          <tr
                            key={row.code}
                            data-size-highlighted={isSelected ? 'true' : 'false'}
                            className={`transition-colors ${
                              isSelected
                                ? 'bg-[var(--accent)]/12 text-[var(--text-primary)] font-semibold'
                                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-alt)]/50'
                            }`}
                          >
                            <td className="py-3 pr-3 font-mono tabular-nums whitespace-nowrap">
                              <span className="inline-flex items-center gap-1.5">
                                {isSelected && (
                                  <span
                                    className="w-1.5 h-1.5 rounded-full bg-[var(--accent)]"
                                    aria-hidden="true"
                                  />
                                )}
                                {row.label}
                              </span>
                            </td>
                            <td className="py-3 px-2.5 tabular-nums">
                              {dbSizeRows ? row.bustText : formatRange(row.bust, sizeUnit)}
                            </td>
                            <td className="py-3 px-2.5 tabular-nums">
                              {dbSizeRows ? row.waistText : formatRange(row.waist, sizeUnit)}
                            </td>
                            <td className="py-3 px-2.5 tabular-nums">
                              {dbSizeRows ? row.hipsText : formatRange(row.hips, sizeUnit)}
                            </td>
                            <td className="py-3 pl-2.5 tabular-nums">
                              {dbSizeRows ? row.heightText : formatRange(row.height, sizeUnit)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <p className="av-s2-stagger text-sm sm:text-[15px] text-[var(--text-secondary)] leading-relaxed">
                  <strong className="font-medium text-[var(--text-primary)]">Mẹo chọn size:</strong>{' '}
                  {product.sizeGuideTip ||
                    'Chiều cao 1m65, nặng 55kg nên chọn M. Nếu số đo nằm giữa hai cỡ, hãy chọn cỡ lớn hơn để thoải mái cử động.'}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =======================================================================
          KHỐI 04: VẬN CHUYỂN GÓI QUÀ & ĐỔI TRẢ 07 NGÀY (Nội dung trái · Ảnh phải)
          ======================================================================= */}
      <section
        aria-labelledby="s2-shipping-heading"
        style={{ zIndex: 40 }}
        className="av-s2-block av-s2-block--alt av-s2-block--sticky av-s2-block--elevated"
      >
        <div className="av-s2-dim-scrim" aria-hidden="true" />
        <EdgeProgressRail activeStep={3} />
        <div className="av-s2-card-shell">
          <div className="av-s2-grid">
            {/* Left: Content */}
            <div className="av-s2-content-col">
              <div className="max-w-xl space-y-6">
                <span className="av-s2-bg-num" aria-hidden="true">04</span>

                <h2
                  id="s2-shipping-heading"
                  className="font-serif text-[clamp(21px,2.15vw,32px)] leading-[1.16] tracking-[-0.015em] text-[var(--text-primary)] flex flex-wrap items-baseline gap-x-[0.26em]"
                >
                  <span className="av-s2-title-mask">
                    <span className="av-s2-title-line">Vận chuyển gói quà</span>
                  </span>
                  <span className="av-s2-title-mask">
                    <span className="av-s2-title-line">&amp; đổi trả 07 ngày</span>
                  </span>
                </h2>

                <div className="av-s2-stagger grid grid-cols-1 sm:grid-cols-2 gap-5 py-4 border-y border-[var(--border)]/70 text-sm sm:text-[15px]">
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2 text-[var(--text-primary)] font-semibold">
                      <Truck className="w-4 h-4 text-[var(--accent)] shrink-0" aria-hidden="true" />
                      <span>Giao nhanh &amp; hộp quà Atelier</span>
                    </div>
                    <p className="text-[var(--text-secondary)] leading-relaxed">
                      Miễn phí vận chuyển đơn từ 500.000đ. Nội thành 24–48h, toàn quốc 2–4 ngày kèm hộp giấy lụa chống ẩm.
                    </p>
                  </div>
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2 text-[var(--text-primary)] font-semibold">
                      <Gift className="w-4 h-4 text-[var(--accent)] shrink-0" aria-hidden="true" />
                      <span>Đổi trả linh hoạt 07 ngày</span>
                    </div>
                    <p className="text-[var(--text-secondary)] leading-relaxed">
                      {product.returnPolicy ||
                        'Hỗ trợ đổi size hoặc hoàn tiền trong 07 ngày với sản phẩm còn nguyên tem mác, chưa qua sử dụng.'}
                    </p>
                  </div>
                </div>

                <div className="av-s2-stagger grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4">
                  {RETURN_STEPS.map((step) => (
                    <div key={step.num} className="flex items-start gap-2.5">
                      <span className="font-mono text-sm font-semibold text-[var(--accent)] shrink-0 mt-0.5 tabular-nums">
                        {step.num}
                      </span>
                      <div className="space-y-1">
                        <h3 className="text-sm sm:text-[15px] font-semibold text-[var(--text-primary)]">{step.title}</h3>
                        <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                          {step.desc}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Right: Image */}
            <div className="av-s2-media-col">
              <div className="av-s2-media-reveal">
                <div className="av-s2-media-parallax">
                  <div
                    className="av-s2-media-crop"
                    style={
                      blockMedia[3].cropScale > 1
                        ? { transform: `scale(${blockMedia[3].cropScale})` }
                        : undefined
                    }
                  >
                    <img
                      src={blockMedia[3].src}
                      alt={`Vận chuyển & đóng gói ${product.name}`}
                      width={900}
                      height={1125}
                      loading="lazy"
                      decoding="async"
                      onLoad={scheduleRefresh}
                      style={{ objectPosition: blockMedia[3].objectPosition }}
                      className="av-s2-media-img"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =======================================================================
          KHỐI 05: ĐÁNH GIÁ CỦA KHÁCH (Ảnh trái · Nội dung phải)
          ======================================================================= */}
      <section
        id="customer-reviews"
        aria-labelledby="s2-reviews-heading"
        style={{ zIndex: 50, scrollMarginTop: 'var(--header-h, 108px)' }}
        className="av-s2-block av-s2-block--flow av-s2-block--elevated"
      >
        <EdgeProgressRail activeStep={4} />
        <div className="av-s2-card-shell">
          <div className="av-s2-content-col av-s2-review-content w-full max-w-5xl mx-auto">
            <div className="space-y-5">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div className="space-y-2">
                  <span className="av-s2-bg-num" aria-hidden="true">05</span>
                  <h2
                    id="s2-reviews-heading"
                    className="font-serif text-[clamp(22px,2.3vw,34px)] leading-[1.16] tracking-[-0.015em] text-[var(--text-primary)] flex flex-wrap items-baseline gap-x-[0.26em]"
                  >
                    <span className="av-s2-title-mask">
                      <span className="av-s2-title-line">Đánh giá</span>
                    </span>
                    <span className="av-s2-title-mask">
                      <span className="av-s2-title-line">của khách</span>
                    </span>
                  </h2>
                </div>
                <button
                  type="button"
                  data-testid="reviews-ai-summary-btn"
                  onClick={() =>
                    window.dispatchEvent(
                      new CustomEvent('open-stylist-ai', {
                        detail: { prompt: 'Tóm tắt đánh giá sản phẩm này giúp tôi', autoSend: true },
                      })
                    )
                  }
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-[2px] border border-[var(--accent)]/45 bg-[var(--accent)]/10 hover:bg-[var(--accent)] hover:text-[var(--accent-contrast)] text-[var(--accent)] text-xs font-mono uppercase tracking-[0.12em] transition-colors cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>AI Tóm tắt đánh giá</span>
                </button>
              </div>

              {/* Inline Cached AI Review Summary Card */}
              <AiReviewSummaryCard productId={product.id} productName={product.name} />

              {/* Rating Summary + 5->1 Distribution */}
              <div className="av-s2-stagger py-5 border-y border-[var(--border)]/80 space-y-4">
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div className="flex items-baseline gap-2">
                    <span className="font-serif text-4xl font-semibold text-[var(--text-primary)] tabular-nums">
                      {reviewStats.total > 0 ? reviewStats.avg.toFixed(1) : '—'}
                    </span>
                    <span className="text-sm font-mono text-[var(--text-muted)]">/ 5.0</span>
                  </div>
                  <div className="text-right">
                    <div className="flex items-center justify-end gap-1 text-[var(--accent)]">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <Star
                          key={star}
                          className={`w-4 h-4 ${
                            reviewStats.total > 0 && star <= Math.round(reviewStats.avg)
                              ? 'fill-current'
                              : 'opacity-25'
                          }`}
                        />
                      ))}
                    </div>
                    <p className="text-xs sm:text-[13px] font-mono text-[var(--text-muted)] mt-1">
                      {reviewStats.total > 0
                        ? `${reviewStats.total} đánh giá`
                        : 'Chưa có đánh giá'}
                    </p>
                  </div>
                </div>

                {/* 5 -> 1 Bar Chart */}
                <div className="space-y-2">
                  {[5, 4, 3, 2, 1].map((star) => {
                    const count = reviewStats.counts[star] || 0;
                    const pct = reviews.length > 0 ? Math.round((count / reviews.length) * 100) : 0;
                    return (
                      <button
                        key={star}
                        type="button"
                        onClick={() =>
                          setFilterRating((prev) => (prev === star ? null : star))
                        }
                        className="w-full flex items-center gap-3 text-sm group cursor-pointer"
                      >
                        <span className="w-12 text-left font-mono text-[var(--text-secondary)] group-hover:text-[var(--text-primary)]">
                          {star} sao
                        </span>
                        <span className="flex-1 h-1.5 rounded-full bg-[var(--border)] overflow-hidden">
                          <span
                            className="block h-full bg-[var(--accent)] rounded-full"
                            style={{ width: `${pct}%` }}
                          />
                        </span>
                        <span className="w-9 text-right font-mono text-xs text-[var(--text-muted)] tabular-nums">
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {canWriteReview ? (
                  <button
                    type="button"
                    onClick={() => setIsWriteModalOpen(true)}
                    className="w-full h-[44px] rounded-[8px] bg-[var(--text-primary)] text-[var(--bg-page)] text-[13px] font-mono uppercase tracking-[0.14em] font-semibold inline-flex items-center justify-center gap-2 hover:opacity-90 transition-opacity cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    Viết đánh giá
                  </button>
                ) : (
                  <div className="flex items-center gap-2 text-xs sm:text-[13px] text-[var(--text-muted)]">
                    <ShieldCheck className="w-4 h-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
                    <span>Nút viết đánh giá mở cho khách hàng đã mua &amp; nhận sản phẩm.</span>
                  </div>
                )}
              </div>
            </div>

            {/* Right Full-Width Reviews Feed Column (8/12) */}
            <div className="space-y-5">
              {/* Filter Pills + Sort/Sentiment Dropdown */}
              <div className="av-s2-stagger flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--border)]/70">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setFilterRating(null);
                      setFilterHasImage(false);
                      setReviewSort('default');
                    }}
                    aria-pressed={filterRating === null && !filterHasImage && reviewSort === 'default'}
                    className={`px-3.5 py-1.5 rounded-full text-[13px] font-mono border transition-colors cursor-pointer ${
                      filterRating === null && !filterHasImage && reviewSort === 'default'
                        ? 'bg-[var(--text-primary)] text-[var(--bg-page)] border-[var(--text-primary)]'
                        : 'bg-transparent text-[var(--text-secondary)] border-[var(--border)] hover:border-[var(--text-primary)]'
                    }`}
                  >
                    Tất cả ({reviews.length})
                  </button>

                  <button
                    type="button"
                    onClick={() => setFilterHasImage((v) => !v)}
                    aria-pressed={filterHasImage}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[13px] font-mono border transition-colors cursor-pointer ${
                      filterHasImage
                        ? 'bg-[var(--text-primary)] text-[var(--bg-page)] border-[var(--text-primary)]'
                        : 'bg-transparent text-[var(--text-secondary)] border-[var(--border)] hover:border-[var(--text-primary)]'
                    }`}
                  >
                    <ImageIcon className="w-3.5 h-3.5" aria-hidden="true" />
                    Có ảnh
                  </button>

                  {[5, 4, 3].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() =>
                        setFilterRating((prev) => (prev === star ? null : star))
                      }
                      aria-pressed={filterRating === star}
                      className={`px-3.5 py-1.5 rounded-full text-[13px] font-mono border transition-colors cursor-pointer ${
                        filterRating === star
                          ? 'bg-[var(--text-primary)] text-[var(--bg-page)] border-[var(--text-primary)]'
                          : 'bg-transparent text-[var(--text-secondary)] border-[var(--border)] hover:border-[var(--text-primary)]'
                      }`}
                    >
                      {star} sao
                    </button>
                  ))}
                </div>

                {/* Sort & Sentiment Dropdown */}
                <div className="flex items-center gap-2">
                  <label
                    htmlFor="s2-review-sort"
                    className="text-xs font-mono uppercase tracking-wider text-[var(--text-muted)] whitespace-nowrap"
                  >
                    Sắp xếp:
                  </label>
                  <select
                    id="s2-review-sort"
                    aria-label="Lọc và sắp xếp đánh giá"
                    value={reviewSort}
                    onChange={(e) => setReviewSort(e.target.value as ReviewSortOption)}
                    className="h-9 pl-3.5 pr-8 rounded-full border border-[var(--border)] bg-[var(--bg-card)] text-[13px] font-mono text-[var(--text-primary)] focus:outline-none focus:border-[var(--text-primary)] cursor-pointer"
                  >
                    <option value="default">Mặc định</option>
                    <option value="newest">Mới nhất</option>
                    <option value="oldest">Cũ nhất</option>
                    <option value="positive">Tích cực (4–5 sao)</option>
                    <option value="negative">Tiêu cực (1–3 sao)</option>
                  </select>
                </div>
              </div>

              {/* Reviews List */}
              {loadingReviews ? (
                <div className="space-y-3">
                  {[1, 2, 3].map((i) => (
                    <div
                      key={i}
                      className="h-24 rounded-[10px] bg-[var(--bg-alt)] animate-pulse"
                    />
                  ))}
                </div>
              ) : visibleReviews.length === 0 ? (
                <div className="py-12 border-b border-dashed border-[var(--border)] text-center space-y-2">
                  <MessageSquare className="w-5 h-5 mx-auto text-[var(--text-muted)] opacity-60" aria-hidden="true" />
                  <p className="text-base font-medium text-[var(--text-primary)]">
                    Chưa có đánh giá phù hợp
                  </p>
                  <p className="text-sm text-[var(--text-muted)]">
                    Các đánh giá đã duyệt từ khách hàng thực tế sẽ hiển thị tại đây.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-[var(--border)]/70">
                  {visibleReviews.map((review, idx) => {
                    const author = getAuthorName(review);
                    const text = getReviewText(review);
                    const imgs = getReviewImages(review);
                    const dateStr = review.createdAt || review.date;

                    return (
                      <article
                        key={review._id || review.id || idx}
                        className="py-5 first:pt-1 space-y-2.5"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="text-[15px] sm:text-base font-semibold text-[var(--text-primary)]">
                              {author}
                            </p>
                            <div className="flex items-center gap-1 mt-0.5 text-[var(--accent)]">
                              {[1, 2, 3, 4, 5].map((s) => (
                                <Star
                                  key={s}
                                  className={`w-3.5 h-3.5 ${
                                    s <= Math.round(review.rating || 5)
                                      ? 'fill-current'
                                      : 'opacity-25'
                                  }`}
                                />
                              ))}
                            </div>
                          </div>
                          {dateStr && (
                            <time className="text-xs font-mono text-[var(--text-muted)]">
                              {formatDate(dateStr)}
                            </time>
                          )}
                        </div>

                        {text && (
                          <p className="text-[15px] sm:text-base text-[var(--text-secondary)] leading-relaxed">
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
                                  alt={`Ảnh đánh giá ${imgIdx + 1}`}
                                  loading="lazy"
                                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                                />
                                <span className="absolute inset-0 bg-black/0 group-hover:bg-black/25 transition-colors flex items-center justify-center">
                                  <Maximize2 className="w-3.5 h-3.5 text-white opacity-0 group-hover:opacity-100 transition-opacity" />
                                </span>
                              </button>
                            ))}
                          </div>
                        )}

                        {review.verified && (
                          <p className="inline-flex items-center gap-1 text-xs font-mono uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                            Đã mua hàng
                          </p>
                        )}
                      </article>
                    );
                  })}

                  {filteredReviews.length > visibleReviewsCount && (
                    <div className="pt-5">
                      <button
                        type="button"
                        onClick={() => setVisibleReviewsCount((c) => c + REVIEWS_PER_PAGE)}
                        className="px-6 py-2.5 rounded-full border border-[var(--text-primary)] text-[13px] font-mono uppercase tracking-[0.14em] text-[var(--text-primary)] hover:bg-[var(--text-primary)] hover:text-[var(--bg-page)] transition-colors cursor-pointer"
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

        {/* Review Submission Modal (lazy loaded when opened) */}
        {isWriteModalOpen && (
          <Suspense fallback={null}>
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
          </Suspense>
        )}

        {/* Review Image Lightbox (lazy loaded when opened) */}
        {lightboxOpen && (
          <Suspense fallback={null}>
            <ReviewLightbox
              isOpen={lightboxOpen}
              onClose={() => setLightboxOpen(false)}
              images={lightboxImages}
              initialIndex={lightboxIndex}
              authorName={lightboxAuthor}
              rating={lightboxRating}
            />
          </Suspense>
        )}
      </section>
    </div>
  );
};
