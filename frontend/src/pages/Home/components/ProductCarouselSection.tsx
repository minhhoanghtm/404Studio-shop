import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, ArrowUpRight } from 'lucide-react';
import { productsApi, recommendationsApi } from '../../../shared/api';
import { Product } from '../../../shared/types';
import { adaptBackendProduct } from '../../../shared/utils/productAdapter';
import { ProductCard, ProductCardSkeleton } from '../../../shared/components/ProductCard';
import { EmptyState, ErrorState } from '../../../shared/components/StatePanel';
import { MagneticLink, MaskHeading, ensureGsapSettle } from '../../../shared/motion';
import { HOME_NEW_ARRIVALS_LIMIT } from '../../../shared/config/product.config';

export interface ProductCarouselSectionProps {
  id: string;
  titleLines: string[];
  subtitle: string;
  sortMode?: 'newest' | 'bestseller' | 'recommended';
  layout?: 'carousel' | 'grid';
  viewAllLink: string;
  viewAllLabel: string;
  excludeProductKeys?: string[];
  excludeImageKeys?: string[];
}

const LazyCarouselCard = React.memo<{
  product: Product & { resolvedImage: string; fallbackImage: string };
  index: number;
  scrollRoot: React.RefObject<HTMLDivElement | null>;
}>(({ product, index, scrollRoot }) => {
  const shellRef = useRef<HTMLDivElement>(null);
  const [isNear, setIsNear] = useState(index < 4);
  const [isVisible, setIsVisible] = useState(false);
  const displayProduct = useMemo(() => ({
    ...product,
    featuredImage: product.resolvedImage,
  }), [product]);

  useEffect(() => {
    const element = shellRef.current;
    if (!element || typeof IntersectionObserver === 'undefined') {
      setIsNear(true); setIsVisible(true); return;
    }
    const preloadObserver = new IntersectionObserver(([entry]) => {
      setIsNear(entry.isIntersecting);
    }, { root: scrollRoot.current, rootMargin: '0px 75%' });
    // The browser viewport also clips the track's off-screen children.
    const visibleObserver = new IntersectionObserver(([entry]) => {
      setIsVisible(entry.isIntersecting && entry.intersectionRatio >= 0.35);
    }, { threshold: 0.35 });
    preloadObserver.observe(element);
    visibleObserver.observe(element);
    return () => {
      preloadObserver.disconnect();
      visibleObserver.disconnect();
    };
  }, [scrollRoot]);

  return (
    <div ref={shellRef} className="av-product-stagger-card w-[74vw] sm:w-[calc(50%-12px)] lg:w-[calc(25%-24px)] min-w-[240px] shrink-0 snap-start">
      {isNear ? (
        <ProductCard
          product={displayProduct}
          priority={index === 0}
          fallbackImage={product.fallbackImage}
          scrollIndex={index}
          enableScrollImages={false}
        />
      ) : (
        <div aria-hidden="true" className="space-y-3">
          <div className="aspect-[3/4] rounded-[6px] bg-[var(--bg-alt)]" />
          <div className="h-12" />
        </div>
      )}
    </div>
  );
});

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

export const extractImageToken = (url?: string): string => {
  if (!url) return '';
  const unsplashMatch = url.match(/photo-([a-zA-Z0-9-]+)/);
  if (unsplashMatch) return unsplashMatch[1];
  try {
    const parsed = new URL(url, 'https://atelier.local');
    return parsed.pathname.toLowerCase();
  } catch {
    return url.split('?')[0].toLowerCase();
  }
};

const normalizeImgUrl = (url?: string): string => {
  if (!url) return '';
  let target = url.trim();
  if (target.includes('images.unsplash.com') && !target.includes('fm=webp')) {
    target += target.includes('?') ? '&fm=webp' : '?fm=webp';
  }
  return target;
};

export const ProductCarouselSection: React.FC<ProductCarouselSectionProps> = ({
  id,
  titleLines,
  subtitle,
  sortMode = 'newest',
  layout = 'carousel',
  viewAllLink,
  viewAllLabel,
}) => {
  const isGrid = layout === 'grid';
  const [rawProducts, setRawProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [retryCount, setRetryCount] = useState(0);

  const trackRef = useRef<HTMLDivElement>(null);
  const [canScrollPrev, setCanScrollPrev] = useState(false);
  const [canScrollNext, setCanScrollNext] = useState(true);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError(false);

    if (sortMode === 'recommended') {
      recommendationsApi
        .getHomeFeed(HOME_NEW_ARRIVALS_LIMIT)
        .then((res: any) => {
          if (!active) return;
          const rawList = res?.data?.products || res?.products || [];
          const adapted = Array.isArray(rawList)
            ? rawList.map(adaptBackendProduct).filter((p: Product) => p && p.id)
            : [];
          setRawProducts(adapted.slice(0, HOME_NEW_ARRIVALS_LIMIT));
          setLoading(false);
        })
        .catch(() => {
          if (!active) return;
          setRawProducts([]);
          setLoadError(true);
          setLoading(false);
        });
      return () => {
        active = false;
      };
    }

    const apiSort = sortMode === 'newest' ? 'newest' : 'popular';

    productsApi
      .getProducts({
        sort: apiSort,
        // Fetch a slightly larger pool so that, after excluding products already shown in other sections,
        // the carousel still ends up with HOME_NEW_ARRIVALS_LIMIT (20) items.
        limit: HOME_NEW_ARRIVALS_LIMIT + 10,
        onlyInStock: true,
      })
      .then((res: any) => {
        if (!active) return;
        const rawList = res?.data?.products || res?.data?.items || res?.data || [];
        const adapted = Array.isArray(rawList)
          ? rawList.map(adaptBackendProduct).filter((p: Product) => p && p.id)
          : [];


        setRawProducts(adapted);
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setRawProducts([]);
        setLoadError(true);
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [sortMode, retryCount]);

  const products = useMemo(() => {
    const usedImages = new Set<string>();

    const isImageBlocked = (imgUrl: string): boolean => {
      const token = extractImageToken(imgUrl);
      return !token || usedImages.has(token);
    };

    const seenProducts = new Set<string>();
    const result: Array<Product & { resolvedImage: string; fallbackImage: string }> = [];

    const runPass = () => {
    for (const p of rawProducts) {
      const idKey = String(p.id || '').toLowerCase().trim();
      const slugKey = String(p.slug || '').toLowerCase().trim();
      const nameKey = String(p.name || '').toLowerCase().trim();

      if (
        (idKey && seenProducts.has(idKey)) ||
        (slugKey && seenProducts.has(slugKey)) ||
        (nameKey && seenProducts.has(nameKey))
      ) {
        continue;
      }

      const candidates = [
        p.featuredImage,
        ...(p.galleryImages || []),
        ...(p.variants?.flatMap((v) => v.images || []) || []),
      ]
        .map(normalizeImgUrl)
        .filter(Boolean);

      const chosenImg = candidates.find((c) => !isImageBlocked(c)) || candidates[0] || '';

      if (idKey) seenProducts.add(idKey);
      if (slugKey) seenProducts.add(slugKey);
      if (nameKey) seenProducts.add(nameKey);
      if (chosenImg) usedImages.add(extractImageToken(chosenImg));

      result.push({
        ...p,
        resolvedImage: chosenImg,
        fallbackImage: '',
      });

      if (result.length >= HOME_NEW_ARRIVALS_LIMIT) break;
    }
    };

    runPass();

    return result;
  }, [rawProducts]);

  // 70ms Stagger entrance on visible batch of product cards (capped at 6 so off-screen cards stay responsive)
  useEffect(() => {
    if (loading || products.length === 0 || typeof window === 'undefined' || !trackRef.current) {
      return;
    }
    if (window.matchMedia(REDUCED_MOTION_QUERY).matches) return;

    let disposed = false;
    let observer: IntersectionObserver | null = null;
    let cancelSettle: (() => void) | null = null;
    let revertCtx: (() => void) | null = null;
    let failsafeTimer: number | null = null;

    void import('gsap').then((gsapMod) => {
      if (disposed || !trackRef.current) return;
      const gsap = gsapMod.gsap || gsapMod.default;
      const el = trackRef.current;

      const ctx = gsap.context(() => {
        const allCards = Array.from(el.querySelectorAll('.av-product-stagger-card'));
        const cards = allCards.slice(0, 6);
        if (cards.length === 0) return;

        const playCards = () => {
          if (failsafeTimer !== null) {
            window.clearTimeout(failsafeTimer);
            failsafeTimer = null;
          }
          gsap.to(cards, {
            autoAlpha: 1,
            y: 0,
            duration: 0.65,
            stagger: 0.07,
            ease: 'power3.out',
            overwrite: true,
          });
          cancelSettle = ensureGsapSettle(gsap, 1080);
        };

        const rect = el.getBoundingClientRect();
        if (rect.bottom < 0) {
          gsap.set(cards, { autoAlpha: 1, y: 0 });
          return;
        }

        gsap.set(cards, { autoAlpha: 0, y: 24 });
        if (rect.top < window.innerHeight * 0.96) {
          playCards();
          return;
        }

        observer = new IntersectionObserver(
          ([entry]) => {
            if (entry.isIntersecting) {
              observer?.disconnect();
              observer = null;
              playCards();
            }
          },
          { threshold: 0.04, rootMargin: '0px 0px -3% 0px' }
        );
        observer.observe(el);

        failsafeTimer = window.setTimeout(() => {
          if (!trackRef.current) return;
          const cur = trackRef.current.getBoundingClientRect();
          if (cur.top < window.innerHeight * 1.15) {
            observer?.disconnect();
            observer = null;
            playCards();
          }
        }, 1800);
      }, trackRef);

      revertCtx = () => ctx.revert();
    }, () => {});

    return () => {
      disposed = true;
      observer?.disconnect();
      if (failsafeTimer !== null) window.clearTimeout(failsafeTimer);
      cancelSettle?.();
      revertCtx?.();
    };
  }, [loading, products.length]);

  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;
    let frame = 0;
    let offsets: number[] = [];
    let width = 0;
    let maxScroll = 0;
    const update = () => {
      frame = 0;
      const left = el.scrollLeft;
      setCanScrollPrev(left > 10);
      setCanScrollNext(left < maxScroll - 10);
      const visible = offsets.filter((offset) => offset < left + width - 8).length;
      setProgress(offsets.length ? Math.max(1, visible) / offsets.length : 0);
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    const measure = () => {
      width = el.clientWidth;
      maxScroll = el.scrollWidth - width;
      const first = (el.firstElementChild as HTMLElement | null)?.offsetLeft ?? 0;
      offsets = Array.from(el.children, (card) => (card as HTMLElement).offsetLeft - first);
      schedule();
    };
    measure();
    el.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', measure);
    return () => {
      cancelAnimationFrame(frame);
      el.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', measure);
    };
  }, [loading, products.length]);

  const handleScroll = (direction: 'prev' | 'next') => {
    const el = trackRef.current;
    if (!el) return;
    const scrollAmount = el.clientWidth * 0.76;
    el.scrollBy({
      left: direction === 'next' ? scrollAmount : -scrollAmount,
      behavior: 'smooth',
    });
  };

  return (
    <section
      id={id}
      data-testid={`section-${id}`}
      aria-labelledby={`${id}-heading`}
      className="w-full py-24 lg:py-[140px] bg-[var(--bg-page)] text-[var(--text-primary)]"
    >
      <div className="max-w-[1360px] mx-auto px-6 sm:px-8 lg:px-12">
        {/* Section Header: 1-line Masked Title + 1-line Description + CTA & Nav aligned */}
        <div className="section-header mb-12 lg:mb-16">
          <div className="section-header-copy space-y-2.5">
            <MaskHeading
              as="h2"
              id={`${id}-heading`}
              lines={[titleLines.join(' ')]}
              className="section-title font-serif font-light text-[var(--text-heading)]"
            />
            <p className="section-subtitle font-sans text-[15px] lg:text-base text-[var(--text-secondary)] leading-[1.6] font-normal">
              {subtitle}
            </p>
          </div>

          <div className="section-header-actions">
            <MagneticLink to={viewAllLink} variant="outline-dark">
              <span>{viewAllLabel}</span>
              <ArrowUpRight className="w-4 h-4 stroke-[1.5]" />
            </MagneticLink>

            {!isGrid && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleScroll('prev')}
                  disabled={!canScrollPrev}
                  aria-label="Sản phẩm trước"
                  className={`w-11 h-11 rounded-full border border-[var(--border)] bg-[var(--bg-card)] flex items-center justify-center transition-colors duration-200 ${
                    canScrollPrev
                      ? 'text-[var(--text-heading)] hover:bg-[var(--bg-sage-tint)] hover:border-[var(--color-sage-fresh)] cursor-pointer'
                      : 'text-[var(--text-muted)]/35 cursor-not-allowed'
                  }`}
                >
                  <ArrowLeft className="w-4 h-4 stroke-[1.5]" />
                </button>
                <button
                  type="button"
                  onClick={() => handleScroll('next')}
                  disabled={!canScrollNext}
                  aria-label="Sản phẩm kế tiếp"
                  className={`w-11 h-11 rounded-full border border-[var(--border)] bg-[var(--bg-card)] flex items-center justify-center transition-colors duration-200 ${
                    canScrollNext
                      ? 'text-[var(--text-heading)] hover:bg-[var(--bg-sage-tint)] hover:border-[var(--color-sage-fresh)] cursor-pointer'
                      : 'text-[var(--text-muted)]/35 cursor-not-allowed'
                  }`}
                >
                  <ArrowRight className="w-4 h-4 stroke-[1.5]" />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Unified Editorial Product Grid or Horizontal Track */}
        {loadError ? (
          <ErrorState
            title="Không thể tải sản phẩm"
            message="Danh sách sản phẩm hiện chưa tải được từ máy chủ."
            onRetry={() => setRetryCount((c) => c + 1)}
          />
        ) : !loading && products.length === 0 ? (
          <EmptyState
            title="Chưa có sản phẩm."
            description="Danh mục sản phẩm hiện đang trống. Quản trị viên có thể thêm sản phẩm mới từ trang quản trị."
          />
        ) : isGrid ? (
          <div
            ref={trackRef}
            className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5 sm:gap-6 lg:gap-8"
          >
            {loading
              ? Array.from({ length: 8 }).map((_, idx) => (
                  <ProductCardSkeleton key={`skeleton-${idx}`} />
                ))
              : products.map((product, idx) => (
                  <div key={product.id} className="av-product-stagger-card">
                    <ProductCard
                      product={{ ...product, featuredImage: product.resolvedImage }}
                      priority={idx < 4}
                      fallbackImage={product.fallbackImage}
                      scrollIndex={idx}
                      enableScrollImages={false}
                    />
                  </div>
                ))}
          </div>
        ) : (
          <div
            ref={trackRef}
            className="flex gap-6 lg:gap-8 overflow-x-auto scrollbar-none snap-x snap-mandatory touch-pan-x overscroll-x-contain"
          >
            {loading
              ? Array.from({ length: 4 }).map((_, idx) => (
                  <ProductCardSkeleton
                    key={`skeleton-${idx}`}
                    className="w-[74vw] sm:w-[calc(50%-12px)] lg:w-[calc(25%-24px)] min-w-[240px] shrink-0 snap-start"
                  />
                ))
              : products.map((product, idx) => (
                  <LazyCarouselCard key={product.id} product={product} index={idx} scrollRoot={trackRef} />
                ))}
          </div>
        )}
        {!isGrid && !loading && products.length > 0 && (
          <div className="mt-8 h-px bg-[var(--border)] overflow-hidden" aria-label={`Tiến trình carousel ${Math.round(progress * 100)}%`}>
            <div className="h-full bg-[var(--accent)] origin-left" style={{ transform: `scaleX(${Math.max(1 / products.length, progress)})` }} />
          </div>
        )}
      </div>
    </section>
  );
};
