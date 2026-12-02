import React, { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Star, ArrowUpRight } from 'lucide-react';
import { reviewsApi } from '../../../shared/api';
import { formatCurrency } from '../../../shared/utils/formatters';
import { extractImageToken } from './ProductCarouselSection';
import { MagneticLink, MaskHeading } from '../../../shared/motion';

export interface FeaturedReviewProduct {
  _id?: string;
  id?: string;
  name: string;
  slug?: string;
  price?: number;
  new_price?: number;
  old_price?: number;
  image?: string;
  displayProduct?: any[];
  rating?: number;
}

export interface FeaturedReviewItem {
  _id: string;
  product?: FeaturedReviewProduct;
  rating: number;
  comment: string;
  images?: string[];
  featured?: boolean;
  featuredOrder?: number;
  consentToDisplay?: boolean;
  createdAt?: string;
  user?: {
    _id?: string;
    name?: string;
    fullName?: string;
    avatar?: string | null;
  };
}

interface CustomerReviewsSectionProps {
  excludeImageKeys?: string[];
  onAssetsResolved?: (payload: { productKeys: string[]; imageKeys: string[] }) => void;
}

export const AUTOPLAY_MS = 4000;
export const TRANSITION_MS = 700;
export const CARD_GAP = 8;
const CARD_EASING = 'cubic-bezier(0.22, 1, 0.36, 1)';
const VIRTUAL_SLOTS = [-4, -3, -2, -1, 0, 1, 2, 3, 4] as const;

const REVIEW_PORTRAIT_FALLBACKS = [
  'https://images.unsplash.com/photo-1529139574466-a303027c1d8b?auto=format&fit=crop&fm=webp&w=900&h=1200&q=82',
  'https://images.unsplash.com/photo-1485968579580-b6d095142e6e?auto=format&fit=crop&fm=webp&w=900&h=1200&q=82',
  'https://images.unsplash.com/photo-1496747611176-843222e1e57c?auto=format&fit=crop&fm=webp&w=900&h=1200&q=82',
  'https://images.unsplash.com/photo-1503342217505-b0a15ec3261c?auto=format&fit=crop&fm=webp&w=900&h=1200&q=82',
  'https://images.unsplash.com/photo-1524504388940-b1c1722653e1?auto=format&fit=crop&fm=webp&w=900&h=1200&q=82',
  'https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&fm=webp&w=900&h=1200&q=82',
];

export const toWebpUrl = (url: string): string => {
  if (!url) return url;
  if (url.includes('images.unsplash.com')) {
    let next = url;
    if (!next.includes('auto=format')) {
      next += next.includes('?') ? '&auto=format' : '?auto=format';
    }
    if (!next.includes('fm=webp')) {
      next += next.includes('?') ? '&fm=webp' : '?fm=webp';
    }
    return next;
  }
  if (url.includes('res.cloudinary.com') && url.includes('/upload/')) {
    if (!url.includes('f_webp') && !url.includes('f_auto')) {
      return url.replace('/upload/', '/upload/f_webp,q_auto/');
    }
  }
  return url;
};

export const getSlotScale = (absSlot: number, isMobile: boolean): number => {
  if (isMobile) {
    if (absSlot === 0) return 1.0;
    if (absSlot === 1) return 0.84;
    return 0.72;
  }
  if (absSlot === 0) return 1.0;
  if (absSlot === 1) return 0.84;
  if (absSlot === 2) return 0.68;
  return 0.56;
};

export const computeSlotTranslateX = (
  slot: number,
  cardWidth: number,
  isMobile: boolean,
  gap = CARD_GAP
): number => {
  if (slot === 0) return 0;
  const absSlot = Math.abs(slot);
  let tx = 0;
  for (let k = 1; k <= absSlot; k += 1) {
    tx +=
      (cardWidth * getSlotScale(k - 1, isMobile)) / 2 +
      gap +
      (cardWidth * getSlotScale(k, isMobile)) / 2;
  }
  return slot > 0 ? tx : -tx;
};

const getInitialStageWidth = (winWidth: number): number => {
  if (winWidth >= 1024) return Math.max(320, Math.min(winWidth, 1680) - 96);
  if (winWidth >= 768) return Math.max(320, winWidth - 64);
  return Math.max(320, winWidth);
};

export const CustomerReviewsSection: React.FC<CustomerReviewsSectionProps> = ({
  excludeImageKeys = [],
  onAssetsResolved,
}) => {
  const [rawReviews, setRawReviews] = useState<FeaturedReviewItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [virtualIndex, setVirtualIndex] = useState(0);
  const [cycleId, setCycleId] = useState(0);
  const [hasTransitioned, setHasTransitioned] = useState(false);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [isInView, setIsInView] = useState(
    typeof window !== 'undefined' && typeof IntersectionObserver === 'undefined'
  );
  const [isHovered, setIsHovered] = useState(false);
  const [isTouching, setIsTouching] = useState(false);
  const [isPageHidden, setIsPageHidden] = useState(() =>
    typeof document !== 'undefined' ? document.hidden : false
  );

  const [reducedMotion, setReducedMotion] = useState(() =>
    typeof window !== 'undefined'
      ? window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false
      : false
  );

  const [windowWidth, setWindowWidth] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1440
  );
  const [viewportHeight, setViewportHeight] = useState(() =>
    typeof window !== 'undefined' ? window.innerHeight : 900
  );
  const [stageWidth, setStageWidth] = useState(() =>
    typeof window !== 'undefined' ? getInitialStageWidth(window.innerWidth) : 1344
  );
  const [slotHeight, setSlotHeight] = useState(0);

  const sectionRef = useRef<HTMLElement>(null);
  const stageSlotRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const remainingMsRef = useRef<number>(AUTOPLAY_MS);
  const timerStartedAtRef = useRef<number | null>(null);
  const transitionEndTimerRef = useRef<number | null>(null);
  const touchStartX = useRef<number | null>(null);
  const touchStartY = useRef<number | null>(null);
  const touchDeltaX = useRef<number>(0);
  const touchDeltaY = useRef<number>(0);
  const lastTouchAtRef = useRef<number>(0);

  useEffect(() => {
    const handleResize = () => {
      const nextWin = window.innerWidth;
      setWindowWidth(nextWin);
      setViewportHeight(window.innerHeight);
      if (stageRef.current && stageRef.current.clientWidth > 0) {
        setStageWidth(stageRef.current.clientWidth);
      } else {
        setStageWidth(getInitialStageWidth(nextWin));
      }
      if (stageSlotRef.current && stageSlotRef.current.clientHeight > 0) {
        setSlotHeight(stageSlotRef.current.clientHeight);
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const handler = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  useEffect(() => {
    const handleVisibility = () => {
      setIsPageHidden(document.hidden);
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, []);

  useEffect(() => {
    return () => {
      if (transitionEndTimerRef.current !== null) {
        window.clearTimeout(transitionEndTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    let isMounted = true;
    const fetchFeatured = async () => {
      try {
        const res = await reviewsApi.getFeaturedReviews();
        const raw = res?.data || res;
        const list = Array.isArray(raw) ? raw : raw?.reviews || [];
        if (isMounted) {
          setRawReviews(list);
        }
      } catch {
        if (isMounted) {
          setRawReviews([]);
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };
    fetchFeatured();
    return () => {
      isMounted = false;
    };
  }, []);

  const reviews = useMemo(() => {
    const seenImages = new Set<string>();
    const seenProducts = new Set<string>();
    let fallbackCursor = 0;

    const isBlockedImg = (url?: string): boolean => {
      const token = extractImageToken(url);
      if (!token) return true;
      if (seenImages.has(token)) return true;
      return excludeImageKeys.some((b) => b && (token.includes(b) || b.includes(token)));
    };

    const curated: Array<FeaturedReviewItem & { resolvedPhoto: string }> = [];

    for (const rev of rawReviews) {
      const pKey = String(
        rev.product?.slug || rev.product?._id || rev.product?.id || rev.product?.name || ''
      )
        .toLowerCase()
        .trim();

      if (pKey && seenProducts.has(pKey)) continue;

      const candidatePhotos = [...(rev.images || [])].filter(Boolean);
      let chosenPhoto = candidatePhotos.find((u) => !isBlockedImg(u)) || '';

      if (!chosenPhoto) {
        while (fallbackCursor < REVIEW_PORTRAIT_FALLBACKS.length) {
          const fb = REVIEW_PORTRAIT_FALLBACKS[fallbackCursor++];
          if (!isBlockedImg(fb)) {
            chosenPhoto = fb;
            break;
          }
        }
      }

      if (!chosenPhoto) continue;

      seenImages.add(extractImageToken(chosenPhoto));
      if (pKey) seenProducts.add(pKey);

      curated.push({
        ...rev,
        resolvedPhoto: toWebpUrl(chosenPhoto),
      });
    }

    return curated;
  }, [rawReviews, excludeImageKeys]);

  useEffect(() => {
    if (loading || !onAssetsResolved) return;
    if (reviews.length < 3) {
      onAssetsResolved({ productKeys: [], imageKeys: [] });
      return;
    }

    const productKeys: string[] = [];
    const imageKeys: string[] = [];

    reviews.forEach((rev) => {
      if (rev.product?._id) productKeys.push(String(rev.product._id));
      if (rev.product?.id) productKeys.push(String(rev.product.id));
      if (rev.product?.slug) productKeys.push(String(rev.product.slug));
      if (rev.product?.name) productKeys.push(String(rev.product.name));
      const pImgToken = extractImageToken(rev.product?.image);
      if (pImgToken) imageKeys.push(pImgToken);
      const rImgToken = extractImageToken(rev.resolvedPhoto);
      if (rImgToken) imageKeys.push(rImgToken);
    });

    onAssetsResolved({ productKeys, imageKeys });
  }, [loading, reviews, onAssetsResolved]);

  const total = reviews.length;
  const hasEnoughReviews = total >= 3;
  const activeIndex = total > 0 ? ((virtualIndex % total) + total) % total : 0;

  // Measure actual carousel stage width and available slot height so cards stay 3:4 within 1 viewport
  useEffect(() => {
    if (loading || !hasEnoughReviews) return;
    const stageNode = stageRef.current;
    const slotNode = stageSlotRef.current;
    if (!stageNode && !slotNode) return;

    const measure = () => {
      if (stageNode && stageNode.clientWidth > 0) {
        setStageWidth(stageNode.clientWidth);
      }
      if (slotNode && slotNode.clientHeight > 0) {
        setSlotHeight(slotNode.clientHeight);
      }
    };
    measure();

    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    if (stageNode) observer.observe(stageNode);
    if (slotNode) observer.observe(slotNode);
    return () => observer.disconnect();
  }, [loading, hasEnoughReviews]);

  // Only run autoplay when section enters the viewport
  useEffect(() => {
    if (loading || !hasEnoughReviews) return;
    const node = sectionRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setIsInView(true);
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        setIsInView(Boolean(entry?.isIntersecting));
      },
      { threshold: 0.2 }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [loading, hasEnoughReviews]);

  const stepBy = useCallback(
    (delta: number) => {
      if (total < 3 || delta === 0) return;
      timerStartedAtRef.current = null;
      remainingMsRef.current = AUTOPLAY_MS;
      setHasTransitioned(true);
      setVirtualIndex((prev) => prev + delta);
      setCycleId((prev) => prev + 1);

      if (!reducedMotion) {
        setIsTransitioning(true);
        if (transitionEndTimerRef.current !== null) {
          window.clearTimeout(transitionEndTimerRef.current);
        }
        transitionEndTimerRef.current = window.setTimeout(() => {
          setIsTransitioning(false);
          transitionEndTimerRef.current = null;
        }, TRANSITION_MS + 50);
      } else {
        setIsTransitioning(false);
      }
    },
    [total, reducedMotion]
  );

  const isAutoplayActive =
    !loading &&
    hasEnoughReviews &&
    isInView &&
    !isPageHidden &&
    !isHovered &&
    !isTouching &&
    !reducedMotion;

  // 4-second pause/resume autoplay loop synchronized with bottom progress bar
  useEffect(() => {
    if (!isAutoplayActive) return;

    timerStartedAtRef.current = Date.now();
    const timeoutId = window.setTimeout(() => {
      timerStartedAtRef.current = null;
      remainingMsRef.current = AUTOPLAY_MS;
      stepBy(1);
    }, remainingMsRef.current);

    return () => {
      window.clearTimeout(timeoutId);
      if (timerStartedAtRef.current !== null) {
        const elapsed = Date.now() - timerStartedAtRef.current;
        remainingMsRef.current = Math.max(50, remainingMsRef.current - elapsed);
        timerStartedAtRef.current = null;
      }
    };
  }, [isAutoplayActive, cycleId, stepBy]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        stepBy(-1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        stepBy(1);
      }
    },
    [stepBy]
  );

  const handleTouchStart = (e: React.TouchEvent) => {
    lastTouchAtRef.current = Date.now();
    setIsTouching(true);
    touchStartX.current = e.touches[0].clientX;
    touchStartY.current = e.touches[0].clientY;
    touchDeltaX.current = 0;
    touchDeltaY.current = 0;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (touchStartX.current === null || touchStartY.current === null) return;
    touchDeltaX.current = e.touches[0].clientX - touchStartX.current;
    touchDeltaY.current = e.touches[0].clientY - touchStartY.current;
  };

  const handleTouchEnd = () => {
    lastTouchAtRef.current = Date.now();
    if (
      touchStartX.current !== null &&
      Math.abs(touchDeltaX.current) > 40 &&
      Math.abs(touchDeltaX.current) > Math.abs(touchDeltaY.current)
    ) {
      stepBy(touchDeltaX.current < 0 ? 1 : -1);
    }
    touchStartX.current = null;
    touchStartY.current = null;
    touchDeltaX.current = 0;
    touchDeltaY.current = 0;
    setIsTouching(false);
  };

  const handleStageMouseEnter = () => {
    if (Date.now() - lastTouchAtRef.current < 800) return;
    if (typeof window !== 'undefined' && window.matchMedia?.('(hover: none)')?.matches) return;
    setIsHovered(true);
  };

  const handleStageMouseLeave = () => {
    setIsHovered(false);
  };

  if (!loading && total < 3) {
    return null;
  }

  const isMobile = windowWidth < 768;
  const isTablet = windowWidth >= 768 && windowWidth < 1024;
  const targetHeightVh = Math.round(viewportHeight * (isMobile ? 0.46 : 0.5));
  const maxHeightFromWidth = isMobile
    ? Math.round(Math.min(276, stageWidth * 0.72) * (4 / 3))
    : isTablet
      ? Math.round(Math.min(290, stageWidth * 0.36) * (4 / 3))
      : Math.round(((stageWidth - CARD_GAP * 4) / 4.04) * (4 / 3));
  const estChromeAndHeader = isMobile ? 280 : Math.max(185, Math.round(viewportHeight * 0.25));
  const maxHeightFromViewport = Math.max(240, viewportHeight - (isMobile ? 100 : 108) - estChromeAndHeader);
  const cardHeight = Math.max(
    240,
    Math.min(targetHeightVh, maxHeightFromWidth, maxHeightFromViewport)
  );
  const cardWidth = Math.round((cardHeight * 3) / 4);

  const renderCardContent = (
    rev: FeaturedReviewItem & { resolvedPhoto: string },
    isCenter: boolean,
    slot: number
  ) => {
    const product = rev.product || {
      _id: '',
      name: 'Thiết kế Atelier Vérité',
      price: 0,
    };
    const productPrice = product.price ?? product.new_price ?? 0;
    const productUrl = `/products/${product.slug || product._id || product.id || ''}`;
    const shortName = rev.user?.name || rev.user?.fullName || 'Khách hàng';

    const overlayTransition = reducedMotion
      ? 'opacity 250ms ease'
      : !hasTransitioned
        ? 'none'
        : isCenter
          ? `opacity 300ms ${CARD_EASING} 400ms`
          : `opacity 200ms ${CARD_EASING} 0ms`;

    return (
      <>
        <img
          src={rev.resolvedPhoto}
          alt={`Khách hàng ${shortName} mặc trang phục Atelier`}
          width={cardWidth}
          height={cardHeight}
          loading="lazy"
          decoding="async"
          onError={(e) => {
            const imgEl = e.currentTarget;
            if (imgEl.dataset.fallbackApplied === 'true') return;
            imgEl.dataset.fallbackApplied = 'true';
            imgEl.src = REVIEW_PORTRAIT_FALLBACKS[0];
          }}
          className="av-cover-media w-full h-full object-cover select-none pointer-events-none block"
        />

        {/* Side card scrim inside overflow-hidden card so neighbor cards never overlap or bleed */}
        <div
          aria-hidden="true"
          style={{
            opacity: isCenter ? 0 : 1,
            transition: reducedMotion ? 'opacity 250ms ease' : `opacity 500ms ${CARD_EASING}`,
          }}
          className="absolute inset-0 bg-black/35 pointer-events-none"
        />

        {/* Center Card Text Overlay: 200ms fade-out on exit, 300ms fade-in after settle */}
        <div
          data-testid="review-card-overlay"
          style={{
            opacity: isCenter ? 1 : 0,
            pointerEvents: isCenter ? 'auto' : 'none',
            transition: overlayTransition,
          }}
          className="absolute inset-x-0 bottom-0 p-4 sm:p-5 flex flex-col justify-end bg-gradient-to-t from-black/90 via-black/60 to-transparent z-20"
        >
          <div className="flex items-center gap-1 text-[#C2A878] mb-1.5">
            {[...Array(5)].map((_, s) => (
              <Star
                key={s}
                className={`w-3 h-3 sm:w-3.5 sm:h-3.5 ${
                  s < (rev.rating || 5) ? 'fill-current text-[#C2A878]' : 'text-white/25'
                }`}
              />
            ))}
          </div>

          <p className="font-serif italic font-light text-[13.5px] sm:text-[15px] text-[#FAF8F3] leading-[1.4] line-clamp-2">
            &ldquo;{rev.comment}&rdquo;
          </p>

          <p className="font-sans text-[12.5px] sm:text-[13.5px] text-[#D8D2C5] mt-1.5">
            {shortName}
          </p>

          <Link
            to={productUrl}
            tabIndex={isCenter ? 0 : -1}
            onClick={(e) => e.stopPropagation()}
            className="mt-2.5 pt-2.5 border-t border-white/20 flex items-center justify-between gap-2 text-[#FAF8F3] hover:opacity-80 transition-opacity duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
          >
            <span className="font-sans text-[12.5px] sm:text-[13.5px] truncate">{product.name}</span>
            <span className="font-sans text-[12.5px] sm:text-[13.5px] text-[#D8D2C5] av-num-tabular shrink-0 inline-flex items-center gap-1">
              {productPrice > 0 ? formatCurrency(productPrice) : ''}
              <ArrowUpRight className="w-3.5 h-3.5 stroke-[1.5]" />
            </span>
          </Link>
        </div>
        {!isCenter && (
          <span className="sr-only">
            Xem đánh giá vị trí {slot > 0 ? `+${slot}` : slot}
          </span>
        )}
      </>
    );
  };

  const reducedMotionSlots = isMobile ? ([-1, 0, 1] as const) : ([-2, -1, 0, 1, 2] as const);

  return (
    <section
      ref={sectionRef}
      id="customer-reviews-section"
      data-testid="section-customer-reviews"
      aria-labelledby="customer-reviews-heading"
      tabIndex={0}
      onKeyDown={handleKeyDown}
      className="av-reviews-viewport-section w-full bg-[#FAF8F3] text-[#1A1A17] relative overflow-hidden focus:outline-none flex flex-col justify-center"
    >
      <div className="w-full max-w-[1600px] mx-auto px-6 sm:px-8 lg:px-12 shrink-0">
        {/* Compact Centered Header (<= ~20vh) */}
        <div className="text-center max-w-2xl mx-auto">
          <MaskHeading
            as="h2"
            id="customer-reviews-heading"
            lines={['Khách hàng mặc Atelier']}
            className="font-serif font-light text-[clamp(30px,4.8vh,52px)] leading-[1.06] tracking-[-0.02em] text-[#1A1A17]"
          />
          <p className="font-sans text-[14px] lg:text-[15px] text-[#6E685F] leading-[1.45] font-normal mt-2">
            Khoảnh khắc đời thường của khách hàng cùng trang phục Atelier.
          </p>
          <div className="mt-3 sm:mt-4">
            <MagneticLink
              to="/lookbooks"
              variant="outline-dark"
              className="!min-h-[38px] h-[40px] !py-2 !px-6 !text-[11px]"
            >
              <span>Xem Lookbook</span>
              <ArrowUpRight className="w-3.5 h-3.5 stroke-[1.5]" />
            </MagneticLink>
          </div>
        </div>
      </div>

      {loading && (
        <div className="mt-[clamp(16px,3vh,32px)] flex-1 min-h-0 w-full max-w-[1600px] mx-auto px-6 sm:px-8 lg:px-12 flex items-end justify-center gap-2 animate-pulse">
          <div className="hidden lg:block h-[34vh] aspect-[3/4] bg-[#EFECE4]" />
          <div className="hidden sm:block h-[42vh] aspect-[3/4] bg-[#EFECE4]" />
          <div className="h-[50vh] aspect-[3/4] bg-[#EFECE4]" />
          <div className="hidden sm:block h-[42vh] aspect-[3/4] bg-[#EFECE4]" />
          <div className="hidden lg:block h-[34vh] aspect-[3/4] bg-[#EFECE4]" />
        </div>
      )}

      {!loading && total >= 3 && (
        <div className="mt-[clamp(16px,3vh,32px)] w-full max-w-[1680px] mx-auto px-0 md:px-8 lg:px-12 shrink-0 flex flex-col justify-center">
          <div ref={stageSlotRef} className="w-full flex items-end justify-center">
            <div
              ref={stageRef}
              data-testid="reviews-carousel-stage"
              data-active-index={activeIndex}
              data-autoplay-active={isAutoplayActive ? 'true' : 'false'}
              onMouseEnter={handleStageMouseEnter}
              onMouseLeave={handleStageMouseLeave}
              onTouchStart={handleTouchStart}
              onTouchMove={handleTouchMove}
              onTouchEnd={handleTouchEnd}
              onTouchCancel={handleTouchEnd}
              style={{ height: cardHeight }}
              className="relative w-full overflow-hidden select-none touch-pan-y"
            >
            {reducedMotion
              ? reducedMotionSlots.map((slot) => {
                  const vIdx = virtualIndex + slot;
                  const reviewIndex = ((vIdx % total) + total) % total;
                  const rev = reviews[reviewIndex];
                  const isCenter = slot === 0;
                  const absSlot = Math.abs(slot);
                  const scale = getSlotScale(absSlot, isMobile);
                  const translateX = computeSlotTranslateX(slot, cardWidth, isMobile);

                  return (
                    <div
                      key={`rm-slot-${slot}`}
                      data-testid="review-card"
                      data-slot={slot}
                      data-review-index={reviewIndex}
                      data-active={isCenter ? 'true' : 'false'}
                      onClick={() => {
                        if (!isCenter) stepBy(slot);
                      }}
                      style={{
                        width: cardWidth,
                        height: cardHeight,
                        transform: `translate3d(calc(-50% + ${translateX}px), 0, 0) scale(${scale})`,
                        transformOrigin: 'bottom center',
                        zIndex: 30 - absSlot * 5,
                        opacity: 1,
                        willChange: 'auto',
                      }}
                      className={`av-cover-frame editorial-dark-card absolute bottom-0 left-1/2 overflow-hidden rounded-[6px] bg-[#EAE4D8] ${
                        isCenter ? 'cursor-default' : 'cursor-pointer'
                      }`}
                    >
                      <div
                        key={`rm-rev-${vIdx}-${rev._id || reviewIndex}`}
                        className={`w-full h-full relative ${
                          hasTransitioned ? 'av-review-reduced-fade' : ''
                        }`}
                      >
                        {renderCardContent(rev, isCenter, slot)}
                      </div>
                    </div>
                  );
                })
              : VIRTUAL_SLOTS.map((slot) => {
                  const vIdx = virtualIndex + slot;
                  const reviewIndex = ((vIdx % total) + total) % total;
                  const rev = reviews[reviewIndex];
                  const isCenter = slot === 0;
                  const absSlot = Math.abs(slot);
                  const isVisible = isMobile ? absSlot <= 1 : absSlot <= 2;
                  const scale = getSlotScale(absSlot, isMobile);
                  const translateX = computeSlotTranslateX(slot, cardWidth, isMobile);

                  return (
                    <div
                      key={vIdx}
                      data-testid="review-card"
                      data-slot={slot}
                      data-review-index={reviewIndex}
                      data-active={isCenter ? 'true' : 'false'}
                      onClick={() => {
                        if (!isCenter && isVisible) stepBy(slot);
                      }}
                      style={{
                        width: cardWidth,
                        height: cardHeight,
                        transform: `translate3d(calc(-50% + ${translateX}px), 0, 0) scale(${scale})`,
                        transformOrigin: 'bottom center',
                        zIndex: 30 - absSlot * 5,
                        opacity: isVisible ? 1 : 0,
                        pointerEvents: isVisible ? 'auto' : 'none',
                        willChange: isTransitioning ? 'transform' : 'auto',
                        transition: `transform ${TRANSITION_MS}ms ${CARD_EASING}, opacity ${TRANSITION_MS}ms ${CARD_EASING}`,
                      }}
                      className={`av-cover-frame editorial-dark-card absolute bottom-0 left-1/2 overflow-hidden rounded-[6px] bg-[#EAE4D8] ${
                        isCenter ? 'cursor-default' : 'cursor-pointer'
                      }`}
                    >
                      {renderCardContent(rev, isCenter, slot)}
                    </div>
                  );
                })}
            </div>
          </div>

          {/* Non-interactive progress indicator bar */}
          <div
            data-testid="reviews-progress-dots"
            role="status"
            aria-live="polite"
            aria-label={`Đánh giá ${activeIndex + 1} trên ${total}`}
            className="flex items-center justify-center gap-2 mt-4 shrink-0 pointer-events-none select-none"
          >
            {reviews.map((rev, i) => {
              const isCurrent = i === activeIndex;
              if (isCurrent) {
                return (
                  <span
                    key={rev._id || i}
                    data-testid="reviews-progress-dot"
                    data-active="true"
                    className="w-10 h-1.5 rounded-full bg-[#1A1A17]/15 overflow-hidden relative block"
                  >
                    <span
                      key={cycleId}
                      data-testid="reviews-progress-fill"
                      className={
                        reducedMotion
                          ? 'block w-full h-full bg-[#7B5F13]'
                          : 'av-review-progress-fill block w-full h-full bg-[#7B5F13]'
                      }
                      style={
                        reducedMotion
                          ? undefined
                          : {
                              animationDuration: `${AUTOPLAY_MS}ms`,
                              animationPlayState: isAutoplayActive ? 'running' : 'paused',
                            }
                      }
                    />
                  </span>
                );
              }
              return (
                <span
                  key={rev._id || i}
                  data-testid="reviews-progress-dot"
                  data-active="false"
                  className="w-2 h-1.5 rounded-full bg-[#1A1A17]/20 block"
                />
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
};

export default CustomerReviewsSection;
