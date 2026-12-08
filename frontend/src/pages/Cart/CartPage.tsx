import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useCurtainNavigate } from '@/shared/motion';
import { useCartStore } from '@/shared/stores/useCartStore';
import { productsApi } from '@/shared/api';
import { adaptBackendProduct } from '@/shared/utils/productAdapter';
import { ProductVariant } from '@/shared/types';
import { CartItemList } from './components/CartItemList';
import { CouponBox } from './components/CouponBox';
import { CartSummary } from './components/CartSummary';
import { CartRecommendationsSection } from './components/CartRecommendationsSection';
import { ArrowRight, ShoppingBag, AlertTriangle, Trash2 } from 'lucide-react';
import { vi } from '@/shared/locales/vi/common';

export const CartPage: React.FC = () => {
  const navigate = useCurtainNavigate();
  const {
    items,
    removeItem,
    updateQuantity,
    updateItemVariant,
    clearCart,
    appliedCoupon,
    couponError,
    applyServerVoucher,
    removeCoupon,
    getSubtotal,
    getDiscount,
    getShippingFee,
    getTax,
    getTotal,
    getItemsCount,
    removeInvalidItems,
  } = useCartStore();

  const objectId = /^[a-f\d]{24}$/i;
  const invalidItems = items.filter((item) => !objectId.test(item.productId));
  const [variantsByProductId, setVariantsByProductId] = useState<Record<string, ProductVariant[]>>({});

  useEffect(() => {
    const missingIds = Array.from(
      new Set(items.map((it) => it.productId).filter((id) => objectId.test(id) && !variantsByProductId[id]))
    );
    if (missingIds.length === 0) return;

    let active = true;
    Promise.all(
      missingIds.map(async (id) => {
        try {
          const res = await productsApi.getProductDetail(id);
          const raw = res?.data || res;
          if (!raw || !(raw._id || raw.id)) return null;
          const adapted = adaptBackendProduct(raw);
          return [id, adapted.variants] as const;
        } catch {
          return null;
        }
      })
    ).then((entries) => {
      if (!active) return;
      const next: Record<string, ProductVariant[]> = {};
      for (const entry of entries) {
        if (entry) next[entry[0]] = entry[1];
      }
      if (Object.keys(next).length > 0) {
        setVariantsByProductId((prev) => ({ ...prev, ...next }));
      }
    });

    return () => {
      active = false;
    };
  }, [items, variantsByProductId]);

  const count = getItemsCount();
  const subtotal = getSubtotal();
  const discount = getDiscount();
  const shipping = getShippingFee();
  const tax = getTax();
  const total = getTotal();

  if (items.length === 0) {
    return (
      <div className="w-full bg-[var(--bg)] text-[var(--text)] min-h-[75vh] flex items-center justify-center px-4 py-20">
        <div className="text-center max-w-md space-y-6">
          <div className="w-20 h-20 rounded-full border border-[var(--accent)]/40 flex items-center justify-center mx-auto text-[var(--accent)]">
            <ShoppingBag className="w-8 h-8" />
          </div>
          <h1 className="font-display text-3xl sm:text-4xl text-[var(--text)]">
            {vi.cart.emptyTitle}
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-muted)] leading-relaxed font-sans font-light">
            {vi.cart.emptySubtitle}
          </p>
          <div>
            <Link
              to="/products"
              className="inline-flex items-center gap-2 px-8 py-4 rounded-[2px] bg-[var(--accent)] hover:bg-[var(--color-accent-hover)] text-[var(--accent-contrast)] font-sans font-semibold text-xs uppercase tracking-[0.12em] transition-colors"
            >
              <span>{vi.cart.discoverCta}</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full bg-[var(--bg-page)] text-[var(--text-primary)] min-h-screen pt-10 sm:pt-14 pb-28 lg:pb-16 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto space-y-10">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between border-b border-[var(--border)] pb-6 gap-4">
          <div className="space-y-1.5">
            <span className="text-[10.5px] font-mono tracking-[0.18em] text-[var(--accent)] uppercase block">
              01 / TÚI MUA SẮM · ATELIER VÉRITÉ
            </span>
            <h1 className="font-serif text-3xl sm:text-5xl text-[var(--text-primary)] font-normal tracking-tight leading-[1.06]">
              {vi.cart.title}
            </h1>
          </div>
          <div className="flex items-center gap-5 text-xs">
            <span className="font-mono av-num-tabular text-[var(--text-muted)] uppercase tracking-[0.12em]">
              {count} sản phẩm
            </span>
            <button
              type="button"
              onClick={clearCart}
              className="min-h-[36px] text-[var(--text-muted)] hover:text-[var(--status-error)] underline underline-offset-4 transition-colors cursor-pointer"
            >
              {vi.cart.clearBag}
            </button>
          </div>
        </div>

        {/* Cảnh báo sản phẩm dữ liệu mẫu kèm nút Xóa sản phẩm lỗi */}
        {invalidItems.length > 0 && (
          <div className="bg-red-950/20 dark:bg-red-950/40 border border-red-500/40 rounded-sm p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 backdrop-blur-sm">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-red-600 dark:text-red-400 font-medium text-sm">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>Phát hiện {invalidItems.length} sản phẩm dữ liệu mẫu chưa có mã Backend</span>
              </div>
              <p className="text-xs text-[var(--text-muted)]">
                Sản phẩm lỗi: <strong className="text-[var(--text)]">{invalidItems.map((it) => it.name).join(', ')}</strong>. Vui lòng xóa các mục này để tiếp tục mua hàng an toàn.
              </p>
            </div>
            <button
              type="button"
              onClick={() => removeInvalidItems()}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-red-600/20 hover:bg-red-600/30 text-red-600 dark:text-red-200 border border-red-500/40 rounded text-xs font-mono font-medium transition-colors shrink-0 shadow-sm"
            >
              <Trash2 className="w-3.5 h-3.5" /> Xóa sản phẩm lỗi ({invalidItems.length})
            </button>
          </div>
        )}

        {/* Layout Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
          {/* Items & Coupon */}
          <div className="lg:col-span-8 space-y-8">
            <CartItemList
              items={items}
              variantsByProductId={variantsByProductId}
              onUpdateQuantity={updateQuantity}
              onUpdateVariant={updateItemVariant}
              onRemoveItem={removeItem}
            />

            <div className="p-6 rounded-[2px] bg-[var(--bg-card)] border border-[var(--border)] space-y-2.5">
              <span className="text-[10.5px] font-mono tracking-[0.16em] uppercase text-[var(--accent)] block font-semibold">
                Mã ưu đãi đặc quyền Patron
              </span>
              <CouponBox
                appliedCoupon={appliedCoupon}
                couponError={couponError}
                onApplyCoupon={applyServerVoucher}
                onRemoveCoupon={removeCoupon}
              />
            </div>
          </div>

          {/* Order Summary */}
          <div className="lg:col-span-4">
            <CartSummary
              subtotal={subtotal}
              discount={discount}
              shipping={shipping}
              tax={tax}
              total={total}
              onProceedToCheckout={() => navigate('/checkout')}
            />
          </div>
        </div>

        {/* AI Cart Recommendations ("Hoàn thiện bộ sản phẩm / Có thể bạn quan tâm") */}
        <CartRecommendationsSection
          cartProductIds={items.map((it) => it.productId)}
          subtotal={subtotal}
        />
      </div>
    </div>
  );
};
