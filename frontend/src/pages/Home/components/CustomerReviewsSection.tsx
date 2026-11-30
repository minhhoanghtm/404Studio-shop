import React, { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Star, Check, ChevronLeft, ChevronRight, ArrowUpRight } from 'lucide-react';
import { reviewsApi } from '../../../shared/api';
import { formatCurrency } from '../../../shared/utils/formatters';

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

export const CustomerReviewsSection: React.FC = () => {
  const [reviews, setReviews] = useState<FeaturedReviewItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isHovered, setIsHovered] = useState(false);
  const [isPageHidden, setIsPageHidden] = useState(false);

  // Reduced-motion detection
  const [reducedMotion, setReducedMotion] = useState(() =>
    typeof window !== 'undefined'
      ? window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false
      : false
  );

  // Touch gesture state for mobile swiping
  const touchStartX = useRef<number | null>(null);
  const touchDeltaX = useRef<number>(0);

  // Responsive screen width detection for translateX calculations
  const [windowWidth, setWindowWidth] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1440
  );

  useEffect(() => {
    const handleResize = () => setWindowWidth(window.innerWidth);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const handler = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  // Listen to tab visibility to pause autoplay when hidden
  useEffect(() => {
    const handleVisibility = () => {
      setIsPageHidden(document.hidden);
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, []);

  // Fetch featured reviews from GET /reviews/featured
  useEffect(() => {
    let isMounted = true;
    const fetchFeatured = async () => {
      try {
        const res = await reviewsApi.getFeaturedReviews();
        const raw = res?.data || res;
        const list = Array.isArray(raw) ? raw : (raw?.reviews || []);
        if (isMounted) {
          setReviews(list);
        }
      } catch (err) {
        if (isMounted) {
          setReviews([]);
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

  const total = reviews.length;

  const handleNext = useCallback(() => {
    if (total === 0) return;
    setCurrentIndex((prev) => (prev + 1) % total);
  }, [total]);

  const handlePrev = useCallback(() => {
    if (total === 0) return;
    setCurrentIndex((prev) => (prev - 1 + total) % total);
  }, [total]);

  // Autoplay every 6 seconds, paused when hovered, tab hidden, or reduced motion
  useEffect(() => {
    if (total < 3 || isHovered || isPageHidden || reducedMotion) return;
    const timer = setInterval(() => {
      handleNext();
    }, 6000);
    return () => clearInterval(timer);
  }, [total, isHovered, isPageHidden, reducedMotion, handleNext]);

  // Keyboard navigation when section is focused or keys pressed
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handlePrev();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleNext();
      }
    },
    [handlePrev, handleNext]
  );

  // Touch handlers for mobile horizontal swipe
  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0].clientX;
    touchDeltaX.current = 0;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (touchStartX.current === null) return;
    touchDeltaX.current = e.touches[0].clientX - touchStartX.current;
  };

  const handleTouchEnd = () => {
    if (touchStartX.current === null) return;
    if (touchDeltaX.current < -40) {
      handleNext();
    } else if (touchDeltaX.current > 40) {
      handlePrev();
    }
    touchStartX.current = null;
    touchDeltaX.current = 0;
  };

  // Rule: If less than 3 reviews, hide the entire section
  if (!loading && total < 3) {
    return null;
  }

  // Calculate position parameters based on window width
  const isMobile = windowWidth < 768;
  const isTablet = windowWidth >= 768 && windowWidth < 1024;

  // Responsive spacing between card centers
  const desktopSpacing1 = isTablet ? 210 : 255; // Offset ±1
  const desktopSpacing2 = isTablet ? 380 : 470; // Offset ±2
  const mobileSpacing = Math.min(windowWidth * 0.78, 270); // Mobile peek distance

  return (
    <section
      id="customer-reviews-section"
      data-testid="section-customer-reviews"
      aria-labelledby="customer-reviews-heading"
      tabIndex={0}
      onKeyDown={handleKeyDown}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className="w-full py-14 sm:py-18 lg:py-20 bg-[var(--bg-page)] text-[var(--text-primary)] border-b border-[var(--border)] transition-colors duration-300 relative overflow-hidden focus:outline-none"
    >
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10">
        {/* ================= SECTION HEADER ================= */}
        <div className="text-center max-w-xl mx-auto mb-8 sm:mb-12 px-4 space-y-2">
          <div className="inline-flex items-center justify-center gap-2 text-[10px] sm:text-[11px] font-mono uppercase tracking-[0.25em] text-[var(--accent)] font-semibold">
            <span>09</span>
            <span className="w-4 h-px bg-[var(--accent)]/50" aria-hidden="true" />
            <span>VOICES OF ATELIER · KHÁCH HÀNG NÓI GÌ</span>
          </div>
          <h2
            id="customer-reviews-heading"
            className="font-serif text-2xl sm:text-3xl lg:text-[2.25rem] text-[var(--text-primary)] font-normal tracking-tight"
          >
            Khách hàng mặc Atelier
          </h2>
          <p className="text-xs sm:text-sm text-[var(--text-muted)] font-light leading-relaxed">
            Những khoảnh khắc chân thực và trải nghiệm tinh xảo từ khách hàng khi khoác lên mình trang phục may đo Atelier Vérité.
          </p>
        </div>

        {/* ================= LOADING SKELETON ================= */}
        {loading && (
          <div className="w-full h-[450px] sm:h-[490px] flex items-end justify-center gap-4 sm:gap-6 animate-pulse">
            <div className="hidden lg:block w-[180px] aspect-[3/4] bg-[var(--surface)] border border-[var(--border)] rounded-[8px] opacity-40" />
            <div className="hidden sm:block w-[230px] aspect-[3/4] bg-[var(--surface)] border border-[var(--border)] rounded-[8px] opacity-70" />
            <div className="w-[280px] sm:w-[320px] aspect-[3/4] bg-[var(--surface)] border border-[var(--border)] rounded-[8px] shadow-lg relative p-4 flex flex-col justify-end gap-2">
              <div className="w-24 h-4 bg-[var(--border)] rounded mb-2" />
              <div className="w-full h-3 bg-[var(--border)] rounded" />
              <div className="w-3/4 h-3 bg-[var(--border)] rounded" />
              <div className="w-full h-12 bg-[var(--border)] rounded-md mt-2" />
            </div>
            <div className="hidden sm:block w-[230px] aspect-[3/4] bg-[var(--surface)] border border-[var(--border)] rounded-[8px] opacity-70" />
            <div className="hidden lg:block w-[180px] aspect-[3/4] bg-[var(--surface)] border border-[var(--border)] rounded-[8px] opacity-40" />
          </div>
        )}

        {/* ================= 5-CARD HIERARCHY CAROUSEL ================= */}
        {!loading && total >= 3 && (
          <div className="relative w-full">
            {/* Carousel Stage (Bottom Aligned Center) */}
            <div
              className="relative w-full h-[470px] sm:h-[510px] lg:h-[530px] overflow-hidden select-none"
              onTouchStart={handleTouchStart}
              onTouchMove={handleTouchMove}
              onTouchEnd={handleTouchEnd}
            >
              {reviews.map((rev, idx) => {
                // Calculate cyclic distance from currentIndex
                let diff = idx - currentIndex;
                while (diff > total / 2) diff -= total;
                while (diff < -total / 2) diff += total;

                const isCenter = diff === 0;
                const absDiff = Math.abs(diff);

                // Desktop / Tablet layout transforms
                let translateX = 0;
                let scale = 1;
                let zIndex = 20;
                let opacity = 1;
                let isVisible = true;

                if (isMobile) {
                  // Mobile: 1 center card + peek on both sides
                  if (isCenter) {
                    translateX = 0;
                    scale = 1.0;
                    zIndex = 30;
                    opacity = 1;
                  } else if (absDiff === 1) {
                    translateX = diff * mobileSpacing;
                    scale = 0.88;
                    zIndex = 20;
                    opacity = 0.75;
                  } else {
                    translateX = (diff > 0 ? 1 : -1) * mobileSpacing * 1.8;
                    scale = 0.75;
                    zIndex = 10;
                    opacity = 0;
                    isVisible = false;
                  }
                } else {
                  // Desktop / Tablet: 5 vertical cards
                  if (isCenter) {
                    translateX = 0;
                    scale = 1.0;
                    zIndex = 30;
                    opacity = 1.0;
                  } else if (absDiff === 1) {
                    translateX = diff * desktopSpacing1;
                    scale = 0.85;
                    zIndex = 20;
                    opacity = 0.82;
                  } else if (absDiff === 2) {
                    translateX = (diff > 0 ? 1 : -1) * desktopSpacing2;
                    scale = 0.72;
                    zIndex = 10;
                    opacity = 0.55;
                  } else {
                    // Out-of-view cards
                    translateX = (diff > 0 ? 1 : -1) * (desktopSpacing2 + 250);
                    scale = 0.6;
                    zIndex = 0;
                    opacity = 0;
                    isVisible = false;
                  }
                }

                // Customer outfit photo
                const customerPhoto =
                  (rev.images && rev.images[0]) ||
                  rev.product?.image ||
                  'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?auto=format&fit=crop&fm=webp&w=900&h=1200&q=82';

                // Product details
                const product = rev.product || {
                  _id: '',
                  name: 'Thiết Kế Atelier Vérité',
                  price: 0,
                  image: customerPhoto,
                };
                const productImage =
                  product.image ||
                  (Array.isArray(product.displayProduct) ? product.displayProduct[0] : '') ||
                  customerPhoto;
                const productPrice = product.price ?? product.new_price ?? 0;
                const productUrl = `/products/${product.slug || product._id || product.id || ''}`;

                // Formatted short name
                const rawName = rev.user?.name || rev.user?.fullName || 'Khách Hàng';
                const shortName = rawName.includes('.') ? rawName : rawName;

                return (
                  <div
                    key={rev._id || idx}
                    onClick={() => {
                      if (!isCenter) setCurrentIndex(idx);
                    }}
                    style={{
                      transform: `translateX(calc(-50% + ${translateX}px)) scale(${scale})`,
                      transformOrigin: 'bottom center',
                      zIndex,
                      opacity: isVisible ? opacity : 0,
                      pointerEvents: isVisible ? 'auto' : 'none',
                      transition: reducedMotion
                        ? 'opacity 250ms ease'
                        : 'transform 500ms cubic-bezier(0.22, 1, 0.36, 1), opacity 500ms cubic-bezier(0.22, 1, 0.36, 1)',
                    }}
                    className={`absolute bottom-0 left-1/2 w-[270px] sm:w-[310px] lg:w-[340px] aspect-[3/4] rounded-[8px] overflow-hidden border transition-shadow duration-300 ${
                      isCenter
                        ? 'border-[var(--accent)]/50 shadow-2xl cursor-default'
                        : 'border-[var(--border)] shadow-md hover:border-[var(--accent)]/40 cursor-pointer'
                    }`}
                  >
                    {/* Background Customer Photo (3:4 WebP) */}
                    <img
                      src={customerPhoto}
                      alt={`Khách hàng ${shortName} diện trang phục Atelier`}
                      width={340}
                      height={453}
                      loading="lazy"
                      decoding="async"
                      onError={(e) => {
                        (e.target as HTMLImageElement).src = 'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?auto=format&fit=crop&fm=webp&w=900&h=1200&q=82';
                      }}
                      className="w-full h-full object-cover select-none pointer-events-none"
                    />

                    {/* Darker Tint Overlay for Side Cards */}
                    <div
                      aria-hidden="true"
                      className={`absolute inset-0 bg-black/40 backdrop-contrast-[1.05] rounded-[8px] pointer-events-none transition-opacity duration-300 ${
                        isCenter ? 'opacity-0' : 'opacity-100'
                      }`}
                    />

                    {/* ================= CENTER CARD FULL CONTENT OVERLAY ================= */}
                    <div
                      className={`absolute inset-x-0 bottom-0 p-4 sm:p-5 flex flex-col justify-end bg-gradient-to-t from-black/95 via-black/80 via-65% to-transparent rounded-b-[8px] z-20 ${
                        isCenter
                          ? 'opacity-100 pointer-events-auto transition-opacity duration-250 ease-out delay-100'
                          : 'opacity-0 pointer-events-none transition-opacity duration-200 ease-in'
                      }`}
                    >
                      {/* 5 Gold Stars Rating */}
                      <div className="flex items-center gap-1 text-[#C5A059] mb-1.5">
                        {[...Array(5)].map((_, s) => (
                          <Star
                            key={s}
                            className={`w-3.5 h-3.5 ${
                              s < (rev.rating || 5)
                                ? 'fill-current text-[#C5A059]'
                                : 'text-neutral-600'
                            }`}
                          />
                        ))}
                      </div>

                      {/* Quoted Customer Review (Max 3 lines) */}
                      <p className="font-serif text-xs sm:text-[13px] text-neutral-100 leading-relaxed italic line-clamp-3 select-text">
                        "{rev.comment}"
                      </p>

                      {/* Masked Author Short Name & Verified Buyer Badge */}
                      <div className="flex items-center gap-2 mt-2.5">
                        <span className="font-serif text-xs text-white font-medium tracking-wide">
                          {shortName}
                        </span>
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[3px] bg-[#C5A059]/20 border border-[#C5A059]/40 text-[#C5A059] text-[10px] font-mono font-semibold tracking-wider uppercase">
                          <Check className="w-2.5 h-2.5 stroke-[2.5]" />
                          Đã mua hàng
                        </span>
                      </div>

                      {/* Small Product Card Bottom (Image, Name, Price) */}
                      <Link
                        to={productUrl}
                        className="mt-3 flex items-center gap-2.5 p-2 rounded-md bg-neutral-900/85 hover:bg-neutral-800/95 border border-neutral-700/60 backdrop-blur-md transition-colors duration-200 group/prod cursor-pointer"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <img
                          src={productImage}
                          alt={product.name}
                          width={40}
                          height={40}
                          loading="lazy"
                          decoding="async"
                          onError={(e) => {
                            (e.target as HTMLImageElement).src = 'https://images.unsplash.com/photo-1509631179647-0177331693ae?auto=format&fit=crop&fm=webp&w=400&q=80';
                          }}
                          className="w-10 h-10 object-cover rounded-[4px] bg-neutral-800 shrink-0 border border-neutral-700/50"
                        />
                        <div className="flex-1 min-w-0">
                          <div className="text-xs font-medium text-white truncate group-hover/prod:text-[var(--accent)] transition-colors">
                            {product.name}
                          </div>
                          <div className="text-[11px] font-mono text-[var(--accent)] mt-0.5 font-semibold">
                            {formatCurrency(productPrice)}
                          </div>
                        </div>
                        <ArrowUpRight className="w-4 h-4 text-neutral-400 group-hover/prod:text-[var(--accent)] group-hover/prod:translate-x-0.5 group-hover/prod:-translate-y-0.5 transition-transform shrink-0" />
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* ================= NAVIGATION CONTROLS ================= */}
            <div className="flex items-center justify-between max-w-xs mx-auto mt-6 sm:mt-8 px-4">
              <button
                type="button"
                onClick={handlePrev}
                aria-label="Đánh giá trước"
                className="w-10 h-10 rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)] hover:bg-[var(--bg-alt)] flex items-center justify-center transition-all cursor-pointer shadow-sm active:scale-95"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>

              {/* Progress dots & counter */}
              <div className="flex flex-col items-center gap-1.5">
                <span className="text-[11px] font-mono tracking-widest text-[var(--text-muted)] font-medium">
                  {String(currentIndex + 1).padStart(2, '0')} / {String(total).padStart(2, '0')}
                </span>
                <div className="flex items-center gap-1.5">
                  {reviews.map((_, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setCurrentIndex(i)}
                      aria-label={`Chuyển tới đánh giá ${i + 1}`}
                      className={`h-1 rounded-full transition-all duration-300 cursor-pointer ${
                        currentIndex === i
                          ? 'w-6 bg-[var(--accent)]'
                          : 'w-1.5 bg-[var(--border)] hover:bg-[var(--text-muted)]'
                      }`}
                    />
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={handleNext}
                aria-label="Đánh giá tiếp theo"
                className="w-10 h-10 rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)] hover:bg-[var(--bg-alt)] flex items-center justify-center transition-all cursor-pointer shadow-sm active:scale-95"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};

export default CustomerReviewsSection;
