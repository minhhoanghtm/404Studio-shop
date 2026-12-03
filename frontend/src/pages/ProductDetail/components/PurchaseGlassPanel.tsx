import React, { useMemo } from 'react';
import {
  Check,
  Heart,
  Loader2,
  Minus,
  Plus,
  Ruler,
  Share2,
  ShoppingBag,
} from 'lucide-react';
import { Product, ProductVariant } from '@/shared/types';
import { formatCurrency } from '@/shared/utils/formatters';
import { formatCompactCount } from '@/shared/components/ProductCard';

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
  isDocked?: boolean;
  onPanelMouseEnter?: () => void;
  onPanelMouseLeave?: () => void;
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
  isDocked = false,
  onPanelMouseEnter,
  onPanelMouseLeave,
  sizeRowRef,
}) => {
  const titleLines = useMemo(() => splitTitleIntoLines(product.name), [product.name]);
  const ratingValue = Number((product.avgRating ?? product.rating) || 0);
  const reviewCount = Math.max(0, Number(product.reviewCount ?? product.reviewsCount) || 0);
  const soldCount = Math.max(0, Number(product.soldCount) || 0);
  const hasDiscount = Boolean(product.originalPrice && product.originalPrice > product.price);
  const discountPct =
    product.discountPercent && product.discountPercent > 0
      ? product.discountPercent
      : hasDiscount && product.originalPrice
      ? Math.round(((product.originalPrice - product.price) / product.originalPrice) * 100)
      : 0;

  const brandLabel = product.brand || 'ATELIER VÉRITÉ';
  const skuLabel = product.sku || `AV-${product.id.slice(-6).toUpperCase()}`;
  const showLowStock =
    typeof effectiveStockCount === 'number' && effectiveStockCount > 0 && effectiveStockCount <= 5;
  const maxSelectableQty =
    typeof effectiveStockCount === 'number' && effectiveStockCount > 0 ? effectiveStockCount : 99;

  const hasDuplicateColorHex = useMemo(() => {
    const seen = new Set<string>();
    for (const v of product.variants) {
      const key = (v.colorHex || '').trim().toLowerCase();
      if (!key) continue;
      if (seen.has(key)) return true;
      seen.add(key);
    }
    return false;
  }, [product.variants]);

  return (
    <aside
      aria-label="Bảng mua hàng"
      data-docked={isDocked ? 'true' : 'false'}
      onMouseEnter={onPanelMouseEnter}
      onMouseLeave={onPanelMouseLeave}
      className={`av-pd-glass-panel av-pd-panel-enter ${isDocked ? 'is-docked' : ''}`}
    >
      {isDocked && (
        <div
          aria-hidden="true"
          className="hidden md:flex absolute inset-y-0 left-0 w-[52px] z-30 flex-col items-center justify-center gap-3 pointer-events-none select-none"
        >
          <ShoppingBag className="w-4 h-4 text-[var(--text-primary)]" />
          <span
            className="text-[10px] font-mono uppercase tracking-[0.2em] text-[var(--text-primary)] whitespace-nowrap"
            style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}
          >
            Đặt hàng · Xem chi tiết
          </span>
        </div>
      )}
      <div className="av-pd-glass-veil" aria-hidden="true" />
      <div className="av-pd-glass-sheen" aria-hidden="true" />
      <div
        key={shakeKey > 0 ? `shake-${shakeKey}` : 'steady'}
        data-shaking={shakeKey > 0 ? 'true' : 'false'}
        className={`av-pd-glass-scroll p-5 md:p-6 ${shakeKey > 0 ? 'av-pd-shake' : ''}`}
      >
        <div className="flex flex-col gap-3.5 pb-16 md:pb-0">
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
            <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-[var(--text-muted)]">
              <span>{brandLabel}</span>
              <span className="mx-1.5 opacity-60">·</span>
              <span>{skuLabel}</span>
            </p>
          </div>

          {/* 3. Compact Stats Row (1 SVG star + reviews + sold count) */}
          <div className="flex flex-wrap items-center gap-1.5 text-[12px] text-[var(--text-muted)]">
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
              {formatCurrency(product.price)}
            </span>
            {hasDiscount && product.originalPrice && (
              <span className="text-[14px] text-[var(--text-muted)] line-through tabular-nums">
                {formatCurrency(product.originalPrice)}
              </span>
            )}
            {discountPct > 0 && (
              <span className="inline-flex items-center px-2 py-0.5 rounded-[4px] bg-[var(--accent)] text-[var(--accent-contrast)] text-[11px] font-mono font-semibold tabular-nums">
                -{discountPct}%
              </span>
            )}
          </div>

          {/* 5. Color Selector (CHỌN MẪU) */}
          {product.variants.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px] tracking-[0.08em]">
                <span className="uppercase font-mono text-[var(--text-muted)] font-medium">
                  CHỌN MẪU
                </span>
                <span className="font-medium text-[var(--text-primary)]" data-testid="pd-selected-color">
                  {activeVariant.colorName}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                {product.variants.map((variant, idx) => {
                  const isSelected = idx === selectedVariantIndex;
                  if (hasDuplicateColorHex) {
                    return (
                      <button
                        key={`${variant.colorName}-${idx}`}
                        type="button"
                        onClick={() => onSelectVariant(idx)}
                        aria-label={`Chọn màu ${variant.colorName}`}
                        aria-pressed={isSelected}
                        title={variant.colorName}
                        className={`av-pd-btn-interactive inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-medium cursor-pointer ${
                          isSelected
                            ? 'border-[var(--text-primary)] bg-[var(--text-primary)] text-[var(--bg-page)]'
                            : 'border-[var(--border)] bg-white/60 dark:bg-black/30 text-[var(--text-primary)] hover:border-[var(--text-primary)]'
                        }`}
                      >
                        <span
                          className="w-3.5 h-3.5 rounded-full border border-white/70 shrink-0"
                          style={{ backgroundColor: variant.colorHex }}
                          aria-hidden="true"
                        />
                        <span>{variant.colorName}</span>
                      </button>
                    );
                  }
                  return (
                    <button
                      key={`${variant.colorName}-${idx}`}
                      type="button"
                      onClick={() => onSelectVariant(idx)}
                      aria-label={`Chọn màu ${variant.colorName}`}
                      aria-pressed={isSelected}
                      title={variant.colorName}
                      className={`av-pd-btn-interactive w-6 h-6 rounded-full border cursor-pointer ${
                        isSelected
                          ? 'ring-2 ring-[var(--text-primary)] ring-offset-2 ring-offset-[var(--bg-page)] border-white/80 scale-105'
                          : 'border-[var(--border)] hover:scale-105'
                      }`}
                      style={{ backgroundColor: variant.colorHex }}
                    />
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
              <div className="flex items-center justify-between text-[11px] tracking-[0.08em]">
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
                  <Ruler className="w-3 h-3" aria-hidden="true" />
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
                      className={`av-pd-size-btn min-w-[42px] h-[40px] px-2.5 rounded-[4px] border text-[12px] font-mono transition-colors ${
                        !s.inStock
                          ? 'av-pd-size-btn--oob opacity-45 cursor-not-allowed border-[var(--border)] bg-[var(--bg-alt)] text-[var(--text-muted)]'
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
                  className="text-[12px] font-medium"
                  style={{ color: 'var(--status-error)' }}
                >
                  Vui lòng chọn size
                </p>
              )}

              {showLowStock && (
                <p className="text-[11px] font-medium text-[var(--status-warning)]">
                  Còn {effectiveStockCount} sản phẩm
                </p>
              )}
            </div>
          )}

          {/* 7. Quantity Stepper */}
          <div className="flex items-center justify-between pt-0.5">
            <span className="text-[11px] uppercase font-mono tracking-[0.08em] text-[var(--text-muted)] font-medium">
              SỐ LƯỢNG
            </span>
            <div className="inline-flex items-center rounded-[4px] border border-[var(--border)] bg-[var(--bg-card)] text-[var(--text-primary)]">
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
                className="w-8 text-center text-[12px] font-mono font-medium tabular-nums"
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
              className="av-pd-btn-interactive w-full h-[44px] rounded-[8px] bg-[var(--text-primary)] text-[var(--bg-page)] text-[12px] font-mono font-semibold uppercase tracking-[0.14em] hover:opacity-92 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer flex items-center justify-center gap-2"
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
                className={`av-pd-btn-interactive flex-1 h-[42px] rounded-[8px] border text-[12px] font-mono font-semibold uppercase tracking-[0.12em] transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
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
                className={`av-pd-btn-interactive w-[42px] h-[42px] rounded-[8px] border flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50 ${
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
                className="av-pd-btn-interactive w-[42px] h-[42px] rounded-[8px] border border-[var(--border)] bg-white/55 dark:bg-black/30 hover:border-[var(--text-primary)] text-[var(--text-primary)] flex items-center justify-center transition-colors cursor-pointer"
              >
                <Share2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
};
