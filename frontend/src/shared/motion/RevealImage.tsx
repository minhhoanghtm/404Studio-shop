import React, { useEffect, useRef } from 'react';
import { ensureGsapSettle } from './ensureGsapSettle';

interface RevealImageProps {
  src: string;
  alt: string;
  width: number;
  height: number;
  wrapperClassName?: string;
  imgClassName?: string;
  loading?: 'lazy' | 'eager';
  /** Enable subtle ±8% vertical scrub parallax */
  parallax?: boolean;
  /** Enable desktop hover zoom 1.04 */
  hoverZoom?: boolean;
  /** When true, parent controls stagger entrance instead of standalone observer */
  managedReveal?: boolean;
  children?: React.ReactNode;
}

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

/**
 * Editorial image container implementing:
 * - Bottom-up clip-path reveal: inset(100% 0% 0% 0%) -> inset(0% 0% 0% 0%)
 * - Entrance scale: 1.15 -> 1 (power3.out)
 * - Subtle ±8% scrub parallax using height-relative absolute positioning (-top-[10%] h-[120%])
 *   so zero container gap is ever exposed at any aspect ratio
 * - Optional 1.04 hover zoom on desktop
 */
export const RevealImage: React.FC<RevealImageProps> = ({
  src,
  alt,
  width,
  height,
  wrapperClassName = '',
  imgClassName = '',
  loading = 'lazy',
  parallax = true,
  hoverZoom = false,
  managedReveal = false,
  children,
}) => {
  const frameRef = useRef<HTMLDivElement>(null);
  const clipRef = useRef<HTMLDivElement>(null);
  const scaleRef = useRef<HTMLDivElement>(null);
  const parallaxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (window.matchMedia(REDUCED_MOTION_QUERY).matches) return;

    const frame = frameRef.current;
    if (!frame) return;

    let disposed = false;
    let observer: IntersectionObserver | null = null;
    let cancelSettle: (() => void) | null = null;
    let revertCtx: (() => void) | null = null;

    void Promise.all([import('gsap'), import('gsap/ScrollTrigger')]).then(
      ([gsapMod, stMod]) => {
        if (disposed || !frameRef.current) return;
        const gsap = gsapMod.gsap || gsapMod.default;
        const ScrollTrigger = stMod.ScrollTrigger || stMod.default;
        gsap.registerPlugin(ScrollTrigger);
        (window as any).ScrollTrigger = ScrollTrigger;

        const el = frameRef.current;

        const ctx = gsap.context(() => {
          if (!managedReveal && clipRef.current && scaleRef.current) {
            const playReveal = () => {
              if (!clipRef.current || !scaleRef.current) return;
              gsap
                .timeline()
                .to(
                  clipRef.current,
                  { clipPath: 'inset(0% 0% 0% 0%)', duration: 0.85, ease: 'power3.out', overwrite: true },
                  0
                )
                .to(
                  scaleRef.current,
                  { scale: 1, duration: 1.0, ease: 'power3.out', overwrite: true },
                  0
                );
              cancelSettle = ensureGsapSettle(gsap, 1150);
            };

            const rect = el.getBoundingClientRect();
            if (rect.bottom < 0) {
              gsap.set(clipRef.current, { clipPath: 'inset(0% 0% 0% 0%)' });
              gsap.set(scaleRef.current, { scale: 1 });
            } else if (rect.top < window.innerHeight * 0.95) {
              gsap.set(clipRef.current, { clipPath: 'inset(100% 0% 0% 0%)' });
              gsap.set(scaleRef.current, { scale: 1.15 });
              playReveal();
            } else {
              gsap.set(clipRef.current, { clipPath: 'inset(100% 0% 0% 0%)' });
              gsap.set(scaleRef.current, { scale: 1.15 });
              observer = new IntersectionObserver(
                ([entry]) => {
                  if (entry.isIntersecting) {
                    observer?.disconnect();
                    observer = null;
                    playReveal();
                  }
                },
                { threshold: 0.04, rootMargin: '0px 0px -3% 0px' }
              );
              observer.observe(el);
            }
          }

          if (parallax && parallaxRef.current) {
            gsap.fromTo(
              parallaxRef.current,
              { yPercent: -8 },
              {
                yPercent: 8,
                ease: 'none',
                scrollTrigger: {
                  trigger: el,
                  start: 'top bottom',
                  end: 'bottom top',
                  scrub: true,
                  refreshPriority: 0,
                },
              }
            );
            const win = window as any;
            if (win.__avStRefreshTimer) window.clearTimeout(win.__avStRefreshTimer);
            win.__avStRefreshTimer = window.setTimeout(() => {
              ScrollTrigger.sort?.();
              ScrollTrigger.refresh?.();
            }, 90);
          }
        }, frameRef);

        revertCtx = () => ctx.revert();
      }
    );

    return () => {
      disposed = true;
      observer?.disconnect();
      cancelSettle?.();
      revertCtx?.();
    };
  }, [managedReveal, parallax, src]);

  return (
    <div
      ref={frameRef}
      data-reveal-frame
      className={`relative overflow-hidden ${hoverZoom ? 'av-hover-zoom-card' : ''} ${wrapperClassName}`}
    >
      <div
        ref={clipRef}
        data-reveal-clip
        className="absolute inset-0 w-full h-full overflow-hidden will-change-[clip-path]"
      >
        <div
          ref={scaleRef}
          data-reveal-scale
          className="relative w-full h-full will-change-transform"
        >
          <div className="relative w-full h-full av-hover-zoom-target">
            <div
              ref={parallaxRef}
              className={`w-full will-change-transform ${
                parallax
                  ? 'absolute inset-x-0 -top-[10%] h-[120%]'
                  : 'relative h-full'
              }`}
            >
              <img
                src={src}
                alt={alt}
                width={width}
                height={height}
                loading={loading}
                decoding="async"
                className={`w-full h-full object-cover ${imgClassName}`}
              />
            </div>
          </div>
        </div>
      </div>
      {children}
    </div>
  );
};
