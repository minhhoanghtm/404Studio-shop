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
  /** Enable subtle ±5% vertical scrub parallax (strictly for Hero & Lookbook) */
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
 * - Soft editorial reveal: opacity 0 -> 1, scale 1.04 -> 1 (850ms, ease-luxury)
 * - Optional subtle ±5% scrub parallax restricted strictly to Hero/Lookbook surfaces
 * - Optional 1.08 hover zoom via unified .av-cover-frame / .av-cover-media tokens
 */
export const RevealImage: React.FC<RevealImageProps> = ({
  src,
  alt,
  width,
  height,
  wrapperClassName = '',
  imgClassName = '',
  loading = 'lazy',
  parallax = false,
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
    let failsafeTimer: number | null = null;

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
              if (failsafeTimer !== null) {
                window.clearTimeout(failsafeTimer);
                failsafeTimer = null;
              }
              if (!clipRef.current || !scaleRef.current) return;
              gsap
                .timeline()
                .to(
                  clipRef.current,
                  { opacity: 1, duration: 0.85, ease: 'power3.out', overwrite: true },
                  0
                )
                .to(
                  scaleRef.current,
                  { scale: 1, duration: 0.85, ease: 'power3.out', overwrite: true },
                  0
                );
              cancelSettle = ensureGsapSettle(gsap, 980);
            };

            const rect = el.getBoundingClientRect();
            if (rect.bottom < 0) {
              gsap.set(clipRef.current, { opacity: 1 });
              gsap.set(scaleRef.current, { scale: 1 });
            } else if (rect.top < window.innerHeight * 0.96) {
              gsap.set(clipRef.current, { opacity: 0 });
              gsap.set(scaleRef.current, { scale: 1.04 });
              playReveal();
            } else {
              gsap.set(clipRef.current, { opacity: 0 });
              gsap.set(scaleRef.current, { scale: 1.04 });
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

              failsafeTimer = window.setTimeout(() => {
                if (!frameRef.current) return;
                const cur = frameRef.current.getBoundingClientRect();
                if (cur.top < window.innerHeight * 1.15) {
                  observer?.disconnect();
                  observer = null;
                  playReveal();
                }
              }, 1800);
            }
          }

          if (parallax && parallaxRef.current) {
            gsap.fromTo(
              parallaxRef.current,
              { yPercent: -5 },
              {
                yPercent: 5,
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
      },
      () => {}
    );

    return () => {
      disposed = true;
      observer?.disconnect();
      if (failsafeTimer !== null) window.clearTimeout(failsafeTimer);
      cancelSettle?.();
      revertCtx?.();
    };
  }, [managedReveal, parallax, src]);

  return (
    <div
      ref={frameRef}
      data-reveal-frame
      className={`relative overflow-hidden ${hoverZoom ? 'av-cover-frame' : ''} ${wrapperClassName}`}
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
          <div className="relative w-full h-full av-cover-media">
            <div
              ref={parallaxRef}
              className={`w-full will-change-transform ${
                parallax
                  ? 'absolute inset-x-0 -top-[6%] h-[112%]'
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
