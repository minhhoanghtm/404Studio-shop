import React, { useState, useEffect, useRef } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { productsApi } from '@/shared/api';
import { adaptBackendProduct } from '@/shared/utils/productAdapter';
import { Product, ProductVariant } from '@/shared/types';
import { PRODUCTS } from '@/shared/data/products';
import { useCartStore } from '@/shared/stores/useCartStore';
import { useWishlistStore } from '@/shared/stores/useWishlistStore';
import { useToastStore } from '@/shared/stores/useToastStore';
import { vi } from '@/shared/locales/vi/common';
import { ProductHeroSection } from './components/ProductHeroSection';
import { ProductAccordion } from './components/ProductAccordion';
import { HorizontalCraftGallery } from './components/HorizontalCraftGallery';
import { ProductReviewsSection } from './components/ProductReviewsSection';
import {
  CompleteTheLookSection,
  YouMayAlsoLikeSection,
  SimilarProductsSection,
  ProductRecentlyViewedSection,
} from './components/discovery';
import { AlertCircle, Ruler, ShoppingBag, Sparkles } from 'lucide-react';
import { useBehaviorTracking } from '@/shared/tracking/useBehaviorTracking';

const SIZE_TABLE = [
  { size: 'XS (34)', bust: '80 - 84', waist: '60 - 64', hips: '86 - 90', height: '155 - 162' },
  { size: 'S (36)', bust: '84 - 88', waist: '64 - 68', hips: '90 - 94', height: '158 - 165' },
  { size: 'M (38)', bust: '88 - 92', waist: '68 - 72', hips: '94 - 98', height: '162 - 170' },
  { size: 'L (40)', bust: '92 - 96', waist: '72 - 76', hips: '98 - 102', height: '165 - 175' },
  { size: 'XL (42)', bust: '96 - 100', waist: '76 - 80', hips: '102 - 106', height: '168 - 178' },
];

function getInitialSelectedSize(variant?: ProductVariant): string {
  if (!variant || !Array.isArray(variant.sizes) || variant.sizes.length === 0) return '';
  if (variant.sizes.length === 1 && variant.sizes[0].inStock) {
    return variant.sizes[0].size;
  }
  return '';
}

export const ProductDetailPage: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();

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

  const sizeRowRef = useRef<HTMLDivElement | null>(null);
  const justAddedTimerRef = useRef<number | null>(null);

  const { addItem, closeDrawer } = useCartStore();
  const { isInWishlist, toggleWishlist, isSyncing: wishlistPending } = useWishlistStore();
  const { addToast } = useToastStore();
  const { trackProductView, trackAddToCart: trackAddCartEvent } = useBehaviorTracking();

  useEffect(() => {
    let isCancelled = false;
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
          const fallback = PRODUCTS.find((p) => p.slug === slug || p.id === slug);
          if (fallback) {
            setProduct(fallback);
            setSelectedSize(getInitialSelectedSize(fallback.variants[0]));
          } else {
            setNotFound(true);
          }
        }
      } catch {
        if (!isCancelled) {
          const fallback = PRODUCTS.find((p) => p.slug === slug || p.id === slug);
          if (fallback) {
            setProduct(fallback);
            setSelectedSize(getInitialSelectedSize(fallback.variants[0]));
          } else {
            setNotFound(true);
          }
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
    }
  }, [product?.id]);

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

  const performAddToCart = async (): Promise<boolean> => {
    if (!product) return false;
    if (activeVariant.sizes.length > 0 && !selectedSize) {
      setSizeError(true);
      setShakeKey((k) => k + 1);
      safeScrollIntoView(sizeRowRef.current, { behavior: 'smooth', block: 'nearest' });
      return false;
    }
    if (!isAvailable) return false;

    const sizeToUse = selectedSize || 'F';
    const matchedSizeObj = activeVariant.sizes.find((s) => s.size === sizeToUse);

    const added = await addItem({
      productId: product.id,
      variantId: matchedSizeObj?.variantId || activeVariant.id,
      productSlug: product.slug,
      name: product.name,
      price: product.price,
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

  const handleAddToCart = async () => {
    if (isAdding || isBuyingNow) return;
    if (activeVariant.sizes.length > 0 && !selectedSize) {
      setSizeError(true);
      setShakeKey((k) => k + 1);
      safeScrollIntoView(sizeRowRef.current, { behavior: 'smooth', block: 'nearest' });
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
      setSizeError(true);
      setShakeKey((k) => k + 1);
      safeScrollIntoView(sizeRowRef.current, { behavior: 'smooth', block: 'nearest' });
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
        <div className="max-w-md w-full text-center space-y-6 border border-[var(--border)] bg-[var(--bg-card)] p-8 shadow-sm rounded-[12px]">
          <div className="w-14 h-14 mx-auto rounded-full border border-dashed border-[var(--accent)]/40 flex items-center justify-center text-[var(--accent)]">
            <AlertCircle className="w-6 h-6" />
          </div>
          <div className="space-y-2">
            <span className="text-[10px] font-mono uppercase tracking-widest text-[var(--accent)] font-semibold">
              Mã sản phẩm: {slug}
            </span>
            <h1 className="font-serif text-2xl text-[var(--text-primary)]">
              Thiết Kế Không Khả Dụng
            </h1>
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed font-light">
              Thiết kế này hiện không tồn tại trên hệ thống hoặc đã kết thúc đợt phát hành. Mời quý khách khám phá các sản phẩm mới nhất trong danh mục chính thức.
            </p>
          </div>
          <div className="pt-2">
            <Link
              to="/products"
              className="inline-flex items-center gap-2 px-6 py-3.5 rounded-[6px] bg-[var(--text-primary)] text-[var(--bg-page)] text-xs font-medium uppercase tracking-[0.2em] hover:opacity-90 transition-opacity"
            >
              <ShoppingBag className="w-4 h-4" /> Khám Phá Danh Mục Sản Phẩm
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full min-h-screen bg-[var(--bg-page)] text-[var(--text-primary)] pb-24 md:pb-16 transition-colors duration-300">
      {/* =========================================================================
          SECTION 1: HORIZONTAL LERP EDITORIAL GALLERY + FLOATING GLASS PANEL
          ========================================================================= */}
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

      {/* =========================================================================
          DETAILS & SIZE GUIDE SECTION (Scroll target for "Bảng size")
          ========================================================================= */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 sm:pt-14 space-y-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
          {/* Product Accordion Specs */}
          <div className="lg:col-span-6">
            <ProductAccordion product={product} />
          </div>

          {/* Inline Size Guide Table Section */}
          <section
            id="product-size-guide-section"
            style={{ scrollMarginTop: 'calc(var(--header-h, 108px) + 16px)' }}
            className="lg:col-span-6 border border-[var(--border)] bg-[var(--bg-card)] rounded-[12px] p-5 sm:p-6 space-y-4"
            aria-labelledby="pd-size-guide-heading"
          >
            <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
              <div className="flex items-center gap-2">
                <Ruler className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
                <h2
                  id="pd-size-guide-heading"
                  className="font-serif text-lg text-[var(--text-primary)] font-medium"
                >
                  Bảng thông số kích cỡ
                </h2>
              </div>
              <span className="text-[11px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
                Đơn vị: cm
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-[var(--bg-alt)] border-b border-[var(--border)] text-[var(--text-muted)] uppercase tracking-wider font-mono">
                  <tr>
                    <th className="py-2.5 px-3">Kích Cỡ</th>
                    <th className="py-2.5 px-3">Ngực</th>
                    <th className="py-2.5 px-3">Eo</th>
                    <th className="py-2.5 px-3">Mông</th>
                    <th className="py-2.5 px-3">Chiều Cao</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {SIZE_TABLE.map((row) => (
                    <tr key={row.size} className="hover:bg-[var(--bg-alt)]/50 transition-colors">
                      <td className="py-2.5 px-3 font-mono font-semibold text-[var(--text-primary)] tabular-nums">
                        {row.size}
                      </td>
                      <td className="py-2.5 px-3 text-[var(--text-secondary)] tabular-nums">{row.bust}</td>
                      <td className="py-2.5 px-3 text-[var(--text-secondary)] tabular-nums">{row.waist}</td>
                      <td className="py-2.5 px-3 text-[var(--text-secondary)] tabular-nums">{row.hips}</td>
                      <td className="py-2.5 px-3 text-[var(--text-secondary)] tabular-nums">{row.height}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="p-3.5 rounded-[8px] bg-[var(--bg-alt)] border border-[var(--border)] flex items-start gap-2 text-xs text-[var(--text-secondary)]">
              <Sparkles className="w-4 h-4 text-[var(--accent)] shrink-0 mt-0.5" aria-hidden="true" />
              <p className="leading-relaxed">
                Nếu số đo của bạn nằm giữa hai cỡ, hãy chọn cỡ lớn hơn để thoải mái cử động hoặc liên hệ nghệ nhân Atelier để chỉnh phom.
              </p>
            </div>
          </section>
        </div>
      </div>

      {/* =========================================================================
          STAGE 1B: 5-CHAPTER HORIZONTAL CRAFTSMANSHIP SCROLLTELLING GALLERY
          ========================================================================= */}
      <div className="mt-14 sm:mt-16">
        <HorizontalCraftGallery product={product} galleryImages={currentGalleryImages} />
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8 pt-12">
        {/* =========================================================================
            STAGE 2: FULL-WIDTH CUSTOMER REVIEWS
            ========================================================================= */}
        <ProductReviewsSection
          productId={product.id}
          productName={product.name}
          initialRating={product.rating}
          initialReviewCount={product.reviewCount}
        />

        {/* =========================================================================
            STAGE 3: SMART PRODUCT DISCOVERY
            ========================================================================= */}
        <div className="space-y-4">
          <CompleteTheLookSection currentProduct={product} />
          <YouMayAlsoLikeSection currentProduct={product} />
          <SimilarProductsSection currentProduct={product} />
          <ProductRecentlyViewedSection currentProductId={product.id} />
        </div>
      </div>
    </div>
  );
};

export default ProductDetailPage;
