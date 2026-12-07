import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  NavigateOptions,
  To,
  useLocation,
  useNavigationType,
  useNavigate,
} from 'react-router-dom';
import { prefersReducedMotion } from './useRevealInView';

export type CurtainPhase = 'idle' | 'armed' | 'closing' | 'covered' | 'opening';

export const CURTAIN_CLOSE_MS = 400;
export const CURTAIN_HOLD_MIN_MS = 70;
export const CURTAIN_READY_TIMEOUT_MS = 2200;
export const CURTAIN_OPEN_MS = 480;

interface CurtainTransitionContextValue {
  phase: CurtainPhase;
  isTransitioning: boolean;
  navigateWithCurtain: (to: To, options?: NavigateOptions) => void;
  notifyRouteRendered: (routeKey: string) => void;
}

const CurtainTransitionContext = createContext<CurtainTransitionContextValue | null>(null);

function resolveTargetUrl(to: To): URL | null {
  if (typeof window === 'undefined') return null;
  try {
    if (typeof to === 'string') {
      return new URL(to, window.location.origin);
    }
    const path = to.pathname ?? window.location.pathname;
    const search = to.search ?? '';
    const hash = to.hash ?? '';
    return new URL(`${path}${search}${hash}`, window.location.origin);
  } catch {
    return null;
  }
}

function shouldSkipCurtainForRoutePair(currentPathname: string, targetPathname: string): boolean {
  // Prioritize operational speed on Admin Dashboard routes
  if (currentPathname.startsWith('/admin') && targetPathname.startsWith('/admin')) {
    return true;
  }
  // Same pathname changes (filter query params, tab query params, same-page anchors) should stay instant
  if (currentPathname === targetPathname) {
    return true;
  }
  return false;
}

export const CurtainTransitionProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const rawNavigate = useNavigate();
  const location = useLocation();
  const navigationType = useNavigationType();

  const [phase, setPhase] = useState<CurtainPhase>('idle');
  const phaseRef = useRef<CurtainPhase>('idle');
  phaseRef.current = phase;

  const locationRef = useRef(location);
  locationRef.current = location;

  const tokenRef = useRef(0);
  const pendingNavRef = useRef<{ to: To; options?: NavigateOptions; targetKey: string } | null>(
    null
  );
  const routeReadyRef = useRef(false);
  const coveredAtRef = useRef(0);
  const navigatedFromKeyRef = useRef('');

  const rafRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const openTimerRef = useRef<number | null>(null);
  const holdTimerRef = useRef<number | null>(null);
  const failsafeTimerRef = useRef<number | null>(null);

  const clearAllTimers = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    if (failsafeTimerRef.current !== null) {
      window.clearTimeout(failsafeTimerRef.current);
      failsafeTimerRef.current = null;
    }
  }, []);

  const beginOpening = useCallback(
    (activeToken: number) => {
      if (tokenRef.current !== activeToken) return;
      if (holdTimerRef.current !== null) {
        window.clearTimeout(holdTimerRef.current);
        holdTimerRef.current = null;
      }
      if (failsafeTimerRef.current !== null) {
        window.clearTimeout(failsafeTimerRef.current);
        failsafeTimerRef.current = null;
      }

      setPhase('opening');
      openTimerRef.current = window.setTimeout(() => {
        if (tokenRef.current !== activeToken) return;
        pendingNavRef.current = null;
        setPhase('idle');
      }, CURTAIN_OPEN_MS);
    },
    []
  );

  const scheduleOpenAfterHold = useCallback(
    (activeToken: number) => {
      if (tokenRef.current !== activeToken) return;
      const elapsed = Date.now() - coveredAtRef.current;
      const remainingHold = Math.max(16, CURTAIN_HOLD_MIN_MS - elapsed);

      if (holdTimerRef.current !== null) {
        window.clearTimeout(holdTimerRef.current);
      }
      holdTimerRef.current = window.setTimeout(() => {
        // Wait an extra rAF so the newly mounted route paints cleanly behind the closed curtains
        rafRef.current = window.requestAnimationFrame(() => {
          beginOpening(activeToken);
        });
      }, remainingHold);
    },
    [beginOpening]
  );

  const notifyRouteRendered = useCallback(
    (routeKey: string) => {
      const pending = pendingNavRef.current;
      if (phaseRef.current !== 'covered' || !pending) return;
      // Ignore stale render effect for the previous route unless target equals current
      if (
        navigatedFromKeyRef.current &&
        routeKey === navigatedFromKeyRef.current &&
        pending.targetKey !== navigatedFromKeyRef.current
      ) {
        return;
      }
      if (routeReadyRef.current) return;
      routeReadyRef.current = true;
      scheduleOpenAfterHold(tokenRef.current);
    },
    [scheduleOpenAfterHold]
  );

  const navigateWithCurtain = useCallback(
    (to: To, options?: NavigateOptions) => {
      if (typeof window === 'undefined' || prefersReducedMotion()) {
        rawNavigate(to, options);
        return;
      }

      const targetUrl = resolveTargetUrl(to);
      const current = locationRef.current;
      if (!targetUrl) {
        rawNavigate(to, options);
        return;
      }

      const targetKey = `${targetUrl.pathname}${targetUrl.search}`;
      const currentKey = `${current.pathname}${current.search}`;

      if (targetKey === currentKey && targetUrl.hash === current.hash) {
        return;
      }

      if (shouldSkipCurtainForRoutePair(current.pathname, targetUrl.pathname)) {
        rawNavigate(to, options);
        return;
      }

      // Rapid clicks while closing: update destination so we navigate once to the latest target
      if (phaseRef.current === 'armed' || phaseRef.current === 'closing') {
        pendingNavRef.current = { to, options, targetKey };
        return;
      }

      // Rapid click while covered or opening: restart smoothly into closing with a fresh token
      clearAllTimers();
      tokenRef.current += 1;
      const activeToken = tokenRef.current;
      pendingNavRef.current = { to, options, targetKey };
      routeReadyRef.current = false;

      const enterClosing = () => {
        if (tokenRef.current !== activeToken) return;
        setPhase('closing');

        closeTimerRef.current = window.setTimeout(() => {
          if (tokenRef.current !== activeToken) return;
          const latestPending = pendingNavRef.current;
          if (!latestPending) {
            setPhase('idle');
            return;
          }

          coveredAtRef.current = Date.now();
          navigatedFromKeyRef.current = `${locationRef.current.pathname}${locationRef.current.search}`;
          routeReadyRef.current = false;
          setPhase('covered');

          // Execute route change strictly once curtains are fully closed
          rawNavigate(latestPending.to, latestPending.options);

          // Failsafe ensures slow or failed pages never leave curtains stuck closed
          failsafeTimerRef.current = window.setTimeout(() => {
            if (tokenRef.current === activeToken && phaseRef.current === 'covered') {
              beginOpening(activeToken);
            }
          }, CURTAIN_READY_TIMEOUT_MS);
        }, CURTAIN_CLOSE_MS);
      };

      if (phaseRef.current === 'idle') {
        setPhase('armed');
        rafRef.current = window.requestAnimationFrame(() => {
          rafRef.current = window.requestAnimationFrame(enterClosing);
        });
      } else {
        // Already mounted (was opening/covered): transition smoothly right away
        enterClosing();
      }
    },
    [rawNavigate, clearAllTimers, beginOpening]
  );

  // Synchronize Browser Back/Forward (POP) so history state never drifts
  useEffect(() => {
    if (navigationType !== 'POP') return;
    clearAllTimers();
    tokenRef.current += 1;
    pendingNavRef.current = null;
    routeReadyRef.current = false;
    if (phaseRef.current !== 'idle') {
      setPhase('idle');
    }
  }, [navigationType, location.key, clearAllTimers]);

  // Global capture-phase click listener for internal <a> / <Link> / <NavLink>
  useEffect(() => {
    if (typeof document === 'undefined') return;

    const handleCaptureClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      if (prefersReducedMotion()) return;

      const target = event.target as HTMLElement | null;
      const anchor = target?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!anchor) return;

      if (
        anchor.target &&
        anchor.target !== '_self'
      ) {
        return;
      }
      if (
        anchor.hasAttribute('download') ||
        anchor.getAttribute('data-no-curtain') === 'true' ||
        anchor.rel?.split(/\s+/).includes('external')
      ) {
        return;
      }

      const rawHref = anchor.getAttribute('href');
      if (
        !rawHref ||
        rawHref.startsWith('#') ||
        rawHref.startsWith('mailto:') ||
        rawHref.startsWith('tel:') ||
        rawHref.startsWith('javascript:')
      ) {
        return;
      }

      let parsedUrl: URL;
      try {
        parsedUrl = new URL(anchor.href, window.location.href);
      } catch {
        return;
      }

      if (parsedUrl.origin !== window.location.origin) return;

      const current = locationRef.current;
      if (shouldSkipCurtainForRoutePair(current.pathname, parsedUrl.pathname)) {
        return;
      }

      // Cancel React Router's synchronous navigation WITHOUT stopping propagation so
      // menu/drawer onClick handlers on the link still execute normally.
      event.preventDefault();
      navigateWithCurtain(`${parsedUrl.pathname}${parsedUrl.search}${parsedUrl.hash}`);
    };

    document.addEventListener('click', handleCaptureClick, true);
    return () => {
      document.removeEventListener('click', handleCaptureClick, true);
    };
  }, [navigateWithCurtain]);

  useEffect(() => clearAllTimers, [clearAllTimers]);

  const value = useMemo<CurtainTransitionContextValue>(
    () => ({
      phase,
      isTransitioning: phase !== 'idle',
      navigateWithCurtain,
      notifyRouteRendered,
    }),
    [phase, navigateWithCurtain, notifyRouteRendered]
  );

  return (
    <CurtainTransitionContext.Provider value={value}>
      {children}
    </CurtainTransitionContext.Provider>
  );
};

export function useCurtainTransition() {
  return useContext(CurtainTransitionContext);
}

/**
 * Drop-in alternative to `useNavigate` for programmatic storefront page transitions.
 * Falls back transparently to React Router's `useNavigate` when rendered outside `CurtainTransitionProvider` (e.g. unit tests).
 */
export function useCurtainNavigate() {
  const ctx = useContext(CurtainTransitionContext);
  const rawNavigate = useNavigate();

  return useCallback(
    (to: To, options?: NavigateOptions) => {
      if (ctx) {
        ctx.navigateWithCurtain(to, options);
      } else {
        rawNavigate(to, options);
      }
    },
    [ctx, rawNavigate]
  );
}
