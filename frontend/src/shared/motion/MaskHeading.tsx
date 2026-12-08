import React, { useEffect, useRef } from 'react';
import { ensureGsapSettle } from './ensureGsapSettle';

interface MaskHeadingProps {
  as?: 'h1' | 'h2' | 'h3';
  id?: string;
  lines: string[];
  className?: string;
  triggerOnScroll?: boolean;
}

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

/**
 * Large serif heading that reveals line-by-line from an overflow-hidden mask
 * using transform (yPercent: 108 -> 0) and power3.out when entering the viewport.
 */
export const MaskHeading: React.FC<MaskHeadingProps> = ({
  as: Tag = 'h2',
  id,
  lines,
  className = '',
  triggerOnScroll = true,
}) => {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const linesKey = lines.join('|');

  useEffect(() => {
    if (!triggerOnScroll || typeof window === 'undefined') return;
    if (window.matchMedia(REDUCED_MOTION_QUERY).matches) return;

    const root = headingRef.current;
    if (!root) return;

    let disposed = false;
    let observer: IntersectionObserver | null = null;
    let revertCtx: (() => void) | null = null;
    let cancelSettle: (() => void) | null = null;
    let failsafeTimer: number | null = null;

    void import('gsap').then((gsapMod) => {
      if (disposed || !headingRef.current) return;
      const gsap = gsapMod.gsap || gsapMod.default;
      const el = headingRef.current;
      const lineEls = el.querySelectorAll('.av-mask-line-inner');
      if (!lineEls || lineEls.length === 0) return;

      const ctx = gsap.context(() => {
        const playReveal = () => {
          if (failsafeTimer !== null) {
            window.clearTimeout(failsafeTimer);
            failsafeTimer = null;
          }
          gsap.to(lineEls, {
            yPercent: 0,
            opacity: 1,
            duration: 0.85,
            stagger: 0.07,
            ease: 'power3.out',
            overwrite: true,
          });
          cancelSettle = ensureGsapSettle(gsap, 980);
        };

        const rect = el.getBoundingClientRect();
        if (rect.bottom < 0) {
          gsap.set(lineEls, { yPercent: 0, opacity: 1 });
          return;
        }
        if (rect.top < window.innerHeight * 0.96) {
          gsap.set(lineEls, { yPercent: 104, opacity: 0.01 });
          playReveal();
          return;
        }

        gsap.set(lineEls, { yPercent: 104, opacity: 0.01 });
        observer = new IntersectionObserver(
          ([entry]) => {
            if (entry.isIntersecting) {
              observer?.disconnect();
              observer = null;
              playReveal();
            }
          },
          { threshold: 0.04, rootMargin: '0px 0px -4% 0px' }
        );
        observer.observe(el);

        failsafeTimer = window.setTimeout(() => {
          if (!headingRef.current) return;
          const cur = headingRef.current.getBoundingClientRect();
          if (cur.top < window.innerHeight * 1.15) {
            observer?.disconnect();
            observer = null;
            playReveal();
          }
        }, 1800);
      }, headingRef);

      revertCtx = () => ctx.revert();
    }, () => {});

    return () => {
      disposed = true;
      observer?.disconnect();
      if (failsafeTimer !== null) window.clearTimeout(failsafeTimer);
      cancelSettle?.();
      revertCtx?.();
    };
  }, [triggerOnScroll, linesKey]);

  return (
    <Tag ref={headingRef} id={id} className={className}>
      {lines.map((line, idx) => (
        <span
          key={`${idx}-${line}`}
          className="block overflow-hidden py-[0.18em] -my-[0.14em]"
        >
          <span className="av-mask-line-inner block will-change-transform">
            {idx > 0 ? ` ${line}` : line}
          </span>
        </span>
      ))}
    </Tag>
  );
};
