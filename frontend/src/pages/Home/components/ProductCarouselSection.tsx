import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, ArrowUpRight } from 'lucide-react';
import { productsApi, recommendationsApi } from '../../../shared/api';
import { Product } from '../../../shared/types';
import { adaptBackendProduct } from '../../../shared/utils/productAdapter';
import { PRODUCTS } from '../../../shared/data/products';
import { ProductCard, ProductCardSkeleton } from '../../../shared/components/ProductCard';
import { MagneticLink, MaskHeading, ensureGsapSettle } from '../../../shared/motion';
import { HOME_NEW_ARRIVALS_LIMIT } from '../../../shared/config/product.config';

export interface ProductCarouselSectionProps {
  id: string;
  titleLines: string[];
  subtitle: string;
  sortMode?: 'newest' | 'bestseller' | 'recommended';
  viewAllLink: string;
  viewAllLabel: string;
  excludeProductKeys?: string[];
  excludeImageKeys?: string[];
}

const LazyCarouselCard: React.FC<{
  product: Product & { resolvedImage: string; fallbackImage: string };
  index: number;
  scrollRoot: React.RefObject<HTMLDivElement | null>;
}> = ({ product, index, scrollRoot }) => {
  const shellRef = useRef<HTMLDivElement>(null);
  const [isNear, setIsNear] = useState(index < 4);
  const [isVisible, setIsVisible] = useState(index < 4);

  useEffect(() => {
    const element = shellRef.current;
    if (!element || typeof IntersectionObserver === 'undefined') {
      setIsNear(true); setIsVisible(true); return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      setIsNear(entry.isIntersecting);
      setIsVisible(entry.intersectionRatio >= 0.35);
    }, { root: scrollRoot.current, rootMargin: '0px 75% 0px 75%', threshold: [0, 0.35] });
    observer.observe(element);
    return () => observer.disconnect();
  }, [scrollRoot]);

  return (
    <div ref={shellRef} className="av-product-stagger-card w-[74vw] sm:w-[calc(50%-12px)] lg:w-[calc(25%-24px)] min-w-[240px] shrink-0 snap-start">
      {isNear ? (
        <ProductCard
          product={{ ...product, featuredImage: product.resolvedImage }}
          priority={index === 0}
          fallbackImage={product.fallbackImage}
          scrollIndex={index}
          enableScrollImages={isVisible}
        />
      ) : <ProductCardSkeleton />}
    </div>
  );
};

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

const FALLBACK_POOL = [
  'https://images.unsplash.com/photo-1502716119720-b23a93e5fe1b?auto=format&fit=crop&fm=webp&w=800&q=85',
  'https://images.unsplash.com/photo-1515372039744-b8f02a3ae446?auto=format&fit=crop&fm=webp&w=800&q=85',
  'https://images.unsplash.com/photo-1572804013309-59a88b7e92f1?auto=format&fit=crop&fm=webp&w=800&q=85',
  'https://images.unsplash.com/photo-1617137984095-74e4e5e3613f?auto=format&fit=crop&fm=webp&w=800&q=85',
  'https://images.unsplash.com/photo-1590874103328-eac38a683ce7?auto=format&fit=crop&fm=webp&w=800&q=85',
  'https://images.unsplash.com/photo-1584917865442-de89df76afd3?auto=format&fit=crop&fm=webp&w=800&q=85',
  'https://images.unsplash.com/photo-1608256246200-53e635b5b65f?auto=format&fit=crop&fm=webp&w=800&q=85',
  'https://images.unsplash.com/photo-1485230895905-ec40ba36b9bc?auto=format&fit=crop&fm=webp&w=800&q=85',
  'https://images.unsplash.com/photo-1516257984-b1b4d707412e?auto=format&fit=crop&fm=webp&w=800&q=85',
  'https://images.unsplash.com/photo-1511499767150-a48a237f0083?auto=format&fit=crop&fm=webp&w=800&q=85',
  'https://images.unsplash.com/photo-1614676471928-2ed0ad1061a4?auto=format&fit=crop&fm=webp&w=800&q=85',
  'https://images.unsplash.com/photo-1520639888713-7851133b1ed0?auto=format&fit=crop&fm=webp&w=800&q=85',
];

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
  viewAllLink,
  viewAllLabel,
  excludeProductKeys = [],
  excludeImageKeys = [],
}) => {
  const [rawProducts, setRawProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  const trackRef = useRef<HTMLDivElement>(null);
  const [canScrollPrev, setCanScrollPrev] = useState(false);
  const [canScrollNext, setCanScrollNext] = useState(true);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);

    if (sortMode === 'recommended') {
      recommendationsApi
        .getHomeFeed(HOME_NEW_ARRIVALS_LIMIT)
        .then((res: any) => {
          if (!active) return;
          const rawList = res?.data?.products || res?.products || [];
          const adapted = Array.isArray(rawList)
            ? rawList.map(adaptBackendProduct).filter((p: Product) => p && p.id)
            : [];
          if (adapted.length > 0) {
            setRawProducts(adapted.slice(0, HOME_NEW_ARRIVALS_LIMIT));
          } else {
            const luxuryNew = PRODUCTS.filter((p) => p.isNewArrival).slice(0, 10);
            const seen = new Set(luxuryNew.map((p) => p.id));
            const best = [...PRODUCTS]
              .sort((a, b) => (b.soldCount || 0) - (a.soldCount || 0))
              .filter((p) => !seen.has(p.id))
              .slice(0, 10);
            setRawProducts([...luxuryNew, ...best].slice(0, HOME_NEW_ARRIVALS_LIMIT));
          }
          setLoading(false);
        })
        .catch(() => {
          if (!active) return;
          const luxuryNew = PRODUCTS.filter((p) => p.isNewArrival).slice(0, 10);
          const seen = new Set(luxuryNew.map((p) => p.id));
          const best = [...PRODUCTS]
            .sort((a, b) => (b.soldCount || 0) - (a.soldCount || 0))
            .filter((p) => !seen.has(p.id))
            .slice(0, 10);
          setRawProducts([...luxuryNew, ...best].slice(0, HOME_NEW_ARRIVALS_LIMIT));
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
        const luxuryNew = PRODUCTS.filter((p) => p.isNewArrival);
        const luxuryRest = PRODUCTS.filter((p) => !p.isNewArrival);
        setRawProducts([...luxuryNew, ...luxuryRest].slice(0, HOME_NEW_ARRIVALS_LIMIT));
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [sortMode]);

  const products = useMemo(() => {
    const blockedProducts = new Set(
      excludeProductKeys.filter(Boolean).map((k) => k.toLowerCase().trim())
    );
    const usedImages = new Set<string>();

    // Exclusions from other sections are intentionally NOT applied: always show the full set of newest products.
    const strict = false;
    const isImageBlocked = (imgUrl: string): boolean => {
      const token = extractImageToken(imgUrl);
      if (!token) return true;
      if (usedImages.has(token)) return true;
      if (!strict) return false;
      return excludeImageKeys.some((blocked) => blocked && (token.includes(blocked) || blocked.includes(token)));
    };

    const seenProducts = new Set<string>();
    const result: Array<Product & { resolvedImage: string; fallbackImage: string }> = [];
    let fallbackIdx = 0;

    const nextUniqueFallback = (): string => {
      while (fallbackIdx < FALLBACK_POOL.length) {
        const candidateFallback = FALLBACK_POOL[fallbackIdx++];
        if (!isImageBlocked(candidateFallback)) {
          usedImages.add(extractImageToken(candidateFallback));
          return candidateFallback;
        }
      }
      return FALLBACK_POOL[0];
    };

    const runPass = () => {
    for (const p of rawProducts) {
      const idKey = String(p.id || '').toLowerCase().trim();
      const slugKey = String(p.slug || '').toLowerCase().trim();
      const nameKey = String(p.name || '').toLowerCase().trim();

      if (
        (idKey && (seenProducts.has(idKey) || (strict && blockedProducts.has(idKey)))) ||
        (slugKey && (seenProducts.has(slugKey) || (strict && blockedProducts.has(slugKey)))) ||
        (nameKey && (seenProducts.has(nameKey) || (strict && blockedProducts.has(nameKey))))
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

      const dedicatedFallback = nextUniqueFallback();
      const chosenImg = candidates.find((c) => !isImageBlocked(c)) || dedicatedFallback;

      if (!chosenImg) continue;

      if (idKey) seenProducts.add(idKey);
      if (slugKey) seenProducts.add(slugKey);
      if (nameKey) seenProducts.add(nameKey);
      usedImages.add(extractImageToken(chosenImg));

      result.push({
        ...p,
        resolvedImage: chosenImg,
        fallbackImage: dedicatedFallback,
      });

      if (result.length >= HOME_NEW_ARRIVALS_LIMIT) break;
    }
    };

    runPass();

    return result;
  }, [rawProducts, excludeProductKeys, excludeImageKeys]);

  // 100ms Stagger entrance on product cards when scrolled into view
  useEffect(() => {
    if (loading || products.length === 0 || typeof window === 'undefined' || !trackRef.current) {
      return;
    }
    if (window.matchMedia(REDUCED_MOTION_QUERY).matches) return;

    let disposed = false;
    let observer: IntersectionObserver | null = null;
    let cancelSettle: (() => void) | null = null;
    let revertCtx: (() => void) | null = null;

    void import('gsap').then((gsapMod) => {
      if (disposed || !trackRef.current) return;
      const gsap = gsapMod.gsap || gsapMod.default;
      const el = trackRef.current;

      const ctx = gsap.context(() => {
        const cards = el.querySelectorAll('.av-product-stagger-card');
        if (!cards || cards.length === 0) return;

        const playCards = () => {
          gsap.to(cards, {
            autoAlpha: 1,
            y: 0,
            duration: 0.72,
            stagger: 0.1,
            ease: 'power3.out',
            overwrite: true,
          });
          cancelSettle = ensureGsapSettle(gsap, 1250);
        };

        const rect = el.getBoundingClientRect();
        if (rect.bottom < 0) {
          gsap.set(cards, { autoAlpha: 1, y: 0 });
          return;
        }

        gsap.set(cards, { autoAlpha: 0, y: 24 });
        if (rect.top < window.innerHeight * 0.95) {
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
      }, trackRef);

      revertCtx = () => ctx.revert();
    });

    return () => {
      disposed = true;
      observer?.disconnect();
      cancelSettle?.();
      revertCtx?.();
    };
  }, [loading, products.length]);

  const checkScrollState = () => {
    const el = trackRef.current;
    if (!el) return;
    const { scrollLeft, scrollWidth, clientWidth } = el;
    setCanScrollPrev(scrollLeft > 10);
    setCanScrollNext(scrollLeft < scrollWidth - clientWidth - 10);
    const cards = Array.from(el.children) as HTMLElement[];
    const visibleRight = scrollLeft + clientWidth;
    const lastVisibleIndex = cards.reduce(
      (last, card, index) => card.offsetLeft < visibleRight - 8 ? index : last,
      0
    );
    setProgress(cards.length ? (lastVisibleIndex + 1) / cards.length : 0);
  };

  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;
    checkScrollState();
    el.addEventListener('scroll', checkScrollState, { passive: true });
    window.addEventListener('resize', checkScrollState);
    return () => {
      el.removeEventListener('scroll', checkScrollState);
      window.removeEventListener('resize', checkScrollState);
    };
  }, [products]);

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
      className="w-full py-24 lg:py-[140px] bg-[#FAF8F3] text-[#1A1A17]"
    >
      <div className="max-w-[1360px] mx-auto px-6 sm:px-8 lg:px-12">
        {/* Section Header: 1-line Masked Title + 1-line Description + CTA & Nav aligned */}
        <div className="section-header mb-12 lg:mb-16">
          <div className="section-header-copy space-y-2.5">
            <MaskHeading
              as="h2"
              id={`${id}-heading`}
              lines={[titleLines.join(' ')]}
              className="section-title font-serif font-light text-[#1A1A17]"
            />
            <p className="section-subtitle font-sans text-[15px] lg:text-base text-[#6E685F] leading-[1.6] font-normal">
              {subtitle}
            </p>
          </div>

          <div className="section-header-actions">
            <MagneticLink to={viewAllLink} variant="outline-dark">
              <span>{viewAllLabel}</span>
              <ArrowUpRight className="w-4 h-4 stroke-[1.5]" />
            </MagneticLink>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleScroll('prev')}
                disabled={!canScrollPrev}
                aria-label="Sản phẩm trước"
                className={`w-11 h-11 rounded-full border border-[#DFD9CC] flex items-center justify-center transition-opacity duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  canScrollPrev
                    ? 'text-[#1A1A17] hover:opacity-70 cursor-pointer'
                    : 'text-[#6E685F]/35 cursor-not-allowed'
                }`}
              >
                <ArrowLeft className="w-4 h-4 stroke-[1.5]" />
              </button>
              <button
                type="button"
                onClick={() => handleScroll('next')}
                disabled={!canScrollNext}
                aria-label="Sản phẩm kế tiếp"
                className={`w-11 h-11 rounded-full border border-[#DFD9CC] flex items-center justify-center transition-opacity duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  canScrollNext
                    ? 'text-[#1A1A17] hover:opacity-70 cursor-pointer'
                    : 'text-[#6E685F]/35 cursor-not-allowed'
                }`}
              >
                <ArrowRight className="w-4 h-4 stroke-[1.5]" />
              </button>
            </div>
          </div>
        </div>

        {/* Unified Editorial Horizontal Product Track */}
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
        {!loading && products.length > 0 && (
          <div className="mt-8 h-px bg-[#DFD9CC] overflow-hidden" aria-label={`Tiến trình carousel ${Math.round(progress * 100)}%`}>
            <div className="h-full bg-[#7B5F13] origin-left" style={{ transform: `scaleX(${Math.max(1 / products.length, progress)})` }} />
          </div>
        )}
      </div>
    </section>
  );
};
