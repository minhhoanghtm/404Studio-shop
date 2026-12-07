import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { MagneticLink, useSubtleParallax } from '../../../shared/motion';

export interface HeroSlideData {
  id: string;
  eyebrow: string;
  titleLines: [string, string];
  subtitle: string;
  cta: { label: string; href: string };
  desktopImage: string;
  mobileImage: string;
  alt: string;
  kenBurnsVariant: 'left' | 'up' | 'right';
  transformOrigin: string;
}

export const HERO_SLIDES: HeroSlideData[] = [
  {
    id: 'hero-01',
    eyebrow: 'BỘ SƯU TẬP THU ĐÔNG 2026',
    titleLines: ['Phom dáng', 'đương đại'],
    subtitle: 'Len nguyên bản và lụa tơ tằm hoàn thiện thủ công.',
    cta: { label: 'Xem bộ sưu tập', href: '/collections' },
    desktopImage:
      'https://images.unsplash.com/photo-1490481651871-ab68de25d43d?auto=format&fit=crop&fm=webp&w=1920&h=1152&q=80',
    mobileImage:
      'https://images.unsplash.com/photo-1490481651871-ab68de25d43d?auto=format&fit=crop&fm=webp&w=900&h=1350&q=75',
    alt: 'Bộ sưu tập trang phục may đo đương đại Atelier Vérité',
    kenBurnsVariant: 'left',
    transformOrigin: '62% 38%',
  },
  {
    id: 'hero-02',
    eyebrow: 'MAY ĐO KIẾN TRÚC',
    titleLines: ['Đường cắt', 'vai chuẩn mực'],
    subtitle: 'Tỷ lệ cân bằng tạo độ rủ tự nhiên theo chuyển động.',
    cta: { label: 'Khám phá thời trang nam', href: '/products?category=men' },
    desktopImage:
      'https://images.unsplash.com/photo-1445205170230-053b83016050?auto=format&fit=crop&fm=webp&w=1920&h=1152&q=80',
    mobileImage:
      'https://images.unsplash.com/photo-1445205170230-053b83016050?auto=format&fit=crop&fm=webp&w=900&h=1350&q=75',
    alt: 'Không gian trưng bày trang phục may đo Atelier Vérité',
    kenBurnsVariant: 'up',
    transformOrigin: '48% 64%',
  },
  {
    id: 'hero-03',
    eyebrow: 'KỸ NGHỆ CHẤT LIỆU',
    titleLines: ['Chất liệu', 'thuần tự nhiên'],
    subtitle: 'Sợi dệt tuyển chọn, bền phom mềm mại qua nhiều mùa.',
    cta: { label: 'Xem phụ kiện da', href: '/products?category=accessories' },
    desktopImage:
      'https://images.unsplash.com/photo-1483985988355-763728e1935b?auto=format&fit=crop&fm=webp&w=1920&h=1152&q=80',
    mobileImage:
      'https://images.unsplash.com/photo-1483985988355-763728e1935b?auto=format&fit=crop&fm=webp&w=900&h=1350&q=75',
    alt: 'Chất liệu tự nhiên và kỹ nghệ thủ công Atelier Vérité',
    kenBurnsVariant: 'right',
    transformOrigin: '36% 44%',
  },
];

export const HERO_DISPLAY_MS = 7000;
export const HERO_CROSSFADE_MS = 1400;
const TEXT_REVEAL_DELAY_MS = 500;

function detectSlowConnection(): boolean {
  if (typeof navigator === 'undefined') return false;
  const conn = (navigator as any).connection;
  if (!conn) return false;
  if (conn.saveData) return true;
  return conn.effectiveType === 'slow-2g' || conn.effectiveType === '2g';
}

export const HeroHorizontalSlider: React.FC = () => {
  const [activeIndex, setActiveIndex] = useState(0);
  const [exitingIndex, setExitingIndex] = useState<number | null>(null);
  const [slideRuns, setSlideRuns] = useState<number[]>([1, 0, 0]);
  const [hasAdvancedOnce, setHasAdvancedOnce] = useState(false);

  // Text choreography state (fade-out 300ms -> new slide text reveal at 500ms)
  const [textIndex, setTextIndex] = useState(0);
  const [textPhase, setTextPhase] = useState<'entering' | 'exiting'>('entering');

  // Idle loading & load-gate for slides 2-3 (never crossfade into an unloaded image)
  const [idleReady, setIdleReady] = useState(false);
  const [loadedSlides, setLoadedSlides] = useState<Record<number, boolean>>({ 0: true });
  const [failedSlides, setFailedSlides] = useState<Record<number, boolean>>({});
  const [pendingNext, setPendingNext] = useState(false);

  // Pause triggers: tab hidden, out of viewport, desktop hover, reduced-motion
  const [isHovered, setIsHovered] = useState(false);
  const [isTabHidden, setIsTabHidden] = useState(
    () => typeof document !== 'undefined' && document.hidden
  );
  const [isInView, setIsInView] = useState(true);
  const [reducedMotion, setReducedMotion] = useState(() =>
    typeof window !== 'undefined'
      ? window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false
      : false
  );
  const [isSlowNetwork, setIsSlowNetwork] = useState(detectSlowConnection);

  const sectionRef = useRef<HTMLElement>(null);
  const remainingDisplayRef = useRef<number>(HERO_DISPLAY_MS);
  const displayStartRef = useRef<number>(0);
  const crossfadeTimerRef = useRef<number | null>(null);
  const textTimerRef = useRef<number | null>(null);

  const totalSlides = HERO_SLIDES.length;
  const isPaused = reducedMotion || isTabHidden || !isInView || isHovered;

  // Listen for prefers-reduced-motion changes
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!mq) return;
    const onChange = (e: MediaQueryListEvent) => {
      setReducedMotion(e.matches);
      if (e.matches) {
        setActiveIndex(0);
        setExitingIndex(null);
        setTextIndex(0);
        setTextPhase('entering');
      }
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Listen for network saveData / effectiveType changes
  useEffect(() => {
    const conn = (navigator as any)?.connection;
    if (!conn || typeof conn.addEventListener !== 'function') return;
    const onConnChange = () => setIsSlowNetwork(detectSlowConnection());
    conn.addEventListener('change', onConnChange);
    return () => conn.removeEventListener('change', onConnChange);
  }, []);

  // Pause when browser tab is hidden
  useEffect(() => {
    const onVisibilityChange = () => {
      setIsTabHidden(document.hidden || document.visibilityState === 'hidden');
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, []);

  // Pause when hero scrolls out of viewport
  useEffect(() => {
    const node = sectionRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        setIsInView(entry.isIntersecting);
      },
      { threshold: 0.15 }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  // Load slides 2 & 3 only after main page is idle (keeps Slide 1 LCP pristine)
  useEffect(() => {
    if (reducedMotion || typeof window === 'undefined') return;
    const ric = (window as any).requestIdleCallback as
      | ((cb: () => void, opts?: { timeout: number }) => number)
      | undefined;
    const cic = (window as any).cancelIdleCallback as ((id: number) => void) | undefined;

    if (typeof ric === 'function') {
      const id = ric(() => setIdleReady(true), { timeout: 1800 });
      return () => {
        if (typeof cic === 'function') cic(id);
      };
    }

    const fallbackId = window.setTimeout(() => setIdleReady(true), 1200);
    return () => window.clearTimeout(fallbackId);
  }, [reducedMotion]);

  // Clear crossfade & text timers cleanly on unmount
  useEffect(() => {
    return () => {
      if (crossfadeTimerRef.current !== null) window.clearTimeout(crossfadeTimerRef.current);
      if (textTimerRef.current !== null) window.clearTimeout(textTimerRef.current);
    };
  }, []);

  const markSlideLoaded = useCallback((idx: number) => {
    setLoadedSlides((prev) => (prev[idx] ? prev : { ...prev, [idx]: true }));
  }, []);

  const triggerAdvance = useCallback(() => {
    const nextIdx = (activeIndex + 1) % totalSlides;
    if (!loadedSlides[nextIdx]) {
      // Hold current slide until next image finishes loading
      setPendingNext(true);
      return;
    }

    setPendingNext(false);
    remainingDisplayRef.current = HERO_DISPLAY_MS;
    setHasAdvancedOnce(true);
    setExitingIndex(activeIndex);
    setActiveIndex(nextIdx);
    setSlideRuns((prev) => prev.map((count, i) => (i === nextIdx ? count + 1 : count)));

    // Text choreography: fade-out + slight slide-down (300ms), then reveal new text at 500ms
    setTextPhase('exiting');
    if (textTimerRef.current !== null) window.clearTimeout(textTimerRef.current);
    textTimerRef.current = window.setTimeout(() => {
      setTextIndex(nextIdx);
      setTextPhase('entering');
      textTimerRef.current = null;
    }, TEXT_REVEAL_DELAY_MS);

    // Keep exiting image zooming during 1400ms crossfade, then clean up once fully covered
    if (crossfadeTimerRef.current !== null) window.clearTimeout(crossfadeTimerRef.current);
    crossfadeTimerRef.current = window.setTimeout(() => {
      setExitingIndex(null);
      crossfadeTimerRef.current = null;
    }, HERO_CROSSFADE_MS + 60);
  }, [activeIndex, loadedSlides, totalSlides]);

  // If a slide transition was waiting for the next image to load, advance immediately once loaded
  useEffect(() => {
    if (!pendingNext || isPaused) return;
    const nextIdx = (activeIndex + 1) % totalSlides;
    if (loadedSlides[nextIdx]) {
      triggerAdvance();
    }
  }, [pendingNext, isPaused, activeIndex, totalSlides, loadedSlides, triggerAdvance]);

  // Pause-aware 7-second display timer (preserves exact remaining time on hover / tab hide / scroll away)
  useEffect(() => {
    if (isPaused || pendingNext) return;

    let fired = false;
    displayStartRef.current = performance.now();
    const waitMs = Math.max(120, remainingDisplayRef.current);

    const timer = window.setTimeout(() => {
      fired = true;
      remainingDisplayRef.current = HERO_DISPLAY_MS;
      triggerAdvance();
    }, waitMs);

    return () => {
      window.clearTimeout(timer);
      if (!fired) {
        const elapsed = performance.now() - displayStartRef.current;
        remainingDisplayRef.current = Math.max(120, waitMs - elapsed);
      }
    };
  }, [isPaused, pendingNext, activeIndex, triggerAdvance]);

  const handleMouseEnter = () => {
    if (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      !window.matchMedia('(hover: hover) and (pointer: fine)').matches
    ) {
      return;
    }
    setIsHovered(true);
  };

  const handleMouseLeave = () => {
    setIsHovered(false);
  };

  const currentTextSlide = HERO_SLIDES[textIndex] || HERO_SLIDES[0];
  const heroParallaxRef = useSubtleParallax<HTMLDivElement>(!reducedMotion, 16);

  return (
    <section
      ref={sectionRef}
      data-testid="hero-ken-burns"
      data-active-slide={activeIndex}
      data-paused={isPaused ? 'true' : 'false'}
      aria-label="Bộ sưu tập chính Atelier Vérité"
      className={`av-hero-root editorial-dark-section relative w-full h-[100svh] min-h-[640px] overflow-hidden bg-[#1C2520] select-none flex items-end ${
        isPaused ? 'is-paused' : ''
      } ${reducedMotion ? 'is-reduced-motion' : ''}`}
    >
      {/* Background Ken Burns Crossfade Layers (no manual controls, infinite 1-way loop) */}
      <div
        ref={heroParallaxRef}
        className="absolute inset-0 w-full h-full overflow-hidden pointer-events-none will-change-transform"
        style={
          reducedMotion
            ? undefined
            : { transform: 'translate3d(0, var(--av-parallax-y, 0px), 0) scale(1.03)' }
        }
      >
        {HERO_SLIDES.map((slide, idx) => {
          const shouldMountMedia = idx === 0 || (!reducedMotion && idleReady);
          if (!shouldMountMedia) return null;

          const isActive = activeIndex === idx;
          const isExiting = exitingIndex === idx;
          const isVisible = isActive || isExiting;
          const isInitialFirstLoad = idx === 0 && !hasAdvancedOnce && isActive;
          const runKey = slideRuns[idx] || 0;

          const kbClass = reducedMotion
            ? ''
            : isSlowNetwork
            ? 'av-hero-kb-slow'
            : `av-hero-kb-${slide.kenBurnsVariant}`;

          return (
            <div
              key={`${slide.id}-run-${isVisible ? runKey : 'idle'}`}
              data-hero-slide={idx}
              data-slide-state={isActive ? 'active' : isExiting ? 'exiting' : 'hidden'}
              aria-hidden="true"
              className={`av-hero-layer ${
                isActive
                  ? isInitialFirstLoad
                    ? 'is-active is-initial'
                    : 'is-active is-crossfading-in'
                  : isExiting
                  ? 'is-exiting'
                  : 'is-hidden'
              }`}
            >
              <picture className="contents">
                <source
                  media="(max-width: 767px)"
                  srcSet={slide.mobileImage}
                  width={900}
                  height={1350}
                  type="image/webp"
                />
                {failedSlides[idx] ? (
                  <div
                    className="absolute inset-0 bg-[#1C2520]"
                    style={{
                      backgroundImage:
                        'radial-gradient(ellipse 68% 60% at 72% 38%, rgba(168, 191, 169, 0.18) 0%, rgba(52, 72, 59, 0.48) 45%, rgba(18, 23, 20, 0.96) 100%)',
                    }}
                  >
                    <div
                      className="hidden sm:flex absolute right-10 lg:right-16 top-1/2 -translate-y-1/2 w-[300px] lg:w-[360px] aspect-[3/4] border border-[#A8BFA9]/30 bg-[#161E19]/80 p-6 flex-col justify-between"
                      aria-hidden="true"
                    >
                      <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-[0.22em] text-[#DCE8DC]/85">
                        <span>LƯU TRỮ SỐ 0{idx + 1}</span>
                        <span>THỜI TRANG CAO CẤP</span>
                      </div>
                      <div className="flex-1 flex items-center justify-center">
                        <div className="text-center space-y-2">
                          <span className="font-serif italic text-5xl lg:text-6xl tracking-[0.14em] text-[#FDFCF9]/20 block">
                            AV
                          </span>
                          <span className="font-mono text-[9px] uppercase tracking-[0.3em] text-[#A8BFA9]/70 block">
                            ATELIER VÉRITÉ
                          </span>
                        </div>
                      </div>
                      <div className="border-t border-[#A8BFA9]/25 pt-3 flex items-center justify-between text-[9px] font-mono uppercase tracking-[0.18em] text-[#FDFCF9]/55">
                        <span>PARIS · SÀI GÒN</span>
                        <span>THU / ĐÔNG 2026</span>
                      </div>
                    </div>
                  </div>
                ) : (
                  <img
                    src={slide.desktopImage}
                    alt={slide.alt}
                    width={1920}
                    height={1152}
                    decoding={idx === 0 ? 'sync' : 'async'}
                    fetchPriority={idx === 0 ? 'high' : 'low'}
                    loading={idx === 0 ? 'eager' : 'lazy'}
                    onLoad={() => markSlideLoaded(idx)}
                    onError={() => {
                      setFailedSlides((prev) => ({ ...prev, [idx]: true }));
                      markSlideLoaded(idx);
                    }}
                    ref={(imgEl) => {
                      if (imgEl && imgEl.complete && imgEl.naturalWidth > 0) {
                        markSlideLoaded(idx);
                      }
                    }}
                    style={{ transformOrigin: slide.transformOrigin }}
                    className={`av-hero-slide-img ${
                      isVisible
                        ? isInitialFirstLoad && !reducedMotion
                          ? `av-hero-init-settle ${kbClass}`
                          : kbClass
                        : ''
                    }`}
                  />
                )}
              </picture>
            </div>
          );
        })}
      </div>

      {/* Top Navbar Contrast Scrim */}
      <div
        aria-hidden="true"
        className="absolute top-0 inset-x-0 h-32 bg-gradient-to-b from-black/45 via-black/15 to-transparent pointer-events-none z-[15]"
      />

      {/* Bottom-Left Localized Contrast Scrim (>= 4.5:1 over light hangers & all 3 slides) */}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none z-[15]"
        style={{
          background:
            'linear-gradient(to top, rgba(0, 0, 0, 0.58) 0%, rgba(0, 0, 0, 0.34) 36%, rgba(0, 0, 0, 0) 68%), radial-gradient(ellipse 72% 62% at 0% 100%, rgba(0, 0, 0, 0.62) 0%, rgba(0, 0, 0, 0.28) 46%, rgba(0, 0, 0, 0) 76%)',
        }}
      />

      {/* Bottom-Left Editorial Copy Block (clear of compact consent dock & Stylist AI) */}
      <div className="relative z-20 w-full max-w-[1360px] mx-auto px-6 sm:px-8 lg:px-12 pb-44 sm:pb-36 lg:pb-32 pr-16 sm:pr-24">
        <div
          key={`hero-copy-${currentTextSlide.id}-${textIndex}`}
          data-testid="hero-copy-block"
          data-text-phase={textPhase}
          className={`max-w-xl space-y-4 sm:space-y-5 av-hero-copy ${
            textPhase === 'exiting' ? 'is-exiting' : 'is-entering'
          }`}
        >
          <span className="av-hero-eyebrow block text-[11px] font-mono uppercase tracking-[0.24em] text-[#DCE8DC] font-medium">
            {currentTextSlide.eyebrow}
          </span>

          <h1 className="font-serif font-light text-[clamp(2.5rem,5.8vw,4.75rem)] leading-[1.04] tracking-[-0.02em] text-[#FDFCF9]">
            {currentTextSlide.titleLines.map((line, lineIdx) => (
              <span
                key={`${currentTextSlide.id}-line-${lineIdx}`}
                className="block overflow-hidden py-[0.09em] -my-[0.09em]"
              >
                <span
                  className={`av-hero-line-inner block ${
                    lineIdx === 0 ? 'av-hero-line-1' : 'av-hero-line-2'
                  }`}
                >
                  {lineIdx > 0 ? ` ${line}` : line}
                </span>
              </span>
            ))}
          </h1>

          <p className="av-hero-desc font-sans text-[15px] lg:text-base text-[#EEF4EE] leading-[1.6] font-normal">
            {currentTextSlide.subtitle}
          </p>

          <div
            className="av-hero-cta pt-1 sm:pt-2 inline-block"
            onMouseEnter={handleMouseEnter}
            onMouseLeave={handleMouseLeave}
          >
            <MagneticLink to={currentTextSlide.cta.href} variant="solid-light">
              <span>{currentTextSlide.cta.label}</span>
              <ArrowUpRight className="w-4 h-4 stroke-[1.5]" />
            </MagneticLink>
          </div>
        </div>
      </div>
    </section>
  );
};
