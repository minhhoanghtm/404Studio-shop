import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ChevronLeft, ChevronRight, Sparkles } from 'lucide-react';
import { Product } from '@/shared/types';
import { productsApi } from '@/shared/api';
import { adaptBackendProduct } from '@/shared/utils/productAdapter';
import { PRODUCTS } from '@/shared/data/products';
import { ProductCard, ProductCardSkeleton } from '@/shared/components/ProductCard';
import { useBehaviorTracking } from '@/shared/tracking/useBehaviorTracking';
import { useConsentStore } from '@/shared/consent';

interface ProductRecommendationsSectionProps {
  currentProduct: Product;
}

const MAX_ITEMS = 10;
const MIN_VISIBLE_ITEMS = 4;
const API_TIMEOUT_MS = 800;

function buildClientGuestFallback(currentProduct: Product): Product[] {
  const curPrice = Number(currentProduct.price) || 0;
  const candidates = PRODUCTS.filter(
    (p) => p.id !== currentProduct.id && p.inStock !== false
  );
  const scored = candidates
    .map((p) => {
      let score = 0;
      if (p.category === currentProduct.category) score += 3;
      if (p.subCategory && p.subCategory === currentProduct.subCategory) score += 2;
      if (curPrice > 0 && p.price > 0 && Math.abs(p.price - curPrice) / curPrice <= 0.4) {
        score += 1.5;
      }
      score += (p.rating || 0) * 0.2 + Math.min((p.reviewCount || 0) / 50, 1);
      return { p, score };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_ITEMS)
    .map((entry) => entry.p);
  return scored;
}

export const ProductRecommendationsSection: React.FC<ProductRecommendationsSectionProps> = ({
  currentProduct,
}) => {
  const sectionRef = useRef<HTMLElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);

  const [shouldFetch, setShouldFetch] = useState(false);
  const [hasEntered, setHasEntered] = useState(false);
  const [loading, setLoading] = useState(false);
  const [fetchedOnce, setFetchedOnce] = useState(false);
  const [products, setProducts] = useState<Product[]>([]);
  const [scrollProgress, setScrollProgress] = useState(0);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(true);
  const [reducedMotion, setReducedMotion] = useState(false);

  const { trackRecommendationClick } = useBehaviorTracking();
  const hasPersonalization = useConsentStore(
    (state) => Boolean(state.consentRecord?.categories?.personalization)
  );

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  // Reset when switching products
  useEffect(() => {
    setProducts([]);
    setFetchedOnce(false);
    setLoading(false);
    setScrollProgress(0);
  }, [currentProduct.id]);

  // Lazy trigger ~1 viewport before section enters screen + reveal trigger
  useEffect(() => {
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setShouldFetch(true);
      setHasEntered(true);
      return;
    }

    const fetchObserver = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setShouldFetch(true);
          fetchObserver.disconnect();
        }
      },
      { rootMargin: '100% 0px' }
    );
    fetchObserver.observe(el);

    const revealObserver = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setHasEntered(true);
          revealObserver.disconnect();
        }
      },
      { threshold: 0.08 }
    );
    revealObserver.observe(el);

    return () => {
      fetchObserver.disconnect();
      revealObserver.disconnect();
    };
  }, [currentProduct.id]);

  useEffect(() => {
    if (!shouldFetch) return;
    let active = true;
    setLoading(true);

    const loadRecommendations = async () => {
      try {
        const res = await Promise.race([
          productsApi.getProductRecommendations(currentProduct.id, MAX_ITEMS),
          new Promise<never>((_, reject) =>
            window.setTimeout(() => reject(new Error('REC_TIMEOUT')), API_TIMEOUT_MS)
          ),
        ]);
        const payload = (res as any)?.data || res;
        const rawList = Array.isArray(payload?.products) ? payload.products : [];
        const adapted = rawList
          .map(adaptBackendProduct)
          .filter((item: Product) => item?.id && item.id !== currentProduct.id && item.inStock !== false)
          .slice(0, MAX_ITEMS);

        if (!active) return;
        if (adapted.length >= MIN_VISIBLE_ITEMS) {
          setProducts(adapted);
        } else {
          setProducts([]);
        }
      } catch {
        // Timeout (>800ms) or network error: fallback to guest category/best-seller mode
        try {
          const fallbackRes = await productsApi.getProducts({
            category: currentProduct.category,
            limit: MAX_ITEMS + 2,
            onlyInStock: true,
            sort: 'popular',
          });
          const raw = (fallbackRes as any)?.data?.products || [];
          const adapted = raw
            .map(adaptBackendProduct)
            .filter((item: Product) => item?.id && item.id !== currentProduct.id && item.inStock !== false)
            .slice(0, MAX_ITEMS);
          if (active) {
            setProducts(adapted.length >= MIN_VISIBLE_ITEMS ? adapted : buildClientGuestFallback(currentProduct));
          }
        } catch {
          if (active) {
            const local = buildClientGuestFallback(currentProduct);
            setProducts(local.length >= MIN_VISIBLE_ITEMS ? local : []);
          }
        }
      } finally {
        if (active) {
          setLoading(false);
          setFetchedOnce(true);
        }
      }
    };

    void loadRecommendations();
    return () => {
      active = false;
    };
  }, [shouldFetch, currentProduct.id, currentProduct.category, hasPersonalization]);

  const updateScrollState = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    const current = Math.max(0, el.scrollLeft);
    setCanScrollLeft(current > 4);
    setCanScrollRight(maxScroll > 4 && current < maxScroll - 4);
    setScrollProgress(maxScroll > 0 ? Math.min(1, current / maxScroll) : 1);
  }, []);

  useEffect(() => {
    updateScrollState();
  }, [products, updateScrollState]);

  const scrollByStep = (direction: -1 | 1) => {
    const el = trackRef.current;
    if (!el) return;
    const step = Math.max(260, el.clientWidth * 0.78);
    el.scrollBy({
      left: direction * step,
      behavior: reducedMotion ? 'auto' : 'smooth',
    });
  };

  if (fetchedOnce && !loading && products.length < MIN_VISIBLE_ITEMS) {
    return null;
  }

  return (
    <section
      ref={sectionRef}
      id="product-recommendations-section"
      data-testid="product-recommendations-section"
      aria-labelledby="product-recommendations-heading"
      className="w-full overflow-x-hidden bg-[var(--bg-page)] border-t border-[var(--border)] transition-colors duration-300"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-16 space-y-8">
        {/* Header: 1-line serif title + subtitle + controls on same row */}
        <div className="section-header pb-6 border-b border-[var(--border)]/80">
          <div className="section-header-copy space-y-2">
            <div className="inline-flex items-center gap-2 text-[11px] font-mono uppercase tracking-[0.22em] text-[var(--accent)] font-semibold">
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              <span>TUYỂN CHỌN CHO BẠN</span>
            </div>
            <h2
              id="product-recommendations-heading"
              className="section-title font-serif text-[var(--text-primary)]"
              style={{
                opacity: hasEntered ? 1 : 0,
                transform: hasEntered || reducedMotion ? 'translateY(0)' : 'translateY(12px)',
                transition: reducedMotion
                  ? 'opacity 280ms ease'
                  : 'opacity 520ms cubic-bezier(0.22,1,0.36,1), transform 520ms cubic-bezier(0.22,1,0.36,1)',
              }}
            >
              Sản phẩm bạn có thể thích
            </h2>
            <p className="section-subtitle text-sm text-[var(--text-secondary)]">
              Gợi ý theo phong cách của bạn
            </p>
          </div>

          <div className="section-header-actions flex items-center gap-3">
            <Link
              to="/products"
              className="inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-[0.16em] text-[var(--text-primary)] hover:text-[var(--accent)] transition-colors whitespace-nowrap"
            >
              <span>Xem tất cả</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>

            <div className="hidden sm:flex items-center gap-2">
              <button
                type="button"
                onClick={() => scrollByStep(-1)}
                disabled={!canScrollLeft}
                aria-label="Xem sản phẩm gợi ý trước"
                className="w-9 h-9 rounded-full border border-[var(--border)] bg-[var(--bg-card)] text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)] disabled:opacity-35 disabled:pointer-events-none transition-colors flex items-center justify-center"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => scrollByStep(1)}
                disabled={!canScrollRight}
                aria-label="Xem sản phẩm gợi ý tiếp theo"
                className="w-9 h-9 rounded-full border border-[var(--border)] bg-[var(--bg-card)] text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)] disabled:opacity-35 disabled:pointer-events-none transition-colors flex items-center justify-center"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Loading Skeleton */}
        {(loading || !fetchedOnce) && (
          <div className="flex gap-3 md:gap-5 overflow-hidden">
            {Array.from({ length: 5 }).map((_, idx) => (
              <div
                key={`rec-skel-${idx}`}
                className="shrink-0 basis-[calc((100%-0.75rem)/2.25)] md:basis-[calc((100%-2.5rem)/3)] lg:basis-[calc((100%-5rem)/5)]"
              >
                <ProductCardSkeleton />
              </div>
            ))}
          </div>
        )}

        {/* Horizontal Carousel */}
        {fetchedOnce && !loading && products.length >= MIN_VISIBLE_ITEMS && (
          <div className="space-y-5">
            <div
              ref={trackRef}
              onScroll={updateScrollState}
              data-testid="product-recommendations-carousel"
              className="flex gap-3 md:gap-5 overflow-x-auto no-scrollbar snap-x snap-mandatory scroll-smooth pb-2"
            >
              {products.map((prod, idx) => (
                <div
                  key={prod.id}
                  className="shrink-0 snap-start basis-[calc((100%-0.75rem)/2.25)] md:basis-[calc((100%-2.5rem)/3)] lg:basis-[calc((100%-5rem)/5)]"
                  style={{
                    opacity: hasEntered ? 1 : 0,
                    transform: hasEntered || reducedMotion ? 'translateY(0)' : 'translateY(16px)',
                    transition: reducedMotion
                      ? 'opacity 260ms ease'
                      : 'opacity 500ms cubic-bezier(0.22,1,0.36,1), transform 500ms cubic-bezier(0.22,1,0.36,1)',
                    transitionDelay: reducedMotion ? '0ms' : `${Math.min(idx, 6) * 80}ms`,
                  }}
                  onClickCapture={() => {
                    trackRecommendationClick(prod.id, 'product_detail_recommendations', idx + 1);
                  }}
                >
                  <ProductCard product={prod} priority={false} scrollIndex={idx} />
                </div>
              ))}
            </div>

            {/* Thin progress bar */}
            <div
              aria-hidden="true"
              className="w-full h-[2px] bg-[var(--border)]/60 rounded-full overflow-hidden"
            >
              <div
                className="h-full bg-[var(--accent)] transition-transform duration-150 origin-left"
                style={{
                  transform: `scaleX(${Math.max(0.18, scrollProgress)})`,
                }}
              />
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
