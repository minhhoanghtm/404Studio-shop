import React, { useLayoutEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { Z_INDEX } from '../config/zIndex';

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

/**
 * Architectural sliding overlay curtain (~600ms total, power3.out) between route transitions.
 * Sweeps continuously upward (100% -> 0% -> -100%) using transform + opacity only,
 * with pointer-events-none so clicks are never blocked.
 */
export const PageTransitionCurtain: React.FC = () => {
  const { pathname } = useLocation();
  const curtainRef = useRef<HTMLDivElement>(null);
  const prevPathRef = useRef<string>(pathname);
  const gsapCacheRef = useRef<any>(null);

  React.useEffect(() => {
    if (typeof window === 'undefined') return;
    if (window.matchMedia(REDUCED_MOTION_QUERY).matches) return;
    const timer = window.setTimeout(() => {
      void import('gsap').then((mod) => {
        gsapCacheRef.current = mod.gsap || mod.default;
      });
    }, 2500);
    return () => window.clearTimeout(timer);
  }, []);

  useLayoutEffect(() => {
    if (prevPathRef.current === pathname) return;
    prevPathRef.current = pathname;

    if (typeof window === 'undefined') return;
    if (window.matchMedia(REDUCED_MOTION_QUERY).matches) return;

    const curtain = curtainRef.current;
    if (!curtain) return;

    const runCurtain = (gsap: any) => {
      gsap.killTweensOf(curtain);
      const tl = gsap.timeline({
        onComplete: () => {
          gsap.set(curtain, { autoAlpha: 0, yPercent: 100 });
        },
      });
      tl.set(curtain, { yPercent: 100, autoAlpha: 1 })
        .to(curtain, {
          yPercent: 0,
          duration: 0.24,
          ease: 'power3.out',
        })
        .to(curtain, {
          yPercent: -100,
          duration: 0.38,
          ease: 'power3.out',
        });
    };

    if (gsapCacheRef.current) {
      runCurtain(gsapCacheRef.current);
    } else {
      void import('gsap').then((mod) => {
        const gsap = mod.gsap || mod.default;
        gsapCacheRef.current = gsap;
        runCurtain(gsap);
      });
    }
  }, [pathname]);

  return (
    <div
      ref={curtainRef}
      data-testid="page-transition-curtain"
      aria-hidden="true"
      style={{
        zIndex: Z_INDEX.pageTransition,
        transform: 'translate3d(0, 100%, 0)',
        opacity: 0,
      }}
      className="fixed inset-0 pointer-events-none bg-[#181715] will-change-transform flex items-center justify-center"
    >
      <span className="font-serif font-light text-lg tracking-[0.22em] text-[#FAF8F3]/85 uppercase select-none">
        ATELIER VÉRITÉ
      </span>
    </div>
  );
};
