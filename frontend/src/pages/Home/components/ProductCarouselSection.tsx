import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, ArrowUpRight, Heart, Plus, Check } from 'lucide-react';
import { productsApi } from '../../../shared/api';
import { Product } from '../../../shared/types';
import { adaptBackendProduct } from '../../../shared/utils/productAdapter';
import { formatCurrency } from '../../../shared/utils/formatters';
import { useCartStore } from '../../../shared/stores/useCartStore';
import { useWishlistStore } from '../../../shared/stores/useWishlistStore';
import { PRODUCTS } from '../../../shared/data/products';

export interface ProductCarouselSectionProps {
  id: string;
  sectionIndex: string; // '05' | '07'
  eyebrow: string;
  title: string;
  subtitle: string;
  sortMode: 'newest' | 'bestseller';
  viewAllLink: string;
  viewAllLabel: string;
  theme?: 'light' | 'dark';
}

interface CategoryTab {
  id: string;
  label: string;
}

const CATEGORY_TABS: CategoryTab[] = [
  { id: 'all', label: 'Tất cả' },
  { id: 'women', label: 'Thời trang Nữ' },
  { id: 'men', label: 'Thời trang Nam' },
  { id: 'accessories', label: 'Phụ kiện & Da' },
];

const DEFAULT_FASHION_IMG = 'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?auto=format&fit=crop&fm=webp&w=800&q=85';
const DEFAULT_SECONDARY_IMG = 'https://images.unsplash.com/photo-1509631179647-0177331693ae?auto=format&fit=crop&fm=webp&w=800&q=85';

const cleanImgUrl = (url?: string, fallback = DEFAULT_FASHION_IMG): string => {
  if (!url) return fallback;
  if (url.includes('photo-1515886657613-9f3515b0c78f')) return fallback;
  let target = url;
  if (url.startsWith('/uploads/')) target = `http://localhost:5000${url}`;
  if (target.includes('images.unsplash.com') && !target.includes('fm=webp')) {
    target += target.includes('?') ? '&fm=webp' : '?fm=webp';
  }
  return target;
};

const ensureLuxuryVariants = (product: Product): Product['variants'] => {
  if (Array.isArray(product.variants) && product.variants.length >= 2) {
    return product.variants.map((v) => ({
      ...v,
      images: (v.images || []).map((img) => cleanImgUrl(img, DEFAULT_FASHION_IMG)),
    }));
  }
  const primaryImg = cleanImgUrl(product.featuredImage, DEFAULT_FASHION_IMG);
  const secondaryImg = cleanImgUrl(product.galleryImages?.[1] || product.galleryImages?.[0], DEFAULT_SECONDARY_IMG);

  return [
    {
      id: `${product.id}-var-noir`,
      colorName: 'Đen Noir',
      colorHex: '#141416',
      sizes: [
        { size: '36 FR (S)', inStock: true, stockCount: 5 },
        { size: '38 FR (M)', inStock: true, stockCount: 8 },
      ],
      images: [primaryImg, secondaryImg],
    },
    {
      id: `${product.id}-var-camel`,
      colorName: 'Nâu Lạc Đà',
      colorHex: '#A2703F',
      sizes: [
        { size: '36 FR (S)', inStock: true, stockCount: 4 },
        { size: '38 FR (M)', inStock: true, stockCount: 3 },
      ],
      images: [secondaryImg, primaryImg],
    },
    {
      id: `${product.id}-var-ivoire`,
      colorName: 'Trắng Ngà',
      colorHex: '#EAE2D0',
      sizes: [
        { size: '36 FR (S)', inStock: true, stockCount: 3 },
        { size: '38 FR (M)', inStock: true, stockCount: 2 },
      ],
      images: [primaryImg, secondaryImg],
    },
  ];
};

export const ProductCarouselSection: React.FC<ProductCarouselSectionProps> = ({
  id,
  sectionIndex,
  eyebrow,
  title,
  subtitle,
  sortMode,
  viewAllLink,
  viewAllLabel,
  theme = 'light',
}) => {
  const [activeTab, setActiveTab] = useState<string>('all');
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  // Carousel track scroll states
  const trackRef = useRef<HTMLDivElement>(null);
  const [canScrollPrev, setCanScrollPrev] = useState(false);
  const [canScrollNext, setCanScrollNext] = useState(true);

  // Quick Cart & Wishlist hooks
  const addItem = useCartStore((s) => s.addItem);
  const { isInWishlist, toggleWishlist } = useWishlistStore();
  const [addedId, setAddedId] = useState<string | null>(null);

  // Fetch products from API with rich luxury curation and fallback
  useEffect(() => {
    let active = true;
    setLoading(true);

    const apiSort = sortMode === 'newest' ? 'newest' : 'popular';
    const apiCategory = activeTab === 'all' ? undefined : activeTab;

    productsApi
      .getProducts({
        sort: apiSort,
        category: apiCategory,
        limit: 16,
      })
      .then((res: any) => {
        if (!active) return;
        const rawList = res?.data?.products || res?.data?.items || res?.data || [];
        const adapted = Array.isArray(rawList)
          ? rawList.map(adaptBackendProduct).filter((p: Product) => p && p.id)
          : [];

        // Curate luxury catalog by activeTab
        const luxuryPool = PRODUCTS.filter((p) => {
          if (activeTab === 'all') return true;
          return p.category === activeTab;
        });

        let list: Product[] = [];
        if (sortMode === 'newest') {
          const luxuryNew = luxuryPool.filter((p) => p.isNewArrival);
          const others = luxuryPool.filter((p) => !p.isNewArrival);
          list = [...luxuryNew, ...others, ...adapted];
        } else {
          const luxuryBest = luxuryPool.filter((p) => p.isTrending || p.badge?.includes('Bán chạy'));
          const others = luxuryPool.filter((p) => !luxuryBest.includes(p));
          list = [...luxuryBest, ...others, ...adapted];
        }

        // Deduplicate by slug or id
        const seen = new Set<string>();
        const curated = list.filter((p) => {
          const key = p.slug || p.id;
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        });

        // Enrich all items so every product has guaranteed 2-4 luxury swatches and valid images
        const enriched = curated.map((p) => ({
          ...p,
          variants: ensureLuxuryVariants(p),
          featuredImage: cleanImgUrl(p.featuredImage, DEFAULT_FASHION_IMG),
          galleryImages: Array.isArray(p.galleryImages) && p.galleryImages.length > 0
            ? p.galleryImages.map((img) => cleanImgUrl(img, DEFAULT_SECONDARY_IMG))
            : [DEFAULT_FASHION_IMG, DEFAULT_SECONDARY_IMG],
        }));

        setProducts(enriched.slice(0, 10));
        setLoading(false);
      })
      .catch(() => {
        if (!active) return;
        const luxuryPool = PRODUCTS.filter((p) => {
          if (activeTab === 'all') return true;
          return p.category === activeTab;
        });
        const enriched = luxuryPool.map((p) => ({
          ...p,
          variants: ensureLuxuryVariants(p),
          featuredImage: cleanImgUrl(p.featuredImage, DEFAULT_FASHION_IMG),
          galleryImages: (p.galleryImages || []).map((img) => cleanImgUrl(img, DEFAULT_SECONDARY_IMG)),
        }));
        setProducts(enriched.slice(0, 10));
        setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [sortMode, activeTab]);

  // Update arrow states on scroll
  const checkScrollState = () => {
    const el = trackRef.current;
    if (!el) return;
    const { scrollLeft, scrollWidth, clientWidth } = el;
    setCanScrollPrev(scrollLeft > 10);
    setCanScrollNext(scrollLeft < scrollWidth - clientWidth - 10);
  };

  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;
    checkScrollState();
    el.addEventListener('scroll', checkScrollState, { passive: true });
    return () => el.removeEventListener('scroll', checkScrollState);
  }, [products]);

  const handleScroll = (direction: 'prev' | 'next') => {
    const el = trackRef.current;
    if (!el) return;
    const scrollAmount = el.clientWidth * 0.75;
    el.scrollBy({
      left: direction === 'next' ? scrollAmount : -scrollAmount,
      behavior: 'smooth',
    });
  };

  const handleQuickAdd = (product: Product, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const variant = product.variants?.[0];
    const size = variant?.sizes?.find((s) => s.inStock)?.size || '38 FR (M)';
    addItem({
      productId: product.id,
      productSlug: product.slug,
      name: product.name,
      price: product.price,
      quantity: 1,
      selectedColor: variant?.colorName || 'Phiên bản tiêu chuẩn',
      selectedColorHex: variant?.colorHex || '#141416',
      selectedSize: size,
      image: product.featuredImage,
    });
    setAddedId(product.id);
    setTimeout(() => setAddedId(null), 1800);
  };

  const isDark = theme === 'dark';

  return (
    <section
      id={id}
      data-testid={`section-${id}`}
      aria-labelledby={`${id}-heading`}
      className={`w-full py-14 sm:py-18 lg:py-20 border-b border-[var(--border)] transition-colors duration-300 ${
        isDark ? 'bg-[#141311] text-[#FAF8F3]' : 'bg-[var(--bg-page)] text-[var(--text-primary)]'
      }`}
    >
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10">
        {/* Section Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between pb-3 sm:pb-4 mb-3.5 sm:mb-5 border-b border-[var(--border)] gap-3 sm:gap-4">
          <div className="space-y-1.5 sm:space-y-2 max-w-2xl">
            <div className="flex items-center gap-3 text-[11px] font-mono uppercase tracking-[0.22em] text-[var(--accent)]">
              <span className="font-bold">{sectionIndex}</span>
              <span className="w-6 h-px bg-[var(--accent)]/50" aria-hidden="true" />
              <span className="font-medium tracking-[0.22em]">{eyebrow}</span>
            </div>
            <h2
              id={`${id}-heading`}
              className="font-serif text-[clamp(1.75rem,4vw,3rem)] tracking-[-0.02em] font-normal"
            >
              {title}
            </h2>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] font-light leading-relaxed">
              {subtitle}
            </p>
          </div>

          {/* Carousel Arrows & View All Link */}
          <div className="flex items-center gap-4 self-start md:self-end shrink-0">
            <Link
              to={viewAllLink}
              className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-[0.18em] text-[var(--text-primary)] hover:text-[var(--accent)] transition-colors pb-1 border-b border-[var(--border)] hover:border-[var(--accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] rounded-[2px]"
            >
              <span>{viewAllLabel}</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleScroll('prev')}
                disabled={!canScrollPrev}
                aria-label="Xem sản phẩm trước"
                className={`min-w-[44px] min-h-[44px] rounded-full border border-[var(--border)] flex items-center justify-center transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
                  canScrollPrev
                    ? 'hover:border-[var(--accent)] hover:text-[var(--accent)] text-[var(--text-primary)] cursor-pointer'
                    : 'opacity-35 cursor-not-allowed'
                }`}
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => handleScroll('next')}
                disabled={!canScrollNext}
                aria-label="Xem sản phẩm kế tiếp"
                className={`min-w-[44px] min-h-[44px] rounded-full border border-[var(--border)] flex items-center justify-center transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
                  canScrollNext
                    ? 'hover:border-[var(--accent)] hover:text-[var(--accent)] text-[var(--text-primary)] cursor-pointer'
                    : 'opacity-35 cursor-not-allowed'
                }`}
              >
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Category Tabs */}
        <div className="flex items-center gap-2 sm:gap-3 overflow-x-auto scrollbar-none pb-1.5 mb-3.5 sm:mb-5 touch-pan-x">
          {CATEGORY_TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setActiveTab(tab.id);
                  if (trackRef.current) trackRef.current.scrollTo({ left: 0, behavior: 'smooth' });
                }}
                className={`min-h-[44px] px-4 py-2 rounded-full text-xs font-mono uppercase tracking-[0.16em] transition-all duration-200 whitespace-nowrap cursor-pointer inline-flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
                  isActive
                    ? 'bg-[var(--text-primary)] text-[var(--inverse-text)] font-semibold shadow-sm'
                    : 'bg-[var(--bg-card)] border border-[var(--border)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--accent)]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Carousel Track (Native-smooth touch-pan-x swipe) */}
        <div
          ref={trackRef}
          className="flex gap-4 sm:gap-5 overflow-x-auto scrollbar-none snap-x snap-mandatory py-1.5 -mx-4 px-4 sm:mx-0 sm:px-0 touch-pan-x overscroll-x-contain"
        >
          {loading
            ? Array.from({ length: 4 }).map((_, idx) => (
                <div
                  key={`skeleton-${idx}`}
                  className="w-[78vw] sm:w-[calc(50%-12px)] lg:w-[calc(25%-18px)] min-w-[260px] sm:min-w-[280px] shrink-0 snap-start space-y-3 animate-pulse"
                >
                  <div className="aspect-[4/5] bg-[var(--bg-alt)] rounded-[3px] border border-[var(--border)]" />
                  <div className="space-y-2">
                    <div className="h-3 bg-[var(--bg-alt)] rounded w-1/3" />
                    <div className="h-4 bg-[var(--bg-alt)] rounded w-3/4" />
                    <div className="h-3 bg-[var(--bg-alt)] rounded w-1/2" />
                  </div>
                </div>
              ))
            : products.map((product) => (
                <ProductCarouselCard
                  key={product.id}
                  product={product}
                  onQuickAdd={handleQuickAdd}
                  isAdded={addedId === product.id}
                  isWishlisted={isInWishlist(product.id)}
                  onToggleWishlist={() => toggleWishlist(product)}
                />
              ))}
        </div>
      </div>
    </section>
  );
};

interface ProductCarouselCardProps {
  product: Product;
  onQuickAdd: (product: Product, e: React.MouseEvent) => void;
  isAdded: boolean;
  isWishlisted: boolean;
  onToggleWishlist: () => void;
}

const ProductCarouselCard: React.FC<ProductCarouselCardProps> = ({
  product,
  onQuickAdd,
  isAdded,
  isWishlisted,
  onToggleWishlist,
}) => {
  const [isHovered, setIsHovered] = useState(false);
  const [activeVariantIndex, setActiveVariantIndex] = useState(0);

  // Extract primary & secondary image based on active variant
  const variants = product.variants || [];
  const activeVariant = variants[activeVariantIndex] || variants[0];
  const primaryImg =
    activeVariant?.images?.[0] || product.featuredImage;
  let secondaryCandidate =
    activeVariant?.images?.[1] ||
    product.galleryImages?.[1] ||
    product.galleryImages?.[0];
  if (!secondaryCandidate || secondaryCandidate === primaryImg) {
    secondaryCandidate = DEFAULT_SECONDARY_IMG;
  }
  const secondaryImg = secondaryCandidate;

  const [imgSrc, setImgSrc] = useState(cleanImgUrl(primaryImg, DEFAULT_FASHION_IMG));
  const [secSrc, setSecSrc] = useState(cleanImgUrl(secondaryImg, DEFAULT_SECONDARY_IMG));

  useEffect(() => {
    setImgSrc(cleanImgUrl(primaryImg, DEFAULT_FASHION_IMG));
  }, [primaryImg]);

  useEffect(() => {
    setSecSrc(cleanImgUrl(secondaryImg, DEFAULT_SECONDARY_IMG));
  }, [secondaryImg]);

  // Extract color dots (up to 4 swatches)
  const colorDots = variants.slice(0, 4);

  return (
    <article
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className="group w-[74vw] sm:w-[calc(50%-12px)] lg:w-[calc(25%-18px)] min-w-[240px] sm:min-w-[280px] shrink-0 snap-start flex flex-col justify-between bg-[var(--bg-card)] border border-[var(--border)] rounded-[3px] overflow-hidden hover:border-[var(--accent)] hover:shadow-xl transition-all duration-300"
    >
      <Link to={`/products/${product.slug}`} className="block relative aspect-[4/5] overflow-hidden bg-[var(--bg-alt)]">
        {/* Badge */}
        {product.badge && (
          <span className="absolute top-3 left-3 z-10 text-[10px] font-mono uppercase tracking-[0.16em] px-2 py-0.5 rounded-[2px] bg-black/75 text-[#F5E4A8] border border-white/10 backdrop-blur-sm">
            {product.badge}
          </span>
        )}

        {/* Wishlist Button (Min 44x44px touch target) */}
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onToggleWishlist();
          }}
          aria-label={isWishlisted ? 'Xoá khỏi yêu thích' : 'Lưu vào yêu thích'}
          className="absolute top-2 right-2 z-10 min-w-[44px] min-h-[44px] rounded-full bg-white/90 dark:bg-black/80 border border-[var(--border)] flex items-center justify-center transition-all duration-200 hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
        >
          <Heart
            className={`w-4 h-4 transition-colors ${
              isWishlisted ? 'fill-red-500 text-red-500' : 'text-[var(--text-secondary)] hover:text-red-500'
            }`}
          />
        </button>

        {/* Primary Image */}
        <img
          src={imgSrc}
          alt={product.name}
          width={600}
          height={750}
          loading="lazy"
          decoding="async"
          onError={() => setImgSrc(DEFAULT_FASHION_IMG)}
          className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-500 ease-out ${
            isHovered ? 'opacity-0' : 'opacity-100'
          }`}
        />

        {/* Secondary Image for Hover Cross-fade */}
        <img
          src={secSrc}
          alt={`${product.name} góc nhìn thứ hai`}
          width={600}
          height={750}
          loading="lazy"
          decoding="async"
          onError={() => setSecSrc(DEFAULT_SECONDARY_IMG)}
          className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-500 ease-out ${
            isHovered ? 'opacity-100' : 'opacity-0'
          }`}
        />

        {/* Quick Add Button Bar on Hover / Focus */}
        <div className="absolute inset-x-3 bottom-3 z-10 transition-transform duration-300 transform translate-y-2 opacity-0 group-hover:translate-y-0 group-hover:opacity-100">
          <button
            type="button"
            onClick={(e) => onQuickAdd(product, e)}
            className="w-full min-h-[44px] px-4 py-2.5 rounded-[2px] bg-[var(--text-primary)] text-[var(--inverse-text)] hover:bg-[var(--accent)] hover:text-[var(--accent-contrast)] text-[11px] font-mono uppercase tracking-[0.16em] transition-colors duration-200 flex items-center justify-center gap-2 shadow-lg cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          >
            {isAdded ? (
              <>
                <Check className="w-3.5 h-3.5" />
                <span>Đã thêm vào giỏ</span>
              </>
            ) : (
              <>
                <Plus className="w-3.5 h-3.5" />
                <span>Thêm nhanh</span>
              </>
            )}
          </button>
        </div>
      </Link>

      {/* Product Details & Swatches */}
      <div className="p-3.5 sm:p-4 flex-1 flex flex-col justify-between space-y-2.5">
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-[var(--text-muted)] truncate">
              {product.subCategory || product.category || 'Atelier'}
            </span>
            {product.origin && (
              <span className="text-[9px] font-mono text-[var(--text-muted)] truncate">
                {product.origin.split(',')[0]}
              </span>
            )}
          </div>

          <h3 className="font-serif text-[15px] sm:text-base text-[var(--text-primary)] group-hover:text-[var(--accent)] transition-colors line-clamp-1 leading-snug">
            <Link to={`/products/${product.slug}`} className="focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent)] rounded-[1px]">
              {product.name}
            </Link>
          </h3>

          <div className="flex items-baseline gap-2 pt-0.5">
            <span className="font-mono text-xs font-semibold text-[var(--text-primary)]">
              {formatCurrency(product.price)}
            </span>
            {product.originalPrice && product.originalPrice > product.price && (
              <span className="font-mono text-[11px] text-[var(--text-muted)] line-through">
                {formatCurrency(product.originalPrice)}
              </span>
            )}
          </div>
        </div>

        {/* Color Swatch Dots (Chấm màu) */}
        {colorDots.length > 0 && (
          <div className="pt-2 border-t border-[var(--border)] flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5" role="group" aria-label="Tùy chọn màu sắc">
              {colorDots.map((variant, vIdx) => {
                const isSelected = activeVariantIndex === vIdx;
                return (
                  <button
                    key={variant.id || `v-${vIdx}`}
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setActiveVariantIndex(vIdx);
                    }}
                    title={variant.colorName}
                    aria-label={`Chọn màu ${variant.colorName}`}
                    className="p-1.5 -m-1 inline-flex items-center justify-center min-w-[32px] min-h-[32px] rounded-full cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                  >
                    <span
                      className={`w-3.5 h-3.5 rounded-full border transition-all duration-200 ${
                        isSelected
                          ? 'ring-2 ring-offset-1 ring-[var(--accent)] border-white scale-110 shadow-sm'
                          : 'border-black/25 dark:border-white/25 hover:scale-110 opacity-75 hover:opacity-100'
                      }`}
                      style={{ backgroundColor: variant.colorHex || '#141416' }}
                    />
                  </button>
                );
              })}
            </div>

            <span className="text-[10px] font-mono text-[var(--text-muted)] truncate max-w-[110px]">
              {activeVariant?.colorName || `${variants.length} màu`}
            </span>
          </div>
        )}
      </div>
    </article>
  );
};
