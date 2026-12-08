import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Maximize2, X } from 'lucide-react';
import { Product, ProductVariant } from '@/shared/types';
import { formatCurrency } from '@/shared/utils/formatters';
import { PurchaseGlassPanel } from './PurchaseGlassPanel';
import { ModalPortal, useFocusTrap, useModal } from '@/shared/context/ModalContext';

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';
const DESKTOP_BREAKPOINT_PX = 768;
const GALLERY_LERP = 0.08;
const CROSSFADE_MS = 400;

export interface ProductHeroSectionProps {
  product: Product;
  activeVariant: ProductVariant;
  selectedVariantIndex: number;
  onSelectVariant: (index: number) => void;
  images: string[];
  selectedSize: string;
  onSelectSize: (size: string) => void;
  quantity: number;
  onQuantityChange: (qty: number) => void;
  isAvailable: boolean;
  effectiveStockCount?: number;
  sizeError: boolean;
  shakeKey: number;
  heartPopKey: number;
  isAdding: boolean;
  justAdded: boolean;
  isBuyingNow: boolean;
  onAddToCart: () => void;
  onBuyNow: () => void;
  isWishlisted: boolean;
  wishlistPending: boolean;
  onToggleWishlist: () => void;
  onShare: () => void;
  onScrollToSizeGuide: () => void;
  onScrollToReviews: () => void;
  sizeRowRef?: React.RefObject<HTMLDivElement | null>;
}

function clampValue(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  return window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

function dedupeGalleryImages(list: string[], fallback?: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of list) {
    const trimmed = (raw || '').trim();
    if (!trimmed) continue;
    const canonical = trimmed.split('?')[0].toLowerCase();
    if (seen.has(trimmed) || seen.has(canonical)) continue;
    seen.add(trimmed);
    seen.add(canonical);
    out.push(trimmed);
  }
  if (out.length === 0 && fallback) out.push(fallback);
  return out.length > 0 ? out : [''];
}

export const ProductHeroSection: React.FC<ProductHeroSectionProps> = ({
  product,
  activeVariant,
  selectedVariantIndex,
  onSelectVariant,
  images,
  selectedSize,
  onSelectSize,
  quantity,
  onQuantityChange,
  isAvailable,
  effectiveStockCount,
  sizeError,
  shakeKey,
  heartPopKey,
  isAdding,
  justAdded,
  isBuyingNow,
  onAddToCart,
  onBuyNow,
  isWishlisted,
  wishlistPending,
  onToggleWishlist,
  onShare,
  onScrollToSizeGuide,
  onScrollToReviews,
  sizeRowRef,
}) => {
  const validImages = useMemo(
    () => dedupeGalleryImages(images, product.featuredImage),
    [images, product.featuredImage]
  );
  const imagesSignature = useMemo(() => validImages.join('|'), [validImages]);

  const [displayedImages, setDisplayedImages] = useState<string[]>(validImages);
  const [exitingImages, setExitingImages] = useState<string[] | null>(null);
  const [exitingOpacity, setExitingOpacity] = useState<number>(1);
  const [enteringOpacity, setEnteringOpacity] = useState<number>(1);
  const [animateEntry, setAnimateEntry] = useState(true);

  const [activeIndex, setActiveIndex] = useState(0);
  const [slideRatios, setSlideRatios] = useState<Record<string, number>>({});
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [isDragging, setIsDragging] = useState(false);
  const [cursorVisible, setCursorVisible] = useState(false);

  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState(0);
  const [lightboxZoomed, setLightboxZoomed] = useState(false);
  const heroLightboxRef = useRef<HTMLDivElement>(null);
  const { overlayZIndex: heroLightboxZ, isTop: isHeroLightboxTop } = useModal({
    id: 'product-hero-lightbox',
    isOpen: lightboxOpen,
    onClose: () => {
      setLightboxOpen(false);
      setLightboxZoomed(false);
    },
  });
  useFocusTrap(heroLightboxRef, lightboxOpen && isHeroLightboxTop);

  const heroRef = useRef<HTMLElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const progressBarRef = useRef<HTMLDivElement>(null);
  const progressFillRef = useRef<HTMLDivElement>(null);
  const cursorRef = useRef<HTMLDivElement>(null);
  const slideRefs = useRef<(HTMLDivElement | null)[]>([]);

  const targetXRef = useRef(0);
  const currentXRef = useRef(0);
  const rafIdRef = useRef<number | null>(null);
  const prevSigRef = useRef(imagesSignature);

  const dragStateRef = useRef<{
    active: boolean;
    pointerId: number | null;
    startClientX: number;
    startTargetX: number;
    moved: boolean;
  }>({
    active: false,
    pointerId: null,
    startClientX: 0,
    startTargetX: 0,
    moved: false,
  });

  // Hide floating Stylist AI FAB on desktop while Section 1 is visible so it never overlaps the glass panel
  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.body.setAttribute('data-pd-hero-visible', 'true');
    const heroEl = heroRef.current;
    if (!heroEl || typeof IntersectionObserver === 'undefined') {
      return () => {
        document.body.removeAttribute('data-pd-hero-visible');
      };
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        document.body.setAttribute(
          'data-pd-hero-visible',
          entry.isIntersecting ? 'true' : 'false'
        );
      },
      { threshold: 0.15 }
    );
    observer.observe(heroEl);

    return () => {
      observer.disconnect();
      document.body.removeAttribute('data-pd-hero-visible');
    };
  }, []);

  // Clear initial entry animation flag only when images switch by variant
  const clearAnimationAfterMountRef = useRef(true);

  const getMaxScroll = useCallback((): number => {
    const vp = viewportRef.current;
    const track = trackRef.current;
    if (!vp || !track) return 0;
    return Math.max(0, track.scrollWidth - vp.clientWidth);
  }, []);

  const updateActiveIndexFromX = useCallback(
    (scrollX: number, maxScroll: number) => {
      const total = displayedImages.length;
      if (total <= 1 || maxScroll <= 1 || scrollX <= 1) {
        setActiveIndex(0);
        return;
      }
      if (scrollX >= maxScroll - 2) {
        setActiveIndex(total - 1);
        return;
      }

      const lastSlideOffset = slideRefs.current[total - 1]?.offsetLeft || 0;
      if (lastSlideOffset <= 0) {
        const approx = Math.round((clampValue(scrollX, 0, maxScroll) / maxScroll) * (total - 1));
        setActiveIndex(clampValue(approx, 0, total - 1));
        return;
      }

      const vpWidth = viewportRef.current?.clientWidth || 0;
      const focusPoint = scrollX + vpWidth * 0.25;
      let nextIdx = 0;

      for (let i = 0; i < total; i++) {
        const el = slideRefs.current[i];
        if (!el) continue;
        if (el.offsetLeft <= focusPoint) {
          nextIdx = i;
        }
      }

      setActiveIndex(clampValue(nextIdx, 0, total - 1));
    },
    [displayedImages.length]
  );

  const applyTrackVisuals = useCallback(
    (xValue: number, maxScroll: number) => {
      if (trackRef.current) {
        trackRef.current.style.transform = `translate3d(${-xValue}px, 0, 0)`;
      }
      if (progressFillRef.current) {
        const minSegment = displayedImages.length > 0 ? 1 / displayedImages.length : 1;
        const ratio = maxScroll > 0 ? clampValue(xValue / maxScroll, 0, 1) : 1;
        const scale = clampValue(minSegment + ratio * (1 - minSegment), minSegment, 1);
        progressFillRef.current.style.transform = `scaleX(${scale})`;
      }
      updateActiveIndexFromX(xValue, maxScroll);
    },
    [displayedImages.length, updateActiveIndexFromX]
  );

  const stopAnimationLoop = useCallback(() => {
    if (rafIdRef.current !== null && typeof window !== 'undefined') {
      window.cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
  }, []);

  const startAnimationLoop = useCallback(() => {
    if (rafIdRef.current !== null || typeof window === 'undefined') return;

    const tick = () => {
      if (typeof window === 'undefined') {
        rafIdRef.current = null;
        return;
      }
      if (window.innerWidth < DESKTOP_BREAKPOINT_PX) {
        rafIdRef.current = null;
        return;
      }

      const maxScroll = getMaxScroll();
      const target = clampValue(targetXRef.current, 0, maxScroll);
      targetXRef.current = target;
      const current = currentXRef.current;
      const diff = target - current;

      if (Math.abs(diff) <= 0.35 || prefersReducedMotion()) {
        currentXRef.current = target;
        applyTrackVisuals(target, maxScroll);
        rafIdRef.current = null;
        return;
      }

      const next = current + diff * GALLERY_LERP;
      currentXRef.current = next;
      applyTrackVisuals(next, maxScroll);
      rafIdRef.current = window.requestAnimationFrame(tick);
    };

    rafIdRef.current = window.requestAnimationFrame(tick);
  }, [applyTrackVisuals, getMaxScroll]);

  const scrollToOffset = useCallback(
    (nextX: number, immediate = false) => {
      if (typeof window !== 'undefined' && window.innerWidth < DESKTOP_BREAKPOINT_PX) {
        const vp = viewportRef.current;
        if (vp) {
          vp.scrollTo({
            left: nextX,
            behavior: immediate || prefersReducedMotion() ? 'auto' : 'smooth',
          });
        }
        return;
      }

      const maxScroll = getMaxScroll();
      const clamped = clampValue(nextX, 0, maxScroll);
      targetXRef.current = clamped;
      if (immediate || prefersReducedMotion()) {
        stopAnimationLoop();
        currentXRef.current = clamped;
        applyTrackVisuals(clamped, maxScroll);
      } else {
        startAnimationLoop();
      }
    },
    [applyTrackVisuals, getMaxScroll, startAnimationLoop, stopAnimationLoop]
  );

  // Preload the first hero image (LCP) with high fetch priority and clean up on change/unmount
  useEffect(() => {
    const firstSrc = validImages[0];
    if (!firstSrc || typeof document === 'undefined') return;
    const link = document.createElement('link');
    link.rel = 'preload';
    link.as = 'image';
    link.href = firstSrc;
    link.setAttribute('fetchpriority', 'high');
    link.dataset.pdHeroPreload = 'true';
    document.head.appendChild(link);
    return () => {
      if (link.parentNode) {
        link.parentNode.removeChild(link);
      }
    };
  }, [validImages]);

  // Color switch: crossfade 400ms to the new variant's image strip and reset to image 01
  useEffect(() => {
    if (imagesSignature === prevSigRef.current) return;
    const previousImages = displayedImages;
    prevSigRef.current = imagesSignature;
    if (clearAnimationAfterMountRef.current) {
      clearAnimationAfterMountRef.current = false;
      setAnimateEntry(false);
    }

    stopAnimationLoop();
    targetXRef.current = 0;
    currentXRef.current = 0;
    setActiveIndex(0);
    if (viewportRef.current && typeof viewportRef.current.scrollTo === 'function') {
      viewportRef.current.scrollTo({ left: 0, behavior: 'auto' });
    }

    if (prefersReducedMotion()) {
      setDisplayedImages(validImages);
      setExitingImages(null);
      setEnteringOpacity(1);
      applyTrackVisuals(0, getMaxScroll());
      return;
    }

    setExitingImages(previousImages);
    setExitingOpacity(1);
    setDisplayedImages(validImages);
    setEnteringOpacity(0);

    let rafInner: number | null = null;
    const rafOuter = window.requestAnimationFrame(() => {
      rafInner = window.requestAnimationFrame(() => {
        setEnteringOpacity(1);
        setExitingOpacity(0);
      });
    });

    const clearTimer = window.setTimeout(() => {
      setExitingImages(null);
    }, CROSSFADE_MS + 40);

    return () => {
      window.cancelAnimationFrame(rafOuter);
      if (rafInner !== null) window.cancelAnimationFrame(rafInner);
      window.clearTimeout(clearTimer);
    };
  }, [imagesSignature, validImages, displayedImages, applyTrackVisuals, getMaxScroll, stopAnimationLoop]);

  // Reset track position to 0 whenever displayedImages changes
  useEffect(() => {
    applyTrackVisuals(0, getMaxScroll());
  }, [displayedImages, applyTrackVisuals, getMaxScroll]);

  // Observe layout resize & image aspect ratio updates to keep maxScroll accurate
  useEffect(() => {
    const vp = viewportRef.current;
    const track = trackRef.current;
    if (!vp || !track || typeof ResizeObserver === 'undefined') return;

    const handleResize = () => {
      if (typeof window !== 'undefined' && window.innerWidth < DESKTOP_BREAKPOINT_PX) {
        stopAnimationLoop();
        track.style.transform = '';
        return;
      }
      const maxScroll = getMaxScroll();
      targetXRef.current = clampValue(targetXRef.current, 0, maxScroll);
      currentXRef.current = clampValue(currentXRef.current, 0, maxScroll);
      applyTrackVisuals(currentXRef.current, maxScroll);
    };

    const ro = new ResizeObserver(handleResize);
    ro.observe(vp);
    ro.observe(track);
    window.addEventListener('resize', handleResize);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', handleResize);
    };
  }, [applyTrackVisuals, getMaxScroll, stopAnimationLoop]);

  // Desktop non-passive wheel listener: vertical wheel -> one slide per gesture step (throttled, lerp-animated).
  // At the first/last slide the wheel is released so the page scrolls vertically; the release only happens after
  // the current wheel gesture (incl. trackpad inertia) has settled, so the page never "jumps" past the gallery.
  const wheelStateRef = useRef({ acc: 0, lastTs: 0, lastStepTs: 0, consumed: false });
  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp) return;

    const WHEEL_STEP_THRESHOLD = 40; // accumulated px needed to trigger one slide
    const WHEEL_STEP_LOCK_MS = 420; // min time between two slide steps
    const WHEEL_GESTURE_GAP_MS = 180; // pause that marks the end of a wheel gesture

    const getSlideOffsets = (maxScroll: number): number[] => {
      const total = displayedImages.length;
      const lastOffset = slideRefs.current[total - 1]?.offsetLeft || 0;
      if (lastOffset > 0) {
        return Array.from({ length: total }, (_, i) =>
          clampValue(slideRefs.current[i]?.offsetLeft ?? 0, 0, maxScroll)
        );
      }
      const step = total > 1 ? maxScroll / (total - 1) : 0;
      return Array.from({ length: total }, (_, i) => i * step);
    };

    const handleWheel = (e: WheelEvent) => {
      if (typeof window !== 'undefined' && window.innerWidth < DESKTOP_BREAKPOINT_PX) return;
      if (lightboxOpen) return;
      if (e.ctrlKey) return; // pinch-zoom
      const targetEl = e.target as HTMLElement | null;
      if (targetEl?.closest('.av-pd-glass-panel')) return;

      const maxScroll = getMaxScroll();
      if (maxScroll <= 1) {
        vp.removeAttribute('data-lenis-prevent');
        return;
      }

      let rawDelta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      if (e.deltaMode === 1) rawDelta *= 16;
      else if (e.deltaMode === 2) rawDelta *= vp.clientHeight || 800;
      if (rawDelta === 0) return;

      const now = performance.now();
      const st = wheelStateRef.current;
      const gestureActive = now - st.lastTs < WHEEL_GESTURE_GAP_MS;
      if (!gestureActive) {
        st.acc = 0;
        st.consumed = false;
      }
      st.lastTs = now;
      if (st.acc !== 0 && Math.sign(st.acc) !== Math.sign(rawDelta)) st.acc = 0;

      const currentTarget = targetXRef.current;
      const atStart = currentTarget <= 0.5;
      const atEnd = currentTarget >= maxScroll - 0.5;

      if ((rawDelta > 0 && atEnd) || (rawDelta < 0 && atStart)) {
        if (st.consumed) {
          // Same gesture that was driving the gallery: swallow the inertia tail
          e.preventDefault();
          e.stopPropagation();
          return;
        }
        // Boundary reached by a fresh gesture: let the page (and Lenis) scroll vertically
        vp.removeAttribute('data-lenis-prevent');
        return;
      }

      vp.setAttribute('data-lenis-prevent', 'true');
      e.preventDefault();
      e.stopPropagation();
      st.consumed = true;
      st.acc += rawDelta;

      if (Math.abs(st.acc) < WHEEL_STEP_THRESHOLD) return;
      if (now - st.lastStepTs < WHEEL_STEP_LOCK_MS) return;

      const dir = st.acc > 0 ? 1 : -1;
      st.acc = 0;
      st.lastStepTs = now;

      const offsets = getSlideOffsets(maxScroll);
      let nextTarget = currentTarget;
      if (dir > 0) {
        const nextOffset = offsets.find((o) => o > currentTarget + 2);
        nextTarget = nextOffset ?? maxScroll;
      } else {
        for (let i = offsets.length - 1; i >= 0; i--) {
          if (offsets[i] < currentTarget - 2) {
            nextTarget = offsets[i];
            break;
          }
        }
        if (nextTarget === currentTarget) nextTarget = 0;
      }
      scrollToOffset(clampValue(nextTarget, 0, maxScroll), false);
    };

    const host = heroRef.current || vp;
    host.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      vp.removeAttribute('data-lenis-prevent');
      (heroRef.current || vp).removeEventListener('wheel', handleWheel);
    };
  }, [displayedImages.length, getMaxScroll, lightboxOpen, scrollToOffset]);
  // Mobile native scroll counter + progress bar sync
  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp) return;

    const handleMobileScroll = () => {
      if (typeof window === 'undefined' || window.innerWidth >= DESKTOP_BREAKPOINT_PX) return;
      const maxScroll = Math.max(0, vp.scrollWidth - vp.clientWidth);
      const x = vp.scrollLeft;
      const total = displayedImages.length;
      if (total <= 1 || maxScroll <= 1) {
        setActiveIndex(0);
        return;
      }
      const approxIdx = Math.round((x / maxScroll) * (total - 1));
      setActiveIndex(clampValue(approxIdx, 0, total - 1));
      if (progressFillRef.current) {
        const minSegment = 1 / total;
        const ratio = clampValue(x / maxScroll, 0, 1);
        const scale = clampValue(minSegment + ratio * (1 - minSegment), minSegment, 1);
        progressFillRef.current.style.transform = `scaleX(${scale})`;
      }
    };

    vp.addEventListener('scroll', handleMobileScroll, { passive: true });
    return () => vp.removeEventListener('scroll', handleMobileScroll);
  }, [displayedImages.length]);

  useEffect(() => {
    return () => stopAnimationLoop();
  }, [stopAnimationLoop]);

  // Lock Lenis when lightbox is open + keyboard Escape / Left / Right
  useEffect(() => {
    if (!lightboxOpen) return;
    if ((window as any).lenis?.stop) (window as any).lenis.stop();

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLightboxOpen(false);
        setLightboxZoomed(false);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        e.stopPropagation();
        setLightboxIndex((prev) => (prev + 1) % displayedImages.length);
        setLightboxZoomed(false);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        e.stopPropagation();
        setLightboxIndex((prev) => (prev - 1 + displayedImages.length) % displayedImages.length);
        setLightboxZoomed(false);
      }
    };

    window.addEventListener('keydown', handleKey, true);
    return () => {
      window.removeEventListener('keydown', handleKey, true);
      if ((window as any).lenis?.start) (window as any).lenis.start();
    };
  }, [lightboxOpen, displayedImages.length]);

  const stepBySlide = useCallback(
    (direction: -1 | 1) => {
      const total = displayedImages.length;
      if (total <= 1) return;
      const targetIdx = clampValue(activeIndex + direction, 0, total - 1);
      const maxScroll = getMaxScroll();
      if (maxScroll <= 1) {
        setActiveIndex(targetIdx);
        return;
      }
      const lastSlideOffset = slideRefs.current[total - 1]?.offsetLeft || 0;
      const el = slideRefs.current[targetIdx];
      if (lastSlideOffset > 0 && el) {
        scrollToOffset(el.offsetLeft, false);
      } else {
        const step = maxScroll / (total - 1);
        scrollToOffset(targetIdx * step, false);
      }
      setActiveIndex(targetIdx);
    },
    [activeIndex, displayedImages.length, getMaxScroll, scrollToOffset]
  );

  const handleViewportKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (lightboxOpen) return;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      stepBySlide(1);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      stepBySlide(-1);
    }
  };

  // Pointer drag handlers for desktop grab-to-scroll + click-to-lightbox threshold
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (typeof window !== 'undefined' && window.innerWidth < DESKTOP_BREAKPOINT_PX) return;
    if (e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('[data-gallery-control="true"]')) return;

    dragStateRef.current = {
      active: true,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startTargetX: targetXRef.current,
      moved: false,
    };
    setIsDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (cursorRef.current && typeof window !== 'undefined' && window.innerWidth >= DESKTOP_BREAKPOINT_PX) {
      cursorRef.current.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0)`;
    }

    const drag = dragStateRef.current;
    if (!drag.active) return;

    const deltaX = drag.startClientX - e.clientX;
    if (Math.abs(deltaX) > 6) {
      drag.moved = true;
    }
    if (drag.moved) {
      scrollToOffset(drag.startTargetX + deltaX, false);
    }
  };

  const endDrag = () => {
    dragStateRef.current.active = false;
    dragStateRef.current.pointerId = null;
    setIsDragging(false);
  };

  const handleSlideClick = (idx: number) => {
    if (dragStateRef.current.moved) {
      dragStateRef.current.moved = false;
      return;
    }
    setLightboxIndex(idx);
    setLightboxZoomed(false);
    setLightboxOpen(true);
  };

  const handleProgressBarClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = clampValue((e.clientX - rect.left) / rect.width, 0, 1);
    const maxScroll = getMaxScroll();
    if (typeof window !== 'undefined' && window.innerWidth < DESKTOP_BREAKPOINT_PX && viewportRef.current) {
      const mobileMax = Math.max(0, viewportRef.current.scrollWidth - viewportRef.current.clientWidth);
      scrollToOffset(ratio * mobileMax, false);
      return;
    }
    scrollToOffset(ratio * maxScroll, false);
  };

  const handleImageLoad = (src: string, e: React.SyntheticEvent<HTMLImageElement>) => {
    const img = e.currentTarget;
    if (!img.naturalWidth || !img.naturalHeight) return;
    const rawRatio = img.naturalWidth / img.naturalHeight;
    setSlideRatios((prev) => {
      if (prev[src] && Math.abs(prev[src] - rawRatio) < 0.01) return prev;
      return { ...prev, [src]: rawRatio };
    });
  };

  const formattedCounter = `${String(activeIndex + 1).padStart(2, '0')} / ${String(
    displayedImages.length
  ).padStart(2, '0')}`;

  return (
    <section ref={heroRef} className="av-pd-hero" aria-label="Thông tin mua sắm sản phẩm">
      {/* Darkening scrim scrubbed by Section 2 Block 1 overlap (opacity 0 -> 0.30) */}
      <div className="av-s2-dim-scrim" aria-hidden="true" />

      {/* Left Gallery Viewport (Desktop: horizontal lerp strip, Mobile: scroll-snap 85vw) */}
      <div
        ref={viewportRef}
        tabIndex={0}
        onKeyDown={handleViewportKeyDown}
        onMouseEnter={() => {
          if (typeof window !== 'undefined' && window.innerWidth >= DESKTOP_BREAKPOINT_PX) {
            setCursorVisible(true);
          }
        }}
        onMouseLeave={() => {
          setCursorVisible(false);
          endDrag();
        }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        aria-label={`Thư viện ảnh ${product.name}, dùng cuộn chuột hoặc phím mũi tên để xem ảnh`}
        className={`av-pd-gallery-viewport focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--accent)] ${
          activeIndex >= 1 ? 'is-panel-left' : ''
        } ${isDragging ? 'is-dragging' : ''} ${cursorVisible ? 'is-cursor-active' : ''}`}
      >
        {/* Optional fading-out track during color variant switch */}
        {exitingImages && (
          <div
            aria-hidden="true"
            className="av-pd-gallery-layer pointer-events-none absolute inset-0"
            style={{ opacity: exitingOpacity }}
          >
            <div className="av-pd-gallery-track">
              {exitingImages.map((src, idx) => (
                <div
                  key={`exit-${src}-${idx}`}
                  className="av-pd-slide"
                  style={slideRatios[src] ? { aspectRatio: String(slideRatios[src]) } : undefined}
                >
                  <img
                    src={src}
                    alt=""
                    className="av-pd-slide-img"
                    draggable={false}
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Active Gallery Layer */}
        <div
          data-gallery-layer="active"
          className="av-pd-gallery-layer relative h-full"
          style={{ opacity: enteringOpacity }}
        >
          <div
            ref={trackRef}
            className={`av-pd-gallery-track ${
              displayedImages.length > 1 ? 'av-pd-gallery-track--multi' : ''
            }`}
          >
            {displayedImages.map((src, idx) => {
              const isFirst = idx === 0;
              const isSingle = displayedImages.length === 1;

              return (
                <div
                  key={`${src}-${idx}`}
                  ref={(el) => {
                    slideRefs.current[idx] = el;
                  }}
                  className={`av-pd-slide ${isSingle ? 'av-pd-slide--single' : ''} ${
                    animateEntry && !isFirst ? 'av-pd-slide-enter' : ''
                  }`}
                  style={
                    {
                      '--slide-idx': Math.min(idx, 6),
                      ...(!isSingle && slideRatios[src]
                        ? { aspectRatio: String(slideRatios[src]) }
                        : {}),
                    } as React.CSSProperties
                  }
                >
                  <button
                    type="button"
                    onClick={() => handleSlideClick(idx)}
                    aria-label={`Phóng to ảnh ${idx + 1} của ${product.name}`}
                    className="block w-full h-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                  >
                    {!src || failedImages[src] ? (
                      <div
                        role="img"
                        aria-label={`${product.name} - góc ${idx + 1}`}
                        className="w-full h-full flex flex-col items-center justify-center bg-[var(--bg-alt)] border border-[var(--border)] text-[var(--text-secondary)] p-6 text-center select-none"
                      >
                        <div className="w-12 h-12 rounded-full border border-[var(--border)] bg-[var(--bg-card)] flex items-center justify-center mb-3">
                          <span className="font-serif text-sm tracking-widest text-[var(--accent)] font-semibold">
                            AV
                          </span>
                        </div>
                        <span className="font-mono text-[10.5px] uppercase tracking-[0.16em] text-[var(--text-muted)] line-clamp-2 max-w-[20ch]">
                          {product.name}
                        </span>
                      </div>
                    ) : (
                      <img
                        src={src}
                        alt={`${product.name} - góc ${idx + 1}`}
                        width={900}
                        height={1200}
                        loading={isFirst ? 'eager' : 'lazy'}
                        decoding={isFirst ? 'sync' : 'async'}
                        fetchPriority={isFirst ? 'high' : 'auto'}
                        draggable={false}
                        onLoad={(e) => handleImageLoad(src, e)}
                        onError={() => setFailedImages((prev) => ({ ...prev, [src]: true }))}
                        className={`av-pd-slide-img ${animateEntry && isFirst ? 'av-pd-first-img-enter' : ''}`}
                      />
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Bottom-left Progress Bar & Slide Counter ("02 / 07") */}
        <div
          ref={progressBarRef}
          data-gallery-control="true"
          onMouseEnter={() => setCursorVisible(false)}
          onMouseLeave={() => setCursorVisible(true)}
          className="av-pd-progress-pill hidden md:flex items-center gap-3 absolute left-5 bottom-5 z-10 px-3.5 py-2 rounded-[2px]"
        >
          <span
            data-testid="pd-gallery-counter"
            className="text-[11px] font-mono font-medium tracking-[0.12em] text-[var(--text-primary)] tabular-nums"
          >
            {formattedCounter}
          </span>
          <button
            type="button"
            onClick={handleProgressBarClick}
            aria-label="Chọn vị trí ảnh trong gallery"
            className="group py-2 px-0.5 flex items-center cursor-pointer"
          >
            <span className="relative block w-28 h-[2px] rounded-full bg-[var(--border)] overflow-hidden">
              <span
                ref={progressFillRef}
                className="block w-full h-full bg-[var(--text-primary)] origin-left"
                style={{
                  transform: `scaleX(${displayedImages.length > 0 ? 1 / displayedImages.length : 1})`,
                }}
              />
            </span>
          </button>
        </div>

        {/* Mobile Counter Pill */}
        {displayedImages.length > 1 && (
          <div className="md:hidden mt-2.5 flex items-center justify-between px-4 text-xs font-mono tracking-[0.12em] text-[var(--text-muted)]">
            <span>{formattedCounter}</span>
            <span>Vuốt ngang xem ảnh →</span>
          </div>
        )}
      </div>

      {/* Custom Desktop Drag Cursor ("Kéo") */}
      <div
        ref={cursorRef}
        aria-hidden="true"
        className={`av-pd-drag-cursor ${cursorVisible && !lightboxOpen ? 'is-visible' : ''}`}
      >
        <span>Kéo</span>
      </div>

      {/* Right Floating Glass Purchase Panel (Desktop floating glass / Mobile stacked below) */}
      <PurchaseGlassPanel
        product={product}
        activeVariant={activeVariant}
        selectedVariantIndex={selectedVariantIndex}
        onSelectVariant={onSelectVariant}
        selectedSize={selectedSize}
        onSelectSize={onSelectSize}
        quantity={quantity}
        onQuantityChange={onQuantityChange}
        isAvailable={isAvailable}
        effectiveStockCount={effectiveStockCount}
        sizeError={sizeError}
        shakeKey={shakeKey}
        heartPopKey={heartPopKey}
        isAdding={isAdding}
        justAdded={justAdded}
        isBuyingNow={isBuyingNow}
        onAddToCart={onAddToCart}
        onBuyNow={onBuyNow}
        isWishlisted={isWishlisted}
        wishlistPending={wishlistPending}
        onToggleWishlist={onToggleWishlist}
        onShare={onShare}
        onScrollToSizeGuide={onScrollToSizeGuide}
        onScrollToReviews={onScrollToReviews}
        isLeft={activeIndex >= 1}
        onPanelMouseEnter={() => setCursorVisible(false)}
        sizeRowRef={sizeRowRef}
      />

      {/* Mobile Fixed Bottom Sticky Bar (< 768px) — solid background (backdrop-filter reserved for purchase panel) */}
      <div
        data-testid="pd-mobile-sticky-cta"
        className="av-pd-mobile-sticky-cta items-center justify-between gap-3 px-4 py-3 bg-[var(--bg-page)] border-t border-[var(--border)] shadow-[0_-6px_24px_rgba(0,0,0,0.08)]"
      >
        <div className="min-w-0">
          <p className="text-xs font-mono text-[var(--text-muted)] truncate">
            {activeVariant.colorName}
            {selectedSize ? ` · Size ${selectedSize}` : ''}
          </p>
          <p className="text-[16px] font-semibold text-[var(--text-primary)] tabular-nums">
            {formatCurrency(product.price)}
          </p>
        </div>
        <button
          type="button"
          onClick={onAddToCart}
          disabled={!isAvailable || isAdding || isBuyingNow}
          className="h-[42px] px-5 rounded-[6px] bg-[var(--text-primary)] text-[var(--bg-page)] text-[13px] font-mono font-semibold uppercase tracking-[0.12em] whitespace-nowrap cursor-pointer disabled:opacity-45"
        >
          {justAdded ? 'ĐÃ THÊM' : isAvailable ? 'THÊM VÀO GIỎ' : 'HẾT HÀNG'}
        </button>
      </div>

      {/* Lightbox / Fullscreen Zoom Modal */}
      {lightboxOpen && (
        <ModalPortal>
          <div
            ref={heroLightboxRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label={`Xem ảnh lớn ${product.name}`}
            style={{ zIndex: heroLightboxZ }}
            onClick={() => {
              setLightboxOpen(false);
              setLightboxZoomed(false);
            }}
            className="fixed inset-0 bg-black/95 flex items-center justify-center p-4 sm:p-8 focus:outline-none"
          >
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute top-4 right-4 sm:top-6 sm:right-6 flex items-center gap-2 z-20"
          >
            <button
              type="button"
              onClick={() => setLightboxZoomed((z) => !z)}
              aria-label={lightboxZoomed ? 'Thu nhỏ ảnh' : 'Phóng to ảnh'}
              className="p-2.5 rounded-full bg-white/10 hover:bg-white/20 text-white border border-white/20 cursor-pointer"
            >
              <Maximize2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setLightboxOpen(false);
                setLightboxZoomed(false);
              }}
              aria-label="Đóng xem ảnh"
              className="p-2.5 rounded-full bg-white/10 hover:bg-white/20 text-white border border-white/20 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {displayedImages.length > 1 && (
            <>
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setLightboxIndex((prev) => (prev - 1 + displayedImages.length) % displayedImages.length);
                  setLightboxZoomed(false);
                }}
                aria-label="Ảnh trước"
                className="absolute left-4 top-1/2 -translate-y-1/2 z-30 p-3 rounded-full bg-white/15 hover:bg-white/25 text-white border border-white/25 cursor-pointer transition-colors"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setLightboxIndex((prev) => (prev + 1) % displayedImages.length);
                  setLightboxZoomed(false);
                }}
                aria-label="Ảnh kế tiếp"
                className="absolute right-4 top-1/2 -translate-y-1/2 z-30 p-3 rounded-full bg-white/15 hover:bg-white/25 text-white border border-white/25 cursor-pointer transition-colors"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </>
          )}

          <div
            onClick={(e) => e.stopPropagation()}
            className="relative z-10 max-w-5xl max-h-[85vh] w-full h-full flex items-center justify-center overflow-auto"
          >
            <img
              src={displayedImages[lightboxIndex] || displayedImages[0]}
              alt={`${product.name} - ảnh phóng to ${lightboxIndex + 1}`}
              onClick={() => setLightboxZoomed((z) => !z)}
              style={{
                transform: lightboxZoomed ? 'scale(1.85)' : 'scale(1)',
                transition: 'transform 300ms cubic-bezier(0.22, 1, 0.36, 1)',
              }}
              className={`max-w-full max-h-[84vh] object-contain ${
                lightboxZoomed ? 'cursor-zoom-out' : 'cursor-zoom-in'
              }`}
            />
          </div>

          <div
            onClick={(e) => e.stopPropagation()}
            className="pointer-events-none z-20 absolute bottom-5 inset-x-0 flex items-center justify-center gap-3 text-xs font-mono text-white/80"
          >
            <span>
              {String(lightboxIndex + 1).padStart(2, '0')} /{' '}
              {String(displayedImages.length).padStart(2, '0')}
            </span>
          </div>
          </div>
        </ModalPortal>
      )}
    </section>
  );
};
