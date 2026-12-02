import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { MaskHeading } from '../../../shared/motion';

export interface CategoryHorizontalItem {
  id: string;
  num: string;
  label: string;
  href: string;
  desktopImage: string;
  mobileImage: string;
  alt: string;
}

export const HORIZONTAL_CATEGORIES: CategoryHorizontalItem[] = [
  {
    id: 'ao',
    num: '01',
    label: 'Áo',
    href: '/products?q=' + encodeURIComponent('Áo'),
    desktopImage:
      'https://images.unsplash.com/photo-1434389677669-e08b4cac3105?auto=format&fit=crop&fm=webp&w=840&h=1120&q=82',
    mobileImage:
      'https://images.unsplash.com/photo-1434389677669-e08b4cac3105?auto=format&fit=crop&fm=webp&w=540&h=720&q=75',
    alt: 'Danh mục Áo Atelier Vérité',
  },
  {
    id: 'quan',
    num: '02',
    label: 'Quần',
    href: '/products?q=' + encodeURIComponent('Quần'),
    desktopImage:
      'https://images.unsplash.com/photo-1541099649105-f69ad21f3246?auto=format&fit=crop&fm=webp&w=840&h=1120&q=82',
    mobileImage:
      'https://images.unsplash.com/photo-1541099649105-f69ad21f3246?auto=format&fit=crop&fm=webp&w=540&h=720&q=75',
    alt: 'Danh mục Quần Atelier Vérité',
  },
  {
    id: 'vay',
    num: '03',
    label: 'Váy',
    href: '/products?q=' + encodeURIComponent('Váy'),
    desktopImage:
      'https://images.unsplash.com/photo-1595777457583-95e059d581b8?auto=format&fit=crop&fm=webp&w=840&h=1120&q=82',
    mobileImage:
      'https://images.unsplash.com/photo-1595777457583-95e059d581b8?auto=format&fit=crop&fm=webp&w=540&h=720&q=75',
    alt: 'Danh mục Váy Atelier Vérité',
  },
  {
    id: 'giay',
    num: '04',
    label: 'Giày',
    href: '/products?q=' + encodeURIComponent('Giày'),
    desktopImage:
      'https://images.unsplash.com/photo-1543163521-1bf539c55dd2?auto=format&fit=crop&fm=webp&w=840&h=1120&q=82',
    mobileImage:
      'https://images.unsplash.com/photo-1543163521-1bf539c55dd2?auto=format&fit=crop&fm=webp&w=540&h=720&q=75',
    alt: 'Danh mục Giày Atelier Vérité',
  },
  {
    id: 'tui',
    num: '05',
    label: 'Túi',
    href: '/products?q=' + encodeURIComponent('Túi'),
    desktopImage:
      'https://images.unsplash.com/photo-1591561954557-26941169b49e?auto=format&fit=crop&fm=webp&w=840&h=1120&q=82',
    mobileImage:
      'https://images.unsplash.com/photo-1591561954557-26941169b49e?auto=format&fit=crop&fm=webp&w=540&h=720&q=75',
    alt: 'Danh mục Túi xách Atelier Vérité',
  },
  {
    id: 'phu-kien',
    num: '06',
    label: 'Phụ kiện',
    href: '/products?category=accessories',
    desktopImage:
      'https://images.unsplash.com/photo-1509319117193-57bab727e09d?auto=format&fit=crop&fm=webp&w=840&h=1120&q=82',
    mobileImage:
      'https://images.unsplash.com/photo-1509319117193-57bab727e09d?auto=format&fit=crop&fm=webp&w=540&h=720&q=75',
    alt: 'Danh mục Phụ kiện Atelier Vérité',
  },
];

const PINNED_QUERY = '(min-width: 768px) and (prefers-reduced-motion: no-preference)';

export const PinnedCategoryHorizontalSection: React.FC = () => {
  const sectionRef = useRef<HTMLElement>(null);
  const trackViewportRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<Array<HTMLAnchorElement | null>>([]);
  const endCardRef = useRef<HTMLAnchorElement>(null);
  const parallaxRefs = useRef<Array<HTMLDivElement | null>>([]);
  const progressBarFillRef = useRef<HTMLDivElement>(null);
  const refreshTimerRef = useRef<number | null>(null);

  const [activeIndex, setActiveIndex] = useState(0);
  const activeIndexRef = useRef(0);

  const scheduleScrollTriggerRefresh = useCallback(() => {
    if (typeof window === 'undefined') return;
    if (!window.matchMedia?.(PINNED_QUERY).matches) return;
    if (refreshTimerRef.current) {
      window.clearTimeout(refreshTimerRef.current);
    }
    refreshTimerRef.current = window.setTimeout(() => {
      const st = (window as any).ScrollTrigger;
      if (st) {
        st.sort?.();
        st.refresh?.();
      }
    }, 120);
  }, []);

  useEffect(() => {
    return () => {
      if (refreshTimerRef.current) {
        window.clearTimeout(refreshTimerRef.current);
      }
    };
  }, []);

  // GSAP matchMedia: Pinned Horizontal ScrollTrigger on Desktop (>=768px & no-preference),
  // cleanly reverted & disabled on Mobile (<768px) or prefers-reduced-motion.
  useEffect(() => {
    if (typeof window === 'undefined' || !sectionRef.current || !trackRef.current) return;

    let disposed = false;
    let mmInstance: any = null;

    void Promise.all([import('gsap'), import('gsap/ScrollTrigger')]).then(
      ([gsapMod, stMod]) => {
        if (disposed || !sectionRef.current || !trackRef.current) return;

        const gsap = gsapMod.gsap || gsapMod.default;
        const ScrollTrigger = stMod.ScrollTrigger || stMod.default;
        gsap.registerPlugin(ScrollTrigger);
        (window as any).ScrollTrigger = ScrollTrigger;

        const mm = gsap.matchMedia();
        mmInstance = mm;

        mm.add(
          PINNED_QUERY,
          () => {
            const section = sectionRef.current!;
            const track = trackRef.current!;
            const categoryCards = cardRefs.current.filter(Boolean) as HTMLAnchorElement[];
            const focusCards = [...categoryCards, endCardRef.current].filter(Boolean) as HTMLAnchorElement[];
            const parallaxEls = parallaxRefs.current.filter(Boolean) as HTMLDivElement[];

            let cardCenters: number[] = [];
            let maxTranslate = 0;
            let vw = window.innerWidth;

            const measureGeometry = () => {
              vw = window.innerWidth;
              maxTranslate = Math.max(0, track.scrollWidth - vw);
              cardCenters = focusCards.map((card) => card.offsetLeft + card.offsetWidth * 0.5);
            };

            const applyCardTransforms = (progress: number) => {
              const currentTrackX = -progress * maxTranslate;
              const halfVw = vw * 0.5;
              const falloff = Math.max(280, vw * 0.44);

              let closestIdx = 0;
              let minAbsDist = Infinity;

              for (let i = 0; i < focusCards.length; i++) {
                const centerInViewport = cardCenters[i] + currentTrackX;
                const signedDelta = centerInViewport - halfVw;
                const absDist = Math.abs(signedDelta);

                if (absDist < minAbsDist) {
                  minAbsDist = absDist;
                  closestIdx = i;
                }

                const norm = Math.max(-1, Math.min(1, signedDelta / falloff));
                // Smooth cosine curve: 1.0 at viewport center, 0.0 at outer edges
                const focusWeight = Math.cos(norm * Math.PI * 0.5);
                const scaleVal = 0.94 + 0.06 * focusWeight;
                const opacityVal = 0.7 + 0.3 * focusWeight;

                const cardEl = focusCards[i];
                cardEl.style.transform = `scale3d(${scaleVal.toFixed(4)}, ${scaleVal.toFixed(4)}, 1)`;
                cardEl.style.opacity = opacityVal.toFixed(3);

                // Subtle ±6% horizontal parallax opposite to track motion
                const parallaxEl = parallaxEls[i];
                if (parallaxEl) {
                  const shiftPct = -norm * 6;
                  parallaxEl.style.transform = `translate3d(${shiftPct.toFixed(3)}%, 0, 0)`;
                }
              }

              if (progressBarFillRef.current) {
                progressBarFillRef.current.style.transform = `scaleX(${progress.toFixed(4)})`;
              }

              const categoryIndex = Math.min(closestIdx, HORIZONTAL_CATEGORIES.length - 1);
              if (categoryIndex !== activeIndexRef.current) {
                activeIndexRef.current = categoryIndex;
                setActiveIndex(categoryIndex);
              }
            };

            measureGeometry();
            applyCardTransforms(0);

            const tween = gsap.to(track, {
              x: () => -Math.max(0, track.scrollWidth - window.innerWidth),
              ease: 'none',
              scrollTrigger: {
                trigger: section,
                start: 'top top',
                end: () => '+=' + Math.max(0, track.scrollWidth - window.innerWidth),
                pin: true,
                scrub: 1,
                anticipatePin: 1,
                invalidateOnRefresh: true,
                // This section appears before every other pinned section on Home.
                // Higher positive refreshPriority sorts first (-refreshPriority * 1e6)
                // so its pin spacing is included in every downstream ScrollTrigger.
                refreshPriority: 10,
                onRefreshInit: () => {
                  gsap.set(track, { x: 0 });
                },
                onRefresh: (self: any) => {
                  measureGeometry();
                  applyCardTransforms(self.progress || 0);
                },
                onUpdate: (self: any) => {
                  applyCardTransforms(self.progress);
                },
              },
            });

            const onWinResize = () => {
              scheduleScrollTriggerRefresh();
            };
            window.addEventListener('resize', onWinResize, { passive: true });

            // Ensure downstream pinned/scrubbed sections recalculate after our pin-spacer mounts
            ScrollTrigger.sort();
            requestAnimationFrame(() => {
              ScrollTrigger.refresh();
            });

            return () => {
              window.removeEventListener('resize', onWinResize);
              tween.scrollTrigger?.kill();
              tween.kill();
              focusCards.forEach((c) => {
                c.style.transform = '';
                c.style.opacity = '';
              });
              parallaxEls.forEach((p) => {
                p.style.transform = '';
              });
              if (progressBarFillRef.current) {
                progressBarFillRef.current.style.transform = 'scaleX(0)';
              }
            };
          },
          sectionRef
        );
      }
    );

    return () => {
      disposed = true;
      mmInstance?.revert();
    };
  }, [scheduleScrollTriggerRefresh]);

  // Natural horizontal scroll progress & counter handler for Mobile (<768px) and Reduced Motion
  const handleNaturalHorizontalScroll = useCallback(() => {
    const scroller = trackViewportRef.current;
    if (!scroller) return;
    if (window.matchMedia?.(PINNED_QUERY).matches) return;

    const maxScroll = Math.max(1, scroller.scrollWidth - scroller.clientWidth);
    const ratio = Math.max(0, Math.min(1, scroller.scrollLeft / maxScroll));

    if (progressBarFillRef.current) {
      progressBarFillRef.current.style.transform = `scaleX(${ratio.toFixed(4)})`;
    }

    const cards = cardRefs.current.filter(Boolean) as HTMLAnchorElement[];
    if (cards.length > 0) {
      const viewportMid = scroller.scrollLeft + scroller.clientWidth * 0.5;
      let bestIdx = 0;
      let bestDist = Infinity;
      for (let i = 0; i < cards.length; i++) {
        const cardMid = cards[i].offsetLeft + cards[i].offsetWidth * 0.5;
        const d = Math.abs(cardMid - viewportMid);
        if (d < bestDist) {
          bestDist = d;
          bestIdx = i;
        }
      }
      if (bestIdx !== activeIndexRef.current) {
        activeIndexRef.current = bestIdx;
        setActiveIndex(bestIdx);
      }
    }
  }, []);

  const formattedCounter = String(activeIndex + 1).padStart(2, '0');

  return (
    <section
      ref={sectionRef}
      data-testid="section-categories"
      aria-label="Mua theo danh mục"
      className="av-hcat-section relative w-full bg-[#FAF8F3] text-[#1A1A17]"
    >
      {/* Mobile / Reduced-Motion Header Block (Hidden in Pinned Desktop Mode where Intro lives inside Track) */}
      <div className="av-hcat-mobile-header px-6 sm:px-8 mb-8">
        <div className="max-w-xl space-y-3">
          <MaskHeading
            as="h2"
            id="home-category-index-title-mobile"
            lines={['Mua theo', 'danh mục']}
            className="font-serif font-light text-[clamp(2.25rem,6.5vw,3.25rem)] leading-[1.06] tracking-[-0.02em] text-[#1A1A17]"
          />
          <p className="font-sans text-[15px] text-[#6E685F] leading-[1.6] font-normal">
            Sáu phom dáng nền tảng cho tủ đồ thường nhật.
          </p>
        </div>
      </div>

      {/* Horizontal Viewport / Natural Scroll Snap Wrapper on Mobile & Reduced Motion */}
      <div
        ref={trackViewportRef}
        onScroll={handleNaturalHorizontalScroll}
        className="av-hcat-viewport scrollbar-none"
      >
        <div
          ref={trackRef}
          data-testid="categories-horizontal-track"
          className="av-hcat-track"
        >
          {/* Lead Intro Block (~30vw, <= 4 words heading) — Shown inside Track on Pinned Desktop */}
          <div className="av-hcat-intro">
            <div className="space-y-4 pr-4">
              <MaskHeading
                as="h2"
                id="home-category-index-title"
                lines={['Mua theo', 'danh mục']}
                className="font-serif font-light text-[clamp(2.5rem,4vw,3.75rem)] leading-[1.06] tracking-[-0.02em] text-[#1A1A17]"
              />
              <p className="font-sans text-[15px] lg:text-base text-[#6E685F] leading-[1.65] font-normal max-w-[24ch]">
                Sáu phom dáng nền tảng cho tủ đồ thường nhật.
              </p>
            </div>
          </div>

          {/* 6 Category Cards (3:4 vertical portrait, ~70svh x ~28vw on desktop, ~75vw snap on mobile) */}
          {HORIZONTAL_CATEGORIES.map((cat, idx) => (
            <Link
              key={cat.id}
              to={cat.href}
              ref={(el) => {
                cardRefs.current[idx] = el;
              }}
              data-testid={`category-card-${cat.id}`}
              className="av-hcat-card av-cover-frame group focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1A1A17]"
            >
              {/* Unified Cover Hover Zoom 1.08 Layer */}
              <div className="av-hcat-zoom-layer av-cover-media">
                {/* Horizontal Counter-Parallax (±6%) Layer */}
                <div
                  ref={(el) => {
                    parallaxRefs.current[idx] = el;
                  }}
                  className="av-hcat-parallax-layer"
                >
                  <picture className="contents">
                    <source
                      media="(max-width: 767px)"
                      srcSet={cat.mobileImage}
                      width={540}
                      height={720}
                    />
                    <img
                      src={cat.desktopImage}
                      alt={cat.alt}
                      width={840}
                      height={1120}
                      loading={idx === 0 ? 'eager' : 'lazy'}
                      decoding={idx === 0 ? 'sync' : 'async'}
                      onLoad={scheduleScrollTriggerRefresh}
                      className="w-full h-full object-cover object-center select-none"
                    />
                  </picture>
                </div>
              </div>

              {/* Subtle Top & Bottom Editorial Scrim */}
              <div
                aria-hidden="true"
                className="av-cover-scrim absolute inset-0 pointer-events-none z-[1]"
                style={{
                  background:
                    'linear-gradient(180deg, rgba(20, 19, 17, 0.44) 0%, rgba(20, 19, 17, 0) 26%, rgba(20, 19, 17, 0) 54%, rgba(20, 19, 17, 0.74) 100%)',
                }}
              />

              {/* Top-Left Small Order Index ("01" .. "06") */}
              <span className="absolute top-5 left-5 z-10 font-sans text-xs font-medium tracking-[0.16em] text-[#FAF8F3] tabular-nums drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]">
                {cat.num}
              </span>

              {/* Bottom Overlay: Large Serif Category Name (Left) + Small Arrow (Right) */}
              <div className="absolute inset-x-0 bottom-0 z-10 p-6 flex items-end justify-between gap-4">
                <span className="av-cover-caption font-serif font-light text-[clamp(1.9rem,2.5vw,2.55rem)] leading-[1.08] tracking-[-0.015em] text-[#FAF8F3] block">
                  {cat.label}
                </span>

                <span
                  aria-hidden="true"
                  className="w-9 h-9 rounded-full border border-white/35 bg-black/15 flex items-center justify-center text-[#FAF8F3] shrink-0"
                >
                  <ArrowUpRight className="av-cover-arrow w-4 h-4 stroke-[1.5]" />
                </span>
              </div>
            </Link>
          ))}

          {/* End Card: "Xem tất cả sản phẩm" */}
          <Link
            ref={endCardRef}
            to="/products"
            data-testid="category-card-view-all"
            className="av-hcat-end-card av-cover-frame group focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1A1A17]"
          >
            <div className="p-7 sm:p-8 h-full flex flex-col justify-between bg-[#181715] text-[#FAF8F3] rounded-[6px] relative overflow-hidden">
              <div className="flex items-center justify-between">
                <span className="font-sans text-xs tracking-[0.18em] text-[#B8B1A6] uppercase">
                  Atelier Vérité
                </span>
                <span className="w-10 h-10 rounded-full border border-white/25 flex items-center justify-center text-[#FAF8F3]">
                  <ArrowUpRight className="av-cover-arrow w-4 h-4 stroke-[1.5]" />
                </span>
              </div>

              <div className="space-y-3">
                <span className="av-cover-caption font-serif font-light text-[clamp(1.85rem,2.4vw,2.45rem)] leading-[1.12] tracking-[-0.015em] text-[#FAF8F3] block">
                  Xem tất cả sản phẩm
                </span>
                <p className="font-sans text-sm text-[#B8B1A6] leading-[1.6]">
                  Khám phá trọn vẹn các thiết kế theo mùa.
                </p>
              </div>
            </div>
          </Link>
        </div>
      </div>

      {/* Progress Hairline (0 -> 100%) + Active Counter ("01 / 06") */}
      <div className="av-hcat-hud" aria-label="Tiến trình danh mục">
        <span
          data-testid="category-active-counter"
          className="font-sans text-xs font-medium tracking-[0.2em] text-[#1A1A17] tabular-nums shrink-0"
        >
          {formattedCounter} / 06
        </span>

        <div className="w-40 sm:w-56 lg:w-72 h-[1.5px] bg-[#1A1A17]/15 overflow-hidden">
          <div
            ref={progressBarFillRef}
            data-testid="category-progress-fill"
            style={{ transform: 'scaleX(0)' }}
            className="w-full h-full bg-[#1A1A17] origin-left will-change-transform"
          />
        </div>
      </div>
    </section>
  );
};
