import React from 'react';
import { Link } from 'react-router-dom';
import { Trash2, Plus, Minus } from 'lucide-react';
import { CartItem, ProductVariant } from '../../../shared/types';
import { formatCurrency } from '../../../shared/utils/formatters';
import { AtelierImage } from '../../../shared/components/AtelierImage';

interface CartItemListProps {
  items: CartItem[];
  variantsByProductId?: Record<string, ProductVariant[]>;
  onUpdateQuantity: (productId: string, color: string, size: string, qty: number) => void;
  onUpdateVariant?: (
    productId: string,
    oldColor: string,
    oldSize: string,
    next: {
      variantId?: string;
      selectedColor: string;
      selectedColorHex: string;
      selectedSize: string;
      image?: string;
    }
  ) => Promise<void> | void;
  onRemoveItem: (productId: string, color: string, size: string) => void;
}

export const CartItemList: React.FC<CartItemListProps> = ({
  items,
  variantsByProductId = {},
  onUpdateQuantity,
  onUpdateVariant,
  onRemoveItem,
}) => {
  return (
    <div className="divide-y divide-[var(--border)]">
      {items.map((item) => {
        const productVariants = variantsByProductId[item.productId] || [];
        const activeVariant =
          productVariants.find(
            (v) =>
              (item.variantId && v.id === item.variantId) ||
              v.colorName.toLowerCase() === item.selectedColor.toLowerCase()
          ) || productVariants[0];
        const sizeOptions = activeVariant?.sizes || [];

        return (
        <div
          key={`${item.productId}-${item.selectedColor}-${item.selectedSize}`}
          className="py-6 first:pt-0 flex flex-col sm:flex-row gap-6 items-start sm:items-center justify-between"
        >
          {/* Thumbnail & Title */}
          <div className="flex gap-4 items-center w-full min-w-0 flex-1">
            <Link
              to={`/products/${item.productSlug}`}
              className="w-24 aspect-[3/4] rounded-[2px] overflow-hidden bg-[var(--bg-alt)] border border-[var(--border)] flex-shrink-0"
            >
              <AtelierImage
                src={item.image}
                alt={item.name}
                className="w-full h-full object-cover hover:scale-105 transition-transform duration-300"
              />
            </Link>

            <div className="space-y-2 min-w-0 flex-1">
              <Link
                to={`/products/${item.productSlug}`}
                className="font-sans text-[15px] sm:text-base font-semibold text-[var(--text-heading)] hover:text-[var(--accent)] transition-colors block break-words line-clamp-2"
              >
                {item.name}
              </Link>
              <div className="flex flex-wrap items-center gap-2.5 text-xs text-[var(--text-muted)] font-sans">
                {/* Color Dropdown */}
                <label className="inline-flex items-center gap-1.5">
                  <span
                    className="w-2.5 h-2.5 rounded-full border border-[var(--border)] inline-block shrink-0"
                    style={{ backgroundColor: item.selectedColorHex }}
                  />
                  {onUpdateVariant && productVariants.length > 0 ? (
                    <select
                      aria-label={`Chọn màu cho ${item.name}`}
                      value={activeVariant?.id || item.selectedColor}
                      onChange={(e) => {
                        const nextVar = productVariants.find(
                          (v) => v.id === e.target.value || v.colorName === e.target.value
                        );
                        if (!nextVar) return;
                        const matchingSize =
                          nextVar.sizes.find(
                            (s) => s.size === item.selectedSize && s.inStock
                          )?.size ||
                          nextVar.sizes.find((s) => s.inStock)?.size ||
                          item.selectedSize;
                        const sizeObj = nextVar.sizes.find((s) => s.size === matchingSize);
                        onUpdateVariant(item.productId, item.selectedColor, item.selectedSize, {
                          variantId: sizeObj?.variantId || nextVar.id,
                          selectedColor: nextVar.colorName,
                          selectedColorHex: nextVar.colorHex,
                          selectedSize: matchingSize,
                          image: nextVar.images?.[0] || item.image,
                        });
                      }}
                      className="h-7 px-2 pr-5 rounded-[2px] border border-[var(--border)] bg-[var(--bg-card)] text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none cursor-pointer"
                    >
                      {productVariants.map((v) => (
                        <option key={v.id || v.colorName} value={v.id || v.colorName}>
                          {v.colorName}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span>{item.selectedColor}</span>
                  )}
                </label>

                <span aria-hidden="true">•</span>

                {/* Size Dropdown */}
                <label className="inline-flex items-center gap-1.5">
                  <span>Cỡ:</span>
                  {onUpdateVariant && sizeOptions.length > 0 ? (
                    <select
                      aria-label={`Chọn kích cỡ cho ${item.name}`}
                      value={item.selectedSize}
                      onChange={(e) => {
                        const nextSize = e.target.value;
                        const sizeObj = sizeOptions.find((s) => s.size === nextSize);
                        onUpdateVariant(item.productId, item.selectedColor, item.selectedSize, {
                          variantId: sizeObj?.variantId || activeVariant?.id || item.variantId,
                          selectedColor: activeVariant?.colorName || item.selectedColor,
                          selectedColorHex: activeVariant?.colorHex || item.selectedColorHex,
                          selectedSize: nextSize,
                          image: activeVariant?.images?.[0] || item.image,
                        });
                      }}
                      className="h-7 px-2 pr-5 rounded-[2px] border border-[var(--border)] bg-[var(--bg-card)] text-xs font-mono text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none cursor-pointer"
                    >
                      {!sizeOptions.some((s) => s.size === item.selectedSize) && (
                        <option value={item.selectedSize}>{item.selectedSize}</option>
                      )}
                      {sizeOptions.map((s) => (
                        <option key={s.size} value={s.size} disabled={!s.inStock}>
                          {s.size}{!s.inStock ? ' (Hết hàng)' : ''}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span>{item.selectedSize}</span>
                  )}
                </label>
              </div>
              <span className="font-sans av-num-tabular text-sm text-[var(--accent)] font-semibold block sm:hidden pt-1">
                {formatCurrency(item.price)}
              </span>
            </div>
          </div>

          {/* Controls: Quantity, Line Price & Remove */}
          <div className="flex items-center justify-between sm:justify-end gap-6 w-full sm:w-auto">
            {/* Quantity Stepper */}
            <div className="flex items-center border border-[var(--border)] rounded-[2px] bg-[var(--bg-card)]">
              <button
                type="button"
                onClick={() =>
                  onUpdateQuantity(
                    item.productId,
                    item.selectedColor,
                    item.selectedSize,
                    item.quantity - 1
                  )
                }
                className="min-w-[36px] min-h-[36px] flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                aria-label="Giảm số lượng"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <span className="px-3 text-xs font-sans font-semibold av-num-tabular text-[var(--text-primary)]">{item.quantity}</span>
              <button
                type="button"
                onClick={() =>
                  onUpdateQuantity(
                    item.productId,
                    item.selectedColor,
                    item.selectedSize,
                    item.quantity + 1
                  )
                }
                className="min-w-[36px] min-h-[36px] flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                aria-label="Tăng số lượng"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Line Price in VND */}
            <div className="text-right min-w-[120px] hidden sm:block">
              <span className="font-sans av-num-tabular text-base text-[var(--text-primary)] font-semibold">
                {formatCurrency(item.price * item.quantity)}
              </span>
              {item.quantity > 1 && (
                <span className="block text-[11px] text-[var(--text-muted)] font-sans av-num-tabular">
                  {formatCurrency(item.price)} / chiếc
                </span>
              )}
            </div>

            {/* Remove Action */}
            <button
              type="button"
              onClick={() => onRemoveItem(item.productId, item.selectedColor, item.selectedSize)}
              className="min-w-[40px] min-h-[40px] flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--status-error)] transition-colors rounded-[2px] hover:bg-[var(--bg-alt)] cursor-pointer"
              aria-label="Xóa sản phẩm khỏi túi"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>
        );
      })}
    </div>
  );
};
