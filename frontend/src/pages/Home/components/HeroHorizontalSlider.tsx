import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, ArrowUpRight } from 'lucide-react';

export interface HeroSlideData {
  id: string;
  slideNumber: string;
  eyebrow: string;
  titleLines: [string, string];
  subtitle: string;
  primaryCta: { label: string; href: string };
  secondaryCta: { label: string; href: string };
  desktopImage: string;
  mobileImage: string;
  alt: string;
}

export const HERO_SLIDES: HeroSlideData[] = [
  {
    id: 'hero-01',
    slideNumber: '01',
    eyebrow: 'THIẾT KẾ CHO PHONG CÁCH HIỆN ĐẠI',
    titleLines: ['Art of', 'Style'],
    subtitle: 'Phom dáng kiến trúc từ sợi len virgin & lụa tơ tằm nguyên bản, hoàn thiện thủ công tại Atelier.',
    primaryCta: { label: 'Xem bộ sưu tập', href: '/collections' },
    secondaryCta: { label: 'Shop the Look', href: '/products?category=women' },
    desktopImage:
      'https://images.unsplash.com/photo-1490481651871-ab68de25d43d?auto=format&fit=crop&fm=webp&w=1800&h=1080&q=85',
    mobileImage:
      'https://images.unsplash.com/photo-1509631179647-0177331693ae?auto=format&fit=crop&fm=webp&w=900&h=1440&q=85',
    alt: 'Bộ sưu tập thời trang cao cấp Atelier Vérité Autumn Winter — Art of Style',
  },
  {
    id: 'hero-02',
    slideNumber: '02',
    eyebrow: 'MAY ĐO KIẾN TRÚC · TAILORED ARCHITECTURE',
    titleLines: ['Silent', 'Structure'],
    subtitle: 'Đường cắt vai dứt khoát và tỷ lệ cân bằng trong từng chiếc áo khoác trench và quần xếp ly.',
    primaryCta: { label: 'Thời trang Nam', href: '/products?category=men' },
    secondaryCta: { label: 'Khám phá Showroom', href: '/products' },
    desktopImage:
      'https://images.unsplash.com/photo-1445205170230-053b83016050?auto=format&fit=crop&fm=webp&w=1800&h=1080&q=85',
    mobileImage:
      'https://images.unsplash.com/photo-1539109136881-3be0616acf4b?auto=format&fit=crop&fm=webp&w=900&h=1440&q=85',
    alt: 'Không gian trưng bày trang phục may đo Atelier Vérité — Silent Structure',
  },
  {
    id: 'hero-03',
    slideNumber: '03',
    eyebrow: 'DI SẢN VẬT LIỆU · 0% POLYESTER',
    titleLines: ['Pure', 'Tactility'],
    subtitle: '100% chất liệu tự nhiên được tuyển lựa theo trọng lượng sợi, càng mặc càng giữ phom mượt mà.',
    primaryCta: { label: 'Phụ kiện & Da thuộc', href: '/products?category=accessories' },
    secondaryCta: { label: 'Tôn chỉ sáng tạo', href: '/about' },
    desktopImage:
      'https://images.unsplash.com/photo-1558769132-cb1aea458c5e?auto=format&fit=crop&fm=webp&w=1800&h=1080&q=85',
    mobileImage:
      'https://images.unsplash.com/photo-1558769132-cb1aea458c5e?auto=format&fit=crop&fm=webp&w=900&h=1440&q=85',
    alt: 'Vật liệu tự nhiên và kỹ nghệ thủ công Atelier Vérité — Pure Tactility',
  },
];

const AUTOPLAY_INTERVAL = 6000; // 6 seconds

export const HeroHorizontalSlider: React.FC = () => {
  const [currentSlide, setCurrentSlide] = useState(0);
  const [progress, setProgress] = useState(0);
  const [isHovered, setIsHovered] = useState(false);
  const [isTabHidden, setIsTabHidden] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(() =>
    typeof window !== 'undefined'
      ? window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false
      : false
  );

  // Touch gesture coordinates
  const touchStartX = useRef<number>(0);
  const touchDeltaX = useRef<number>(0);

  // Track reduced motion setting changes
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!mq) return;
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Track tab visibility (pause when inactive)
  useEffect(() => {
    const onVisibilityChange = () => {
      setIsTabHidden(document.visibilityState === 'hidden');
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, []);

  const totalSlides = HERO_SLIDES.length;

  const goToSlide = useCallback((targetIndex: number) => {
    const validIndex = (targetIndex + totalSlides) % totalSlides;
    setCurrentSlide(validIndex);
    setProgress(0);
  }, [totalSlides]);

  const handleNext = useCallback(() => {
    goToSlide(currentSlide + 1);
  }, [currentSlide, goToSlide]);

  const handlePrev = useCallback(() => {
    goToSlide(currentSlide - 1);
  }, [currentSlide, goToSlide]);

  // Keyboard arrow keys navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Don't intercept if user is typing in an input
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

  // 6-second Autoplay Progress Timer (Smooth 50ms ticks, pauses on hover / tab hide)
  useEffect(() => {
    if (reducedMotion || isHovered || isTabHidden) return;

    const tickMs = 50;
    const step = (tickMs / AUTOPLAY_INTERVAL) * 100;

    const timer = setInterval(() => {
      setProgress((prev) => {
        if (prev >= 100) {
          goToSlide(currentSlide + 1);
          return 0;
        }
        return prev + step;
      });
    }, tickMs);

    return () => clearInterval(timer);
  }, [currentSlide, isHovered, isTabHidden, reducedMotion, goToSlide]);

  // Touch handlers for mobile swipe
  const onTouchStart = (e: React.TouchEvent) => {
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

  return (
    <section
      data-testid="hero-horizontal-slider"
      aria-label="Khám phá bộ sưu tập chính Atelier Vérité"
      aria-roledescription="carousel"
      className="relative w-full h-[100svh] min-h-[600px] overflow-hidden bg-[#141311] select-none"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
    >
      {/* Slides Container */}
      <div className="relative w-full h-full overflow-hidden">
        {HERO_SLIDES.map((slide, idx) => {
          const isActive = currentSlide === idx;
          const offset = idx - currentSlide;
          const HeadingTag = idx === 0 ? 'h1' : 'h2';

          return (
            <article
              key={slide.id}
              role="group"
              aria-roledescription="slide"
              aria-label={`Slide ${idx + 1} trên ${totalSlides}: ${slide.titleLines.join(' ')}`}
              aria-hidden={!isActive}
              className={`av-hero-slide-pane ${isActive ? 'is-active' : 'is-inactive'} ${
                reducedMotion ? 'reduced-motion' : ''
              }`}
              style={{
                transform: reducedMotion
                  ? 'none'
                  : `translate3d(${offset * 100}%, 0, 0)`,
                opacity: reducedMotion ? (isActive ? 1 : 0) : 1,
                zIndex: isActive ? 10 : 5,
                pointerEvents: isActive ? 'auto' : 'none',
              }}
            >
              {/* Media Picture Frame with Parallax & Scale Effect */}
              <div
                className="av-hero-media-wrapper"
                style={{
                  transform: reducedMotion
                    ? 'none'
                    : `translate3d(${-offset * 12}%, 0, 0)`,
                }}
              >
                <picture className="contents">
                  <source
                    media="(max-width: 767px)"
                    srcSet={slide.mobileImage}
                    width={900}
                    height={1440}
                  />
                  <img
                    src={slide.desktopImage}
                    alt={slide.alt}
                    width={1800}
                    height={1080}
                    decoding="async"
                    fetchPriority={idx === 0 ? 'high' : 'low'}
                    loading={idx === 0 ? 'eager' : 'lazy'}
                    className={`av-hero-slide-img ${isActive && !reducedMotion ? 'av-hero-scale-active' : ''}`}
                  />
                </picture>
              </div>

              {/* Scrim 1: Top Navbar Scrim for Transparent Header Contrast */}
              <div
                aria-hidden="true"
                className="absolute top-0 inset-x-0 h-32 bg-gradient-to-b from-black/55 via-black/20 to-transparent pointer-events-none z-[1]"
              />

              {/* Scrim 2: Bottom-Left Focused Radial Scrim (Keeps image bright elsewhere) */}
              <div
                aria-hidden="true"
                className="absolute inset-0 pointer-events-none z-[1]"
                style={{
                  background:
                    'radial-gradient(ellipse 75% 65% at 0% 100%, rgba(12, 11, 10, 0.90) 0%, rgba(12, 11, 10, 0.62) 32%, rgba(12, 11, 10, 0.16) 58%, transparent 75%)',
                }}
              />

              {/* Bottom-Left Editorial Content Block within 1440px Grid */}
              <div className="relative z-10 w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 pb-36 sm:pb-24 lg:pb-20">
                <div
                  className={`max-w-2xl space-y-3.5 sm:space-y-4 lg:space-y-5 av-hero-content-block ${
                    isActive ? 'content-active' : 'content-inactive'
                  }`}
                >
                  {/* Eyebrow Label with High Contrast (>= 4.5:1) */}
                  <div className="flex items-center gap-2 sm:gap-3 text-[10.5px] sm:text-[11px] font-mono uppercase tracking-[0.14em] sm:tracking-[0.24em] text-[#FAF8F3] av-hero-anim-eyebrow">
                    <span className="text-[#F5E4A8] font-bold shrink-0">
                      {slide.slideNumber}
                    </span>
                    <span className="w-4 sm:w-6 h-px bg-[#FAF8F3]/60 shrink-0" aria-hidden="true" />
                    <span className="font-semibold text-[#FAF8F3] drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)] break-words">
                      {slide.eyebrow}
                    </span>
                  </div>

                  {/* 2-Line Serif Heading with Overflow Mask Slide-Up */}
                  <HeadingTag className="font-serif text-[clamp(2.2rem,6.8vw,5.5rem)] leading-[0.98] tracking-[-0.02em] text-[#FAF8F3] drop-shadow-[0_2px_8px_rgba(0,0,0,0.7)]">
                    <span className="av-hero-mask-line block">
                      <span className="av-hero-anim-line av-hero-anim-line-1 block">
                        {slide.titleLines[0]}
                      </span>
                    </span>
                    {slide.titleLines[1] && (
                      <span className="av-hero-mask-line block">
                        <span className="av-hero-anim-line av-hero-anim-line-2 block">
                          {slide.titleLines[1]}
                        </span>
                      </span>
                    )}
                  </HeadingTag>

                  {/* 2-Line Description (Never Covered, High Legibility) */}
                  <p className="max-w-xl text-xs sm:text-sm lg:text-base text-[#FAF8F3]/90 leading-relaxed font-light drop-shadow-[0_1px_3px_rgba(0,0,0,0.85)] line-clamp-2 sm:line-clamp-none av-hero-anim-desc">
                    {slide.subtitle}
                  </p>

                  {/* 2 Action Buttons (Solid Button + Outline Button) */}
                  <div className="flex flex-wrap items-center gap-2.5 sm:gap-3 pt-1.5 sm:pt-2 av-hero-anim-cta">
                    {/* Primary Solid Button */}
                    <Link
                      to={slide.primaryCta.href}
                      className="min-h-[44px] px-5 sm:px-6 py-2.5 sm:py-3 rounded-[3px] bg-[#FAF8F3] text-[#1A1A17] hover:bg-[#D4AF37] hover:text-[#121217] text-[11px] font-sans font-semibold uppercase tracking-[0.16em] sm:tracking-[0.18em] transition-all duration-200 inline-flex items-center gap-2 shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5E4A8]"
                    >
                      <span>{slide.primaryCta.label}</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </Link>

                    {/* Secondary Outline Button */}
                    <Link
                      to={slide.secondaryCta.href}
                      className="min-h-[44px] px-5 sm:px-6 py-2.5 sm:py-3 rounded-[3px] border border-[#FAF8F3]/70 text-[#FAF8F3] hover:bg-[#FAF8F3]/15 hover:border-[#FAF8F3] text-[11px] font-sans font-medium uppercase tracking-[0.16em] sm:tracking-[0.18em] transition-all duration-200 inline-flex items-center gap-2 shadow-lg backdrop-blur-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FAF8F3]"
                    >
                      <span>{slide.secondaryCta.label}</span>
                    </Link>
                  </div>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {/* =======================================================================
          BOTTOM-RIGHT CONTROL WIDGET: Counter, Prev/Next, and 3 Progress Bars
          ======================================================================= */}
      <div
        className="absolute bottom-14 sm:bottom-6 lg:bottom-12 right-4 sm:right-6 lg:right-10 z-20 flex flex-col items-end gap-2 sm:gap-3.5 pointer-events-auto"
        role="region"
        aria-label="Điều khiển slider trang chủ"
      >
        {/* 3 Progress Bars (Active bar fills smoothly over 6 seconds) */}
        <div
          className="flex items-center gap-1.5 sm:gap-2"
          role="tablist"
          aria-label="Các slide trang chủ"
        >
          {HERO_SLIDES.map((s, barIdx) => {
            const isBarActive = currentSlide === barIdx;
            return (
              <button
                key={`progress-${s.id}`}
                type="button"
                role="tab"
                aria-selected={isBarActive}
                aria-label={`Chuyển tới slide 0${barIdx + 1}: ${s.titleLines.join(' ')}`}
                onClick={() => goToSlide(barIdx)}
                className="group/bar py-1 sm:py-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5E4A8] rounded-[1px]"
              >
                <div className="w-7 sm:w-11 lg:w-14 h-[3px] rounded-[1px] bg-white/25 overflow-hidden transition-colors group-hover/bar:bg-white/45">
                  <div
                    className="h-full bg-[#F5E4A8]"
                    style={{
                      width: isBarActive
                        ? `${progress}%`
                        : barIdx < currentSlide
                        ? '100%'
                        : '0%',
                      transition: isBarActive
                        ? 'none'
                        : 'width 250ms cubic-bezier(0.22, 1, 0.36, 1)',
                    }}
                  />
                </div>
              </button>
            );
          })}
        </div>

        {/* Counter & Prev / Next Navigation Capsule */}
        <div className="flex items-center gap-1 sm:gap-2 p-1 rounded-[3px] bg-black/55 border border-white/20 backdrop-blur-md shadow-2xl">
          {/* Slide Counter 01 / 03 */}
          <div className="flex items-center font-mono text-xs sm:text-[13px] tracking-[0.2em] text-[#FAF8F3] px-2.5">
            <span className="font-bold text-[#F5E4A8]">0{currentSlide + 1}</span>
            <span className="mx-1.5 text-white/40">/</span>
            <span className="text-white/60">0{totalSlides}</span>
          </div>

          <div className="w-px h-4 bg-white/20 mx-0.5" aria-hidden="true" />

          {/* Prev Slide Button */}
          <button
            type="button"
            onClick={handlePrev}
            aria-label="Slide trước"
            className="min-w-[44px] min-h-[44px] rounded-[2px] flex items-center justify-center text-[#FAF8F3] hover:text-[#F5E4A8] hover:bg-white/10 active:bg-white/20 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5E4A8]"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>

          {/* Next Slide Button */}
          <button
            type="button"
            onClick={handleNext}
            aria-label="Slide tiếp theo"
            className="min-w-[44px] min-h-[44px] rounded-[2px] flex items-center justify-center text-[#FAF8F3] hover:text-[#F5E4A8] hover:bg-white/10 active:bg-white/20 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5E4A8]"
          >
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </section>
  );
};
