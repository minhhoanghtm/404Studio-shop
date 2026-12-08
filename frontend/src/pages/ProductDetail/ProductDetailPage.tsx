import React, { useState, useEffect, useRef } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useCurtainNavigate } from '@/shared/motion';
import { productsApi, sizeRecommendationsApi, SizeMeasurementsInput, SizeRecommendationResult } from '@/shared/api';
import { adaptBackendProduct } from '@/shared/utils/productAdapter';
import { Product, ProductVariant } from '@/shared/types';
import { useCartStore } from '@/shared/stores/useCartStore';
import { useAuthStore } from '@/shared/stores/useAuthStore';
import { useWishlistStore } from '@/shared/stores/useWishlistStore';
import { useToastStore } from '@/shared/stores/useToastStore';
import { useProductContextStore } from '@/shared/stores/useProductContextStore';
import { vi } from '@/shared/locales/vi/common';
import { ProductHeroSection } from './components/ProductHeroSection';
import { ProductStoryDeckSection } from './components/ProductStoryDeckSection';
import { SmartSizeModal } from './components/SmartSizeModal';
import {
  CompleteTheLookSection,
  FrequentlyBoughtTogetherSection,
  ProductRecommendationsSection,
} from './components/discovery';
import { AlertCircle, ShoppingBag } from 'lucide-react';
import { useBehaviorTracking } from '@/shared/tracking/useBehaviorTracking';

function getInitialSelectedSize(variant?: ProductVariant): string {
  if (!variant || !Array.isArray(variant.sizes) || variant.sizes.length === 0) return '';
  if (variant.sizes.length === 1 && variant.sizes[0].inStock) {
    return variant.sizes[0].size;
  }
  return '';
}

export const ProductDetailPage: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useCurtainNavigate();

  const [product, setProduct] = useState<Product | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const [selectedVariantIndex, setSelectedVariantIndex] = useState(0);
  const [selectedSize, setSelectedSize] = useState<string>('');
  const [quantity, setQuantity] = useState(1);

  const [sizeError, setSizeError] = useState(false);
  const [shakeKey, setShakeKey] = useState(0);
  const [heartPopKey, setHeartPopKey] = useState(0);
  const [isAdding, setIsAdding] = useState(false);
  const [justAdded, setJustAdded] = useState(false);
  const [isBuyingNow, setIsBuyingNow] = useState(false);

  const [smartSizeOpen, setSmartSizeOpen] = useState(false);
  const [smartSizeLoading, setSmartSizeLoading] = useState(false);
  const [smartSizeResult, setSmartSizeResult] = useState<SizeRecommendationResult | null>(null);
  const [smartSizeError, setSmartSizeError] = useState<string | null>(null);
  const [pendingActionIntent, setPendingActionIntent] = useState<'cart' | 'buy_now'>('cart');

  const sizeRowRef = useRef<HTMLDivElement | null>(null);
  const justAddedTimerRef = useRef<number | null>(null);

  const { addItem, closeDrawer } = useCartStore();
  const isAuthenticated = useAuthStore((s) => Boolean(s.user));
  const { isInWishlist, toggleWishlist, isSyncing: wishlistPending } = useWishlistStore();
  const { addToast } = useToastStore();
  const { trackProductView, trackAddToCart: trackAddCartEvent } = useBehaviorTracking();

  useEffect(() => {
    let isCancelled = false;
    if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
    async function fetchProduct() {
      if (!slug) return;
      setIsLoading(true);
      setNotFound(false);
      setSelectedVariantIndex(0);
      setQuantity(1);
      setSizeError(false);
      setJustAdded(false);

      try {
        const response = await productsApi.getProductBySlug(slug);
        if (isCancelled) return;

        const raw = response.data || (response as any);
        if (response.success !== false && raw && (raw._id || raw.id)) {
          const adapted = adaptBackendProduct(raw);
          setProduct(adapted);
          setSelectedSize(getInitialSelectedSize(adapted.variants[0]));
        } else {
          setNotFound(true);
        }
      } catch {
        if (!isCancelled) {
          setNotFound(true);
        }
      } finally {
        if (!isCancelled) setIsLoading(false);
      }
    }

    void fetchProduct();
    return () => {
      isCancelled = true;
    };
  }, [slug]);

  useEffect(() => {
    if (product?.id) {
      trackProductView(product.id, product.category, product.name);
      useProductContextStore.getState().setCurrentProduct({
        id: product.id,
        slug: product.slug || slug || '',
        name: product.name,
        price: product.price,
        category: product.category,
        rating: product.rating,
        reviewCount: product.reviewsCount,
        image: product.featuredImage,
      });
    }
    return () => {
      useProductContextStore.getState().clearCurrentProduct();
    };
  }, [product?.id, product?.slug, product?.name, product?.price, product?.category, product?.rating, product?.reviewsCount, product?.featuredImage, slug]);

  useEffect(() => {
    return () => {
      if (justAddedTimerRef.current !== null) {
        window.clearTimeout(justAddedTimerRef.current);
      }
    };
  }, []);

  const fallbackVariant: ProductVariant = {
    id: product?.id || 'default',
    colorName: 'Mặc định',
    colorHex: '#1A1A17',
    images: product?.galleryImages || (product?.featuredImage ? [product.featuredImage] : []),
    sizes: [],
  };

  const activeVariant: ProductVariant =
    product?.variants?.[selectedVariantIndex] || product?.variants?.[0] || fallbackVariant;

  const isWishlisted = product ? isInWishlist(product.id) : false;

  const handleSelectVariant = (idx: number) => {
    setSelectedVariantIndex(idx);
    setSizeError(false);
    setJustAdded(false);
    const nextVariant = product?.variants?.[idx] || product?.variants?.[0];
    if (!nextVariant || nextVariant.sizes.length === 0) {
      setSelectedSize('');
      return;
    }
    const stillInStock = nextVariant.sizes.find((s) => s.size === selectedSize && s.inStock);
    if (stillInStock) {
      return;
    }
    setSelectedSize(getInitialSelectedSize(nextVariant));
  };

  const handleSelectSize = (size: string) => {
    setSelectedSize(size);
    setSizeError(false);
    setJustAdded(false);
    const matched = activeVariant.sizes.find((s) => s.size === size);
    if (matched?.stockCount && quantity > matched.stockCount) {
      setQuantity(Math.max(1, matched.stockCount));
    }
  };

  const activeSizeObj = activeVariant.sizes.find((s) => s.size === selectedSize);
  const variantHasInStockSize =
    activeVariant.sizes.length > 0
      ? activeVariant.sizes.some((s) => s.inStock)
      : product?.inStock !== false;
  const isAvailable = selectedSize
    ? Boolean(activeSizeObj?.inStock)
    : variantHasInStockSize && product?.inStock !== false;

  const effectiveStockCount = selectedSize
    ? activeSizeObj?.stockCount
    : typeof product?.stockCount === 'number'
    ? product.stockCount
    : undefined;

  const currentGalleryImages =
    activeVariant.images && activeVariant.images.length > 0
      ? activeVariant.images
      : product?.galleryImages || (product?.featuredImage ? [product.featuredImage] : []);

  const safeScrollIntoView = (el: Element | null | undefined, options: ScrollIntoViewOptions) => {
    if (el && typeof (el as any).scrollIntoView === 'function') {
      el.scrollIntoView(options);
    }
  };

  const performAddToCart = async (overrideSize?: string): Promise<boolean> => {
    if (!product) return false;
    const effectiveSelectedSize = overrideSize || selectedSize;
    if (activeVariant.sizes.length > 0 && !effectiveSelectedSize) {
      setSizeError(true);
      setShakeKey((k) => k + 1);
      safeScrollIntoView(sizeRowRef.current, { behavior: 'smooth', block: 'nearest' });
      return false;
    }
    if (!isAvailable) return false;

    const sizeToUse = effectiveSelectedSize || 'FREE';
    const matchedSizeObj = activeVariant.sizes.find((s) => s.size === sizeToUse);
    const now = Date.now();
    const variantSaleActive =
      typeof activeVariant.salePrice === 'number' &&
      activeVariant.salePrice > 0 &&
      activeVariant.salePrice < (activeVariant.price ?? product.price) &&
      (!activeVariant.saleStartAt || new Date(activeVariant.saleStartAt).getTime() <= now) &&
      (!activeVariant.saleEndAt || new Date(activeVariant.saleEndAt).getTime() >= now);
    const effectivePrice = variantSaleActive
      ? Number(activeVariant.salePrice)
      : activeVariant.price && activeVariant.price > 0
      ? activeVariant.price
      : product.price;

    const added = await addItem({
      productId: product.id,
      variantId: matchedSizeObj?.variantId || activeVariant.id,
      productSlug: product.slug,
      name: product.name,
      price: effectivePrice,
      quantity,
      selectedColor: activeVariant.colorName,
      selectedColorHex: activeVariant.colorHex,
      selectedSize: sizeToUse,
      image: currentGalleryImages[0] || product.featuredImage,
    });

    if (!added) return false;
    trackAddCartEvent(product.id, quantity);
    return true;
  };

  const getGuestMeasurements = (): SizeMeasurementsInput | null => {
    if (typeof window === 'undefined') return null;
    try {
      const raw = window.localStorage.getItem('alver_size_profile');
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  };

  const triggerSmartSize = async (intent: 'cart' | 'buy_now') => {
    if (!product || !activeVariant) return;
    setPendingActionIntent(intent);
    setSmartSizeOpen(true);
    setSmartSizeLoading(true);
    setSmartSizeError(null);
    setSmartSizeResult(null);
    try {
      const guestMeasurements = isAuthenticated ? null : getGuestMeasurements();
      const res = await sizeRecommendationsApi.recommend({
        productId: product.id,
        variantId: activeVariant.id,
        measurements: guestMeasurements,
      });
      setSmartSizeResult(res?.data || null);
    } catch (err: any) {
      setSmartSizeError(err?.message || 'Không thể kết nối AI Smart Size');
    } finally {
      setSmartSizeLoading(false);
    }
  };

  const handleSmartSizeSubmitMeasurements = async (
    measurements: SizeMeasurementsInput,
    saveProfile: boolean
  ) => {
    if (!product || !activeVariant) return;
    if (saveProfile) {
      if (isAuthenticated) {
        await sizeRecommendationsApi.updateProfile(measurements).catch(() => undefined);
      } else if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem('alver_size_profile', JSON.stringify(measurements));
        } catch {
          // ignore storage error
        }
      }
    }
    setSmartSizeLoading(true);
    setSmartSizeError(null);
    try {
      const res = await sizeRecommendationsApi.recommend({
        productId: product.id,
        variantId: activeVariant.id,
        measurements,
      });
      setSmartSizeResult(res?.data || null);
    } catch (err: any) {
      setSmartSizeError(err?.message || 'Không thể tính toán gợi ý size');
    } finally {
      setSmartSizeLoading(false);
    }
  };

  const handleConfirmSmartSize = async (chosenSize: string) => {
    setSelectedSize(chosenSize);
    setSizeError(false);
    setSmartSizeOpen(false);
    if (pendingActionIntent === 'buy_now') {
      setIsBuyingNow(true);
      try {
        const ok = await performAddToCart(chosenSize);
        if (ok) {
          closeDrawer();
          navigate('/checkout');
        }
      } finally {
        setIsBuyingNow(false);
      }
      return;
    }

    setIsAdding(true);
    try {
      const ok = await performAddToCart(chosenSize);
      if (ok) {
        setJustAdded(true);
        if (justAddedTimerRef.current !== null) {
          window.clearTimeout(justAddedTimerRef.current);
        }
        justAddedTimerRef.current = window.setTimeout(() => {
          setJustAdded(false);
        }, 2000);
      }
    } finally {
      setIsAdding(false);
    }
  };

  const handleAddToCart = async () => {
    if (isAdding || isBuyingNow) return;
    if (activeVariant.sizes.length > 0 && !selectedSize) {
      await triggerSmartSize('cart');
      return;
    }

    setIsAdding(true);
    try {
      const ok = await performAddToCart();
      if (ok) {
        setJustAdded(true);
        if (justAddedTimerRef.current !== null) {
          window.clearTimeout(justAddedTimerRef.current);
        }
        justAddedTimerRef.current = window.setTimeout(() => {
          setJustAdded(false);
        }, 2000);
      }
    } finally {
      setIsAdding(false);
    }
  };

  const handleBuyNow = async () => {
    if (isBuyingNow || isAdding) return;
    if (activeVariant.sizes.length > 0 && !selectedSize) {
      await triggerSmartSize('buy_now');
      return;
    }

    setIsBuyingNow(true);
    try {
      const ok = await performAddToCart();
      if (ok) {
        closeDrawer();
        navigate('/checkout');
      }
    } finally {
      setIsBuyingNow(false);
    }
  };

  const handleToggleWishlist = () => {
    if (!product) return;
    setHeartPopKey((k) => k + 1);
    toggleWishlist(product);
  };

  const handleShare = async () => {
    if (!product) return;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `${product.name} | ${vi.brand.name}`,
          url: window.location.href,
        });
        return;
      } catch (err: any) {
        if (err?.name === 'AbortError') return;
      }
    }

    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(window.location.href);
      }
    } catch {
      // Clipboard may be unavailable in restricted contexts; still notify user cleanly
    }

    addToast({
      type: 'info',
      title: 'Đã sao chép liên kết',
      message: 'Đường dẫn sản phẩm đã được sao chép.',
    });
  };

  const scrollToReviews = () => {
    safeScrollIntoView(document.getElementById('customer-reviews'), { behavior: 'smooth' });
  };

  const scrollToSizeGuide = () => {
    safeScrollIntoView(document.getElementById('product-size-guide-section'), { behavior: 'smooth' });
  };

  // 1. Loading Skeleton State matching Section 1 split geometry
  if (isLoading) {
    return (
      <div className="w-full bg-[var(--bg-page)] text-[var(--text-primary)]">
        <div className="av-pd-hero relative">
          <div className="av-pd-gallery-viewport p-2">
            <div className="av-pd-gallery-track">
              <div className="av-pd-slide animate-pulse bg-[var(--skeleton-bg)]" />
              <div className="av-pd-slide animate-pulse bg-[var(--skeleton-bg)]" />
              <div className="av-pd-slide animate-pulse bg-[var(--skeleton-bg)]" />
            </div>
          </div>
          <div className="av-pd-glass-panel p-6 space-y-4">
            <div className="h-8 bg-[var(--skeleton-bg)] rounded w-4/5 animate-pulse" />
            <div className="h-4 bg-[var(--skeleton-bg)] rounded w-2/5 animate-pulse" />
            <div className="h-7 bg-[var(--skeleton-bg)] rounded w-1/2 animate-pulse" />
            <div className="h-16 bg-[var(--skeleton-bg)] rounded animate-pulse" />
            <div className="h-11 bg-[var(--skeleton-bg)] rounded animate-pulse" />
          </div>
        </div>
      </div>
    );
  }

  // 2. Not Found State
  if (notFound || !product) {
    return (
      <div className="w-full bg-[var(--bg-page)] text-[var(--text-primary)] min-h-[75vh] flex items-center justify-center py-20 px-4">
        <div className="max-w-md w-full text-center space-y-6 border border-[var(--border)] bg-[var(--bg-card)] p-8 shadow-sm rounded-[2px]">
          <div className="w-14 h-14 mx-auto rounded-full border border-dashed border-[var(--accent)]/40 flex items-center justify-center text-[var(--accent)]">
            <AlertCircle className="w-6 h-6" />
          </div>
          <div className="space-y-2">
            <span className="text-xs font-mono uppercase tracking-widest text-[var(--accent)] font-semibold">
              Mã sản phẩm: {slug}
            </span>
            <h1 className="font-serif text-2xl text-[var(--text-primary)] font-normal">
              Thiết Kế Không Khả Dụng
            </h1>
            <p className="text-sm sm:text-[15px] text-[var(--text-secondary)] leading-relaxed">
              Thiết kế này hiện không tồn tại trên hệ thống hoặc đã kết thúc đợt phát hành. Mời quý khách khám phá các sản phẩm mới nhất trong danh mục chính thức.
            </p>
          </div>
          <div className="pt-2">
            <Link
              to="/products"
              className="inline-flex min-h-[44px] items-center gap-2 px-6 py-3 rounded-[2px] bg-[var(--inverse-bg)] text-[var(--inverse-text)] hover:bg-[var(--accent)] hover:text-[var(--accent-contrast)] text-xs font-mono font-semibold uppercase tracking-[0.16em] transition-colors"
            >
              <ShoppingBag className="w-4 h-4" /> Khám Phá Danh Mục Sản Phẩm
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full min-h-screen bg-[var(--bg-page)] text-[var(--text-primary)] transition-colors duration-300">
      {/* =========================================================================
          SECTION 1 + SECTION 2: STICKY OVERLAPPING EDITORIAL DECK
          Section 1 (full-bleed gallery + floating glass panel) is the base sticky
          layer that gets covered/scaled/dimmed by Section 2 Blocks 01 -> 04.
          ========================================================================= */}
      <div className="av-pd-deck-stack">
        <ProductHeroSection
          key={product.id}
          product={product}
          activeVariant={activeVariant}
          selectedVariantIndex={selectedVariantIndex}
          onSelectVariant={handleSelectVariant}
          images={currentGalleryImages}
          selectedSize={selectedSize}
          onSelectSize={handleSelectSize}
          quantity={quantity}
          onQuantityChange={setQuantity}
          isAvailable={isAvailable}
          effectiveStockCount={effectiveStockCount}
          sizeError={sizeError}
          shakeKey={shakeKey}
          heartPopKey={heartPopKey}
          isAdding={isAdding}
          justAdded={justAdded}
          isBuyingNow={isBuyingNow}
          onAddToCart={handleAddToCart}
          onBuyNow={handleBuyNow}
          isWishlisted={isWishlisted}
          wishlistPending={wishlistPending}
          onToggleWishlist={handleToggleWishlist}
          onShare={handleShare}
          onScrollToSizeGuide={scrollToSizeGuide}
          onScrollToReviews={scrollToReviews}
          sizeRowRef={sizeRowRef}
        />

        <ProductStoryDeckSection
          key={`story-${product.id}`}
          product={product}
          galleryImages={currentGalleryImages}
          selectedSize={selectedSize}
        />
      </div>

      {/* =========================================================================
          SECTION 3: AI OUTFIT SUGGESTIONS ("Các sản phẩm phối đồ gợi ý")
          ========================================================================= */}
      <CompleteTheLookSection key={`outfit-${product.id}`} currentProduct={product} />

      {/* =========================================================================
          SECTION 3B: FREQUENTLY BOUGHT TOGETHER ("Thường được mua cùng")
          ========================================================================= */}
      <FrequentlyBoughtTogetherSection key={`fbt-${product.id}`} currentProduct={product} />

      {/* =========================================================================
          SECTION 4: PRODUCT RECOMMENDATIONS ("Sản phẩm bạn có thể thích")
          ========================================================================= */}
      <ProductRecommendationsSection key={`rec-${product.id}`} currentProduct={product} />

      <SmartSizeModal
        isOpen={smartSizeOpen}
        isLoading={smartSizeLoading}
        productName={product.name}
        colorName={activeVariant.colorName}
        recommendation={smartSizeResult}
        apiError={smartSizeError}
        availableSizes={activeVariant.sizes}
        isAuthenticated={isAuthenticated}
        initialMeasurements={getGuestMeasurements()}
        onClose={() => setSmartSizeOpen(false)}
        onConfirmSize={handleConfirmSmartSize}
        onSubmitMeasurements={handleSmartSizeSubmitMeasurements}
      />
    </div>
  );
};

export default ProductDetailPage;
