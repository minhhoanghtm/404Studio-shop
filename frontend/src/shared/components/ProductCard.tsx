import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Heart } from 'lucide-react';
import { Product } from '../types';
import { useWishlistStore } from '../stores/useWishlistStore';
import { useCartStore } from '../stores/useCartStore';
import { useToastStore } from '../stores/useToastStore';
import { getAccessToken } from '../api/client';
import { formatCurrency } from '../utils/formatters';
import { useBehaviorTracking } from '../tracking/useBehaviorTracking';
import { Skeleton } from './Skeleton';
import {
  MAX_SCROLL_IMAGES,
  SCROLL_IMAGE_DIRECTION,
  scheduleScrollTriggerRefresh,
  useScrollCardImages,
} from '../motion/useScrollCardImages';

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';
const TOUCH_COARSE_QUERY = '(hover: none), (pointer: coarse)';
const DEFAULT_FALLBACK_IMAGE =
  'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?auto=format&fit=crop&fm=webp&w=800&q=85';
const MAX_CARD_IMAGES = 4;
const HOVER_CYCLE_MS = 1200;

// Module-level coordinator guaranteeing only ONE card auto-cycles images at any time.
let currentActiveCardId: string | null = null;
const activeCardListeners = new Set<(activeId: string | null) => void>();

function claimActiveCard(cardId: string) {
  currentActiveCardId = cardId;
  activeCardListeners.forEach((notify) => notify(cardId));
}

function releaseActiveCard(cardId: string) {
  if (currentActiveCardId === cardId) {
    currentActiveCardId = null;
    activeCardListeners.forEach((notify) => notify(null));
  }
}

function subscribeActiveCard(listener: (activeId: string | null) => void): () => void {
  activeCardListeners.add(listener);
  return () => {
    activeCardListeners.delete(listener);
  };
}

export function formatCompactCount(rawValue: number): string {
  const n = Math.max(0, Math.floor(Number(rawValue) || 0));
  if (n < 1000) {
    return String(n);
  }
  const scaled = (n / 1000).toFixed(1).replace(/\.0$/, '').replace('.', ',');
  return `${scaled}k`;
}

function toWebpImageUrl(url?: string): string {
  if (!url || typeof url !== 'string') return '';
  let next = url.trim();
  if (!next) return '';
  if (next.includes('images.unsplash.com') && !next.includes('fm=webp')) {
    next += next.includes('?') ? '&fm=webp' : '?fm=webp';
  }
  return next;
}

export interface ProductCardProps {
  product: Product;
  aspectRatio?: 'editorial' | 'square' | 'tall';
  enableQuickAdd?: boolean;
  priority?: boolean;
  fallbackImage?: string;
  className?: string;
  onQuickView?: (product: Product) => void;
  scrollIndex?: number;
  enableScrollImages?: boolean;
}

export const ProductCard: React.FC<ProductCardProps> = React.memo(({
  product,
  aspectRatio = 'editorial',
  enableQuickAdd = true,
  priority = false,
  fallbackImage = DEFAULT_FALLBACK_IMAGE,
  className = '',
  scrollIndex,
  enableScrollImages = true,
}) => {
  const instanceId = useId();
  const cardRef = useRef<HTMLElement>(null);
  const scrollTrackRef = useRef<HTMLDivElement>(null);
  const slideImgRefs = useRef<Array<HTMLImageElement | null>>([]);
  const timerRef = useRef<number | null>(null);
  const feedbackTimerRef = useRef<number | null>(null);
  const leaveCrossfadeTimerRef = useRef<number | null>(null);
  const lastPointerTypeRef = useRef<string>('mouse');

  const { isInWishlist, toggleWishlist, isSyncing: wishlistPending } = useWishlistStore();
  const { addItem } = useCartStore();
  const { trackProductClick, trackAddToCart: trackAddCart, trackWishlist } = useBehaviorTracking();
  const isWishlisted = isInWishlist(product.id);

  const [isHovered, setIsHovered] = useState(false);
  const [hasEverHovered, setHasEverHovered] = useState(false);
  const [isKeyboardActive, setIsKeyboardActive] = useState(false);
  const [shouldLoadExtra, setShouldLoadExtra] = useState(false);
  const [selectedColorIndex, setSelectedColorIndex] = useState(0);
  const [colorPreviewImage, setColorPreviewImage] = useState<string | null>(null);
  const [isColorPaused, setIsColorPaused] = useState(false);
  const [activeSlideIndex, setActiveSlideIndex] = useState(0);
  const [leaveCrossfadeSrc, setLeaveCrossfadeSrc] = useState<string | null>(null);
  const [selectedQuickSize, setSelectedQuickSize] = useState<string | null>(null);
  const [isQuickAdded, setIsQuickAdded] = useState(false);
  const [failedUrls, setFailedUrls] = useState<Record<string, boolean>>({});
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia(REDUCED_MOTION_QUERY).matches
      : false
  );

  // Track reduced motion preference changes
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia(REDUCED_MOTION_QUERY);
    setPrefersReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  // Only load extra gallery images (2-3) once ~1 viewport away or on first hover/focus
  useEffect(() => {
    if (shouldLoadExtra || typeof window === 'undefined') return;
    const el = cardRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setShouldLoadExtra(true);
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setShouldLoadExtra(true);
          observer.disconnect();
        }
      },
      { rootMargin: '100% 0px', threshold: 0.01 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [shouldLoadExtra]);

  // Listen to global active-card coordinator so another hovered card immediately stops this card
  useEffect(() => {
    return subscribeActiveCard((activeId) => {
      if (activeId !== instanceId && isHovered) {
        if (timerRef.current !== null) {
          window.clearInterval(timerRef.current);
          timerRef.current = null;
        }
        setIsHovered(false);
        setActiveSlideIndex(0);
      }
    });
  }, [instanceId, isHovered]);

  const variants = useMemo(
    () => (Array.isArray(product.variants) ? product.variants : []),
    [product.variants]
  );

  const selectedVariant = variants[selectedColorIndex] || variants[0] || null;

  // Normalized list of up to 4 deduplicated WebP images for gallery hover cycling
  const cardImages = useMemo(() => {
    const rawPool = [
      product.featuredImage,
      ...(Array.isArray(product.images) ? product.images : []),
      ...(Array.isArray(product.galleryImages) ? product.galleryImages : []),
      ...variants.flatMap((v) => (Array.isArray(v.images) ? v.images : [])),
    ];
    const seen = new Set<string>();
    const list: string[] = [];
    for (const rawUrl of rawPool) {
      const normalized = toWebpImageUrl(rawUrl);
      if (!normalized || failedUrls[normalized] || seen.has(normalized)) continue;
      seen.add(normalized);
      list.push(normalized);
      if (list.length >= MAX_CARD_IMAGES) break;
    }
    if (list.length === 0) {
      list.push(toWebpImageUrl(fallbackImage) || DEFAULT_FALLBACK_IMAGE);
    }
    return list;
  }, [product.featuredImage, product.images, product.galleryImages, variants, failedUrls, fallbackImage]);

  const displayImages = useMemo(() => {
    if (colorPreviewImage && !failedUrls[colorPreviewImage]) {
      const withoutPreview = cardImages.filter((url) => url !== colorPreviewImage);
      return [colorPreviewImage, ...withoutPreview].slice(0, MAX_CARD_IMAGES);
    }
    return cardImages;
  }, [cardImages, colorPreviewImage, failedUrls]);

  // Up to 3 deduplicated WebP images for vertical scroll-driven transition (disabled if <= 1 image)
  const scrollImages = useMemo(
    () => cardImages.slice(0, MAX_SCROLL_IMAGES),
    [cardImages]
  );

  const isScrollEffectEnabled =
    enableScrollImages && !prefersReducedMotion && scrollImages.length > 1;
  const isHoverPaused = isHovered || isKeyboardActive || Boolean(colorPreviewImage);
  const isScrollVisualMode = isScrollEffectEnabled && !isHoverPaused;

  const { activeScrollIndex, activeScrollIndexRef } = useScrollCardImages({
    cardRef,
    trackRef: scrollTrackRef,
    slideImgRefs,
    imageCount: scrollImages.length,
    scrollIndex,
    enabled: isScrollEffectEnabled,
    isPaused: isHoverPaused,
    direction: SCROLL_IMAGE_DIRECTION,
  });

  // Sizes available for currently selected color variant
  const cardSizes = useMemo(() => {
    if (selectedVariant?.sizes && selectedVariant.sizes.length > 0) {
      return selectedVariant.sizes.map((s: any) =>
        typeof s === 'string'
          ? { size: s, inStock: true, variantId: selectedVariant.id }
          : {
              size: String(s.size),
              inStock: s.inStock !== false && (typeof s.stockCount !== 'number' || s.stockCount > 0),
              variantId: s.variantId || selectedVariant.id,
            }
      );
    }
    if (Array.isArray(product.sizes) && product.sizes.length > 0) {
      return product.sizes.map((s: any) =>
        typeof s === 'string'
          ? { size: s, inStock: true, variantId: undefined }
          : { size: String(s.size), inStock: s.inStock !== false, variantId: undefined }
      );
    }
    return [];
  }, [selectedVariant, product.sizes]);

  // Clear selected size if switching to a color where that size is unavailable
  useEffect(() => {
    if (!selectedQuickSize) return;
    const stillValid = cardSizes.some(
      (s) => s.size === selectedQuickSize && s.inStock
    );
    if (!stillValid) {
      setSelectedQuickSize(null);
    }
  }, [cardSizes, selectedQuickSize]);

  // Manage desktop hover auto-cycling timer cleanly (never leaks, only 1 card runs globally)
  const clearHoverTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => {
    clearHoverTimer();

    const isTouchDevice =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia(TOUCH_COARSE_QUERY).matches;

    if (
      !isHovered ||
      isTouchDevice ||
      prefersReducedMotion ||
      isColorPaused ||
      displayImages.length <= 1
    ) {
      return;
    }

    timerRef.current = window.setInterval(() => {
      setActiveSlideIndex((prev) => (prev + 1) % displayImages.length);
    }, HOVER_CYCLE_MS);

    return () => {
      clearHoverTimer();
    };
  }, [isHovered, prefersReducedMotion, isColorPaused, displayImages.length, clearHoverTimer]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      clearHoverTimer();
      if (feedbackTimerRef.current !== null) {
        window.clearTimeout(feedbackTimerRef.current);
      }
      if (leaveCrossfadeTimerRef.current !== null) {
        window.clearTimeout(leaveCrossfadeTimerRef.current);
      }
      releaseActiveCard(instanceId);
    };
  }, [clearHoverTimer, instanceId]);

  const handleMouseEnter = () => {
    if (lastPointerTypeRef.current === 'touch') return;
    const isTouchDevice =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia(TOUCH_COARSE_QUERY).matches;
    if (isTouchDevice) return;

    if (leaveCrossfadeTimerRef.current !== null) {
      window.clearTimeout(leaveCrossfadeTimerRef.current);
      leaveCrossfadeTimerRef.current = null;
    }
    setLeaveCrossfadeSrc(null);
    setShouldLoadExtra(true);
    setHasEverHovered(true);
    claimActiveCard(instanceId);
    setIsHovered(true);
    // Start hover crossfade from the currently visible scroll image so there is zero jump
    const startIdx = isScrollEffectEnabled ? activeScrollIndexRef.current : 0;
    setActiveSlideIndex(startIdx);
  };

  const handleMouseLeave = () => {
    clearHoverTimer();
    releaseActiveCard(instanceId);

    // Smoothly crossfade back from the last hovered image to the scroll-driven image
    if (isScrollEffectEnabled && displayImages.length > 0) {
      const currentHoverImg = displayImages[activeSlideIndex % displayImages.length];
      const targetScrollImg = scrollImages[activeScrollIndexRef.current] || scrollImages[0];
      if (currentHoverImg && targetScrollImg && currentHoverImg !== targetScrollImg) {
        setLeaveCrossfadeSrc(currentHoverImg);
        if (leaveCrossfadeTimerRef.current !== null) {
          window.clearTimeout(leaveCrossfadeTimerRef.current);
        }
        leaveCrossfadeTimerRef.current = window.setTimeout(() => {
          setLeaveCrossfadeSrc(null);
          leaveCrossfadeTimerRef.current = null;
        }, 380);
      }
    }

    setIsHovered(false);
    setIsColorPaused(false);
    setColorPreviewImage(null);
    setActiveSlideIndex(0);
    setSelectedQuickSize(null);
  };

  const handleColorSelect = (index: number, e: React.SyntheticEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const chosenVariant = variants[index];
    if (!chosenVariant) return;
    setSelectedColorIndex(index);
    const chosenImg = toWebpImageUrl(chosenVariant.images?.[0] || cardImages[0]);
    if (chosenImg) {
      setColorPreviewImage(chosenImg);
    }
    setActiveSlideIndex(0);
    setIsColorPaused(true);
    clearHoverTimer();
  };

  const handleSizeSelect = (size: string, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setSelectedQuickSize((prev) => (prev === size ? null : size));
  };

  const handleQuickAddClick = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!selectedQuickSize) return;

    const matchingSize = cardSizes.find((s) => s.size === selectedQuickSize);
    if (!matchingSize || !matchingSize.inStock) return;

    const chosenColorName = selectedVariant?.colorName || 'Tiêu chuẩn';
    const chosenColorHex = selectedVariant?.colorHex || '#141416';
    const chosenImage = colorPreviewImage || displayImages[0] || product.featuredImage;

    const added = await addItem({
      productId: product.id,
      variantId: matchingSize.variantId || selectedVariant?.id,
      productSlug: product.slug,
      name: product.name,
      price: product.price,
      quantity: 1,
      selectedColor: chosenColorName,
      selectedColorHex: chosenColorHex,
      selectedSize: selectedQuickSize,
      image: chosenImage,
    });

    if (!added) return;
    trackAddCart(product.id, 1);

    // Ensure toast confirmation shows for both guest and signed-in customers
    if (getAccessToken()) {
      useToastStore.getState().addToast({
        type: 'bag',
        title: 'Đã thêm vào giỏ hàng',
        message: `${product.name} — ${chosenColorName}, Size ${selectedQuickSize}`,
        productImage: chosenImage,
      });
    }

    setIsQuickAdded(true);
    if (feedbackTimerRef.current !== null) {
      window.clearTimeout(feedbackTimerRef.current);
    }
    feedbackTimerRef.current = window.setTimeout(() => {
      setIsQuickAdded(false);
    }, 1800);
  };

  const handleWishlistToggle = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    trackWishlist(product.id);
    toggleWishlist(product);
  };

  const hasDiscount =
    typeof product.originalPrice === 'number' &&
    product.originalPrice > product.price &&
    product.originalPrice > 0;
  const discountPct = hasDiscount
    ? product.discountPercent ||
      Math.round(((product.originalPrice! - product.price) / product.originalPrice!) * 100)
    : 0;
  const cornerBadge =
    discountPct > 0 ? `-${discountPct}%` : product.badge || (product.isNewArrival ? 'Mới' : null);

  const reviewCount = Math.max(0, Number(product.reviewCount || 0));
  const avgRating = Number(product.avgRating ?? product.rating ?? 0);
  const hasApprovedReviews = reviewCount > 0 && avgRating > 0;
  const soldCount = Math.max(0, Number(product.soldCount || 0));

  const aspectClass = aspectRatio === 'square' ? 'aspect-square' : 'aspect-[3/4]';
  const renderedSlides = !shouldLoadExtra
    ? displayImages.slice(0, 1)
    : hasEverHovered || isKeyboardActive
    ? displayImages
    : displayImages.slice(0, MAX_SCROLL_IMAGES);
  const touchSwatches = variants.slice(0, 4);
  const extraSwatches = Math.max(0, variants.length - 4);

  return (
    <article
      ref={cardRef}
      tabIndex={0}
      aria-label={product.name}
      data-testid="product-card"
      data-scroll-images={isScrollEffectEnabled ? String(scrollImages.length) : '0'}
      data-scroll-active-index={isScrollEffectEnabled ? String(activeScrollIndex) : '0'}
      onPointerDown={(e) => {
        lastPointerTypeRef.current = e.pointerType || 'mouse';
      }}
      onPointerEnter={(e) => {
        lastPointerTypeRef.current = e.pointerType || 'mouse';
      }}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onFocus={(e) => {
        if (e.currentTarget.matches(':focus-visible') || e.target !== e.currentTarget) {
          setShouldLoadExtra(true);
          setHasEverHovered(true);
          setIsKeyboardActive(true);
        }
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setIsKeyboardActive(false);
        }
      }}
      className={`av-product-card group select-none ${
        isKeyboardActive ? 'av-pcard-kbd-active' : ''
      } ${className}`}
    >
      {/* Image Stage: Aspect 3:4, subtle small radius, zero outer border/shadow */}
      <div className={`av-pcard-stage ${aspectClass} mb-2.5`}>
        <Link
          to={`/products/${product.slug}`}
          tabIndex={-1}
          onClick={() => trackProductClick(product.id, product.category, 'product_card')}
          className="block w-full h-full"
        >
          <div className="av-pcard-media-zoom">
            <div
              ref={scrollTrackRef}
              data-testid="pcard-scroll-track"
              className={`av-pcard-scroll-track ${isScrollVisualMode ? 'is-scroll-mode' : ''}`}
            >
              {renderedSlides.map((src, idx) => {
                const isActive = idx === activeSlideIndex % renderedSlides.length;
                const isScrollSlot = isScrollVisualMode && idx < MAX_SCROLL_IMAGES;
                const slotStyle = isScrollSlot
                  ? {
                      top:
                        SCROLL_IMAGE_DIRECTION === 'down'
                          ? `${-idx * 100}%`
                          : `${idx * 100}%`,
                    }
                  : undefined;

                return (
                  <div
                    key={`${src}-${idx}`}
                    className={`av-pcard-slide-slot ${
                      isScrollVisualMode && idx >= MAX_SCROLL_IMAGES ? 'is-hover-only' : ''
                    }`}
                    style={slotStyle}
                  >
                    <img
                      ref={(node) => {
                        slideImgRefs.current[idx] = node;
                      }}
                      src={src}
                      alt={idx === 0 ? product.name : ''}
                      width={600}
                      height={800}
                      loading={priority && idx === 0 ? 'eager' : 'lazy'}
                      decoding="async"
                      onLoad={() => {
                        if (isScrollEffectEnabled) {
                          scheduleScrollTriggerRefresh(150);
                        }
                      }}
                      onError={() =>
                        setFailedUrls((prev) => ({
                          ...prev,
                          [src]: true,
                        }))
                      }
                      className={`av-pcard-slide ${isActive ? 'is-active' : ''}`}
                    />
                  </div>
                );
              })}
            </div>
            {leaveCrossfadeSrc && (
              <div
                aria-hidden="true"
                className="av-pcard-leave-crossfade"
                style={{ backgroundImage: `url("${leaveCrossfadeSrc}")` }}
              />
            )}
          </div>
        </Link>

        {/* Right-edge thin vertical scroll-image indicator (2-3 bars) */}
        {isScrollEffectEnabled && (
          <div
            aria-hidden="true"
            data-testid="pcard-scroll-indicators"
            className={`av-pcard-scroll-indicators ${isHoverPaused ? 'is-hidden' : ''}`}
          >
            {scrollImages.map((_, idx) => (
              <span
                key={idx}
                className={`av-pcard-scroll-bar ${idx === activeScrollIndex ? 'is-active' : ''}`}
              />
            ))}
          </div>
        )}

        {/* Top-left Discount / New Badge */}
        {cornerBadge && (
          <span
            className={`absolute top-2.5 left-2.5 z-10 px-2 py-0.5 rounded-[4px] font-mono text-[10px] font-semibold tracking-wider uppercase pointer-events-none ${
              discountPct > 0
                ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                : 'bg-[var(--bg-card)]/90 text-[var(--text-primary)]'
            }`}
          >
            {cornerBadge}
          </span>
        )}

        {/* Top-right Wishlist Heart Button */}
        <button
          type="button"
          onClick={handleWishlistToggle}
          disabled={wishlistPending}
          aria-pressed={isWishlisted}
          aria-label={
            isWishlisted
              ? `Bỏ ${product.name} khỏi danh sách yêu thích`
              : `Thêm ${product.name} vào danh sách yêu thích`
          }
          className={`absolute top-2 right-2 z-20 w-8 h-8 rounded-full flex items-center justify-center transition-opacity transition-transform duration-200 disabled:opacity-50 ${
            isWishlisted
              ? 'bg-[var(--accent)] text-[var(--accent-contrast)] opacity-100'
              : 'bg-[var(--bg-card)]/90 text-[var(--text-primary)] opacity-90 hover:opacity-100'
          }`}
        >
          <Heart className={`w-3.5 h-3.5 ${isWishlisted ? 'fill-current' : ''}`} />
        </button>

        {/* Desktop Hover / Keyboard-Focus Dock (compact <= 18% bottom of image) */}
        <div
          className="av-pcard-hover-dock px-1.5 pb-1.5 pt-2 bg-gradient-to-t from-black/55 via-black/25 to-transparent"
          onClick={(e) => {
            e.stopPropagation();
          }}
        >
          {/* Row 1: Color Dots (bottom-left) + Slide Indicator Bars (bottom-right) */}
          <div className="av-pcard-color-row flex items-center justify-between gap-2 mb-1">
            <div className="flex items-center gap-1.5 min-w-0">
              {variants.slice(0, 5).map((v, idx) => {
                const isSelected = idx === selectedColorIndex;
                return (
                  <button
                    key={v.id || `${v.colorName}-${idx}`}
                    type="button"
                    data-testid="pcard-color-dot"
                    aria-label={`Màu ${v.colorName}`}
                    aria-pressed={isSelected}
                    onMouseEnter={(e) => handleColorSelect(idx, e)}
                    onClick={(e) => handleColorSelect(idx, e)}
                    className={`w-[15px] h-[15px] rounded-full shrink-0 transition-transform duration-200 ${
                      isSelected
                        ? 'ring-[1.5px] ring-white ring-offset-1 ring-offset-black/40 scale-110'
                        : 'border border-white/70 opacity-90 hover:opacity-100'
                    }`}
                    style={{ backgroundColor: v.colorHex || '#141416' }}
                  />
                );
              })}
              {variants.length > 5 && (
                <span className="text-[10px] font-mono text-white/90 leading-none">
                  +{variants.length - 5}
                </span>
              )}
            </div>

            {displayImages.length > 1 && (
              <div
                aria-hidden="true"
                data-testid="pcard-slide-indicators"
                className="flex items-center gap-1 shrink-0"
              >
                {displayImages.map((_, idx) => {
                  const active = idx === activeSlideIndex % displayImages.length;
                  return (
                    <span
                      key={idx}
                      className={`block h-[2px] rounded-full transition-opacity duration-300 ${
                        active ? 'w-4 bg-white opacity-100' : 'w-2.5 bg-white/45 opacity-80'
                      }`}
                    />
                  );
                })}
              </div>
            )}
          </div>

          {/* Row 2: Compact Size Bar + Quick Add Button */}
          {enableQuickAdd && cardSizes.length > 0 && (
            <div className="av-pcard-size-strip flex items-center justify-between gap-1.5 px-1.5 py-1 rounded-[4px]">
              <div className="flex items-center gap-1 overflow-x-auto scrollbar-none min-w-0">
                {cardSizes.map((s) => {
                  const activeSize = selectedQuickSize === s.size;
                  return (
                    <button
                      key={s.size}
                      type="button"
                      disabled={!s.inStock}
                      aria-pressed={activeSize}
                      aria-label={s.inStock ? `Size ${s.size}` : `Size ${s.size}, hết hàng`}
                      onClick={(e) => s.inStock && handleSizeSelect(s.size, e)}
                      className={`h-6 min-w-[24px] px-1.5 rounded-[3px] font-mono text-[10px] leading-none transition-colors shrink-0 ${
                        !s.inStock
                          ? 'opacity-40 line-through cursor-not-allowed text-[var(--text-muted)]'
                          : activeSize
                          ? 'bg-[var(--text-primary)] text-[var(--inverse-text)] font-semibold'
                          : 'text-[var(--text-primary)] hover:bg-[var(--bg-alt)]'
                      }`}
                    >
                      {s.size}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                disabled={!selectedQuickSize}
                onClick={handleQuickAddClick}
                className={`h-6 px-2 rounded-[3px] font-mono text-[10px] uppercase tracking-wider shrink-0 transition-opacity transition-transform duration-200 ${
                  isQuickAdded
                    ? 'bg-[var(--accent)] text-[var(--accent-contrast)] font-semibold'
                    : selectedQuickSize
                    ? 'bg-[var(--text-primary)] text-[var(--inverse-text)] font-semibold hover:opacity-90 cursor-pointer'
                    : 'bg-[var(--bg-alt)] text-[var(--text-muted)] cursor-default'
                }`}
              >
                {isQuickAdded ? 'Đã thêm ✓' : selectedQuickSize ? 'Thêm nhanh' : 'Chọn size'}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Minimalist Info Stack Below Image: Exactly 3 Fixed Lines (+ touch swatches on mobile) */}
      <div className="flex flex-col gap-1 min-w-0">
        {/* Line 1: Title (max 1 line, truncated with ...) */}
        <Link
          to={`/products/${product.slug}`}
          onClick={() => trackProductClick(product.id, product.category, 'product_card')}
          title={product.name}
          className="block font-sans text-[14px] leading-snug text-[var(--text-primary)] group-hover:text-[var(--accent)] transition-colors truncate"
        >
          {product.name}
        </Link>

        {/* Touch-only color indicator dots (max 4 + "+N") rendered safely on coarse pointers */}
        {touchSwatches.length > 0 && (
          <div className="av-pcard-touch-colors items-center gap-1 py-0.5" aria-hidden="true">
            {touchSwatches.map((v, idx) => (
              <span
                key={v.id || `${v.colorName}-${idx}`}
                className="w-3 h-3 rounded-full border border-[var(--border)] shrink-0"
                style={{ backgroundColor: v.colorHex || '#141416' }}
              />
            ))}
            {extraSwatches > 0 && (
              <span className="text-[10px] font-mono text-[var(--text-muted)] leading-none">
                +{extraSwatches}
              </span>
            )}
          </div>
        )}

        {/* Line 2: Stats Row (1 SVG star if rated + review count + compact sold count) */}
        <p className="flex items-center gap-1 text-[12px] leading-4 text-[var(--text-muted)] font-sans av-num-tabular truncate">
          {hasApprovedReviews ? (
            <>
              <svg
                aria-hidden="true"
                viewBox="0 0 20 20"
                className="w-3 h-3 shrink-0 fill-[var(--accent)] text-[var(--accent)]"
              >
                <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.286 3.967a1 1 0 00.95.69h4.172c.969 0 1.371 1.24.588 1.81l-3.375 2.453a1 1 0 00-.364 1.118l1.287 3.966c.3.922-.755 1.688-1.54 1.118l-3.375-2.453a1 1 0 00-1.176 0l-3.375 2.453c-.784.57-1.838-.196-1.539-1.118l1.286-3.966a1 1 0 00-.364-1.118L2.049 9.394c-.783-.57-.38-1.81.588-1.81h4.172a1 1 0 00.95-.69l1.29-3.967z" />
              </svg>
              <span>
                {avgRating.toFixed(1)} ({formatCompactCount(reviewCount)} đánh giá)
              </span>
            </>
          ) : (
            <span>Chưa có đánh giá</span>
          )}
          {soldCount > 0 && <span>· Đã bán {formatCompactCount(soldCount)}</span>}
        </p>

        {/* Line 3: Price (prominent current/sale price + small crossed-out original price) */}
        <div className="flex items-baseline gap-2 min-w-0">
          <span className="font-mono av-num-tabular text-[14px] font-semibold text-[var(--text-primary)]">
            {formatCurrency(product.price)}
          </span>
          {hasDiscount && (
            <span className="font-mono av-num-tabular text-[12px] text-[var(--text-muted)] line-through">
              {formatCurrency(product.originalPrice!)}
            </span>
          )}
        </div>
      </div>
    </article>
  );
});

ProductCard.displayName = 'ProductCard';

export const CompactProductCard: React.FC<{
  product: Product;
  priority?: boolean;
  className?: string;
}> = React.memo(({ product, priority = false, className = '' }) => {
  const { addItem } = useCartStore();
  const { trackProductClick, trackAddToCart } = useBehaviorTracking();
  const [isAdding, setIsAdding] = useState(false);
  const [isAdded, setIsAdded] = useState(false);
  const feedbackTimerRef = useRef<number | null>(null);

  useEffect(() => () => {
    if (feedbackTimerRef.current !== null) window.clearTimeout(feedbackTimerRef.current);
  }, []);

  const image = toWebpImageUrl(product.featuredImage || product.galleryImages?.[0]) || DEFAULT_FALLBACK_IMAGE;
  const rating = Number(product.avgRating ?? product.rating ?? 0);
  const firstAvailable = useMemo(() => {
    for (const variant of product.variants || []) {
      const size = variant.sizes?.find((entry) => entry.inStock);
      if (size) return { variant, size };
    }
    return null;
  }, [product.variants]);

  const handleQuickAdd = async (event: React.MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    if (isAdding || product.inStock === false) return;
    setIsAdding(true);
    try {
      const selected = firstAvailable;
      const added = await addItem({
        productId: product.id,
        variantId: selected?.size.variantId || selected?.variant.id,
        productSlug: product.slug,
        name: product.name,
        price: product.price,
        quantity: 1,
        selectedColor: selected?.variant.colorName || 'Tiêu chuẩn',
        selectedColorHex: selected?.variant.colorHex || '#141416',
        selectedSize: selected?.size.size || 'F',
        image,
      });
      if (!added) return;
      trackAddToCart(product.id, 1);
      setIsAdded(true);
      if (feedbackTimerRef.current !== null) window.clearTimeout(feedbackTimerRef.current);
      feedbackTimerRef.current = window.setTimeout(() => setIsAdded(false), 1800);
    } finally {
      setIsAdding(false);
    }
  };

  const swatches = (product.variants || []).slice(0, 5);

  return (
    <article className={`av-compact-product-card ${className}`} data-testid="compact-product-card">
      <Link
        to={`/products/${product.slug}`}
        onClick={() => trackProductClick(product.id, product.category, 'similar_fan')}
        className="av-compact-card-link"
        aria-label={`Xem ${product.name}`}
      >
        <div className="av-compact-card-media">
          <img
            src={image}
            alt={product.name}
            width={600}
            height={800}
            loading={priority ? 'eager' : 'lazy'}
            decoding="async"
          />
          <div className="av-compact-card-actions">
            {swatches.length > 0 && (
              <div className="av-compact-card-swatches" aria-label="Các màu có sẵn">
                {swatches.map((variant) => (
                  <span
                    key={variant.id || variant.colorName}
                    title={variant.colorName}
                    style={{ backgroundColor: variant.colorHex || '#141416' }}
                  />
                ))}
              </div>
            )}
            <button
              type="button"
              onClick={handleQuickAdd}
              disabled={isAdding || product.inStock === false}
              className="av-compact-card-quick-add"
            >
              {isAdded ? 'Đã thêm' : isAdding ? 'Đang thêm…' : 'Thêm nhanh'}
            </button>
          </div>
        </div>
        <div className="av-compact-card-copy">
          <h3 title={product.name}>{product.name}</h3>
          <div className="av-compact-card-meta">
            <span>{formatCurrency(product.price)}</span>
            <span aria-label={`${rating.toFixed(1)} trên 5 sao`}>★ {rating > 0 ? rating.toFixed(1) : '—'}</span>
          </div>
        </div>
      </Link>
    </article>
  );
});

CompactProductCard.displayName = 'CompactProductCard';

export const ProductCardSkeleton: React.FC<{
  aspectRatio?: 'editorial' | 'square' | 'tall';
  className?: string;
}> = ({ aspectRatio = 'editorial', className = '' }) => {
  const aspectClass = aspectRatio === 'square' ? 'aspect-square' : 'aspect-[3/4]';
  return (
    <div data-testid="product-card-skeleton" className={`flex flex-col ${className}`}>
      <Skeleton className={`w-full ${aspectClass} rounded-[6px] mb-2.5`} />
      <div className="flex flex-col gap-1.5">
        <Skeleton className="h-4 w-4/5 rounded" />
        <Skeleton className="h-3.5 w-3/5 rounded" />
        <Skeleton className="h-4 w-2/5 rounded" />
      </div>
    </div>
  );
};
