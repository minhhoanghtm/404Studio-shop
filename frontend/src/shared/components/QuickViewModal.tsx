import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Heart, ShoppingBag, ArrowRight, Check } from 'lucide-react';
import { Product } from '../types';
import { AtelierModal } from './AtelierPrimitives';
import { AtelierImage } from './AtelierImage';
import { formatCurrency } from '../utils/formatters';
import { useCartStore } from '../stores/useCartStore';
import { useWishlistStore } from '../stores/useWishlistStore';
import { useBehaviorTracking } from '../tracking/useBehaviorTracking';

interface QuickViewModalProps {
  product: Product | null;
  isOpen: boolean;
  onClose: () => void;
}

/** Editorial Quick View modal wired to real variant stock, cart, and wishlist stores. */
export const QuickViewModal: React.FC<QuickViewModalProps> = ({
  product,
  isOpen,
  onClose,
}) => {
  const { addItem, openDrawer } = useCartStore();
  const { isInWishlist, toggleWishlist, isSyncing: wishlistPending } = useWishlistStore();
  const { trackAddToCart, trackWishlist } = useBehaviorTracking();

  const [variantIdx, setVariantIdx] = useState(0);
  const [selectedSize, setSelectedSize] = useState('');
  const [addedFeedback, setAddedFeedback] = useState(false);

  const activeVariant = product?.variants?.[variantIdx] || product?.variants?.[0];

  const normalizedSizes = useMemo(() => {
    if (!product) return [];
    if (activeVariant?.sizes && activeVariant.sizes.length > 0) {
      return activeVariant.sizes;
    }
    if (product.sizes && product.sizes.length > 0) {
      return product.sizes.map((s: any) =>
        typeof s === 'string'
          ? { size: s, inStock: product.inStock !== false, stockCount: 1 }
          : { size: s.size, inStock: s.inStock !== false, stockCount: s.stockCount ?? 1, variantId: s.variantId }
      );
    }
    return [];
  }, [product, activeVariant]);

  useEffect(() => {
    setVariantIdx(0);
    setAddedFeedback(false);
  }, [product?.id]);

  useEffect(() => {
    const firstInStock = normalizedSizes.find((s) => s.inStock)?.size || normalizedSizes[0]?.size || '';
    setSelectedSize(firstInStock);
  }, [variantIdx, normalizedSizes]);

  if (!product) return null;

  const isWishlisted = isInWishlist(product.id);
  const displayImage =
    activeVariant?.images?.[0] || product.featuredImage || product.galleryImages?.[0] || '';
  const selectedSizeEntry = normalizedSizes.find((s) => s.size === selectedSize);
  const canAdd =
    normalizedSizes.length === 0 ? product.inStock !== false : Boolean(selectedSizeEntry?.inStock);

  const handleAddToBag = async () => {
    if (!canAdd) return;
    const sizeToUse = selectedSize || 'Freesize';
    const ok = await addItem({
      productId: product.id,
      variantId: selectedSizeEntry?.variantId || activeVariant?.id,
      productSlug: product.slug,
      name: product.name,
      price: product.price,
      quantity: 1,
      selectedColor: activeVariant?.colorName || 'Tiêu chuẩn',
      selectedColorHex: activeVariant?.colorHex || '#1A1A17',
      selectedSize: sizeToUse,
      image: displayImage,
    });
    if (!ok) return;
    trackAddToCart(product.id, 1);
    setAddedFeedback(true);
    setTimeout(() => {
      setAddedFeedback(false);
      onClose();
      openDrawer();
    }, 450);
  };

  return (
    <AtelierModal
      id="product-quick-view"
      isOpen={isOpen}
      onClose={onClose}
      title="Xem Nhanh Tác Phẩm"
      maxWidthClass="max-w-4xl"
    >
      <div className="grid grid-cols-1 md:grid-cols-12 gap-6 lg:gap-8 items-start">
        <div className="md:col-span-6 aspect-[4/5] bg-[var(--bg-alt)] border border-[var(--border)] overflow-hidden">
          <AtelierImage
            src={displayImage}
            alt={product.name}
            className="w-full h-full object-cover"
          />
        </div>

        <div className="md:col-span-6 flex flex-col justify-between gap-5">
          <div className="space-y-3 border-b border-[var(--border)] pb-4">
            <div className="flex items-center justify-between gap-2 text-[10.5px] font-mono uppercase tracking-[0.16em] text-[var(--accent)]">
              <span>{product.subCategory || product.category}</span>
              <span className="text-[var(--text-muted)]">{product.origin}</span>
            </div>
            <h3 className="font-display text-2xl sm:text-3xl text-[var(--text-primary)] leading-tight">
              {product.name}
            </h3>
            {product.subtitle && (
              <p className="text-xs text-[var(--text-secondary)] font-light">{product.subtitle}</p>
            )}
            <div className="flex items-baseline gap-3 pt-1">
              <span className="font-mono av-num-tabular text-lg font-semibold text-[var(--accent)]">
                {formatCurrency(product.price)}
              </span>
              {product.originalPrice && product.originalPrice > product.price && (
                <span className="font-mono av-num-tabular text-xs text-[var(--text-muted)] line-through">
                  {formatCurrency(product.originalPrice)}
                </span>
              )}
            </div>
          </div>

          {product.variants && product.variants.length > 0 && (
            <div className="space-y-2">
              <span className="block font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--text-muted)]">
                Sắc độ: <strong className="text-[var(--text-primary)]">{activeVariant?.colorName}</strong>
              </span>
              <div className="flex items-center gap-2.5 flex-wrap">
                {product.variants.map((v, idx) => (
                  <button
                    key={v.id || v.colorName}
                    type="button"
                    onClick={() => setVariantIdx(idx)}
                    aria-label={`Chọn màu ${v.colorName}`}
                    className={`min-w-[44px] min-h-[44px] p-1 border flex items-center justify-center transition-all ${
                      idx === variantIdx
                        ? 'border-[var(--accent)] ring-1 ring-[var(--accent)]'
                        : 'border-[var(--border)] hover:border-[var(--accent)]/60'
                    }`}
                  >
                    <span
                      className="w-6 h-6 block border border-black/15"
                      style={{ backgroundColor: v.colorHex || '#1A1A17' }}
                    />
                  </button>
                ))}
              </div>
            </div>
          )}

          {normalizedSizes.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-[0.14em]">
                <span className="text-[var(--text-muted)]">Kích thước hiện có</span>
                <span className={canAdd ? 'text-[var(--status-success)]' : 'text-[var(--status-error)]'}>
                  {canAdd ? 'Sẵn sàng giao' : 'Hết kích cỡ này'}
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {normalizedSizes.map((s) => {
                  const isSel = selectedSize === s.size;
                  return (
                    <button
                      key={s.size}
                      type="button"
                      disabled={!s.inStock}
                      onClick={() => setSelectedSize(s.size)}
                      className={`min-h-[44px] min-w-[54px] px-3 font-mono text-xs border transition-colors ${
                        !s.inStock
                          ? 'opacity-40 line-through cursor-not-allowed bg-[var(--bg-alt)] border-[var(--border)] text-[var(--text-muted)]'
                          : isSel
                          ? 'bg-[var(--accent)] text-[var(--accent-contrast)] border-[var(--accent)] font-semibold'
                          : 'bg-[var(--bg-page)] text-[var(--text-primary)] border-[var(--border)] hover:border-[var(--accent)]'
                      }`}
                    >
                      {s.size}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {product.composition && (
            <p className="text-xs text-[var(--text-secondary)] leading-relaxed border-t border-[var(--border)] pt-3">
              <strong className="font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)] block mb-1">
                Chất liệu
              </strong>
              {product.composition}
            </p>
          )}

          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <button
              type="button"
              disabled={!canAdd}
              onClick={handleAddToBag}
              className="flex-1 min-h-[46px] px-5 bg-[var(--accent)] text-[var(--accent-contrast)] font-mono text-[11px] uppercase tracking-[0.16em] font-semibold inline-flex items-center justify-center gap-2 hover:opacity-90 disabled:opacity-45 disabled:cursor-not-allowed"
            >
              {addedFeedback ? <Check className="w-4 h-4" /> : <ShoppingBag className="w-4 h-4" />}
              <span>{addedFeedback ? 'Đã thêm vào túi' : canAdd ? 'Thêm Vào Túi' : 'Hết Hàng'}</span>
            </button>
            <button
              type="button"
              disabled={wishlistPending}
              onClick={() => {
                trackWishlist(product.id);
                toggleWishlist(product);
              }}
              aria-label={isWishlisted ? 'Bỏ yêu thích' : 'Lưu vào yêu thích'}
              className={`min-h-[46px] min-w-[46px] px-4 border inline-flex items-center justify-center gap-2 font-mono text-[11px] uppercase ${
                isWishlisted
                  ? 'border-[var(--accent)] bg-[var(--accent)]/10 text-[var(--accent)]'
                  : 'border-[var(--border)] bg-[var(--bg-page)] text-[var(--text-primary)] hover:border-[var(--accent)]'
              }`}
            >
              <Heart className={`w-4 h-4 ${isWishlisted ? 'fill-current' : ''}`} />
            </button>
          </div>

          <Link
            to={`/products/${product.slug}`}
            onClick={onClose}
            className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--text-primary)] hover:text-[var(--accent)] pt-1"
          >
            <span>Xem trang chi tiết &amp; câu chuyện chế tác</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>
    </AtelierModal>
  );
};
