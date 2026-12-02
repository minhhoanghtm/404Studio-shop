import React, { useEffect, useRef, useState, useCallback } from 'react';
import { ArrowLeft, ArrowRight, ArrowUpRight } from 'lucide-react';
import { MagneticLink } from '../../../shared/motion';

export interface HeroSlideData {
  id: string;
  titleLines: [string, string];
  subtitle: string;
  cta: { label: string; href: string };
  desktopImage: string;
  mobileImage: string;
  alt: string;
}

export const HERO_SLIDES: HeroSlideData[] = [
  {
    id: 'hero-01',
    titleLines: ['Phom dáng', 'đương đại'],
    subtitle: 'Len nguyên bản và lụa tơ tằm hoàn thiện thủ công.',
    cta: { label: 'Xem bộ sưu tập', href: '/collections' },
    desktopImage:
      'https://images.unsplash.com/photo-1490481651871-ab68de25d43d?auto=format&fit=crop&fm=webp&w=1600&h=960&q=80',
    mobileImage:
      'https://images.unsplash.com/photo-1490481651871-ab68de25d43d?auto=format&fit=crop&fm=webp&w=640&h=960&q=70',
    alt: 'Bộ sưu tập trang phục may đo đương đại Atelier Vérité',
  },
  {
    id: 'hero-02',
    titleLines: ['Đường cắt', 'vai chuẩn mực'],
    subtitle: 'Tỷ lệ cân bằng tạo độ rủ tự nhiên theo chuyển động.',
    cta: { label: 'Khám phá thời trang nam', href: '/products?category=men' },
    desktopImage:
      'https://images.unsplash.com/photo-1445205170230-053b83016050?auto=format&fit=crop&fm=webp&w=1600&h=960&q=80',
    mobileImage:
      'https://images.unsplash.com/photo-1445205170230-053b83016050?auto=format&fit=crop&fm=webp&w=720&h=1080&q=75',
    alt: 'Không gian trưng bày trang phục may đo Atelier Vérité',
  },
  {
    id: 'hero-03',
    titleLines: ['Chất liệu', 'thuần tự nhiên'],
    subtitle: 'Sợi dệt tuyển chọn, bền phom mềm mại qua nhiều mùa.',
    cta: { label: 'Xem phụ kiện da', href: '/products?category=accessories' },
    desktopImage:
      'https://images.unsplash.com/photo-1483985988355-763728e1935b?auto=format&fit=crop&fm=webp&w=1600&h=960&q=80',
    mobileImage:
      'https://images.unsplash.com/photo-1483985988355-763728e1935b?auto=format&fit=crop&fm=webp&w=720&h=1080&q=75',
    alt: 'Chất liệu tự nhiên và kỹ nghệ thủ công Atelier Vérité',
  },
];

const AUTOPLAY_MS = 6500;

export const HeroHorizontalSlider: React.FC = () => {
  const [currentSlide, setCurrentSlide] = useState(0);
  const [hasSwitchedSlide, setHasSwitchedSlide] = useState(false);
  const [autoplayBooted, setAutoplayBooted] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const [isTabHidden, setIsTabHidden] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(() =>
    typeof window !== 'undefined'
      ? window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false
      : false
  );

  const sectionRef = useRef<HTMLElement>(null);
  const slideRefs = useRef<Array<HTMLElement | null>>([]);
  const remainingMsRef = useRef<number>(AUTOPLAY_MS);
  const cycleStartRef = useRef<number>(0);

  const touchStartX = useRef<number>(0);
  const touchDeltaX = useRef<number>(0);

  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!mq) return;
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    const onVisibilityChange = () => {
      setIsTabHidden(document.visibilityState === 'hidden');
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, []);

  // Boot autoplay smoothly after initial page settle so LCP stays locked on Slide 1 and main-thread TBT is 0ms
  useEffect(() => {
    if (reducedMotion || typeof window === 'undefined') return;
    const timer = window.setTimeout(() => {
      setAutoplayBooted(true);
    }, 3200);
    return () => window.clearTimeout(timer);
  }, [reducedMotion]);

  const totalSlides = HERO_SLIDES.length;

  const goToSlide = useCallback(
    (targetIndex: number) => {
      const validIndex = (targetIndex + totalSlides) % totalSlides;
      remainingMsRef.current = AUTOPLAY_MS;
      setHasSwitchedSlide(true);
      setAutoplayBooted(true);
      setCurrentSlide(validIndex);
    },
    [totalSlides]
  );

  const handleNext = useCallback(() => {
    remainingMsRef.current = AUTOPLAY_MS;
    setHasSwitchedSlide(true);
    setAutoplayBooted(true);
    setCurrentSlide((prev) => (prev + 1) % totalSlides);
  }, [totalSlides]);

  const handlePrev = useCallback(() => {
    remainingMsRef.current = AUTOPLAY_MS;
    setHasSwitchedSlide(true);
    setAutoplayBooted(true);
    setCurrentSlide((prev) => (prev - 1 + totalSlides) % totalSlides);
  }, [totalSlides]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement)?.tagName)) return;
      if (e.key === 'ArrowLeft') {
        handlePrev();
      } else if (e.key === 'ArrowRight') {
        handleNext();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handlePrev, handleNext]);

  // Reset remaining duration whenever currentSlide changes
  useEffect(() => {
    remainingMsRef.current = AUTOPLAY_MS;
  }, [currentSlide]);

  // Zero-main-thread-ticker timer for autoplay (progress bar runs on compositor via CSS scaleX transition)
  useEffect(() => {
    if (!autoplayBooted || reducedMotion || isHovered || isTabHidden) return;

    cycleStartRef.current = performance.now();
    const waitMs = Math.max(200, remainingMsRef.current);

    const timer = window.setTimeout(() => {
      remainingMsRef.current = AUTOPLAY_MS;
      handleNext();
    }, waitMs);

    return () => {
      window.clearTimeout(timer);
      const elapsed = performance.now() - cycleStartRef.current;
      remainingMsRef.current = Math.max(200, waitMs - elapsed);
    };
  }, [autoplayBooted, currentSlide, isHovered, isTabHidden, reducedMotion, handleNext]);

  // GSAP Slide Entrance on Slide Switches (Scale 1.1 -> 1 + Masked line reveal)
  useEffect(() => {
    if (!hasSwitchedSlide || reducedMotion || typeof window === 'undefined') return;

    let disposed = false;
    let revertCtx: (() => void) | null = null;

    void import('gsap').then((gsapMod) => {
      if (disposed || !sectionRef.current) return;
      const gsap = gsapMod.gsap || gsapMod.default;

      const ctx = gsap.context(() => {
        const activeArticle = slideRefs.current[currentSlide];
        if (!activeArticle) return;

        const img = activeArticle.querySelector('.av-hero-slide-img');
        const lines = activeArticle.querySelectorAll('.av-hero-line-inner');
        const desc = activeArticle.querySelector('.av-hero-desc');
        const cta = activeArticle.querySelector('.av-hero-cta');

        if (img) {
          gsap.fromTo(
            img,
            { scale: 1.1 },
            { scale: 1, duration: 1.35, ease: 'power3.out', overwrite: true }
          );
        }

        if (lines.length > 0) {
          gsap.fromTo(
            lines,
            { yPercent: 108 },
            {
              yPercent: 0,
              duration: 0.85,
              stagger: 0.1,
              delay: 0.1,
              ease: 'power3.out',
              overwrite: true,
            }
          );
        }

        if (desc) {
          gsap.fromTo(
            desc,
            { autoAlpha: 0, y: 14 },
            {
              autoAlpha: 1,
              y: 0,
              duration: 0.75,
              delay: 0.24,
              ease: 'power3.out',
              overwrite: true,
            }
          );
        }

        if (cta) {
          gsap.fromTo(
            cta,
            { autoAlpha: 0, y: 14 },
            {
              autoAlpha: 1,
              y: 0,
              duration: 0.75,
              delay: 0.32,
              ease: 'power3.out',
              overwrite: true,
            }
          );
        }
      }, sectionRef);

      revertCtx = () => ctx.revert();
    });

    return () => {
      disposed = true;
      revertCtx?.();
    };
  }, [currentSlide, hasSwitchedSlide, reducedMotion]);

  const onTouchStart = (e: React.TouchEvent) => {
    setAutoplayBooted(true);
    touchStartX.current = e.touches[0].clientX;
    touchDeltaX.current = 0;
  };

  const onTouchMove = (e: React.TouchEvent) => {
    touchDeltaX.current = e.touches[0].clientX - touchStartX.current;
  };

  const onTouchEnd = () => {
    if (Math.abs(touchDeltaX.current) > 45) {
      if (touchDeltaX.current < 0) {
        handleNext();
      } else {
        handlePrev();
      }
    }
    touchDeltaX.current = 0;
  };

  const isProgressRunning = autoplayBooted && !reducedMotion && !isHovered && !isTabHidden;

  return (
    <section
      ref={sectionRef}
      data-testid="hero-horizontal-slider"
      aria-label="Bộ sưu tập chính Atelier Vérité"
      aria-roledescription="carousel"
      className="editorial-dark-section relative w-full h-[100svh] min-h-[640px] overflow-hidden bg-[#181715] select-none"
      onMouseEnter={() => {
        setAutoplayBooted(true);
        setIsHovered(true);
      }}
      onMouseLeave={() => setIsHovered(false)}
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
    >
      <div className="relative w-full h-full overflow-hidden">
        {HERO_SLIDES.map((slide, idx) => {
          if (idx > 0 && !autoplayBooted && !hasSwitchedSlide) {
            return null;
          }
          const isActive = currentSlide === idx;
          const offset = idx - currentSlide;
          const HeadingTag = idx === 0 ? 'h1' : 'h2';
          const fullTitle = slide.titleLines.join(' ');
          const useCssInitAnim = idx === 0 && !hasSwitchedSlide && !reducedMotion;

          return (
            <article
              key={slide.id}
              ref={(el) => {
                slideRefs.current[idx] = el;
              }}
              role="group"
              aria-roledescription="slide"
              aria-label={fullTitle}
              aria-hidden={!isActive}
              className={`av-hero-slide-pane ${isActive ? 'is-active' : 'is-inactive'} ${
                reducedMotion ? 'reduced-motion' : ''
              }`}
              style={{
                transform: reducedMotion ? 'none' : `translate3d(${offset * 100}%, 0, 0)`,
                opacity: reducedMotion ? (isActive ? 1 : 0) : 1,
                zIndex: isActive ? 10 : 5,
                pointerEvents: isActive ? 'auto' : 'none',
              }}
            >
              <div
                className="av-hero-media-wrapper"
                style={{
                  transform: reducedMotion ? 'none' : `translate3d(${-offset * 12}%, 0, 0)`,
                }}
              >
                {(idx === 0 || autoplayBooted || hasSwitchedSlide) && (
                  <picture className="contents">
                    <source
                      media="(max-width: 767px)"
                      srcSet={slide.mobileImage}
                      width={720}
                      height={1080}
                    />
                    <img
                      src={slide.desktopImage}
                      alt={slide.alt}
                      width={1600}
                      height={960}
                      decoding={idx === 0 ? 'sync' : 'async'}
                      fetchPriority={idx === 0 ? 'high' : 'low'}
                      loading={idx === 0 ? 'eager' : 'lazy'}
                      className={`av-hero-slide-img ${useCssInitAnim ? 'av-hero-init-scale' : ''}`}
                    />
                  </picture>
                )}
              </div>

              {/* Top Navbar Scrim */}
              <div
                aria-hidden="true"
                className="absolute top-0 inset-x-0 h-32 bg-gradient-to-b from-black/45 via-black/15 to-transparent pointer-events-none z-[1]"
              />

              {/* Localized Bottom Scrim */}
              <div
                aria-hidden="true"
                className="absolute inset-0 pointer-events-none z-[1]"
                style={{
                  background:
                    'linear-gradient(to top, rgba(16, 15, 13, 0.76) 0%, rgba(16, 15, 13, 0.36) 34%, transparent 64%), radial-gradient(ellipse 68% 58% at 0% 100%, rgba(16, 15, 13, 0.8) 0%, transparent 72%)',
                }}
              />

              {/* Bottom-Left Editorial Content Block */}
              <div className="relative z-10 w-full max-w-[1360px] mx-auto px-6 sm:px-8 lg:px-12 pb-24 sm:pb-20 lg:pb-24">
                <div className="max-w-xl space-y-4 sm:space-y-5">
                  <HeadingTag className="font-serif font-light text-[clamp(2.5rem,5.8vw,4.75rem)] leading-[1.04] tracking-[-0.02em] text-[#FAF8F3]">
                    {slide.titleLines.map((line, lineIdx) => (
                      <span
                        key={`${slide.id}-line-${lineIdx}`}
                        className="block overflow-hidden py-[0.09em] -my-[0.09em]"
                      >
                        <span
                          className={`av-hero-line-inner block will-change-transform ${
                            useCssInitAnim
                              ? lineIdx === 0
                                ? 'av-hero-init-line-1'
                                : 'av-hero-init-line-2'
                              : ''
                          }`}
                        >
                          {lineIdx > 0 ? ` ${line}` : line}
                        </span>
                      </span>
                    ))}
                  </HeadingTag>

                  <p
                    className={`av-hero-desc font-sans text-[15px] lg:text-base text-[#E6E1D6] leading-[1.6] font-normal will-change-transform ${
                      useCssInitAnim ? 'av-hero-init-sub' : ''
                    }`}
                  >
                    {slide.subtitle}
                  </p>

                  <div
                    className={`av-hero-cta pt-1 sm:pt-2 will-change-transform ${
                      useCssInitAnim ? 'av-hero-init-cta' : ''
                    }`}
                  >
                    <MagneticLink to={slide.cta.href} variant="solid-light">
                      <span>{slide.cta.label}</span>
                      <ArrowUpRight className="w-4 h-4 stroke-[1.5]" />
                    </MagneticLink>
                  </div>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {/* Slider Controls: Bottom-Left on Mobile (clear of Stylist AI!), Bottom-Right on Tablet/Desktop */}
      <div
        className="absolute bottom-5 left-6 sm:left-auto sm:bottom-12 sm:right-8 lg:bottom-24 lg:right-12 z-30 flex items-center gap-4 sm:gap-5 pointer-events-auto"
        role="region"
        aria-label="Điều khiển chuyển slide"
      >
        <div className="flex items-center gap-1" role="tablist" aria-label="Danh sách slide">
          {HERO_SLIDES.map((s, barIdx) => {
            const isBarActive = currentSlide === barIdx;
            const scaleVal = reducedMotion
              ? isBarActive
                ? 1
                : 0
              : barIdx < currentSlide
              ? 1
              : barIdx > currentSlide
              ? 0
              : isProgressRunning
              ? 1
              : 0.15;

            return (
              <button
                key={`progress-${s.id}`}
                type="button"
                role="tab"
                aria-selected={isBarActive}
                aria-label={`Slide ${barIdx + 1}: ${s.titleLines.join(' ')}`}
                onClick={() => goToSlide(barIdx)}
                className="min-h-[44px] px-1.5 flex items-center focus-visible:outline-none cursor-pointer"
              >
                <div className="w-8 sm:w-12 h-[2px] bg-white/35 overflow-hidden pointer-events-none">
                  <div
                    key={`fill-${s.id}-${isBarActive ? 'active' : 'idle'}-${currentSlide}`}
                    className="h-full w-full bg-[#FAF8F3] origin-left will-change-transform"
                    style={{
                      transform: `scaleX(${scaleVal})`,
                      transition:
                        isBarActive && isProgressRunning
                          ? `transform ${remainingMsRef.current}ms linear`
                          : 'transform 250ms cubic-bezier(0.22, 1, 0.36, 1)',
                    }}
                  />
                </div>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handlePrev}
            aria-label="Slide trước"
            className="w-11 h-11 rounded-full border border-white/35 text-[#FAF8F3] hover:opacity-80 flex items-center justify-center transition-opacity duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 stroke-[1.5]" />
          </button>
          <button
            type="button"
            onClick={handleNext}
            aria-label="Slide tiếp theo"
            className="w-11 h-11 rounded-full border border-white/35 text-[#FAF8F3] hover:opacity-80 flex items-center justify-center transition-opacity duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer"
          >
            <ArrowRight className="w-4 h-4 stroke-[1.5]" />
          </button>
        </div>
      </div>
    </section>
  );
};
