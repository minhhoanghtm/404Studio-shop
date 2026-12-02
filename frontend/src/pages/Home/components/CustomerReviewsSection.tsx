import React, { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Star, ArrowUpRight } from 'lucide-react';
import { reviewsApi } from '../../../shared/api';
import { formatCurrency } from '../../../shared/utils/formatters';
import { extractImageToken } from './ProductCarouselSection';
import { MagneticLink, MaskHeading } from '../../../shared/motion';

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

export const AUTOPLAY_MS = 4000;
export const ROTATION_MS = 900;
export const PAUSE_MS = 3100;
export const MAX_RING_CARDS = 8;
export const MIN_RING_SLOTS = 6;
const TEXT_EASING = 'cubic-bezier(0.22, 1, 0.36, 1)';

const REVIEW_PORTRAIT_FALLBACKS = [
  'https://images.unsplash.com/photo-1529139574466-a303027c1d8b?auto=format&fit=crop&fm=webp&w=900&h=1200&q=82',
  'https://images.unsplash.com/photo-1485968579580-b6d095142e6e?auto=format&fit=crop&fm=webp&w=900&h=1200&q=82',
  'https://images.unsplash.com/photo-1496747611176-843222e1e57c?auto=format&fit=crop&fm=webp&w=900&h=1200&q=82',
  'https://images.unsplash.com/photo-1503342217505-b0a15ec3261c?auto=format&fit=crop&fm=webp&w=900&h=1200&q=82',
  'https://images.unsplash.com/photo-1524504388940-b1c1722653e1?auto=format&fit=crop&fm=webp&w=900&h=1200&q=82',
  'https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&fm=webp&w=900&h=1200&q=82',
];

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
  if (capped.length < 5) {
    const repeated: Array<{ item: T; logicalIndex: number }> = [];
    for (let i = 0; i < MIN_RING_SLOTS; i += 1) {
      const idx = i % capped.length;
      repeated.push({ item: capped[idx], logicalIndex: idx });
    }
    return repeated;
  }
  return capped.map((item, idx) => ({ item, logicalIndex: idx }));
}

export function computeCylinderRadius(cardWidth: number, count: number, gap = 40): number {
  if (count < 3) return Math.round(cardWidth);
  return Math.round(cardWidth / 2 / Math.tan(Math.PI / count) + gap);
}

export function normalizeAngleDeg(deg: number): number {
  let wrapped = ((deg + 180) % 360 + 360) % 360 - 180;
  if (wrapped <= -180) wrapped += 360;
  return wrapped;
}

export function computeCardDepthMetrics(
  relDeg: number,
  stepDeg: number,
  isMobile: boolean
): { opacity: number; shadeOpacity: number; isInteractive: boolean } {
  const absDeg = Math.abs(relDeg);
  const cosVal = Math.cos((relDeg * Math.PI) / 180);
  const depthFactor = Math.max(0, (cosVal + 1) / 2);

  if (isMobile) {
    const isNearFront = absDeg <= stepDeg * 1.15;
    const opacity = isNearFront
      ? Number((0.35 + 0.65 * Math.max(0, cosVal)).toFixed(3))
      : 0.08;
    const shadeOpacity = Number((0.55 * (1 - Math.max(0, cosVal))).toFixed(3));
    return {
      opacity,
      shadeOpacity,
      isInteractive: isNearFront,
    };
  }

  const opacity = Number((0.25 + 0.75 * Math.pow(depthFactor, 1.35)).toFixed(3));
  const shadeOpacity = Number((0.52 * (1 - Math.max(0, cosVal))).toFixed(3));
  return {
    opacity,
    shadeOpacity,
    isInteractive: absDeg < 95,
  };
}

function evaluateCubicBezier(x1: number, y1: number, x2: number, y2: number, t: number): number {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  const sample = (u: number, a1: number, a2: number) =>
    3 * (1 - u) * (1 - u) * u * a1 + 3 * (1 - u) * u * u * a2 + u * u * u;

  let lo = 0;
  let hi = 1;
  let u = t;
  for (let i = 0; i < 12; i += 1) {
    u = (lo + hi) * 0.5;
    const x = sample(u, x1, x2);
    if (x < t) {
      lo = u;
    } else {
      hi = u;
    }
  }
  return sample(u, y1, y2);
}

export const CustomerReviewsSection: React.FC<CustomerReviewsSectionProps> = ({
  excludeImageKeys = [],
  onAssetsResolved,
}) => {
  const [rawReviews, setRawReviews] = useState<FeaturedReviewItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeSlot, setActiveSlot] = useState(0);
  const [cycleId, setCycleId] = useState(0);
  const [rotationDoneTick, setRotationDoneTick] = useState(0);
  const [hasTransitioned, setHasTransitioned] = useState(false);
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

  const sectionRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const ringRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<Array<HTMLDivElement | null>>([]);
  const shadeRefs = useRef<Array<HTMLDivElement | null>>([]);

  const currentAngleRef = useRef<number>(0);
  const currentStepRef = useRef<number>(0);
  const rafIdRef = useRef<number | null>(null);
  const dragRafIdRef = useRef<number | null>(null);
  const pauseTimeoutRef = useRef<number | null>(null);
  const remainingPauseMsRef = useRef<number>(PAUSE_MS);
  const pauseStartedAtRef = useRef<number | null>(null);
  const isAnimatingRef = useRef<boolean>(false);

  const pointerActiveRef = useRef<boolean>(false);
  const pointerIdRef = useRef<number | null>(null);
  const dragStartXRef = useRef<number>(0);
  const dragStartYRef = useRef<number>(0);
  const dragStartAngleRef = useRef<number>(0);
  const lastPointerXRef = useRef<number>(0);
  const lastPointerTimeRef = useRef<number>(0);
  const velocityDegPerMsRef = useRef<number>(0);
  const hasDraggedRef = useRef<boolean>(false);
  const justDraggedRef = useRef<boolean>(false);
  const justDraggedTimerRef = useRef<number | null>(null);
  const lastTouchAtRef = useRef<number>(0);

  useEffect(() => {
    const handleResize = () => {
      setWindowWidth(window.innerWidth);
      setViewportHeight(window.innerHeight);
    };
    window.addEventListener('resize', handleResize);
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
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };
    fetchFeatured();
    return () => {
      isMounted = false;
    };
  }, []);

  const reviews = useMemo(() => {
    const seenImages = new Set<string>();
    const seenProducts = new Set<string>();
    let fallbackCursor = 0;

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
      let chosenPhoto = candidatePhotos.find((u) => !isBlockedImg(u)) || '';

      if (!chosenPhoto) {
        while (fallbackCursor < REVIEW_PORTRAIT_FALLBACKS.length) {
          const fb = REVIEW_PORTRAIT_FALLBACKS[fallbackCursor++];
          if (!isBlockedImg(fb)) {
            chosenPhoto = fb;
            break;
          }
        }
      }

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
  const stepDeg = ringCount > 0 ? 360 / ringCount : 72;

  const isMobile = windowWidth < 768;
  const cardWidth = useMemo(() => {
    if (isMobile) {
      const targetHeightVh = Math.round(viewportHeight * 0.44);
      const maxWidthMobile = Math.min(248, Math.round(windowWidth * 0.64));
      return Math.max(180, Math.min(Math.round((targetHeightVh * 3) / 4), maxWidthMobile));
    }
    const targetHeightVh = Math.round(viewportHeight * 0.5);
    const estHeaderAndChrome = Math.max(205, Math.round(viewportHeight * 0.27));
    const maxHeightFromViewport = Math.max(240, viewportHeight - 108 - estHeaderAndChrome);
    const desktopHeight = Math.max(240, Math.min(targetHeightVh, maxHeightFromViewport, 520));
    return Math.round((desktopHeight * 3) / 4);
  }, [isMobile, viewportHeight, windowWidth]);

  const cardHeight = Math.round((cardWidth * 4) / 3);
  const radius = useMemo(
    () => computeCylinderRadius(cardWidth, ringCount, isMobile ? 18 : 40),
    [cardWidth, ringCount, isMobile]
  );
  const stageHeight = cardHeight + Math.round(radius * 0.08);

  const applyAngleToDom = useCallback(
    (angleDeg: number) => {
      if (ringRef.current) {
        if (reducedMotion) {
          ringRef.current.style.transform = `translate3d(0, 0, ${-radius}px) rotateX(-4deg) rotateY(0deg)`;
        } else {
          ringRef.current.style.transform = `translate3d(0, 0, ${-radius}px) rotateX(-4deg) rotateY(${-angleDeg.toFixed(3)}deg)`;
        }
      }
      const effectiveAngle = reducedMotion ? 0 : angleDeg;
      for (let i = 0; i < ringCount; i += 1) {
        const cardEl = cardRefs.current[i];
        const shadeEl = shadeRefs.current[i];
        if (!cardEl) continue;
        const relDeg = normalizeAngleDeg(i * stepDeg - effectiveAngle);
        const { opacity, shadeOpacity, isInteractive } = computeCardDepthMetrics(
          relDeg,
          stepDeg,
          isMobile
        );
        cardEl.style.opacity = String(opacity);
        cardEl.style.pointerEvents = isInteractive ? 'auto' : 'none';
        if (shadeEl) {
          shadeEl.style.opacity = String(shadeOpacity);
        }
      }
    },
    [radius, ringCount, stepDeg, isMobile, reducedMotion]
  );

  // Sync static 3D ring transforms whenever geometry or reduced-motion state changes
  useEffect(() => {
    if (loading || !hasEnoughReviews || ringCount === 0) return;
    const snappedAngle = currentStepRef.current * stepDeg;
    if (!isAnimatingRef.current && !pointerActiveRef.current) {
      currentAngleRef.current = snappedAngle;
    }
    applyAngleToDom(currentAngleRef.current);
  }, [loading, hasEnoughReviews, ringCount, stepDeg, applyAngleToDom]);

  // Clean up timers & rAF on unmount
  useEffect(() => {
    return () => {
      if (rafIdRef.current !== null) window.cancelAnimationFrame(rafIdRef.current);
      if (dragRafIdRef.current !== null) window.cancelAnimationFrame(dragRafIdRef.current);
      if (pauseTimeoutRef.current !== null) window.clearTimeout(pauseTimeoutRef.current);
      if (justDraggedTimerRef.current !== null) window.clearTimeout(justDraggedTimerRef.current);
    };
  }, []);

  // Only auto-rotate when section enters the viewport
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
      },
      { threshold: 0.2 }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [loading, hasEnoughReviews]);

  const animateToStep = useCallback(
    (targetStep: number, durationMs = ROTATION_MS) => {
      if (ringCount < 3) return;
      if (rafIdRef.current !== null) {
        window.cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
      if (pauseTimeoutRef.current !== null) {
        window.clearTimeout(pauseTimeoutRef.current);
        pauseTimeoutRef.current = null;
      }
      pauseStartedAtRef.current = null;
      remainingPauseMsRef.current = PAUSE_MS;

      const normalizedSlot = ((targetStep % ringCount) + ringCount) % ringCount;
      currentStepRef.current = targetStep;
      setHasTransitioned(true);
      setActiveSlot(normalizedSlot);
      setCycleId((prev) => prev + 1);

      const targetAngle = targetStep * stepDeg;

      if (reducedMotion || durationMs <= 0) {
        isAnimatingRef.current = false;
        currentAngleRef.current = targetAngle;
        applyAngleToDom(targetAngle);
        setRotationDoneTick((prev) => prev + 1);
        return;
      }

      const startAngle = currentAngleRef.current;
      const deltaAngle = targetAngle - startAngle;
      if (Math.abs(deltaAngle) < 0.01) {
        isAnimatingRef.current = false;
        currentAngleRef.current = targetAngle;
        applyAngleToDom(targetAngle);
        setRotationDoneTick((prev) => prev + 1);
        return;
      }

      isAnimatingRef.current = true;
      const startTime = Date.now();

      const tick = () => {
        const elapsed = Date.now() - startTime;
        const t = Math.min(1, elapsed / durationMs);
        const eased = evaluateCubicBezier(0.22, 1, 0.36, 1, t);
        const nextAngle = startAngle + deltaAngle * eased;
        currentAngleRef.current = nextAngle;
        applyAngleToDom(nextAngle);

        if (t < 1) {
          rafIdRef.current = window.requestAnimationFrame(tick);
        } else {
          rafIdRef.current = null;
          isAnimatingRef.current = false;
          currentAngleRef.current = targetAngle;
          applyAngleToDom(targetAngle);
          setRotationDoneTick((prev) => prev + 1);
        }
      };

      rafIdRef.current = window.requestAnimationFrame(tick);
    },
    [ringCount, stepDeg, reducedMotion, applyAngleToDom]
  );

  const isAutoplayActive =
    !loading &&
    hasEnoughReviews &&
    isInView &&
    !isPageHidden &&
    !isHovered &&
    !isTouching &&
    !isDragging &&
    !reducedMotion;

  // Pause 3.1s between 900ms rotations (= 4s cadence), pause/resume cleanly
  useEffect(() => {
    if (!isAutoplayActive || isAnimatingRef.current) return;

    pauseStartedAtRef.current = Date.now();
    pauseTimeoutRef.current = window.setTimeout(() => {
      pauseTimeoutRef.current = null;
      pauseStartedAtRef.current = null;
      remainingPauseMsRef.current = PAUSE_MS;
      animateToStep(currentStepRef.current + 1, ROTATION_MS);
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
  }, [isAutoplayActive, rotationDoneTick, cycleId, animateToStep]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        animateToStep(currentStepRef.current - 1, ROTATION_MS);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        animateToStep(currentStepRef.current + 1, ROTATION_MS);
      }
    },
    [animateToStep]
  );

  // Pointer drag / swipe with inertia & nearest-slot snap
  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    if ((e.target as HTMLElement | null)?.closest('a')) return;

    if (e.pointerType === 'touch') {
      lastTouchAtRef.current = Date.now();
      setIsTouching(true);
    }

    if (rafIdRef.current !== null) {
      window.cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
      isAnimatingRef.current = false;
    }

    pointerActiveRef.current = true;
    pointerIdRef.current = e.pointerId;
    dragStartXRef.current = e.clientX;
    dragStartYRef.current = e.clientY;
    dragStartAngleRef.current = currentAngleRef.current;
    lastPointerXRef.current = e.clientX;
    lastPointerTimeRef.current = Date.now();
    velocityDegPerMsRef.current = 0;
    hasDraggedRef.current = false;
  };

  useEffect(() => {
    const degPerPx = isMobile ? 0.28 : 0.2;

    const onPointerMove = (e: PointerEvent) => {
      if (!pointerActiveRef.current) return;
      if (pointerIdRef.current !== null && e.pointerId !== pointerIdRef.current) return;

      const dx = e.clientX - dragStartXRef.current;
      const dy = e.clientY - dragStartYRef.current;

      if (!hasDraggedRef.current) {
        if (Math.abs(dy) > Math.abs(dx) + 8 && Math.abs(dx) < 8) {
          // Vertical scroll gesture: release ring tracking cleanly
          pointerActiveRef.current = false;
          pointerIdRef.current = null;
          setIsTouching(false);
          setIsDragging(false);
          return;
        }
        if (Math.abs(dx) > 6) {
          hasDraggedRef.current = true;
          setIsDragging(true);
        }
      }

      if (!hasDraggedRef.current || reducedMotion) return;

      const now = Date.now();
      const dt = Math.max(1, now - lastPointerTimeRef.current);
      const stepDx = e.clientX - lastPointerXRef.current;
      velocityDegPerMsRef.current = (-stepDx * degPerPx) / dt;
      lastPointerXRef.current = e.clientX;
      lastPointerTimeRef.current = now;

      currentAngleRef.current = dragStartAngleRef.current - dx * degPerPx;

      if (dragRafIdRef.current === null) {
        dragRafIdRef.current = window.requestAnimationFrame(() => {
          dragRafIdRef.current = null;
          applyAngleToDom(currentAngleRef.current);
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
          if (Math.abs(totalDx) > 35) {
            animateToStep(currentStepRef.current + (totalDx < 0 ? 1 : -1), 0);
          }
          return;
        }

        const maxInertia = stepDeg * 1.35;
        const inertia = Math.max(
          -maxInertia,
          Math.min(maxInertia, velocityDegPerMsRef.current * 160)
        );
        const projectedAngle = currentAngleRef.current + inertia;
        const targetStep = Math.round(projectedAngle / stepDeg);
        animateToStep(targetStep, 550);
      }
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
    };
  }, [isMobile, reducedMotion, stepDeg, applyAngleToDom, animateToStep]);

  const handleStageMouseEnter = () => {
    if (Date.now() - lastTouchAtRef.current < 800) return;
    if (typeof window !== 'undefined' && window.matchMedia?.('(hover: none)')?.matches) return;
    setIsHovered(true);
  };

  const handleStageMouseLeave = () => {
    setIsHovered(false);
  };

  const handleCardClick = (slotIdx: number) => {
    if (justDraggedRef.current) return;
    if (reducedMotion) {
      if (slotIdx === 0) return;
      const delta = slotIdx > ringCount / 2 ? slotIdx - ringCount : slotIdx;
      animateToStep(currentStepRef.current + delta, 0);
      return;
    }
    if (slotIdx === activeSlot) return;

    let delta = slotIdx - activeSlot;
    while (delta > ringCount / 2) delta -= ringCount;
    while (delta < -ringCount / 2) delta += ringCount;
    animateToStep(currentStepRef.current + delta, ROTATION_MS);
  };

  if (!loading && total < 3) {
    return null;
  }

  const activeLogicalIndex = ringItems[activeSlot]?.logicalIndex ?? 0;

  const renderCardInner = (
    rev: FeaturedReviewItem & { resolvedPhoto: string },
    isFront: boolean,
    slotIdx: number
  ) => {
    const product = rev.product || {
      _id: '',
      name: 'Thiết kế Atelier Vérité',
      price: 0,
    };
    const productPrice = product.price ?? product.new_price ?? 0;
    const productUrl = `/products/${product.slug || product._id || product.id || ''}`;
    const shortName = rev.user?.name || rev.user?.fullName || 'Khách hàng';

    const showOverlay = isFront && !isDragging;
    const overlayTransition = reducedMotion
      ? 'opacity 250ms ease'
      : !hasTransitioned
        ? 'none'
        : showOverlay
          ? `opacity 300ms ${TEXT_EASING} 550ms`
          : `opacity 200ms ${TEXT_EASING} 0ms`;

    return (
      <>
        <img
          src={rev.resolvedPhoto}
          alt={`Khách hàng ${shortName} mặc trang phục Atelier`}
          width={cardWidth}
          height={cardHeight}
          loading={isFront ? 'eager' : 'lazy'}
          decoding={isFront ? 'sync' : 'async'}
          draggable={false}
          onError={(e) => {
            const imgEl = e.currentTarget;
            if (imgEl.dataset.fallbackApplied === 'true') return;
            imgEl.dataset.fallbackApplied = 'true';
            imgEl.src = REVIEW_PORTRAIT_FALLBACKS[0];
          }}
          className="av-cover-media w-full h-full object-cover select-none pointer-events-none block"
        />

        {/* Depth darkening overlay driven by cos(angle) on GPU opacity (zero filter jank) */}
        <div
          ref={(el) => {
            shadeRefs.current[slotIdx] = el;
          }}
          aria-hidden="true"
          className="absolute inset-0 bg-black pointer-events-none z-10"
          style={{ opacity: isFront ? 0 : 0.35 }}
        />

        {/* Front Card Editorial Overlay: 200ms fade-out, 300ms fade-in */}
        <div
          data-testid="review-card-overlay"
          style={{
            opacity: showOverlay ? 1 : 0,
            pointerEvents: showOverlay ? 'auto' : 'none',
            transition: overlayTransition,
          }}
          className="absolute inset-x-0 bottom-0 p-3.5 sm:p-5 flex flex-col justify-end bg-gradient-to-t from-black/92 via-black/62 to-transparent z-20"
        >
          <div className="flex items-center gap-1 text-[#C2A878] mb-1 sm:mb-1.5">
            {[...Array(5)].map((_, s) => (
              <Star
                key={s}
                className={`w-3 h-3 sm:w-3.5 sm:h-3.5 ${
                  s < (rev.rating || 5) ? 'fill-current text-[#C2A878]' : 'text-white/25'
                }`}
              />
            ))}
          </div>

          <p className="font-serif italic font-light text-[13px] sm:text-[15px] text-[#FAF8F3] leading-[1.35] sm:leading-[1.4] line-clamp-2">
            &ldquo;{rev.comment}&rdquo;
          </p>

          <p className="font-sans text-[12px] sm:text-[13.5px] text-[#D8D2C5] mt-1 sm:mt-1.5">
            {shortName}
          </p>

          <Link
            to={productUrl}
            tabIndex={showOverlay ? 0 : -1}
            onClick={(e) => e.stopPropagation()}
            className="mt-2 pt-2 sm:mt-2.5 sm:pt-2.5 border-t border-white/20 flex items-center justify-between gap-2 text-[#FAF8F3] hover:opacity-80 transition-opacity duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
          >
            <span className="font-sans text-[12px] sm:text-[13.5px] truncate">{product.name}</span>
            <span className="font-sans text-[12px] sm:text-[13.5px] text-[#D8D2C5] av-num-tabular shrink-0 inline-flex items-center gap-1">
              {productPrice > 0 ? formatCurrency(productPrice) : ''}
              <ArrowUpRight className="w-3.5 h-3.5 stroke-[1.5]" />
            </span>
          </Link>
        </div>

        {!isFront && (
          <span className="sr-only">Xem đánh giá {shortName}</span>
        )}
      </>
    );
  };

  return (
    <section
      ref={sectionRef}
      id="customer-reviews-section"
      data-testid="section-customer-reviews"
      aria-labelledby="customer-reviews-heading"
      tabIndex={0}
      onKeyDown={handleKeyDown}
      className="av-reviews-viewport-section w-full bg-[#FAF8F3] text-[#1A1A17] relative overflow-hidden focus:outline-none flex flex-col justify-center"
    >
      <div className="w-full max-w-[1360px] mx-auto px-6 sm:px-8 lg:px-12 shrink-0">
        {/* 1-Line Header Row: Title + Subtitle Left, Lookbook CTA Right */}
        <div className="section-header">
          <div className="section-header-copy space-y-2">
            <MaskHeading
              as="h2"
              id="customer-reviews-heading"
              lines={['Khách hàng mặc Atelier']}
              className="section-title font-serif font-light text-[#1A1A17]"
            />
            <p className="section-subtitle font-sans text-[14px] lg:text-[15px] text-[#6E685F] leading-[1.45] font-normal">
              Khoảnh khắc đời thường của khách hàng cùng trang phục Atelier.
            </p>
          </div>
          <div className="section-header-actions">
            <MagneticLink
              to="/lookbooks"
              variant="outline-dark"
              className="!min-h-[38px] h-[40px] !py-2 !px-6 !text-[11px]"
            >
              <span>Xem Lookbook</span>
              <ArrowUpRight className="w-3.5 h-3.5 stroke-[1.5]" />
            </MagneticLink>
          </div>
        </div>
      </div>

      {loading && (
        <div className="mt-[clamp(16px,3vh,32px)] flex-1 min-h-0 w-full max-w-[1680px] mx-auto px-6 sm:px-8 lg:px-12 flex items-center justify-center gap-4 animate-pulse">
          <div className="hidden lg:block h-[34vh] aspect-[3/4] rounded-[8px] bg-[#EFECE4]" />
          <div className="hidden sm:block h-[42vh] aspect-[3/4] rounded-[8px] bg-[#EFECE4]" />
          <div className="h-[50vh] aspect-[3/4] rounded-[8px] bg-[#EFECE4]" />
          <div className="hidden sm:block h-[42vh] aspect-[3/4] rounded-[8px] bg-[#EFECE4]" />
          <div className="hidden lg:block h-[34vh] aspect-[3/4] rounded-[8px] bg-[#EFECE4]" />
        </div>
      )}

      {!loading && total >= 3 && (
        <div className="mt-[clamp(16px,3vh,32px)] w-full max-w-[1680px] mx-auto px-0 md:px-8 lg:px-12 shrink-0 flex flex-col items-center">
          {/* 3D Perspective Viewport (overflow: visible inside; section clips outer horizontal edges) */}
          <div
            ref={stageRef}
            data-testid="reviews-carousel-stage"
            data-active-index={activeLogicalIndex}
            data-active-slot={activeSlot}
            data-autoplay-active={isAutoplayActive ? 'true' : 'false'}
            data-ring-count={ringCount}
            onMouseEnter={handleStageMouseEnter}
            onMouseLeave={handleStageMouseLeave}
            onPointerDown={handleStagePointerDown}
            style={{ height: stageHeight }}
            className="av-reviews-3d-viewport relative w-full select-none touch-pan-y cursor-grab active:cursor-grabbing"
          >
            <div
              ref={ringRef}
              data-testid="reviews-3d-ring"
              className="av-reviews-3d-ring"
              style={{
                transform: `translate3d(0, 0, ${-radius}px) rotateX(-4deg) rotateY(0deg)`,
              }}
            >
              {ringItems.map((entry, idx) => {
                const displayEntry = reducedMotion
                  ? ringItems[(idx + activeSlot) % ringCount]
                  : entry;
                const rev = displayEntry.item;
                const reviewIndex = displayEntry.logicalIndex;
                const isFront = reducedMotion ? idx === 0 : idx === activeSlot;

                return (
                  <div
                    key={reducedMotion ? `rm-slot-${idx}` : `ring-slot-${idx}`}
                    ref={(el) => {
                      cardRefs.current[idx] = el;
                    }}
                    data-testid="review-card"
                    data-slot-index={idx}
                    data-review-index={reviewIndex}
                    data-active={isFront ? 'true' : 'false'}
                    onClick={() => handleCardClick(idx)}
                    style={{
                      width: cardWidth,
                      height: cardHeight,
                      marginLeft: -cardWidth / 2,
                      marginTop: -cardHeight / 2,
                      transform: `rotateY(${(idx * stepDeg).toFixed(3)}deg) translateZ(${radius}px)`,
                    }}
                    className={`av-reviews-3d-card av-cover-frame editorial-dark-card ${
                      isFront ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
                    }`}
                  >
                    {reducedMotion ? (
                      <div
                        key={`rm-fade-${activeSlot}-${idx}`}
                        className={`w-full h-full relative ${
                          hasTransitioned ? 'av-review-reduced-fade' : ''
                        }`}
                      >
                        {renderCardInner(rev, isFront, idx)}
                      </div>
                    ) : (
                      renderCardInner(rev, isFront, idx)
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Non-interactive progress indicator bar */}
          <div
            data-testid="reviews-progress-dots"
            role="status"
            aria-live="polite"
            aria-label={`Đánh giá ${activeLogicalIndex + 1} trên ${total}`}
            className="flex items-center justify-center gap-2 mt-4 shrink-0 pointer-events-none select-none"
          >
            {reviews.map((rev, i) => {
              const isCurrent = i === activeLogicalIndex;
              if (isCurrent) {
                return (
                  <span
                    key={rev._id || i}
                    data-testid="reviews-progress-dot"
                    data-active="true"
                    className="w-10 h-1.5 rounded-full bg-[#1A1A17]/15 overflow-hidden relative block"
                  >
                    <span
                      key={cycleId}
                      data-testid="reviews-progress-fill"
                      className={
                        reducedMotion
                          ? 'block w-full h-full bg-[#7B5F13]'
                          : 'av-review-progress-fill block w-full h-full bg-[#7B5F13]'
                      }
                      style={
                        reducedMotion
                          ? undefined
                          : {
                              animationDuration: `${hasTransitioned ? AUTOPLAY_MS : PAUSE_MS}ms`,
                              animationPlayState: isAutoplayActive ? 'running' : 'paused',
                            }
                      }
                    />
                  </span>
                );
              }
              return (
                <span
                  key={rev._id || i}
                  data-testid="reviews-progress-dot"
                  data-active="false"
                  className="w-2 h-1.5 rounded-full bg-[#1A1A17]/20 block"
                />
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
};

export default CustomerReviewsSection;
