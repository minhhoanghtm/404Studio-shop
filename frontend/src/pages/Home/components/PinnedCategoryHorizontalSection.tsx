import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, ArrowUpRight } from 'lucide-react';
import { categoriesApi } from '@/shared/api';
import { EmptyState, ErrorState } from '@/shared/components/StatePanel';
import { useCurtainNavigate } from '@/shared/motion';
import './CategoryStairs.css';

export interface CategoryHorizontalItem {
  id: string;
  num: string;
  label: string;
  description: string;
  href: string;
  keywords: string[];
  desktopImage: string;
  mobileImage: string;
  alt: string;
}

interface DbCategoryRecord {
  _id?: string;
  id?: string;
  name?: string;
  slug?: string;
  description?: string;
  image?: string;
}

export const PinnedCategoryHorizontalSection: React.FC = () => {
  const curtainNavigate = useCurtainNavigate();
  const [activeIndex, setActiveIndex] = useState<number>(0);
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [dbCategories, setDbCategories] = useState<DbCategoryRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<boolean>(false);
  const [retryCount, setRetryCount] = useState<number>(0);
  const [viewportWidth, setViewportWidth] = useState<number>(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1280
  );

  const stageRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<Array<HTMLAnchorElement | null>>([]);
  const mobileRailRef = useRef<HTMLDivElement>(null);
  const descRef = useRef<HTMLParagraphElement>(null);
  const pointerStartXRef = useRef<number | null>(null);
  const gsapRef = useRef<any>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError(false);
    categoriesApi
      .getCategories()
      .then((res: any) => {
        if (!active) return;
        const list = Array.isArray(res?.data) ? res.data : [];
        setDbCategories(list);
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setDbCategories([]);
        setLoadError(true);
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [retryCount]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const categories = useMemo<CategoryHorizontalItem[]>(() => {
    return dbCategories
      .filter((cat) => cat && (cat.name || '').trim())
      .map((cat, idx) => {
        const slug = (cat.slug || cat._id || cat.id || '').trim();
        const name = (cat.name || '').trim();
        const img = typeof cat.image === 'string' ? cat.image.trim() : '';
        return {
          id: slug || String(cat._id || cat.id || idx),
          num: String(idx + 1).padStart(2, '0'),
          label: name,
          description: (cat.description || '').trim() || `Khám phá các thiết kế thuộc danh mục ${name}.`,
          href: slug ? `/products?category=${encodeURIComponent(slug)}` : '/products',
          keywords: [],
          desktopImage: img,
          mobileImage: img,
          alt: `Danh mục ${name}`,
        };
      });
  }, [dbCategories]);

  useEffect(() => {
    if (categories.length === 0) {
      setActiveIndex(0);
    } else if (activeIndex >= categories.length) {
      setActiveIndex(Math.floor(categories.length / 2));
    } else if (activeIndex === 0 && categories.length >= 3) {
      setActiveIndex(Math.min(2, categories.length - 1));
    }
  }, [categories.length]);

  const total = categories.length;
  const activeCategory = categories[activeIndex] || categories[0];

  const getSlotSpacing = useCallback(() => {
    if (viewportWidth >= 1280) return 245;
    if (viewportWidth >= 1024) return 205;
    return 170;
  }, [viewportWidth]);

  // GSAP centered carousel animation
  useEffect(() => {
    if (typeof window === 'undefined' || viewportWidth < 768) return;
    const reduced =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let cancelled = false;
    const spacing = getSlotSpacing();

    const applyLayout = (gsap: any, instant: boolean) => {
      cardRefs.current.forEach((el, idx) => {
        if (!el) return;
        const offset = idx - activeIndex;
        const abs = Math.abs(offset);
        const isCenter = offset === 0;
        const isHovered = hoveredIndex === idx;

        const targetScale = isCenter
          ? isHovered
            ? 1.13
            : 1.1
          : abs === 1
            ? isHovered
              ? 0.94
              : 0.91
            : isHovered
              ? 0.84
              : 0.8;

        const targetOpacity = isCenter ? 1 : abs === 1 ? 0.88 : 0.74;
        const targetX = offset * spacing;
        const targetY = (isCenter ? -6 : abs * 8) + (isHovered ? -8 : 0);
        const zIndex = total - abs + (isHovered ? 10 : 0);

        gsap.set(el, { zIndex });
        if (instant) {
          gsap.set(el, { x: targetX, y: targetY, scale: targetScale, opacity: targetOpacity });
        } else {
          gsap.to(el, {
            x: targetX,
            y: targetY,
            scale: targetScale,
            opacity: targetOpacity,
            duration: 0.62,
            ease: 'power3.inOut',
            overwrite: 'auto',
          });
        }
      });
    };

    if (gsapRef.current) {
      applyLayout(gsapRef.current, reduced);
    } else {
      void import('gsap').then(({ gsap }) => {
        if (cancelled) return;
        gsapRef.current = gsap;
        applyLayout(gsap, true);
      }, () => {});
    }

    return () => {
      cancelled = true;
    };
  }, [activeIndex, hoveredIndex, viewportWidth, getSlotSpacing, total]);

  // Cleanup GSAP tweens on unmount
  useEffect(() => {
    return () => {
      const gsap = gsapRef.current;
      if (gsap) {
        gsap.killTweensOf(cardRefs.current.filter(Boolean));
        if (descRef.current) gsap.killTweensOf(descRef.current);
      }
    };
  }, []);

  // Subtle description fade when active category changes
  useEffect(() => {
    const el = descRef.current;
    const gsap = gsapRef.current;
    if (!el || !gsap) return;
    const reduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;
    gsap.fromTo(el, { opacity: 0.35, y: 4 }, { opacity: 1, y: 0, duration: 0.42, ease: 'power2.out' });
  }, [activeIndex]);

  const selectIndex = useCallback(
    (nextIdx: number) => {
      const clamped = (nextIdx + total) % total;
      setActiveIndex(clamped);
      if (viewportWidth < 768 && mobileRailRef.current) {
        const card = mobileRailRef.current.children[clamped] as HTMLElement | undefined;
        card?.scrollIntoView?.({ behavior: 'smooth', inline: 'center', block: 'nearest' });
      }
    },
    [total, viewportWidth]
  );

  const handlePrev = () => selectIndex(activeIndex - 1);
  const handleNext = () => selectIndex(activeIndex + 1);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      handlePrev();
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      handleNext();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      curtainNavigate(activeCategory.href);
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    pointerStartXRef.current = e.clientX;
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerStartXRef.current === null) return;
    const delta = e.clientX - pointerStartXRef.current;
    pointerStartXRef.current = null;
    if (Math.abs(delta) < 36) return;
    if (delta < 0) handleNext();
    else handlePrev();
  };

  const handleCardClick = (e: React.MouseEvent<HTMLAnchorElement>, idx: number, href: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    if (viewportWidth >= 768 && idx !== activeIndex) {
      selectIndex(idx);
      return;
    }
    curtainNavigate(href);
  };

  const handleArrowNavigate = (e: React.MouseEvent<HTMLSpanElement>, href: string) => {
    e.preventDefault();
    e.stopPropagation();
    curtainNavigate(href);
  };

  const progressPct = total > 0 ? ((activeIndex + 1) / total) * 100 : 0;

  if (loadError) {
    return (
      <section
        data-testid="section-categories"
        aria-labelledby="home-category-index-title"
        className="av-cat-showcase py-16 sm:py-20 lg:py-24 px-4 sm:px-6 lg:px-10 border-t border-[var(--border)]/60"
      >
        <div className="max-w-3xl mx-auto space-y-6">
          <h2
            id="home-category-index-title"
            className="text-center section-title font-serif font-light text-[clamp(2rem,3.6vw,3rem)] leading-[1.12] tracking-[-0.015em] text-[var(--text-heading)]"
          >
            Mua theo danh mục
          </h2>
          <ErrorState
            title="Không thể tải danh mục"
            message="Danh sách danh mục hiện chưa tải được từ máy chủ."
            onRetry={() => setRetryCount((c) => c + 1)}
          />
        </div>
      </section>
    );
  }

  if (!loading && total === 0) {
    return (
      <section
        data-testid="section-categories"
        aria-labelledby="home-category-index-title"
        className="av-cat-showcase py-16 sm:py-20 lg:py-24 px-4 sm:px-6 lg:px-10 border-t border-[var(--border)]/60"
      >
        <div className="max-w-3xl mx-auto space-y-6">
          <h2
            id="home-category-index-title"
            className="text-center section-title font-serif font-light text-[clamp(2rem,3.6vw,3rem)] leading-[1.12] tracking-[-0.015em] text-[var(--text-heading)]"
          >
            Mua theo danh mục
          </h2>
          <EmptyState
            title="Chưa có danh mục."
            description="Danh mục sản phẩm hiện đang trống. Quản trị viên có thể tạo danh mục mới từ trang quản trị."
          />
        </div>
      </section>
    );
  }

  if (loading && total === 0) {
    return (
      <section
        data-testid="section-categories"
        aria-labelledby="home-category-index-title"
        className="av-cat-showcase py-16 sm:py-20 lg:py-24 px-4 sm:px-6 lg:px-10 border-t border-[var(--border)]/60"
      >
        <div className="max-w-7xl mx-auto space-y-8 animate-pulse">
          <div className="h-10 w-64 mx-auto rounded bg-[var(--bg-alt)]" />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
            <div className="aspect-[3/4] rounded bg-[var(--bg-alt)]" />
            <div className="aspect-[3/4] rounded bg-[var(--bg-alt)]" />
            <div className="aspect-[3/4] rounded bg-[var(--bg-alt)]" />
          </div>
        </div>
      </section>
    );
  }

  return (
    <section
      data-testid="section-categories"
      aria-labelledby="home-category-index-title"
      className="av-cat-showcase py-16 sm:py-20 lg:py-24 px-4 sm:px-6 lg:px-10 border-t border-[var(--border)]/60"
    >
      <div className="max-w-7xl mx-auto space-y-10 lg:space-y-12">
        {/* Header: Brand eyebrow, title, dynamic description & hairline */}
        <div className="text-center max-w-2xl mx-auto space-y-3">
          <div className="inline-flex items-center justify-center gap-3 text-[11px] font-mono uppercase tracking-[0.26em] text-[var(--accent)]">
            <span className="w-7 h-px bg-[#C4A46A]/80" aria-hidden="true" />
            <span>ATELIER VÉRITÉ</span>
            <span className="w-7 h-px bg-[#C4A46A]/80" aria-hidden="true" />
          </div>

          <h2
            id="home-category-index-title"
            className="section-title font-serif font-light text-[clamp(2rem,3.6vw,3rem)] leading-[1.12] tracking-[-0.015em] text-[var(--text-heading)]"
          >
            Mua theo danh mục
          </h2>

          <p
            ref={descRef}
            className="text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed min-h-[2.75rem] flex items-center justify-center"
          >
            <span className="inline-flex items-center gap-2 flex-wrap justify-center">
              <span className="font-serif italic text-[var(--text-heading)] font-medium">
                {activeCategory.label}:
              </span>
              <span>{activeCategory.description}</span>
            </span>
          </p>
        </div>

        {/* Centerpiece Interactive Carousel */}
        <div
          ref={stageRef}
          tabIndex={0}
          role="region"
          aria-roledescription="carousel"
          aria-label="Danh mục nổi bật Atelier Vérité"
          onKeyDown={handleKeyDown}
          onPointerDown={handlePointerDown}
          onPointerUp={handlePointerUp}
          className="av-cat-stage"
        >
          {/* Desktop & Tablet Centered Carousel */}
          <div className="hidden md:block av-cat-track-desktop">
            {categories.map((cat, idx) => {
              const isActive = idx === activeIndex;
              const isNear = Math.abs(idx - activeIndex) <= 1;
              return (
                <Link
                  key={cat.id}
                  ref={(el) => {
                    cardRefs.current[idx] = el;
                  }}
                  to={cat.href}
                  data-testid={`category-card-${cat.id}`}
                  aria-current={isActive ? 'true' : undefined}
                  onMouseEnter={() => setHoveredIndex(idx)}
                  onMouseLeave={() => setHoveredIndex((cur) => (cur === idx ? null : cur))}
                  onClick={(e) => handleCardClick(e, idx, cat.href)}
                  className={`av-cat-card av-cat-card-desktop group focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--accent)] ${
                    isActive ? 'is-active' : ''
                  }`}
                >
                  <img
                    src={cat.desktopImage || '/images/fallback-category.svg'}
                    alt={cat.alt}
                    width={840}
                    height={1120}
                    loading={isNear ? 'eager' : 'lazy'}
                    decoding={isActive ? 'sync' : 'async'}
                    onError={(e) => {
                      const img = e.currentTarget;
                      if (img.dataset.fallbackApplied) return;
                      img.dataset.fallbackApplied = '1';
                      img.src =
                        'data:image/svg+xml;utf8,' +
                        encodeURIComponent(
                          '<svg xmlns="http://www.w3.org/2000/svg" width="840" height="1120" viewBox="0 0 840 1120"><rect width="840" height="1120" fill="#1F1E1B"/><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" fill="#D4AF37" font-family="serif" font-size="28">ATELIER VÉRITÉ</text></svg>'
                        );
                    }}
                    className="av-cat-card-media"
                  />

                  <div
                    aria-hidden="true"
                    className="absolute inset-0 pointer-events-none"
                    style={{
                      background:
                        'linear-gradient(180deg, rgba(20, 19, 17, 0.36) 0%, rgba(20, 19, 17, 0) 28%, rgba(20, 19, 17, 0) 52%, rgba(20, 19, 17, 0.78) 100%)',
                    }}
                  />

                  {/* Top-left index */}
                  <span className="absolute top-4 left-4 z-10 font-mono text-[11px] tracking-[0.18em] text-[#FAF8F3]/90 tabular-nums drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]">
                    {cat.num}
                  </span>

                  {/* Bottom overlay: Label + Circular Arrow */}
                  <div className="absolute inset-x-0 bottom-0 z-10 p-5 flex items-end justify-between gap-3">
                    <span className="font-serif font-light text-[clamp(1.6rem,2.1vw,2.15rem)] leading-[1.08] tracking-[-0.015em] text-[#FAF8F3]">
                      {cat.label}
                    </span>

                    <span
                      role="button"
                      tabIndex={-1}
                      aria-label={`Khám phá danh mục ${cat.label}`}
                      onClick={(e) => handleArrowNavigate(e, cat.href)}
                      className={`av-cat-card-arrow w-9 h-9 rounded-full border flex items-center justify-center shrink-0 ${
                        isActive
                          ? 'bg-[#FAF8F3] border-[#FAF8F3] text-[#34483B]'
                          : 'bg-black/20 border-white/40 text-[#FAF8F3]'
                      }`}
                    >
                      <ArrowUpRight className="av-cat-card-arrow-icon w-4 h-4 stroke-[1.6]" />
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>

          {/* Mobile Horizontal Swipe Carousel */}
          <div
            ref={mobileRailRef}
            className="md:hidden flex gap-4 overflow-x-auto snap-x snap-mandatory no-scrollbar px-2 py-3 touch-pan-x"
          >
            {categories.map((cat, idx) => {
              const isActive = idx === activeIndex;
              return (
                <Link
                  key={`mobile-${cat.id}`}
                  to={cat.href}
                  onClick={(e) => {
                    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
                    e.preventDefault();
                    setActiveIndex(idx);
                    curtainNavigate(cat.href);
                  }}
                  className={`av-cat-card shrink-0 w-[68vw] max-w-[260px] snap-center ${
                    isActive ? 'is-active scale-[1.02]' : 'opacity-85'
                  }`}
                >
                  <img
                    src={cat.mobileImage}
                    alt={cat.alt}
                    width={540}
                    height={720}
                    loading={idx === activeIndex ? 'eager' : 'lazy'}
                    decoding="async"
                    className="av-cat-card-media"
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 pointer-events-none"
                    style={{
                      background:
                        'linear-gradient(180deg, rgba(20, 19, 17, 0.36) 0%, rgba(20, 19, 17, 0) 28%, rgba(20, 19, 17, 0) 52%, rgba(20, 19, 17, 0.78) 100%)',
                    }}
                  />
                  <span className="absolute top-4 left-4 z-10 font-mono text-[11px] tracking-[0.18em] text-[#FAF8F3]/90 tabular-nums">
                    {cat.num}
                  </span>
                  <div className="absolute inset-x-0 bottom-0 z-10 p-4 flex items-end justify-between gap-2">
                    <span className="font-serif font-light text-2xl leading-none text-[#FAF8F3]">
                      {cat.label}
                    </span>
                    <span className="w-8 h-8 rounded-full bg-[#FAF8F3] text-[#34483B] flex items-center justify-center shrink-0">
                      <ArrowUpRight className="w-3.5 h-3.5 stroke-[1.6]" />
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>

        {/* Bottom Controls: Prev / Progress + Index / Next / View All */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-2 max-w-4xl mx-auto">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handlePrev}
              aria-label="Danh mục trước"
              className="w-10 h-10 rounded-full border border-[var(--border)] bg-[var(--bg-card)] hover:border-[var(--accent)] hover:text-[var(--text-heading)] text-[var(--text-secondary)] flex items-center justify-center transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4 stroke-[1.5]" />
            </button>

            <span
              data-testid="category-active-counter"
              className="font-mono text-xs tracking-[0.16em] tabular-nums text-[var(--text-heading)] min-w-[54px] text-center"
            >
              {activeCategory.num} / {String(total).padStart(2, '0')}
            </span>

            <button
              type="button"
              onClick={handleNext}
              aria-label="Danh mục tiếp theo"
              className="w-10 h-10 rounded-full border border-[var(--border)] bg-[var(--bg-card)] hover:border-[var(--accent)] hover:text-[var(--text-heading)] text-[var(--text-secondary)] flex items-center justify-center transition-colors cursor-pointer"
            >
              <ArrowRight className="w-4 h-4 stroke-[1.5]" />
            </button>
          </div>

          {/* Progress Bar */}
          <div className="w-full sm:max-w-[240px] h-[2px] bg-[var(--border)]/70 rounded-full overflow-hidden">
            <div
              className="h-full bg-[var(--accent)] transition-all duration-500 ease-out"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          <Link
            to="/products"
            data-testid="category-card-view-all"
            onClick={(e) => {
              if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
              e.preventDefault();
              curtainNavigate('/products');
            }}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full border border-[var(--accent)] text-xs font-mono uppercase tracking-[0.14em] text-[var(--text-heading)] hover:bg-[#34483B] hover:border-[#34483B] hover:text-[#FAF8F3] transition-colors whitespace-nowrap"
          >
            <span>Xem tất cả</span>
            <ArrowUpRight className="w-3.5 h-3.5 stroke-[1.5]" />
          </Link>
        </div>
      </div>
    </section>
  );
};
