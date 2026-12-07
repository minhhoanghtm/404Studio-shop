import React, { useEffect, useLayoutEffect, useRef, useState, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Star, ArrowUpRight, ArrowLeft, ArrowRight, X, ChevronLeft, ChevronRight } from 'lucide-react';
import { reviewsApi } from '../../../shared/api';
import { EmptyState, ErrorState } from '../../../shared/components/StatePanel';
import { formatCurrency } from '../../../shared/utils/formatters';
import { extractImageToken } from './ProductCarouselSection';
import { MaskHeading } from '../../../shared/motion';


export interface FeaturedReviewProduct {
  _id?: string;
  id?: string;
  name: string;
  slug?: string;
  price?: number;
  new_price?: number;
  old_price?: number;
  image?: string;
  displayProduct?: any[];
  rating?: number;
}

export interface FeaturedReviewItem {
  _id: string;
  product?: FeaturedReviewProduct;
  rating: number;
  comment: string;
  images?: string[];
  featured?: boolean;
  featuredOrder?: number;
  consentToDisplay?: boolean;
  createdAt?: string;
  user?: {
    _id?: string;
    name?: string;
    fullName?: string;
    avatar?: string | null;
  };
}

interface CustomerReviewsSectionProps {
  excludeImageKeys?: string[];
  onAssetsResolved?: (payload: { productKeys: string[]; imageKeys: string[] }) => void;
}

export const AUTO_ROTATE = true;
export const AUTOPLAY_MS = 4000;
export const ROTATION_MS = 450;
export const PAUSE_MS = AUTOPLAY_MS - ROTATION_MS;
export const MAX_RING_CARDS = 10;
export const MIN_RING_SLOTS = 8;
export const DESKTOP_ELLIPSE_RX_VW = 0.46;
export const MOBILE_ELLIPSE_RX_VW = 0.38;
export const MAX_CARD_TILT_DEG = 12;
export const FRONT_TEXT_DEPTH_THRESHOLD = 0.95;

export const toWebpUrl = (url: string): string => {
  if (!url) return url;
  if (url.includes('images.unsplash.com')) {
    let next = url;
    if (!next.includes('auto=format')) {
      next += next.includes('?') ? '&auto=format' : '?auto=format';
    }
    if (!next.includes('fm=webp')) {
      next += next.includes('?') ? '&fm=webp' : '?fm=webp';
    }
    return next;
  }
  if (url.includes('res.cloudinary.com') && url.includes('/upload/')) {
    if (!url.includes('f_webp') && !url.includes('f_auto')) {
      return url.replace('/upload/', '/upload/f_webp,q_auto/');
    }
  }
  return url;
};

export function buildRingItems<T>(items: T[]): Array<{ item: T; logicalIndex: number }> {
  if (items.length < 3) return [];
  const capped = items.slice(0, MAX_RING_CARDS);
  if (capped.length < MIN_RING_SLOTS) {
    const repeated: Array<{ item: T; logicalIndex: number }> = [];
    for (let i = 0; i < MIN_RING_SLOTS; i += 1) {
      const idx = i % capped.length;
      repeated.push({ item: capped[idx], logicalIndex: idx });
    }
    return repeated;
  }
  return capped.map((item, idx) => ({ item, logicalIndex: idx }));
}

export interface EllipseCardFrame {
  theta: number;
  x: number;
  y: number;
  d: number;
  scale: number;
  opacity: number;
  zIndex: number;
  rotateYDeg: number;
  shadeOpacity: number;
  isFrontCandidate: boolean;
  isInteractive: boolean;
  transform: string;
}

export function computeEllipseCardFrame(
  slotIndex: number,
  totalSlots: number,
  progress: number,
  rxPx: number,
  vhPx: number
): EllipseCardFrame {
  const safeSlots = Math.max(1, totalSlots);
  const theta = (slotIndex / safeSlots) * Math.PI * 2 - progress * Math.PI * 2;
  const sinTheta = Math.sin(theta);
  const cosTheta = Math.cos(theta);

  const x = sinTheta * rxPx;
  const d = (cosTheta + 1) / 2;
  const y = (1 - d) * (-0.05 * vhPx);
  const scale = 0.5 + 0.65 * d ** 2;
  const opacity = 1;
  const zIndex = Math.round(d * 100);
  const rotateYDeg = sinTheta * -MAX_CARD_TILT_DEG;
  const shadeOpacity = Number(((1 - d) * 0.45).toFixed(3));
  const isFrontCandidate = d > FRONT_TEXT_DEPTH_THRESHOLD;
  const isInteractive = d > 0.32;
  const transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0px) scale(${scale.toFixed(4)}) rotateY(${rotateYDeg.toFixed(2)}deg)`;

  return {
    theta,
    x,
    y,
    d,
    scale,
    opacity,
    zIndex,
    rotateYDeg,
    shadeOpacity,
    isFrontCandidate,
    isInteractive,
    transform,
  };
}

export const CustomerReviewsSection: React.FC<CustomerReviewsSectionProps> = ({
  excludeImageKeys = [],
  onAssetsResolved,
}) => {
  const [rawReviews, setRawReviews] = useState<FeaturedReviewItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const [activeSlot, setActiveSlot] = useState(0);
  const [cycleId, setCycleId] = useState(0);
  const [hasSeenOrbit, setHasSeenOrbit] = useState(false);
  const [rotationDoneTick, setRotationDoneTick] = useState(0);

  const [isInView, setIsInView] = useState(
    typeof window !== 'undefined' && typeof IntersectionObserver === 'undefined'
  );
  const [isHovered, setIsHovered] = useState(false);
  const [isTouching, setIsTouching] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [isPageHidden, setIsPageHidden] = useState(() =>
    typeof document !== 'undefined' ? document.hidden : false
  );

  const [reducedMotion, setReducedMotion] = useState(() =>
    typeof window !== 'undefined'
      ? window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false
      : false
  );

  const [windowWidth, setWindowWidth] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1440
  );
  const [viewportHeight, setViewportHeight] = useState(() =>
    typeof window !== 'undefined' ? window.innerHeight : 900
  );
  const [lightboxState, setLightboxState] = useState<{
    review: FeaturedReviewItem & { resolvedPhoto: string };
    photos: string[];
    photoIdx: number;
  } | null>(null);

  const sectionRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<Array<HTMLDivElement | null>>([]);
  const shadeRefs = useRef<Array<HTMLDivElement | null>>([]);
  const overlayRefs = useRef<Array<HTMLDivElement | null>>([]);
  const linkRefs = useRef<Array<HTMLAnchorElement | null>>([]);

  const activeSlotRef = useRef<number>(0);
  const progressRef = useRef<number>(0);
  const pendingProgressRef = useRef<number>(0);
  const currentStepRef = useRef<number>(0);

  const unpinnedRafIdRef = useRef<number | null>(null);
  const dragRafIdRef = useRef<number | null>(null);
  const willChangeTimerRef = useRef<number | null>(null);
  const willChangeActiveRef = useRef<boolean>(false);
  const pauseTimeoutRef = useRef<number | null>(null);
  const remainingPauseMsRef = useRef<number>(PAUSE_MS);
  const pauseStartedAtRef = useRef<number | null>(null);
  const isAnimatingRef = useRef<boolean>(false);

  const pointerActiveRef = useRef<boolean>(false);
  const pointerIdRef = useRef<number | null>(null);
  const dragStartXRef = useRef<number>(0);
  const dragStartYRef = useRef<number>(0);
  const dragStartProgressRef = useRef<number>(0);
  const lastPointerXRef = useRef<number>(0);
  const lastPointerTimeRef = useRef<number>(0);
  const velocityProgressPerMsRef = useRef<number>(0);
  const hasDraggedRef = useRef<boolean>(false);
  const justDraggedRef = useRef<boolean>(false);
  const justDraggedTimerRef = useRef<number | null>(null);
  const lastTouchAtRef = useRef<number>(0);

  useEffect(() => {
    const handleResize = () => {
      setWindowWidth(document.documentElement.clientWidth);
      setViewportHeight(window.innerHeight);
    };
    window.addEventListener('resize', handleResize, { passive: true });
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const handler = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  useEffect(() => {
    const handleVisibility = () => {
      setIsPageHidden(document.hidden);
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, []);

  useEffect(() => {
    let isMounted = true;
    const fetchFeatured = async () => {
      setLoading(true);
      setLoadError(false);
      try {
        const res = await reviewsApi.getFeaturedReviews();
        const raw = res?.data || res;
        const list = Array.isArray(raw) ? raw : raw?.reviews || [];
        if (isMounted) {
          setRawReviews(list);
        }
      } catch {
        if (isMounted) {
          setRawReviews([]);
          setLoadError(true);
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };
    void fetchFeatured();
    return () => {
      isMounted = false;
    };
  }, [retryCount]);

  const reviews = useMemo(() => {
    const seenImages = new Set<string>();
    const seenProducts = new Set<string>();

    const isBlockedImg = (url?: string): boolean => {
      const token = extractImageToken(url);
      if (!token) return true;
      if (seenImages.has(token)) return true;
      return excludeImageKeys.some((b) => b && (token.includes(b) || b.includes(token)));
    };

    const curated: Array<FeaturedReviewItem & { resolvedPhoto: string }> = [];

    for (const rev of rawReviews) {
      const pKey = String(
        rev.product?.slug || rev.product?._id || rev.product?.id || rev.product?.name || ''
      )
        .toLowerCase()
        .trim();

      if (pKey && seenProducts.has(pKey)) continue;

      const candidatePhotos = [...(rev.images || [])].filter(Boolean);
      const chosenPhoto = candidatePhotos.find((u) => !isBlockedImg(u)) || '';

      if (!chosenPhoto) continue;

      seenImages.add(extractImageToken(chosenPhoto));
      if (pKey) seenProducts.add(pKey);

      curated.push({
        ...rev,
        resolvedPhoto: toWebpUrl(chosenPhoto),
      });
    }

    return curated.slice(0, MAX_RING_CARDS);
  }, [rawReviews, excludeImageKeys]);

  useEffect(() => {
    if (loading || !onAssetsResolved) return;
    if (reviews.length < 3) {
      onAssetsResolved({ productKeys: [], imageKeys: [] });
      return;
    }

    const productKeys: string[] = [];
    const imageKeys: string[] = [];

    reviews.forEach((rev) => {
      if (rev.product?._id) productKeys.push(String(rev.product._id));
      if (rev.product?.id) productKeys.push(String(rev.product.id));
      if (rev.product?.slug) productKeys.push(String(rev.product.slug));
      if (rev.product?.name) productKeys.push(String(rev.product.name));
      const pImgToken = extractImageToken(rev.product?.image);
      if (pImgToken) imageKeys.push(pImgToken);
      const rImgToken = extractImageToken(rev.resolvedPhoto);
      if (rImgToken) imageKeys.push(rImgToken);
    });

    onAssetsResolved({ productKeys, imageKeys });
  }, [loading, reviews, onAssetsResolved]);

  const total = reviews.length;
  const hasEnoughReviews = total >= 3;
  const ringItems = useMemo(() => buildRingItems(reviews), [reviews]);
  const ringCount = ringItems.length;

  const isMobile = windowWidth < 768;
  const cardWidth = useMemo(() => {
    if (isMobile) {
      const targetHeightVh = Math.round(viewportHeight * 0.39);
      const maxWidthMobile = Math.min(228, Math.round(windowWidth * 0.54));
      return Math.max(168, Math.min(Math.round((targetHeightVh * 3) / 4), maxWidthMobile));
    }
    const targetHeightVh = Math.round(viewportHeight * 0.5);
    const maxHeightFromViewport = Math.max(240, viewportHeight - 220);
    const desktopHeight = Math.max(240, Math.min(targetHeightVh, maxHeightFromViewport, 560));
    return Math.round((desktopHeight * 3) / 4);
  }, [isMobile, viewportHeight, windowWidth]);

  const cardHeight = Math.min(Math.round((cardWidth * 4) / 3), Math.round(viewportHeight * 0.52 / 1.15));
  const displayWidth = Math.round(cardHeight * 0.75);
  const stageHeight = Math.ceil(cardHeight * 1.15) + 8;

  const setCardsWillChange = useCallback(
    (active: boolean) => {
      if (willChangeActiveRef.current === active) return;
      willChangeActiveRef.current = active;
      const val = active ? 'transform' : 'auto';
      for (let i = 0; i < ringCount; i += 1) {
        const cardEl = cardRefs.current[i];
        if (cardEl) {
          cardEl.style.willChange = val;
        }
      }
    },
    [ringCount]
  );

  const applyProgressToDom = useCallback(
    (progress: number) => {
      if (ringCount === 0) return;

      const vw = typeof window !== 'undefined' ? stageRef.current?.clientWidth || document.documentElement.clientWidth || window.innerWidth || 1440 : 1440;
      const vh = typeof window !== 'undefined' ? window.innerHeight || 900 : 900;
      const mobileViewport = vw < 768;
      const rxPx = vw * (mobileViewport ? MOBILE_ELLIPSE_RX_VW : DESKTOP_ELLIPSE_RX_VW);

      let closestSlot = 0;
      let bestD = -1;
      const frames: EllipseCardFrame[] = new Array(ringCount);

      for (let i = 0; i < ringCount; i += 1) {
        const frame = computeEllipseCardFrame(i, ringCount, progress, rxPx, vh);
        frames[i] = frame;
        if (frame.d > bestD) {
          bestD = frame.d;
          closestSlot = i;
        }
      }

      for (let i = 0; i < ringCount; i += 1) {
        const cardEl = cardRefs.current[i];
        if (!cardEl) continue;

        const frame = frames[i];
        const isFrontCard = i === closestSlot;
        const showOverlay = frame.isFrontCandidate && isFrontCard && !hasDraggedRef.current;

        cardEl.style.transform = frame.transform;
        cardEl.style.opacity = frame.opacity.toFixed(4);
        cardEl.style.zIndex = String(frame.zIndex);
        cardEl.style.pointerEvents = frame.isInteractive ? 'auto' : 'none';
        cardEl.dataset.active = isFrontCard ? 'true' : 'false';

        const shadeEl = shadeRefs.current[i];
        if (shadeEl) {
          shadeEl.style.opacity = String(frame.shadeOpacity);
        }

        const overlayEl = overlayRefs.current[i];
        if (overlayEl) {
          overlayEl.classList.toggle('is-visible', showOverlay);
          overlayEl.dataset.visible = showOverlay ? 'true' : 'false';
        }

        const linkEl = linkRefs.current[i];
        if (linkEl) {
          linkEl.tabIndex = showOverlay ? 0 : -1;
        }
      }

      const logicalIdx = ringItems[closestSlot]?.logicalIndex ?? 0;
      if (stageRef.current) {
        stageRef.current.dataset.activeSlot = String(closestSlot);
        stageRef.current.dataset.activeIndex = String(logicalIdx);
        stageRef.current.dataset.progress = progress.toFixed(4);
      }

      if (closestSlot !== activeSlotRef.current) {
        activeSlotRef.current = closestSlot;
        setActiveSlot(closestSlot);
      }
    },
    [ringCount, ringItems]
  );

  // Sync static ellipse layout whenever viewport dimensions or card counts update
  useEffect(() => {
    if (loading || !hasEnoughReviews || ringCount === 0) return;
    applyProgressToDom(progressRef.current);
  }, [loading, hasEnoughReviews, ringCount, windowWidth, viewportHeight, applyProgressToDom]);

  // Clean up timers & rAF on unmount
  useEffect(() => {
    return () => {
      if (unpinnedRafIdRef.current !== null) window.cancelAnimationFrame(unpinnedRafIdRef.current);
      if (dragRafIdRef.current !== null) window.cancelAnimationFrame(dragRafIdRef.current);
      if (willChangeTimerRef.current !== null) window.clearTimeout(willChangeTimerRef.current);
      if (pauseTimeoutRef.current !== null) window.clearTimeout(pauseTimeoutRef.current);
      if (justDraggedTimerRef.current !== null) window.clearTimeout(justDraggedTimerRef.current);
    };
  }, []);

  // Observe viewport visibility for mobile auto-rotation
  useEffect(() => {
    if (loading || !hasEnoughReviews) return;
    const node = sectionRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setIsInView(true);
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        setIsInView(Boolean(entry?.isIntersecting));
        if (entry?.isIntersecting) setHasSeenOrbit(true);
        document.body.toggleAttribute('data-review-orbit-visible', Boolean(entry?.isIntersecting));
      },
      { threshold: 0.2 }
    );
    observer.observe(node);
    return () => {
      observer.disconnect();
      document.body.removeAttribute('data-review-orbit-visible');
    };
  }, [loading, hasEnoughReviews]);

  const animateUnpinnedToStep = useCallback(
    (targetStep: number, durationMs = ROTATION_MS) => {
      if (ringCount < 3) return;
      if (unpinnedRafIdRef.current !== null) {
        window.cancelAnimationFrame(unpinnedRafIdRef.current);
        unpinnedRafIdRef.current = null;
      }
      if (pauseTimeoutRef.current !== null) {
        window.clearTimeout(pauseTimeoutRef.current);
        pauseTimeoutRef.current = null;
      }
      pauseStartedAtRef.current = null;
      remainingPauseMsRef.current = PAUSE_MS;

      const normalizedSlot = ((targetStep % ringCount) + ringCount) % ringCount;
      currentStepRef.current = targetStep;
      activeSlotRef.current = normalizedSlot;
      setActiveSlot(normalizedSlot);
      setCycleId((prev) => prev + 1);

      const targetProgress = targetStep / ringCount;

      if (reducedMotion || durationMs <= 0) {
        isAnimatingRef.current = false;
        progressRef.current = targetProgress;
        applyProgressToDom(targetProgress);
        setCardsWillChange(false);
        setRotationDoneTick((prev) => prev + 1);
        return;
      }

      const startProgress = progressRef.current;
      const deltaProgress = targetProgress - startProgress;
      if (Math.abs(deltaProgress) < 0.0001) {
        isAnimatingRef.current = false;
        progressRef.current = targetProgress;
        applyProgressToDom(targetProgress);
        setCardsWillChange(false);
        setRotationDoneTick((prev) => prev + 1);
        return;
      }

      isAnimatingRef.current = true;
      setCardsWillChange(true);
      const startTime = Date.now();

      const tick = () => {
        const elapsed = Date.now() - startTime;
        const t = Math.min(1, elapsed / durationMs);
        const eased = 1 - (1 - t) ** 3;
        const nextProgress = startProgress + deltaProgress * eased;
        progressRef.current = nextProgress;
        applyProgressToDom(nextProgress);

        if (t < 1) {
          unpinnedRafIdRef.current = window.requestAnimationFrame(tick);
        } else {
          unpinnedRafIdRef.current = null;
          isAnimatingRef.current = false;
          progressRef.current = targetProgress;
          applyProgressToDom(targetProgress);
          setCardsWillChange(false);
          setRotationDoneTick((prev) => prev + 1);
        }
      };

      unpinnedRafIdRef.current = window.requestAnimationFrame(tick);
    },
    [ringCount, reducedMotion, applyProgressToDom, setCardsWillChange]
  );

  const isAutoplayActive =
    !loading &&
    hasEnoughReviews &&
    AUTO_ROTATE &&
    isInView &&
    !isPageHidden &&
    !isHovered &&
    !isTouching &&
    !isDragging &&
    !reducedMotion;

  useEffect(() => {
    if (!isAutoplayActive || isAnimatingRef.current) return;

    pauseStartedAtRef.current = Date.now();
    pauseTimeoutRef.current = window.setTimeout(() => {
      pauseTimeoutRef.current = null;
      pauseStartedAtRef.current = null;
      remainingPauseMsRef.current = PAUSE_MS;
      animateUnpinnedToStep(currentStepRef.current + 1, ROTATION_MS);
    }, remainingPauseMsRef.current);

    return () => {
      if (pauseTimeoutRef.current !== null) {
        window.clearTimeout(pauseTimeoutRef.current);
        pauseTimeoutRef.current = null;
      }
      if (pauseStartedAtRef.current !== null) {
        const elapsed = Date.now() - pauseStartedAtRef.current;
        remainingPauseMsRef.current = Math.max(50, remainingPauseMsRef.current - elapsed);
        pauseStartedAtRef.current = null;
      }
    };
  }, [isAutoplayActive, rotationDoneTick, cycleId, animateUnpinnedToStep]);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || !ringCount || loading) return;
    let frame = 0;
    let timeout = 0;
    let target = progressRef.current;
    const tick = () => {
      progressRef.current += (target - progressRef.current) * 0.08;
      applyProgressToDom(progressRef.current);
      frame = Math.abs(target - progressRef.current) > 0.0001 ? requestAnimationFrame(tick) : 0;
    };
    const wheel = (event: WheelEvent) => {
      if (event.ctrlKey || !event.cancelable || pointerActiveRef.current) return;
      const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
      if (!delta) return;
      event.preventDefault();
      if (!timeout) target = progressRef.current;
      window.clearTimeout(timeout);
      if (unpinnedRafIdRef.current !== null) {
        cancelAnimationFrame(unpinnedRafIdRef.current);
        unpinnedRafIdRef.current = null;
      }
      const pixels = delta * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? stage.clientHeight : 1);
      target += Math.max(-1, Math.min(1, pixels / 180)) / ringCount;
      if (!reducedMotion && !frame) frame = requestAnimationFrame(tick);
      timeout = window.setTimeout(() => {
        timeout = 0;
        cancelAnimationFrame(frame);
        frame = 0;
        animateUnpinnedToStep(Math.round(target * ringCount), ROTATION_MS);
      }, 150);
    };
    stage.addEventListener('wheel', wheel, { passive: false });
    return () => {
      stage.removeEventListener('wheel', wheel);
      clearTimeout(timeout);
      cancelAnimationFrame(frame);
    };
  }, [loading, ringCount, reducedMotion, applyProgressToDom, animateUnpinnedToStep]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (ringCount === 0) return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
          animateUnpinnedToStep(currentStepRef.current - 1, reducedMotion ? 0 : ROTATION_MS);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
          animateUnpinnedToStep(currentStepRef.current + 1, reducedMotion ? 0 : ROTATION_MS);
      }
    },
    [ringCount, reducedMotion, animateUnpinnedToStep]
  );

  // Horizontal swipe / drag for unpinned mode (mobile & reduced-motion)
  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if ((e.target as HTMLElement | null)?.closest('a')) return;

    if (e.pointerType === 'touch') {
      lastTouchAtRef.current = Date.now();
      setIsTouching(true);
    }

    if (unpinnedRafIdRef.current !== null) {
      window.cancelAnimationFrame(unpinnedRafIdRef.current);
      unpinnedRafIdRef.current = null;
      isAnimatingRef.current = false;
    }

    pointerActiveRef.current = true;
    pointerIdRef.current = e.pointerId;
    dragStartXRef.current = e.clientX;
    dragStartYRef.current = e.clientY;
    dragStartProgressRef.current = progressRef.current;
    lastPointerXRef.current = e.clientX;
    lastPointerTimeRef.current = Date.now();
    velocityProgressPerMsRef.current = 0;
    hasDraggedRef.current = false;
  };

  useEffect(() => {
    if (ringCount === 0) return;

    const progressPerPx = 1 / Math.max(220, windowWidth * 0.72);

    const onPointerMove = (e: PointerEvent) => {
      if (!pointerActiveRef.current) return;
      if (pointerIdRef.current !== null && e.pointerId !== pointerIdRef.current) return;

      const dx = e.clientX - dragStartXRef.current;
      const dy = e.clientY - dragStartYRef.current;

      if (!hasDraggedRef.current) {
        if (Math.abs(dy) > Math.abs(dx) + 8 && Math.abs(dx) < 8) {
          pointerActiveRef.current = false;
          pointerIdRef.current = null;
          setIsTouching(false);
          setIsDragging(false);
          return;
        }
        if (Math.abs(dx) > 6) {
          hasDraggedRef.current = true;
          setIsDragging(true);
          if (!reducedMotion) {
            setCardsWillChange(true);
          }
        }
      }

      if (!hasDraggedRef.current || reducedMotion) return;

      const now = Date.now();
      const dt = Math.max(1, now - lastPointerTimeRef.current);
      const stepDx = e.clientX - lastPointerXRef.current;
      velocityProgressPerMsRef.current = (-stepDx * progressPerPx) / dt;
      lastPointerXRef.current = e.clientX;
      lastPointerTimeRef.current = now;

      progressRef.current = dragStartProgressRef.current - dx * progressPerPx;

      if (dragRafIdRef.current === null) {
        dragRafIdRef.current = window.requestAnimationFrame(() => {
          dragRafIdRef.current = null;
          applyProgressToDom(progressRef.current);
        });
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!pointerActiveRef.current) return;
      if (pointerIdRef.current !== null && e.pointerId !== pointerIdRef.current) return;

      const wasDragging = hasDraggedRef.current;
      const totalDx = e.clientX - dragStartXRef.current;

      pointerActiveRef.current = false;
      pointerIdRef.current = null;
      hasDraggedRef.current = false;
      setIsTouching(false);
      setIsDragging(false);

      if (dragRafIdRef.current !== null) {
        window.cancelAnimationFrame(dragRafIdRef.current);
        dragRafIdRef.current = null;
      }

      if (wasDragging) {
        justDraggedRef.current = true;
        if (justDraggedTimerRef.current !== null) {
          window.clearTimeout(justDraggedTimerRef.current);
        }
        justDraggedTimerRef.current = window.setTimeout(() => {
          justDraggedRef.current = false;
          justDraggedTimerRef.current = null;
        }, 120);

        if (reducedMotion) {
          if (Math.abs(totalDx) > 30) {
            animateUnpinnedToStep(currentStepRef.current + (totalDx < 0 ? 1 : -1), 0);
          }
          return;
        }

        const maxInertia = 1.25 / ringCount;
        const inertia = Math.max(
          -maxInertia,
          Math.min(maxInertia, velocityProgressPerMsRef.current * 150)
        );
        const projectedProgress = progressRef.current + inertia;
        const targetStep = Math.round(projectedProgress * ringCount);
        animateUnpinnedToStep(targetStep, 520);
      }
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
    };
  }, [ringCount, windowWidth, reducedMotion, applyProgressToDom, animateUnpinnedToStep, setCardsWillChange]);

  const handleStageMouseEnter = () => {
    if (Date.now() - lastTouchAtRef.current < 800) return;
    if (typeof window !== 'undefined' && window.matchMedia?.('(hover: none)')?.matches) return;
    setIsHovered(true);
  };

  const handleStageMouseLeave = () => {
    remainingPauseMsRef.current = Math.max(2000, remainingPauseMsRef.current);
    setIsHovered(false);
  };

  useEffect(() => {
    if (!lightboxState) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightboxState(null);
      } else if (e.key === 'ArrowLeft' && lightboxState.photos.length > 1) {
        setLightboxState((prev) =>
          prev ? { ...prev, photoIdx: (prev.photoIdx - 1 + prev.photos.length) % prev.photos.length } : null
        );
      } else if (e.key === 'ArrowRight' && lightboxState.photos.length > 1) {
        setLightboxState((prev) =>
          prev ? { ...prev, photoIdx: (prev.photoIdx + 1) % prev.photos.length } : null
        );
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxState]);

  const handleCardClick = (slotIdx: number) => {
    if (justDraggedRef.current || ringCount === 0) return;

    if (slotIdx < 0) return;
    if (slotIdx === activeSlotRef.current) {
      const entry = ringItems[slotIdx];
      if (entry?.item) {
        const rawPhotos = Array.isArray(entry.item.images) && entry.item.images.length > 0
          ? entry.item.images
          : [entry.item.resolvedPhoto];
        setLightboxState({
          review: entry.item,
          photos: rawPhotos.filter(Boolean),
          photoIdx: 0,
        });
      }
      return;
    }

    let delta = slotIdx - activeSlotRef.current;
    while (delta > ringCount / 2) delta -= ringCount;
    while (delta < -ringCount / 2) delta += ringCount;
    animateUnpinnedToStep(currentStepRef.current + delta, reducedMotion ? 0 : ROTATION_MS);
  };

  if (!loading && total < 3) {
    return null;
  }

  const activeLogicalIndex = ringItems[activeSlot]?.logicalIndex ?? 0;
  const rxInitialPx = windowWidth * (isMobile ? MOBILE_ELLIPSE_RX_VW : DESKTOP_ELLIPSE_RX_VW);

  return (
    <div className="w-full relative">
      <section
        ref={sectionRef}
        id="customer-reviews-section"
        data-testid="section-customer-reviews"
        aria-labelledby="customer-reviews-heading"
        className="av-reviews-viewport-section w-full bg-[#FDFCF9] dark:bg-[var(--bg-page)] text-[var(--text-primary)] relative focus:outline-none flex flex-col justify-center overflow-hidden"
      >
      {/* Subtle botanical sage leaf watermark in top-right corner */}
      <svg
        aria-hidden="true"
        viewBox="0 0 160 160"
        className="pointer-events-none absolute -top-6 right-4 w-40 h-40 text-[#536B5B]/10 hidden md:block"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.1"
      >
        <path d="M24 136 C36 86, 70 46, 136 22 C116 82, 82 118, 24 136 Z" />
        <path d="M24 136 C60 98, 94 64, 136 22" />
      </svg>

      <div className="w-full max-w-[1360px] mx-auto px-6 sm:px-8 lg:px-12 shrink-0">
        {/* Editorial Header */}
        <div className="section-header">
          <div className="section-header-copy space-y-1.5">
            <div className="inline-flex items-center gap-2.5 text-[11px] font-mono uppercase tracking-[0.22em] text-[#536B5B]">
              <span className="w-7 h-px bg-[#C5AD7A]" aria-hidden="true" />
              <span>PHONG CÁCH TỪ CỘNG ĐỒNG</span>
            </div>
            <MaskHeading
              as="h2"
              id="customer-reviews-heading"
              lines={['Khách hàng mặc Atelier']}
              className="section-title font-serif font-light text-[#34483B] dark:text-[var(--text-heading)]"
            />
            <p className="section-subtitle font-sans text-[14px] lg:text-[15px] text-[var(--text-secondary)] leading-[1.45] font-normal">
              Khoảnh khắc đời thường của khách hàng cùng trang phục Atelier.
            </p>
          </div>
        </div>
      </div>

      {loading && (
        <div className="mt-[clamp(10px,2vh,22px)] flex-1 min-h-0 w-full max-w-[1680px] mx-auto px-6 sm:px-8 lg:px-12 flex items-center justify-center gap-4 animate-pulse">
          <div className="hidden lg:block h-[34vh] aspect-[3/4] rounded-[8px] bg-[var(--bg-alt)]" />
          <div className="hidden sm:block h-[42vh] aspect-[3/4] rounded-[8px] bg-[var(--bg-alt)]" />
          <div className="h-[50vh] aspect-[3/4] rounded-[8px] bg-[var(--bg-alt)]" />
          <div className="hidden sm:block h-[42vh] aspect-[3/4] rounded-[8px] bg-[var(--bg-alt)]" />
          <div className="hidden lg:block h-[34vh] aspect-[3/4] rounded-[8px] bg-[var(--bg-alt)]" />
        </div>
      )}

      {!loading && loadError && (
        <div className="mt-6 max-w-2xl mx-auto px-6">
          <ErrorState
            title="Không thể tải đánh giá"
            message="Không thể tải danh sách đánh giá khách hàng từ máy chủ."
            onRetry={() => setRetryCount((c) => c + 1)}
          />
        </div>
      )}

      {!loading && !loadError && total < 3 && (
        <div className="mt-6 max-w-2xl mx-auto px-6">
          <EmptyState
            title="Chưa có đánh giá."
            description="Đánh giá thực tế từ khách hàng sẽ hiển thị tại đây sau khi có đơn hàng hoàn tất."
          />
        </div>
      )}

      {!loading && !loadError && total >= 3 && (
        <div className="mt-[clamp(10px,2vh,22px)] w-full shrink-0 flex flex-col items-center">
          {/* Full-bleed 100vw Elliptical Orbit Stage (perspective: 1400px, overflow-x: clip) */}
          <div
            ref={stageRef}
            data-testid="reviews-carousel-stage"
            data-active-index={activeLogicalIndex}
            data-active-slot={activeSlot}
            data-autoplay-active={isAutoplayActive ? 'true' : 'false'}
            data-pinned-mode="false"
            data-lenis-prevent
            tabIndex={0}
            onKeyDown={handleKeyDown}
            aria-label="Vòng đánh giá khách hàng, dùng phím trái và phải để xoay"
            data-ring-count={ringCount}
            data-progress="0.0000"
            onMouseEnter={handleStageMouseEnter}
            onMouseLeave={handleStageMouseLeave}
            onPointerDown={handleStagePointerDown}
            style={{ height: stageHeight }}
            className="av-reviews-3d-viewport relative select-none touch-pan-y cursor-grab active:cursor-grabbing"
          >
            <div
              ref={ringRef}
              data-testid="reviews-3d-ring"
              className="av-reviews-3d-ring"
            >
              {ringItems.map((entry, idx) => {
                const rev = entry.item;
                const reviewIndex = entry.logicalIndex;
                const initialFrame = computeEllipseCardFrame(
                  idx,
                  ringCount,
                  progressRef.current,
                  rxInitialPx,
                  viewportHeight
                );
                const isInitialFront = idx === activeSlot;
                const showInitialOverlay = initialFrame.isFrontCandidate && isInitialFront;
                const isNearCenterEager =
                  idx === 0 || idx === 1 || idx === ringCount - 1;

                const product = rev.product || {
                  _id: '',
                  name: 'Thiết kế Atelier Vérité',
                  price: 0,
                };
                const productPrice = product.price ?? product.new_price ?? 0;
                const productUrl = `/products/${product.slug || product._id || product.id || ''}`;
                const shortName = rev.user?.name || rev.user?.fullName || 'Khách hàng';

                return (
                  <div
                    key={`ellipse-slot-${idx}`}
                    ref={(el) => {
                      cardRefs.current[idx] = el;
                    }}
                    data-testid="review-card"
                    data-slot-index={idx}
                    data-review-index={reviewIndex}
                    data-active={isInitialFront ? 'true' : 'false'}
                    onClick={() => handleCardClick(idx)}
                    style={{
                      width: displayWidth,
                      height: cardHeight,
                      marginLeft: -displayWidth / 2,
                      marginTop: -cardHeight / 2,
                      transform: initialFrame.transform,
                      opacity: initialFrame.opacity,
                      zIndex: initialFrame.zIndex,
                      pointerEvents: initialFrame.isInteractive ? 'auto' : 'none',
                      willChange: willChangeActiveRef.current ? 'transform' : 'auto',
                    }}
                    className={`av-reviews-3d-card av-cover-frame editorial-dark-card group ${
                      isInitialFront
                        ? 'cursor-pointer'
                        : 'cursor-pointer'
                    }`}
                  >
                    <img
                      src={rev.resolvedPhoto}
                      alt={`Khách hàng ${shortName} mặc trang phục Atelier`}
                      width={displayWidth}
                      height={cardHeight}
                      loading={isNearCenterEager ? 'eager' : 'lazy'}
                      decoding={idx === 0 ? 'sync' : 'async'}
                      draggable={false}
                      onError={(e) => {
                        const imgEl = e.currentTarget;
                        imgEl.style.display = 'none';
                      }}
                      className="av-cover-media w-full h-full object-cover select-none pointer-events-none block transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.04]"
                    />

                    {/* Top-left editorial index & hover hint */}
                    <span className="absolute top-3.5 left-3.5 z-20 font-mono text-[10.5px] tracking-[0.18em] text-[#FDFCF9]/90 tabular-nums drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)] pointer-events-none">
                      {String(reviewIndex + 1).padStart(2, '0')}
                    </span>
                    {isInitialFront && (
                      <span className="hidden md:inline-flex items-center gap-1 absolute top-3.5 right-3.5 z-20 px-2.5 py-1 rounded-full bg-[#34483B]/80 text-[#FDFCF9] text-[10px] font-mono uppercase tracking-[0.12em] opacity-0 group-hover:opacity-100 transition-opacity duration-200 pointer-events-none">
                        Xem trang phục
                      </span>
                    )}

                    {/* Solid card depth darkening via GPU black overlay opacity (no CSS filter) */}
                    <div
                      ref={(el) => {
                        shadeRefs.current[idx] = el;
                      }}
                      aria-hidden="true"
                      className="absolute inset-0 bg-black pointer-events-none z-10"
                      style={{ opacity: initialFrame.shadeOpacity }}
                    />

                    {/* Front Card Editorial Overlay: visible only when d > 0.95 (200ms out, 300ms in) */}
                    <div
                      ref={(el) => {
                        overlayRefs.current[idx] = el;
                      }}
                      data-testid="review-card-overlay"
                      data-visible={showInitialOverlay ? 'true' : 'false'}
                      className={`av-review-card-overlay absolute inset-x-0 bottom-0 p-4 flex flex-col justify-end z-20 ${
                        showInitialOverlay ? 'is-visible' : ''
                      }`}
                    >
                      <div className="flex items-center gap-1 text-[#C5AD7A] mb-1 sm:mb-1.5">
                        {[...Array(5)].map((_, s) => (
                          <Star
                            key={s}
                            className={`w-3 h-3 sm:w-3.5 sm:h-3.5 ${
                              s < (rev.rating || 5)
                                ? 'fill-current text-[#C5AD7A]'
                                : 'text-white/25'
                            }`}
                          />
                        ))}
                      </div>

                      <p className="font-serif italic font-light text-[13px] sm:text-[15px] text-[#FDFCF9] leading-[1.35] sm:leading-[1.4] line-clamp-3">
                        &ldquo;{rev.comment}&rdquo;
                      </p>

                      <p className="font-sans text-[12px] sm:text-[13px] font-medium text-[#FDFCF9]/95 mt-1 sm:mt-1.5">
                        {shortName}
                      </p>

                      <Link
                        ref={(el) => {
                          linkRefs.current[idx] = el;
                        }}
                        to={productUrl}
                        tabIndex={showInitialOverlay ? 0 : -1}
                        onClick={(e) => e.stopPropagation()}
                        className="group/link mt-2 pt-2 sm:mt-2.5 sm:pt-2.5 border-t border-white/20 flex items-center justify-between gap-2 text-[#FDFCF9] hover:underline ease-[cubic-bezier(0.22,1,0.36,1)]"
                      >
                        <span className="font-sans text-[12px] sm:text-[13.5px] truncate">
                          {product.name}
                        </span>
                        <span className="font-sans text-[12px] sm:text-[13.5px] text-[#DCE8DC] av-num-tabular shrink-0 inline-flex items-center gap-1 font-medium">
                          {productPrice > 0 ? formatCurrency(productPrice) : ''}
                          <ArrowUpRight className="w-3.5 h-3.5 stroke-[1.6] transition-transform duration-200 group-hover/link:translate-x-0.5 group-hover/link:-translate-y-0.5" />
                        </span>
                      </Link>
                    </div>

                    {!isInitialFront && (
                      <span className="sr-only">Xem đánh giá {shortName}</span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div data-testid="reviews-progress-dots" className="flex items-center justify-center gap-3 mt-2">
            <button
              type="button"
              aria-label="Đánh giá trước"
              onClick={() => animateUnpinnedToStep(currentStepRef.current - 1, reducedMotion ? 0 : ROTATION_MS)}
              className="w-9 h-9 rounded-full border border-[#EAE5DB] bg-[#FDFCF9] text-[#34483B] hover:bg-[#536B5B] hover:border-[#536B5B] hover:text-[#FDFCF9] hover:scale-105 active:scale-95 transition-all duration-200 flex items-center justify-center cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4 stroke-[1.5]" />
            </button>

            <div className="flex items-center justify-center gap-1">
              {reviews.map((review, i) => (
                <button key={review._id || i} type="button" data-testid="reviews-progress-dot"
                  aria-label={`Đánh giá ${i + 1}`} aria-current={i === activeLogicalIndex}
                  data-active={i === activeLogicalIndex} className="px-1 h-8 cursor-pointer"
                  onClick={() => handleCardClick(ringItems.findIndex((item) => item.logicalIndex === i))}>
                  <span className={`block h-1.5 rounded-full transition-all duration-300 ${i === activeLogicalIndex ? 'w-9 bg-[#536B5B]' : 'w-2 bg-[#A8BFA9]/55'}`} />
                </button>
              ))}
            </div>

            <button
              type="button"
              aria-label="Đánh giá tiếp theo"
              onClick={() => animateUnpinnedToStep(currentStepRef.current + 1, reducedMotion ? 0 : ROTATION_MS)}
              className="w-9 h-9 rounded-full border border-[#EAE5DB] bg-[#FDFCF9] text-[#34483B] hover:bg-[#536B5B] hover:border-[#536B5B] hover:text-[#FDFCF9] hover:scale-105 active:scale-95 transition-all duration-200 flex items-center justify-center cursor-pointer"
            >
              <ArrowRight className="w-4 h-4 stroke-[1.5]" />
            </button>
          </div>
          <p className={`av-review-orbit-hint text-xs text-[var(--text-muted)] ${hasSeenOrbit ? 'is-entered' : ''}`}>Rê chuột vào và cuộn để xoay</p>
        </div>
      )}

      {/* Customer Lookbook Photo Lightbox */}
      {lightboxState && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Ảnh thực tế từ khách hàng Atelier"
          onClick={() => setLightboxState(null)}
          className="fixed inset-0 z-[120] bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-3xl w-full bg-[#FDFCF9] rounded-2xl overflow-hidden border border-[#EAE5DB] shadow-2xl grid grid-cols-1 md:grid-cols-12"
          >
            <button
              type="button"
              aria-label="Đóng xem ảnh"
              onClick={() => setLightboxState(null)}
              className="absolute top-3 right-3 z-20 w-9 h-9 rounded-full bg-[#34483B] text-[#FDFCF9] flex items-center justify-center hover:bg-[#536B5B] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="md:col-span-7 relative bg-[#1C2520] aspect-[3/4] flex items-center justify-center">
              <img
                src={lightboxState.photos[lightboxState.photoIdx] || lightboxState.review.resolvedPhoto}
                alt={`Khách hàng mặc ${lightboxState.review.product?.name || 'Atelier Vérité'}`}
                className="w-full h-full object-cover"
              />
              {lightboxState.photos.length > 1 && (
                <>
                  <button
                    type="button"
                    aria-label="Ảnh trước"
                    onClick={() =>
                      setLightboxState((prev) =>
                        prev ? { ...prev, photoIdx: (prev.photoIdx - 1 + prev.photos.length) % prev.photos.length } : null
                      )
                    }
                    className="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-[#FDFCF9]/90 text-[#34483B] flex items-center justify-center cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Ảnh tiếp theo"
                    onClick={() =>
                      setLightboxState((prev) =>
                        prev ? { ...prev, photoIdx: (prev.photoIdx + 1) % prev.photos.length } : null
                      )
                    }
                    className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-[#FDFCF9]/90 text-[#34483B] flex items-center justify-center cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </>
              )}
            </div>

            <div className="md:col-span-5 p-6 flex flex-col justify-between gap-4 bg-[#FDFCF9] text-[#34483B]">
              <div className="space-y-3">
                <div className="flex items-center gap-1 text-[#C5AD7A]">
                  {[...Array(5)].map((_, s) => (
                    <Star
                      key={s}
                      className={`w-4 h-4 ${
                        s < (lightboxState.review.rating || 5) ? 'fill-current text-[#C5AD7A]' : 'text-[#EAE5DB]'
                      }`}
                    />
                  ))}
                </div>
                <p className="font-serif italic text-lg leading-relaxed text-[#34483B]">
                  &ldquo;{lightboxState.review.comment}&rdquo;
                </p>
                <p className="text-xs font-mono uppercase tracking-[0.14em] text-[#536B5B]">
                  {lightboxState.review.user?.name || lightboxState.review.user?.fullName || 'Khách hàng Atelier'}
                </p>
              </div>

              {lightboxState.review.product && (
                <Link
                  to={`/products/${lightboxState.review.product.slug || lightboxState.review.product._id || ''}`}
                  onClick={() => setLightboxState(null)}
                  className="p-3.5 rounded-xl bg-[#F7F5EF] border border-[#EAE5DB] hover:border-[#A8BFA9] flex items-center justify-between gap-3 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#536B5B]">
                      Sản phẩm trong ảnh
                    </div>
                    <div className="font-serif text-base text-[#34483B] truncate">
                      {lightboxState.review.product.name}
                    </div>
                  </div>
                  <ArrowUpRight className="w-4 h-4 text-[#536B5B] shrink-0" />
                </Link>
              )}
            </div>
          </div>
        </div>
      )}
      </section>
    </div>
  );
};

export default CustomerReviewsSection;
