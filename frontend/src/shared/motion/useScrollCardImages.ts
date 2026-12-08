import { useCallback, useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';

/**
 * Direction of scroll-driven image transitions on ProductCard:
 * - "down": scrolling down brings the next image in from the TOP and pushes the
 *   current image DOWN (positive translateY on the vertical track).
 * - "up": reverses the direction (next image slides in from the bottom).
 */
export const SCROLL_IMAGE_DIRECTION: 'down' | 'up' = 'down';

export const MAX_SCROLL_IMAGES = 3;
const STAGGER_STEP = 0.08;
const PARALLAX_LAG_PERCENT = 15;
const INCOMING_SCALE_BOOST = 0.05;
const SNAP_IDLE_MS = 150;
const SNAP_DURATION_SEC = 0.4;
const SCRUB_SMOOTHING_SEC = 0.8;

// Subtle per-column amplitude variance (<= 1.0) so adjacent cards never flip on
// the exact same pixel yet every card reaches 100% progress before leaving view
const ROW_AMPLITUDE_STAGGER = [1.0, 0.95, 0.98, 0.93] as const;

// Shared debounced ScrollTrigger.refresh() so loading many card images refreshes once
let refreshTimer: number | null = null;
let cachedScrollTrigger: any = null;

export function scheduleScrollTriggerRefresh(delayMs = 150): void {
  if (typeof window === 'undefined') return;
  if (refreshTimer !== null) {
    window.clearTimeout(refreshTimer);
  }
  refreshTimer = window.setTimeout(() => {
    refreshTimer = null;
    const st = cachedScrollTrigger || (window as any).ScrollTrigger;
    if (st && typeof st.refresh === 'function') {
      st.refresh();
    }
  }, delayMs);
}

/**
 * Pure helper mapping raw ScrollTrigger progress [0..1] to a continuous slide index
 * [0..(imageCount - 1)] with row-level wave stagger (k * 0.08 + subtle amplitude variance).
 */
export function computeStaggeredSlideValue(
  rawProgress: number,
  cardIndexInRow: number,
  imageCount: number
): number {
  if (imageCount <= 1) return 0;
  const clampedRaw = Math.max(0, Math.min(1, rawProgress));
  const k = ((cardIndexInRow % 4) + 4) % 4;
  const offset = k * STAGGER_STEP;
  const amplitude = ROW_AMPLITUDE_STAGGER[k] ?? 1;
  // Normalize span so every card in the row starts staggered by k*0.08 yet still
  // completes its full 0 -> 1 journey before leaving the viewport.
  const activeSpan = Math.max(0.56, (1 - offset) * amplitude);
  const staggeredProgress = Math.max(0, Math.min(1, (clampedRaw - offset) / activeSpan));
  return staggeredProgress * (imageCount - 1);
}

/**
 * Pure helper computing track translateY% and per-slide parallax/scale transforms.
 */
export function computeScrollTransforms(
  slideValue: number,
  imageCount: number,
  direction: 'down' | 'up' = SCROLL_IMAGE_DIRECTION
): {
  trackYPercent: number;
  slides: Array<{ yPercent: number; scale: number }>;
} {
  const maxIndex = Math.max(0, imageCount - 1);
  const v = Math.max(0, Math.min(maxIndex, slideValue));
  const dirSign = direction === 'down' ? 1 : -1;
  const trackYPercent = dirSign * v * 100;

  const slides: Array<{ yPercent: number; scale: number }> = [];
  for (let i = 0; i < imageCount; i++) {
    const delta = v - i;
    if (delta > 0) {
      // Outgoing slide: lags ~15% behind the track movement for editorial depth
      const clampedOut = Math.min(1, delta);
      slides.push({
        yPercent: -dirSign * PARALLAX_LAG_PERCENT * clampedOut,
        scale: 1,
      });
    } else if (delta < 0) {
      // Incoming slide: scales 1.05 -> 1 as it arrives into the frame
      const clampedIn = Math.min(1, Math.abs(delta));
      slides.push({
        yPercent: 0,
        scale: 1 + INCOMING_SCALE_BOOST * clampedIn,
      });
    } else {
      slides.push({ yPercent: 0, scale: 1 });
    }
  }

  return { trackYPercent, slides };
}

export interface UseScrollCardImagesOptions {
  cardRef: RefObject<HTMLElement | null>;
  trackRef: RefObject<HTMLDivElement | null>;
  slideImgRefs: RefObject<Array<HTMLImageElement | null>>;
  imageCount: number;
  scrollIndex?: number;
  enabled: boolean;
  isPaused: boolean;
  direction?: 'down' | 'up';
}

export interface UseScrollCardImagesResult {
  activeScrollIndex: number;
  activeScrollIndexRef: RefObject<number>;
  getCurrentSlideValue: () => number;
  restoreScrollTransforms: () => void;
  clearScrollTransforms: () => void;
}

/**
 * Drives the vertical scroll-image track of a single ProductCard using GSAP ScrollTrigger.
 * - Direct DOM transform updates (zero React re-renders per scroll frame).
 * - Pauses automatically when hovered or outside the viewport (including horizontal carousels).
 * - Auto-snaps to the nearest image 150ms after scroll stops (400ms, power2.out).
 */
export function useScrollCardImages({
  cardRef,
  trackRef,
  slideImgRefs,
  imageCount,
  scrollIndex,
  enabled,
  isPaused,
  direction = SCROLL_IMAGE_DIRECTION,
}: UseScrollCardImagesOptions): UseScrollCardImagesResult {
  const [activeScrollIndex, setActiveScrollIndex] = useState(0);
  const activeScrollIndexRef = useRef(0);

  const isPausedRef = useRef(isPaused);
  isPausedRef.current = isPaused;

  const isInViewportRef = useRef(false);
  const gsapRef = useRef<any>(null);
  const stRef = useRef<any>(null);
  const scrubTweenRef = useRef<any>(null);
  const snapTweenRef = useRef<any>(null);
  const snapTimerRef = useRef<number | null>(null);
  const renderStateRef = useRef({ v: 0 });
  const scrollProxyRef = useRef({ rawProgress: 0 });
  const colIndexRef = useRef(0);
  const isSnappedRef = useRef(false);
  const snappedAtProgressRef = useRef(-1);

  const setWillChangeActive = useCallback(
    (active: boolean) => {
      const trackEl = trackRef.current;
      if (!trackEl) return;
      if (active) {
        trackEl.classList.add('is-scroll-active');
      } else {
        trackEl.classList.remove('is-scroll-active');
      }
    },
    [trackRef]
  );

  const applyTransforms = useCallback(
    (slideVal: number) => {
      const trackEl = trackRef.current;
      const gsap = gsapRef.current;
      if (!trackEl || !gsap || imageCount <= 1) return;

      const { trackYPercent, slides } = computeScrollTransforms(slideVal, imageCount, direction);
      gsap.set(trackEl, {
        yPercent: trackYPercent,
        force3D: true,
      });

      const imgs = slideImgRefs.current;
      for (let i = 0; i < slides.length; i++) {
        const img = imgs[i];
        if (!img) continue;
        gsap.set(img, {
          yPercent: slides[i].yPercent,
          scale: slides[i].scale,
          force3D: true,
        });
      }

      const rounded = Math.max(0, Math.min(imageCount - 1, Math.round(slideVal)));
      if (rounded !== activeScrollIndexRef.current) {
        activeScrollIndexRef.current = rounded;
        setActiveScrollIndex(rounded);
      }
    },
    [direction, imageCount, slideImgRefs, trackRef]
  );

  const clearScrollTransforms = useCallback(() => {
    if (snapTimerRef.current !== null) {
      window.clearTimeout(snapTimerRef.current);
      snapTimerRef.current = null;
    }
    snapTweenRef.current?.kill();
    snapTweenRef.current = null;
    isSnappedRef.current = false;
    setWillChangeActive(false);

    const gsap = gsapRef.current;
    const trackEl = trackRef.current;
    if (gsap && trackEl) {
      gsap.set(trackEl, { clearProps: 'transform' });
    } else if (trackEl) {
      trackEl.style.transform = '';
    }

    const imgs = slideImgRefs.current;
    for (let i = 0; i < imgs.length; i++) {
      const img = imgs[i];
      if (!img) continue;
      if (gsap) {
        gsap.set(img, { clearProps: 'transform' });
      } else {
        img.style.transform = '';
      }
    }
  }, [setWillChangeActive, slideImgRefs, trackRef]);

  const restoreScrollTransforms = useCallback(() => {
    if (!enabled || imageCount <= 1 || isPausedRef.current) return;
    const st = stRef.current;
    if (st && typeof st.progress === 'number') {
      const targetV = computeStaggeredSlideValue(st.progress, colIndexRef.current, imageCount);
      scrollProxyRef.current.rawProgress = st.progress;
      renderStateRef.current.v = targetV;
    }
    if (isInViewportRef.current) {
      setWillChangeActive(true);
    }
    applyTransforms(renderStateRef.current.v);
  }, [applyTransforms, enabled, imageCount, setWillChangeActive]);

  const getCurrentSlideValue = useCallback(() => renderStateRef.current.v, []);

  // Respond immediately to hover pause / resume
  useEffect(() => {
    if (!enabled || imageCount <= 1) return;

    if (isPaused) {
      if (snapTimerRef.current !== null) {
        window.clearTimeout(snapTimerRef.current);
        snapTimerRef.current = null;
      }
      snapTweenRef.current?.kill();
      snapTweenRef.current = null;
      isSnappedRef.current = false;
      clearScrollTransforms();
    } else {
      restoreScrollTransforms();
    }
  }, [isPaused, enabled, imageCount, clearScrollTransforms, restoreScrollTransforms]);

  // Main GSAP ScrollTrigger + IntersectionObserver lifecycle
  useEffect(() => {
    if (!enabled || imageCount <= 1 || typeof window === 'undefined') {
      activeScrollIndexRef.current = 0;
      setActiveScrollIndex(0);
      clearScrollTransforms();
      return;
    }

    const cardEl = cardRef.current;
    if (!cardEl) return;

    // Derive stable row column index from explicit prop or DOM sibling position
    if (typeof scrollIndex === 'number' && Number.isFinite(scrollIndex)) {
      colIndexRef.current = scrollIndex;
    } else if (cardEl.parentElement) {
      const parent = cardEl.parentElement;
      const siblings = parent.children;
      let idx = 0;
      for (let i = 0; i < siblings.length; i++) {
        if (siblings[i] === cardEl || siblings[i].contains(cardEl)) {
          idx = i;
          break;
        }
      }
      colIndexRef.current = idx;
    }

    let disposed = false;
    let viewportObserver: IntersectionObserver | null = null;

    const triggerSnap = () => {
      if (disposed || isPausedRef.current || !isInViewportRef.current) return;
      const gsap = gsapRef.current;
      if (!gsap) return;

      const currentV = renderStateRef.current.v;
      const st = stRef.current;
      const currentProgress =
        st && typeof st.progress === 'number' ? st.progress : scrollProxyRef.current.rawProgress;
      const targetV = computeStaggeredSlideValue(currentProgress, colIndexRef.current, imageCount);
      const nearestIdx = Math.max(0, Math.min(imageCount - 1, Math.round(targetV)));

      // Lock snapped state so any trailing scrub catch-up frames cannot pull the card off the snapped slide
      isSnappedRef.current = true;
      snappedAtProgressRef.current = currentProgress;

      if (Math.abs(currentV - nearestIdx) < 0.004) {
        renderStateRef.current.v = nearestIdx;
        applyTransforms(nearestIdx);
        return;
      }

      snapTweenRef.current?.kill();
      snapTweenRef.current = gsap.to(renderStateRef.current, {
        v: nearestIdx,
        duration: SNAP_DURATION_SEC,
        ease: 'power2.out',
        overwrite: true,
        onUpdate: () => {
          if (disposed || isPausedRef.current) return;
          applyTransforms(renderStateRef.current.v);
        },
        onComplete: () => {
          snapTweenRef.current = null;
        },
      });
    };

    const scheduleSnap = () => {
      if (snapTimerRef.current !== null) {
        window.clearTimeout(snapTimerRef.current);
      }
      snapTimerRef.current = window.setTimeout(() => {
        snapTimerRef.current = null;
        triggerSnap();
      }, SNAP_IDLE_MS);
    };

    void Promise.all([import('gsap'), import('gsap/ScrollTrigger')]).then(
      ([gsapMod, stMod]) => {
        if (disposed || !cardRef.current) return;

        const gsap = gsapMod.gsap || gsapMod.default;
        const ScrollTrigger = stMod.ScrollTrigger || stMod.default;
        gsap.registerPlugin(ScrollTrigger);

        gsapRef.current = gsap;
        cachedScrollTrigger = ScrollTrigger;
        if (!(window as any).ScrollTrigger) {
          (window as any).ScrollTrigger = ScrollTrigger;
        }

        const tween = gsap.to(scrollProxyRef.current, {
          rawProgress: 1,
          ease: 'none',
          onUpdate: () => {
            if (disposed || isPausedRef.current || !isInViewportRef.current || isSnappedRef.current) {
              return;
            }
            const nextV = computeStaggeredSlideValue(
              scrollProxyRef.current.rawProgress,
              colIndexRef.current,
              imageCount
            );
            renderStateRef.current.v = nextV;
            applyTransforms(nextV);
          },
          scrollTrigger: {
            trigger: cardEl,
            start: 'top 90%',
            end: 'bottom 20%',
            scrub: SCRUB_SMOOTHING_SEC,
            invalidateOnRefresh: true,
            onUpdate: (self: any) => {
              if (disposed || isPausedRef.current || !isInViewportRef.current) return;
              const prog = self && typeof self.progress === 'number' ? self.progress : 0;
              if (isSnappedRef.current) {
                if (Math.abs(prog - snappedAtProgressRef.current) < 0.002) {
                  return;
                }
                isSnappedRef.current = false;
                snapTweenRef.current?.kill();
                snapTweenRef.current = null;
              }
              scheduleSnap();
            },
            onRefresh: (self: any) => {
              if (disposed || isPausedRef.current) return;
              if (self && typeof self.progress === 'number') {
                const nextV = computeStaggeredSlideValue(
                  self.progress,
                  colIndexRef.current,
                  imageCount
                );
                scrollProxyRef.current.rawProgress = self.progress;
                renderStateRef.current.v = nextV;
                if (isInViewportRef.current) {
                  applyTransforms(nextV);
                }
              }
            },
          },
        });

        scrubTweenRef.current = tween;
        const st = tween.scrollTrigger;
        stRef.current = st;

        // Track both vertical & horizontal viewport visibility (including overflow-x carousels)
        let stEnabled = true;
        if (typeof IntersectionObserver !== 'undefined') {
          viewportObserver = new IntersectionObserver(
            ([entry]) => {
              if (disposed) return;
              const visible = Boolean(entry?.isIntersecting);
              isInViewportRef.current = visible;

              if (visible) {
                if (st && !stEnabled) {
                  st.enable(false);
                  stEnabled = true;
                }
                st?.update?.();
                if (!isPausedRef.current) {
                  setWillChangeActive(true);
                  const currentProgress = st?.progress ?? 0;
                  const nextV = computeStaggeredSlideValue(
                    currentProgress,
                    colIndexRef.current,
                    imageCount
                  );
                  scrollProxyRef.current.rawProgress = currentProgress;
                  renderStateRef.current.v = nextV;
                  applyTransforms(nextV);
                }
              } else {
                if (snapTimerRef.current !== null) {
                  window.clearTimeout(snapTimerRef.current);
                  snapTimerRef.current = null;
                }
                snapTweenRef.current?.kill();
                snapTweenRef.current = null;
                isSnappedRef.current = false;
                setWillChangeActive(false);
                if (st && stEnabled) {
                  st.disable(false);
                  stEnabled = false;
                }
              }
            },
            { root: null, threshold: 0 }
          );
          viewportObserver.observe(cardEl);
        } else {
          isInViewportRef.current = true;
          if (!isPausedRef.current) {
            setWillChangeActive(true);
            applyTransforms(0);
          }
        }
      },
      () => {}
    );

    const onResize = () => scheduleScrollTriggerRefresh(180);
    window.addEventListener('resize', onResize, { passive: true });

    return () => {
      disposed = true;
      window.removeEventListener('resize', onResize);
      viewportObserver?.disconnect();
      if (snapTimerRef.current !== null) {
        window.clearTimeout(snapTimerRef.current);
        snapTimerRef.current = null;
      }
      snapTweenRef.current?.kill();
      snapTweenRef.current = null;
      stRef.current?.kill();
      stRef.current = null;
      scrubTweenRef.current?.kill();
      scrubTweenRef.current = null;
      clearScrollTransforms();
    };
  }, [
    enabled,
    imageCount,
    scrollIndex,
    direction,
    cardRef,
    applyTransforms,
    clearScrollTransforms,
    setWillChangeActive,
  ]);

  return {
    activeScrollIndex,
    activeScrollIndexRef,
    getCurrentSlideValue,
    restoreScrollTransforms,
    clearScrollTransforms,
  };
}
