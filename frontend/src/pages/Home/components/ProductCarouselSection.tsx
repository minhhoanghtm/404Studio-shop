import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, ArrowUpRight } from 'lucide-react';
import { productsApi } from '../../../shared/api';
import { Product } from '../../../shared/types';
import { adaptBackendProduct } from '../../../shared/utils/productAdapter';
import { formatCurrency } from '../../../shared/utils/formatters';
import { PRODUCTS } from '../../../shared/data/products';
import { MagneticLink, MaskHeading, ensureGsapSettle } from '../../../shared/motion';

export interface ProductCarouselSectionProps {
  id: string;
  titleLines: string[];
  subtitle: string;
  sortMode?: 'newest' | 'bestseller';
  viewAllLink: string;
  viewAllLabel: string;
  excludeProductKeys?: string[];
  excludeImageKeys?: string[];
}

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

  useEffect(() => {
    let active = true;
    setLoading(true);

    const apiSort = sortMode === 'newest' ? 'newest' : 'popular';

    productsApi
      .getProducts({
        sort: apiSort,
        limit: 16,
      })
      .then((res: any) => {
        if (!active) return;
        const rawList = res?.data?.products || res?.data?.items || res?.data || [];
        const adapted = Array.isArray(rawList)
          ? rawList.map(adaptBackendProduct).filter((p: Product) => p && p.id)
          : [];

        const luxuryNew = PRODUCTS.filter((p) => p.isNewArrival);
        const luxuryRest = PRODUCTS.filter((p) => !p.isNewArrival);
        const combined =
          adapted.length > 0
            ? [...adapted, ...luxuryNew, ...luxuryRest]
            : [...luxuryNew, ...luxuryRest];

        setRawProducts(combined);
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        const luxuryNew = PRODUCTS.filter((p) => p.isNewArrival);
        const luxuryRest = PRODUCTS.filter((p) => !p.isNewArrival);
        setRawProducts([...luxuryNew, ...luxuryRest]);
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

    const isImageBlocked = (imgUrl: string): boolean => {
      const token = extractImageToken(imgUrl);
      if (!token) return true;
      if (usedImages.has(token)) return true;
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

    for (const p of rawProducts) {
      const idKey = String(p.id || '').toLowerCase().trim();
      const slugKey = String(p.slug || '').toLowerCase().trim();
      const nameKey = String(p.name || '').toLowerCase().trim();

      if (
        (idKey && (seenProducts.has(idKey) || blockedProducts.has(idKey))) ||
        (slugKey && (seenProducts.has(slugKey) || blockedProducts.has(slugKey))) ||
        (nameKey && (seenProducts.has(nameKey) || blockedProducts.has(nameKey)))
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

      if (result.length >= 8) break;
    }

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
        {/* Section Header: 1 Masked Title (<=6 words) + 1 Description (<=12 words) + 1 Magnetic Button */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12 lg:mb-16">
          <div className="space-y-3 max-w-xl">
            <MaskHeading
              as="h2"
              id={`${id}-heading`}
              lines={titleLines}
              className="font-serif font-light text-[clamp(2.25rem,3.8vw,3.5rem)] leading-[1.06] tracking-[-0.02em] text-[#1A1A17]"
            />
            <p className="font-sans text-[15px] lg:text-base text-[#6E685F] leading-[1.6] font-normal">
              {subtitle}
            </p>
          </div>

          <div className="flex items-center gap-4 self-start md:self-end shrink-0">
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

        {/* Frameless Horizontal Product Track: Stagger 100ms + Hover Zoom 1.04 + Only Image + Name + Price */}
        <div
          ref={trackRef}
          className="flex gap-6 lg:gap-8 overflow-x-auto scrollbar-none snap-x snap-mandatory touch-pan-x overscroll-x-contain"
        >
          {loading
            ? Array.from({ length: 4 }).map((_, idx) => (
                <div
                  key={`skeleton-${idx}`}
                  className="w-[74vw] sm:w-[calc(50%-12px)] lg:w-[calc(25%-24px)] min-w-[240px] shrink-0 snap-start space-y-4 animate-pulse"
                >
                  <div className="aspect-[3/4] bg-[#EFECE4]" />
                  <div className="space-y-2">
                    <div className="h-4 bg-[#EFECE4] w-3/4" />
                    <div className="h-3.5 bg-[#EFECE4] w-1/3" />
                  </div>
                </div>
              ))
            : products.map((product) => (
                <FramelessProductCard
                  key={product.id}
                  product={product}
                  imageUrl={product.resolvedImage}
                  fallbackUrl={product.fallbackImage}
                />
              ))}
        </div>
      </div>
    </section>
  );
};

interface FramelessProductCardProps {
  product: Product;
  imageUrl: string;
  fallbackUrl: string;
}

const FramelessProductCard: React.FC<FramelessProductCardProps> = ({
  product,
  imageUrl,
  fallbackUrl,
}) => {
  const [imgSrc, setImgSrc] = useState(imageUrl);

  useEffect(() => {
    setImgSrc(imageUrl);
  }, [imageUrl]);

  return (
    <article className="av-product-stagger-card av-hover-zoom-card w-[74vw] sm:w-[calc(50%-12px)] lg:w-[calc(25%-24px)] min-w-[240px] shrink-0 snap-start will-change-transform">
      <Link to={`/products/${product.slug}`} className="block space-y-4">
        <div className="relative aspect-[3/4] overflow-hidden bg-[#EFECE4]">
          <div className="w-full h-full av-hover-zoom-target">
            <img
              src={imgSrc}
              alt={product.name}
              width={600}
              height={800}
              loading="lazy"
              decoding="async"
              onError={() => {
                if (imgSrc !== fallbackUrl) setImgSrc(fallbackUrl);
              }}
              className="w-full h-full object-cover"
            />
          </div>
        </div>

        <div className="space-y-1">
          <h3 className="font-sans text-[15px] lg:text-base font-normal text-[#1A1A17] line-clamp-1 leading-snug">
            {product.name}
          </h3>
          <p className="font-sans text-[14px] font-normal text-[#6E685F] av-num-tabular">
            {formatCurrency(product.price)}
          </p>
        </div>
      </Link>
    </article>
  );
};
