import React, { useMemo } from 'react';
import {
  Check,
  Heart,
  Loader2,
  Minus,
  Plus,
  Ruler,
  Scale,
  Share2,
  ShoppingBag,
  Sparkles,
} from 'lucide-react';
import { Product, ProductVariant } from '@/shared/types';
import { formatCurrency } from '@/shared/utils/formatters';
import { formatCompactCount } from '@/shared/components/ProductCard';
import { useCompareStore } from '@/shared/stores/useCompareStore';
import { useToastStore } from '@/shared/stores/useToastStore';

export interface PurchaseGlassPanelProps {
  product: Product;
  activeVariant: ProductVariant;
  selectedVariantIndex: number;
  onSelectVariant: (index: number) => void;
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
  isLeft?: boolean;
  onPanelMouseEnter?: () => void;
  sizeRowRef?: React.RefObject<HTMLDivElement | null>;
}

function splitTitleIntoLines(title: string): string[] {
  const words = title.trim().split(/\s+/).filter(Boolean);
  if (words.length <= 3) return [title.trim()];
  const midpoint = Math.ceil(words.length / 2);
  return [words.slice(0, midpoint).join(' '), words.slice(midpoint).join(' ')];
}

export const PurchaseGlassPanel: React.FC<PurchaseGlassPanelProps> = ({
  product,
  activeVariant,
  selectedVariantIndex,
  onSelectVariant,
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
  isLeft = false,
  onPanelMouseEnter,
  sizeRowRef,
}) => {
  const isCompared = useCompareStore((s) => s.items.some((item) => item.id === product.id));
  const toggleCompareProduct = useCompareStore((s) => s.toggleProduct);
  const addToast = useToastStore((s) => s.addToast);

  const handleToggleCompare = () => {
    const status = toggleCompareProduct({
      id: product.id,
      slug: product.slug,
      name: product.name,
      price: product.price,
      image: product.featuredImage,
    });
    if (status === 'limit') {
      addToast('Chỉ có thể so sánh tối đa 3 sản phẩm cùng lúc.', 'info');
    } else if (status === 'added') {
      addToast(`Đã thêm "${product.name}" vào bảng so sánh AI.`, 'success');
    }
  };

  const titleLines = useMemo(() => splitTitleIntoLines(product.name), [product.name]);
  const ratingValue = Number((product.avgRating ?? product.rating) || 0);
  const reviewCount = Math.max(0, Number(product.reviewCount ?? product.reviewsCount) || 0);
  const soldCount = Math.max(0, Number(product.soldCount) || 0);
  const isVariantSaleNow = useMemo(() => {
    if (!activeVariant?.salePrice || activeVariant.salePrice <= 0) return false;
    const base = activeVariant.price ?? product.price;
    if (activeVariant.salePrice >= base) return false;
    const now = Date.now();
    if (activeVariant.saleStartAt && new Date(activeVariant.saleStartAt).getTime() > now) return false;
    if (activeVariant.saleEndAt && new Date(activeVariant.saleEndAt).getTime() < now) return false;
    return true;
  }, [activeVariant, product.price]);

  const effectiveBasePrice =
    activeVariant?.price && activeVariant.price > 0
      ? activeVariant.price
      : product.originalPrice ?? product.price;
  const effectiveDisplayPrice = isVariantSaleNow
    ? Number(activeVariant!.salePrice)
    : activeVariant?.price && activeVariant.price > 0
    ? activeVariant.price
    : product.price;
  const effectiveOriginalPrice = isVariantSaleNow
    ? effectiveBasePrice
    : product.originalPrice && product.originalPrice > effectiveDisplayPrice
    ? product.originalPrice
    : undefined;
  const hasDiscount = Boolean(effectiveOriginalPrice && effectiveOriginalPrice > effectiveDisplayPrice);
  const discountPct =
    hasDiscount && effectiveOriginalPrice
      ? Math.round(((effectiveOriginalPrice - effectiveDisplayPrice) / effectiveOriginalPrice) * 100)
      : product.discountPercent && product.discountPercent > 0
      ? product.discountPercent
      : 0;
  const shouldHideColorSelector =
    product.productType === 'single' ||
    (product.variants.length <= 1 &&
      ['tiêu chuẩn', 'mặc định'].includes((activeVariant?.colorName || '').trim().toLowerCase()));

  const brandLabel = product.brand || 'ATELIER VÉRITÉ';
  const skuLabel = product.sku || `AV-${product.id.slice(-6).toUpperCase()}`;
  const showLowStock =
    typeof effectiveStockCount === 'number' && effectiveStockCount > 0 && effectiveStockCount <= 5;
  const maxSelectableQty =
    typeof effectiveStockCount === 'number' && effectiveStockCount > 0 ? effectiveStockCount : 99;

  return (
    <aside
      aria-label="Bảng mua hàng"
      data-position={isLeft ? 'left' : 'right'}
      onMouseEnter={onPanelMouseEnter}
      className={`av-pd-glass-panel av-pd-panel-enter ${isLeft ? 'is-left' : ''}`}
    >
      <div className="av-pd-glass-veil" aria-hidden="true" />
      <div className="av-pd-glass-sheen" aria-hidden="true" />
      <div
        key={shakeKey > 0 ? `shake-${shakeKey}` : 'steady'}
        data-shaking={shakeKey > 0 ? 'true' : 'false'}
        className={`av-pd-glass-scroll p-5 md:p-6 ${shakeKey > 0 ? 'av-pd-shake' : ''}`}
      >
        <div className="flex flex-col gap-3.5 pb-24 md:pb-0">
          {/* 1. Product Name (Serif, line-by-line entry reveal) */}
          <div className="space-y-1">
            <h1 className="font-serif text-[26px] sm:text-[28px] leading-[1.16] tracking-[-0.015em] text-[var(--text-primary)] font-medium">
              {titleLines.map((line, idx) => (
                <span key={`${line}-${idx}`} className="av-pd-title-line-mask">
                  <span
                    className="av-pd-title-line"
                    style={{ '--line-idx': idx } as React.CSSProperties}
                  >
                    {line}
                  </span>
                </span>
              ))}
            </h1>

            {/* 2. Brand / SKU */}
            <p className="text-xs font-mono uppercase tracking-[0.14em] text-[var(--text-muted)]">
              <span>{brandLabel}</span>
              <span className="mx-1.5 opacity-60">·</span>
              <span>{skuLabel}</span>
            </p>
          </div>

          {/* 3. Compact Stats Row (1 SVG star + reviews + sold count) */}
          <div className="flex flex-wrap items-center gap-1.5 text-[13px] sm:text-sm text-[var(--text-muted)]">
            {reviewCount > 0 ? (
              <button
                type="button"
                onClick={onScrollToReviews}
                className="inline-flex items-center gap-1 hover:text-[var(--text-primary)] transition-colors cursor-pointer"
              >
                <svg
                  className="w-3.5 h-3.5 shrink-0"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  style={{ color: 'var(--accent)' }}
                  aria-hidden="true"
                >
                  <path d="M12 2.2l2.92 5.91 6.53.95-4.72 4.6 1.11 6.5L12 17.09 6.16 20.16l1.11-6.5-4.72-4.6 6.53-.95L12 2.2z" />
                </svg>
                <span className="font-medium text-[var(--text-primary)] tabular-nums">
                  {ratingValue.toFixed(1)}
                </span>
                <span>· {formatCompactCount(reviewCount)} đánh giá</span>
              </button>
            ) : (
              <span>Chưa có đánh giá</span>
            )}
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">đã bán {formatCompactCount(soldCount)}</span>
          </div>

          {/* 4. Price Row (Sale + Strikethrough Original + % Discount) */}
          <div className="flex flex-wrap items-baseline gap-2.5 pb-2 border-b border-[var(--border)]">
            <span className="text-[22px] sm:text-[24px] font-semibold tracking-tight text-[var(--text-primary)] tabular-nums">
              {formatCurrency(effectiveDisplayPrice)}
            </span>
            {hasDiscount && effectiveOriginalPrice && (
              <span className="text-[15px] text-[var(--text-muted)] line-through tabular-nums">
                {formatCurrency(effectiveOriginalPrice)}
              </span>
            )}
            {discountPct > 0 && (
              <span className="inline-flex items-center px-2 py-0.5 rounded-[2px] bg-[var(--accent)] text-[var(--accent-contrast)] text-xs font-sans font-semibold tabular-nums">
                -{discountPct}%
              </span>
            )}
          </div>

          {/* 5. Color Selector (CHỌN MẪU) */}
          {product.variants.length > 0 && !shouldHideColorSelector && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs tracking-[0.08em]">
                <span className="uppercase font-sans text-[var(--text-muted)] font-semibold">
                  CHỌN MẪU
                </span>
                <span className="font-medium text-[var(--text-primary)]" data-testid="pd-selected-color">
                  {activeVariant.colorName}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                {product.variants.map((variant, idx) => {
                  const isSelected = idx === selectedVariantIndex;
                  const image = variant.images[0];
                  return (
                    <button
                      key={`${variant.colorName}-${idx}`}
                      type="button"
                      onClick={() => onSelectVariant(idx)}
                      aria-label={`Chọn màu ${variant.colorName}`}
                      aria-pressed={isSelected}
                      title={variant.colorName}
                      className={`av-pd-btn-interactive inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-[13px] font-medium cursor-pointer ${
                        isSelected
                          ? 'border-[var(--text-primary)] bg-[var(--text-primary)] text-[var(--bg-page)]'
                          : 'border-[var(--border)] text-[var(--text-primary)] hover:border-[var(--accent)]'
                      }`}
                    >
                      {image && <img src={image} alt="" className="h-8 w-6 shrink-0 rounded-sm object-cover" />}
                      <span>{variant.colorName}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* 6. Size Selector (CHỌN SIZE + "Bảng size" scroll trigger) */}
          {activeVariant.sizes.length > 0 && (
            <div
              ref={sizeRowRef}
              className={`space-y-2 rounded-[8px] transition-colors ${
                sizeError
                  ? 'p-2.5 -mx-2.5 border border-[var(--status-error)] bg-red-500/5'
                  : ''
              }`}
            >
              <div className="flex items-center justify-between text-xs tracking-[0.08em]">
                <div className="flex items-center gap-2">
                  <span className="uppercase font-mono text-[var(--text-muted)] font-medium">
                    CHỌN SIZE
                  </span>
                  {selectedSize && (
                    <span className="font-semibold text-[var(--text-primary)]">{selectedSize}</span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={onScrollToSizeGuide}
                  className="inline-flex items-center gap-1 text-[var(--accent)] hover:underline font-medium cursor-pointer"
                >
                  <Ruler className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Bảng size</span>
                </button>
              </div>

              <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Chọn size">
                {activeVariant.sizes.map((s) => {
                  const isSelected = selectedSize === s.size;
                  return (
                    <button
                      key={s.size}
                      type="button"
                      disabled={!s.inStock}
                      onClick={() => s.inStock && onSelectSize(s.size)}
                      aria-label={s.inStock ? `Size ${s.size}` : `Size ${s.size}, hết hàng`}
                      aria-pressed={isSelected}
                      className={`av-pd-size-btn min-w-[44px] h-[40px] px-2.5 rounded-[2px] border text-[13px] font-mono transition-colors ${
                        !s.inStock
                          ? 'av-pd-size-btn--oob opacity-45 line-through cursor-not-allowed border-[var(--border)] bg-[var(--bg-alt)] text-[var(--text-muted)]'
                          : isSelected
                          ? 'bg-[var(--text-primary)] text-[var(--bg-page)] border-[var(--text-primary)] font-semibold cursor-pointer'
                          : 'bg-[var(--bg-card)] text-[var(--text-primary)] border-[var(--border)] hover:border-[var(--text-primary)] cursor-pointer'
                      }`}
                    >
                      {s.size}
                    </button>
                  );
                })}
              </div>

              {sizeError && (
                <p
                  role="alert"
                  className="text-[13px] font-medium"
                  style={{ color: 'var(--status-error)' }}
                >
                  Vui lòng chọn size
                </p>
              )}

              {showLowStock && (
                <p className="text-xs font-medium text-[var(--status-warning)]">
                  Còn {effectiveStockCount} sản phẩm
                </p>
              )}
            </div>
          )}

          {/* 7. Quantity Stepper */}
          <div className="flex items-center justify-between pt-0.5">
            <span className="text-xs uppercase font-mono tracking-[0.08em] text-[var(--text-muted)] font-medium">
              SỐ LƯỢNG
            </span>
            <div className="inline-flex items-center rounded-[2px] border border-[var(--border)] bg-[var(--bg-card)] text-[var(--text-primary)]">
              <button
                type="button"
                onClick={() => onQuantityChange(Math.max(1, quantity - 1))}
                disabled={quantity <= 1}
                aria-label="Giảm số lượng"
                className="w-8 h-8 flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <span
                className="w-8 text-center text-sm font-mono font-medium tabular-nums"
                aria-live="polite"
              >
                {quantity}
              </span>
              <button
                type="button"
                onClick={() => onQuantityChange(Math.min(maxSelectableQty, quantity + 1))}
                disabled={!isAvailable || quantity >= maxSelectableQty}
                aria-label="Tăng số lượng"
                className="w-8 h-8 flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* 8. Primary Action: MUA NGAY */}
          <div className="space-y-2 pt-1">
            <button
              type="button"
              onClick={onBuyNow}
              disabled={!isAvailable || isBuyingNow || isAdding}
              className="av-pd-btn-interactive w-full h-[46px] rounded-[2px] bg-[var(--accent)] text-[var(--accent-contrast)] hover:bg-[var(--color-accent-hover)] text-[13px] font-mono font-semibold uppercase tracking-[0.14em] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer flex items-center justify-center gap-2 transition-colors"
            >
              {isBuyingNow ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>ĐANG XỬ LÝ...</span>
                </>
              ) : (
                <span>MUA NGAY</span>
              )}
            </button>

            {/* 9. Secondary Action + Icon Actions Row */}
            <div className="flex items-stretch gap-2">
              <button
                type="button"
                onClick={onAddToCart}
                disabled={!isAvailable || isAdding || isBuyingNow}
                className={`av-pd-btn-interactive flex-1 h-[44px] rounded-[2px] border text-[13px] font-mono font-semibold uppercase tracking-[0.12em] transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                  justAdded
                    ? 'border-emerald-700 bg-emerald-700 text-white'
                    : 'border-[var(--text-primary)] bg-white/45 dark:bg-black/30 text-[var(--text-primary)] hover:bg-white/70 dark:hover:bg-black/45'
                }`}
              >
                {isAdding ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    <span>ĐANG THÊM...</span>
                  </>
                ) : justAdded ? (
                  <>
                    <Check className="w-4 h-4" aria-hidden="true" />
                    <span>ĐÃ THÊM VÀO GIỎ</span>
                  </>
                ) : (
                  <>
                    <ShoppingBag className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{isAvailable ? 'THÊM VÀO GIỎ' : 'HẾT HÀNG'}</span>
                  </>
                )}
              </button>

              {/* 10. Heart (Wishlist) + Share Icons */}
              <button
                type="button"
                onClick={onToggleWishlist}
                disabled={wishlistPending}
                aria-label={isWishlisted ? 'Bỏ khỏi yêu thích' : 'Lưu vào yêu thích'}
                title={isWishlisted ? 'Bỏ khỏi yêu thích' : 'Lưu vào yêu thích'}
                className={`av-pd-btn-interactive w-[44px] h-[44px] rounded-[2px] border flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50 ${
                  isWishlisted
                    ? 'border-[var(--accent)] text-[var(--accent)] bg-white/70 dark:bg-black/40'
                    : 'border-[var(--border)] bg-white/55 dark:bg-black/30 text-[var(--text-primary)] hover:border-[var(--text-primary)]'
                }`}
              >
                <span key={heartPopKey} className={heartPopKey > 0 ? 'av-pd-heart-pop inline-flex' : 'inline-flex'}>
                  <Heart className={`w-4 h-4 ${isWishlisted ? 'fill-current' : ''}`} />
                </span>
              </button>

              <button
                type="button"
                onClick={onShare}
                aria-label="Chia sẻ sản phẩm"
                title="Chia sẻ sản phẩm"
                className="av-pd-btn-interactive w-[44px] h-[44px] rounded-[2px] border border-[var(--border)] bg-white/55 dark:bg-black/30 hover:border-[var(--text-primary)] text-[var(--text-primary)] flex items-center justify-center transition-colors cursor-pointer"
              >
                <Share2 className="w-4 h-4" />
              </button>
            </div>

            {/* 11. Editorial AI Concierge & Comparison Shortcuts for Current Product */}
            <div className="grid grid-cols-3 gap-1.5 pt-1">
              <button
                type="button"
                data-testid="pdp-ai-summary-btn"
                onClick={() =>
                  window.dispatchEvent(
                    new CustomEvent('open-stylist-ai', {
                      detail: { prompt: 'Tóm tắt sản phẩm này giúp tôi', autoSend: true },
                    })
                  )
                }
                className="av-pd-btn-interactive min-h-[38px] px-2 py-1.5 rounded-[2px] border border-[var(--accent)]/40 bg-[var(--accent)]/8 hover:bg-[var(--accent)] hover:text-[var(--accent-contrast)] text-[var(--accent)] text-[11px] font-mono uppercase tracking-[0.05em] flex items-center justify-center gap-1 transition-colors cursor-pointer"
              >
                <Sparkles className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span className="truncate">Tóm tắt SP</span>
              </button>
              <button
                type="button"
                data-testid="pdp-ai-review-summary-btn"
                onClick={() =>
                  window.dispatchEvent(
                    new CustomEvent('open-stylist-ai', {
                      detail: { prompt: 'Tóm tắt đánh giá sản phẩm này giúp tôi', autoSend: true },
                    })
                  )
                }
                className="av-pd-btn-interactive min-h-[38px] px-2 py-1.5 rounded-[2px] border border-[var(--border)] bg-white/45 dark:bg-black/25 hover:border-[var(--accent)] hover:text-[var(--accent)] text-[var(--text-primary)] text-[11px] font-mono uppercase tracking-[0.05em] flex items-center justify-center gap-1 transition-colors cursor-pointer"
              >
                <Sparkles className="w-3 h-3 shrink-0 text-[var(--accent)]" aria-hidden="true" />
                <span className="truncate">Đánh giá AI</span>
              </button>
              <button
                type="button"
                data-testid="pdp-compare-toggle-btn"
                aria-pressed={isCompared}
                onClick={handleToggleCompare}
                className={`av-pd-btn-interactive min-h-[38px] px-2 py-1.5 rounded-[2px] border text-[11px] font-mono uppercase tracking-[0.05em] flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                  isCompared
                    ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-contrast)]'
                    : 'border-[var(--border)] bg-white/45 dark:bg-black/25 hover:border-[var(--accent)] hover:text-[var(--accent)] text-[var(--text-primary)]'
                }`}
              >
                <Scale className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span className="truncate">{isCompared ? 'Đã chọn' : 'So sánh'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
};
