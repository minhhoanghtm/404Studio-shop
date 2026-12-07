import { useEffect, useRef, useState } from 'react';

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

export type RevealState = 'idle' | 'pending' | 'visible';

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return true;
  }
  return window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState<boolean>(() => prefersReducedMotion());

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia(REDUCED_MOTION_QUERY);
    const update = () => setReduced(mq.matches);
    update();

    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', update);
      return () => mq.removeEventListener('change', update);
    }
    mq.addListener?.(update);
    return () => mq.removeListener?.(update);
  }, []);

  return reduced;
}

interface UseRevealInViewOptions {
  /** Reveal immediately on mount without waiting for viewport intersection */
  immediate?: boolean;
  /** IntersectionObserver threshold */
  threshold?: number;
  /** IntersectionObserver rootMargin */
  rootMargin?: string;
}

/**
 * Progressive-enhancement viewport reveal hook.
 * Starts 'idle' (opacity: 1 in CSS) so SSR, no-JS, or failed observers never hide content.
 * Arms 'pending' only when actively off-screen below fold with working IntersectionObserver,
 * transitions once to 'visible' on intersection (with scroll + failsafe recovery).
 */
export function useRevealInView<T extends HTMLElement = HTMLDivElement>({
  immediate = false,
  threshold = 0.06,
  rootMargin = '0px 0px -4% 0px',
}: UseRevealInViewOptions = {}) {
  const ref = useRef<T | null>(null);
  const reducedMotion = usePrefersReducedMotion();
  const [revealState, setRevealState] = useState<RevealState>(() =>
    immediate || reducedMotion ? 'visible' : 'idle'
  );

  useEffect(() => {
    if (immediate || reducedMotion) {
      setRevealState('visible');
      return;
    }

    if (typeof window === 'undefined' || typeof IntersectionObserver === 'undefined') {
      setRevealState('visible');
      return;
    }

    const el = ref.current;
    if (!el) return;

    const rect = el.getBoundingClientRect();
    // Already in viewport or already scrolled past above fold: show immediately
    if (rect.top < window.innerHeight * 0.96) {
      setRevealState('visible');
      return;
    }

    setRevealState('pending');

    let done = false;
    const markVisible = () => {
      if (done) return;
      done = true;
      setRevealState('visible');
      observer?.disconnect();
    };

    const observer: IntersectionObserver | null = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (
            entry.isIntersecting ||
            (entry.boundingClientRect && entry.boundingClientRect.top < window.innerHeight * 0.98)
          ) {
            markVisible();
            break;
          }
        }
      },
      { threshold, rootMargin }
    );
    observer.observe(el);

    // Failsafe in case layout jumps without triggering an observer callback
    const safetyTimer = window.setTimeout(() => {
      if (!ref.current) return;
      const currentRect = ref.current.getBoundingClientRect();
      if (currentRect.top < window.innerHeight * 1.15) {
        markVisible();
      }
    }, 1800);

    return () => {
      done = true;
      observer?.disconnect();
      window.clearTimeout(safetyTimer);
    };
  }, [immediate, reducedMotion, threshold, rootMargin]);

  return {
    ref,
    isVisible: revealState !== 'pending',
    revealState,
  };
}
