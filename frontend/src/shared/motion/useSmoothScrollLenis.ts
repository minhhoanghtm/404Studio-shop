import { useEffect } from 'react';

const DESKTOP_POINTER_QUERY = '(min-width: 1024px) and (hover: hover) and (pointer: fine)';
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

/**
 * Lazily initializes Lenis smooth scrolling on desktop only and synchronizes
 * every frame with GSAP ScrollTrigger. Cleans up completely on unmount or
 * when viewport/motion media queries change.
 */
export function useSmoothScrollLenis(enabled = true): void {
  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return;

    const desktopMq = window.matchMedia(DESKTOP_POINTER_QUERY);
    const reducedMq = window.matchMedia(REDUCED_MOTION_QUERY);

    let disposed = false;
    let cleanupCurrentInstance: (() => void) | null = null;

    const bootOrTeardown = () => {
      if (cleanupCurrentInstance) {
        cleanupCurrentInstance();
        cleanupCurrentInstance = null;
      }

      // Strictly disable Lenis on mobile/touch or prefers-reduced-motion
      if (disposed || !desktopMq.matches || reducedMq.matches) {
        return;
      }

      let localDisposed = false;
      let innerTeardown: (() => void) | null = null;

      cleanupCurrentInstance = () => {
        localDisposed = true;
        if (innerTeardown) {
          innerTeardown();
          innerTeardown = null;
        }
      };

      void Promise.all([
        import('lenis'),
        import('gsap'),
        import('gsap/ScrollTrigger'),
      ]).then(([lenisMod, gsapMod, stMod]) => {
        if (localDisposed || disposed) return;

        const Lenis = lenisMod.default;
        const gsap = gsapMod.gsap || gsapMod.default;
        const ScrollTrigger = stMod.ScrollTrigger || stMod.default;

        gsap.registerPlugin(ScrollTrigger);

        const lenis = new Lenis({
          lerp: 0.095,
          smoothWheel: true,
          syncTouch: false,
          prevent: (node: HTMLElement) =>
            Boolean(
              node?.closest?.(
                '[role="dialog"], [data-lenis-prevent], .modal-dialog-body, .admin-content-scrollbar'
              )
            ),
        });

        const onLenisScroll = () => {
          ScrollTrigger.update();
        };

        lenis.on('scroll', onLenisScroll);

        const tickerFn = (time: number) => {
          lenis.raf(time * 1000);
        };

        gsap.ticker.add(tickerFn);
        gsap.ticker.lagSmoothing(0);

        (window as any).lenis = lenis;
        (window as any).ScrollTrigger = ScrollTrigger;

        // Recalculate trigger positions once Lenis is attached
        ScrollTrigger.refresh();

        innerTeardown = () => {
          lenis.off('scroll', onLenisScroll);
          gsap.ticker.remove(tickerFn);
          lenis.destroy();
          if ((window as any).lenis === lenis) {
            delete (window as any).lenis;
          }
        };
      }, () => {});
    };

    bootOrTeardown();

    desktopMq.addEventListener('change', bootOrTeardown);
    reducedMq.addEventListener('change', bootOrTeardown);

    return () => {
      disposed = true;
      desktopMq.removeEventListener('change', bootOrTeardown);
      reducedMq.removeEventListener('change', bootOrTeardown);
      if (cleanupCurrentInstance) {
        cleanupCurrentInstance();
        cleanupCurrentInstance = null;
      }
    };
  }, [enabled]);
}
