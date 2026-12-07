import React, { useEffect, useMemo, useState } from 'react';
import { Check, Loader2, ShoppingBag, Sparkles } from 'lucide-react';
import { Product } from '@/shared/types';
import { productsApi } from '@/shared/api';
import { adaptBackendProduct } from '@/shared/utils/productAdapter';
import { ProductCard } from '@/shared/components/ProductCard';
import { useCartStore } from '@/shared/stores/useCartStore';
import { useToastStore } from '@/shared/stores/useToastStore';
import { formatCurrency } from '@/shared/utils/formatters';
import { SectionReveal } from '@/shared/motion';

export interface OutfitSlotItem {
  slot: string;
  slotLabel: string;
  reason: string;
  product: Product;
}

interface CompleteTheLookProps {
  currentProduct: Product;
}

export const CompleteTheLookSection: React.FC<CompleteTheLookProps> = ({ currentProduct }) => {
  const [items, setItems] = useState<OutfitSlotItem[]>([]);
  const [stylistNote, setStylistNote] = useState('');
  const [loading, setLoading] = useState(true);
  const [addingAll, setAddingAll] = useState(false);
  const [addedAll, setAddedAll] = useState(false);

  const { addItem } = useCartStore();
  const { addToast } = useToastStore();

  useEffect(() => {
    let active = true;
    setLoading(true);
    setAddedAll(false);

    productsApi
      .getProductOutfit(currentProduct.id)
      .then((res: any) => {
        if (!active) return;
        const payload = res?.data || res;
        const rawItems = Array.isArray(payload?.items) ? payload.items : [];
        const adapted: OutfitSlotItem[] = rawItems
          .map((entry: any) => {
            if (!entry?.product) return null;
            const prod = adaptBackendProduct(entry.product);
            if (!prod?.id || prod.id === currentProduct.id) return null;
            return {
              slot: entry.slot || 'outfit',
              slotLabel: entry.slotLabel || 'Phối cùng',
              reason: entry.reason || '',
              product: prod,
            };
          })
          .filter(Boolean) as OutfitSlotItem[];

        setItems(adapted);
        setStylistNote(
          typeof payload?.stylistNote === 'string' && payload.stylistNote.trim()
            ? payload.stylistNote.trim()
            : `AI Stylist đề xuất các thiết kế có sẵn phối cùng ${currentProduct.name} để hoàn thiện trọn bộ trang phục.`
        );
      })
      .catch(() => {
        if (active) {
          setItems([]);
          setStylistNote('');
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [currentProduct.id, currentProduct.name]);

  const totalOutfitPrice = useMemo(() => {
    return items.reduce((sum, item) => sum + Number(item.product.price || 0), Number(currentProduct.price || 0));
  }, [currentProduct.price, items]);

  const handleAddCompleteOutfit = async () => {
    if (addingAll || items.length === 0) return;
    setAddingAll(true);
    try {
      let addedCount = 0;
      for (const entry of items) {
        const prod = entry.product;
        const firstVariant = prod.variants?.[0];
        const firstInStockSize = firstVariant?.sizes?.find((s) => s.inStock) || firstVariant?.sizes?.[0];
        const ok = await addItem({
          productId: prod.id,
          variantId: firstInStockSize?.variantId || firstVariant?.id || prod.id,
          productSlug: prod.slug,
          name: prod.name,
          price: prod.price,
          quantity: 1,
          selectedColor: firstVariant?.colorName || 'Mặc định',
          selectedColorHex: firstVariant?.colorHex || '#1A1A17',
          selectedSize: firstInStockSize?.size || 'F',
          image: firstVariant?.images?.[0] || prod.featuredImage,
        });
        if (ok) addedCount += 1;
      }

      if (addedCount > 0) {
        setAddedAll(true);
        addToast({
          type: 'success',
          title: 'Đã thêm trọn bộ gợi ý',
          message: `Đã thêm ${addedCount} sản phẩm phối cùng vào giỏ hàng.`,
        });
      }
    } finally {
      setAddingAll(false);
    }
  };

  if (!loading && items.length === 0) return null;

  return (
    <section
      id="product-outfit-suggestions"
      aria-labelledby="outfit-suggestions-heading"
      className="w-full bg-[var(--bg-page)] border-t border-[var(--border)] transition-colors duration-300"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-16 space-y-8">
        {/* Header */}
        <SectionReveal variant="up" className="section-header pb-6 border-b border-[var(--border)]/80">
          <div className="section-header-copy space-y-2">
            <div className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-[0.2em] text-[var(--accent)] font-semibold">
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              <span>AI STYLIST · PHỐI TRỌN BỘ</span>
            </div>
            <h2
              id="outfit-suggestions-heading"
              className="section-title font-serif text-[var(--text-primary)]"
            >
              Sản phẩm phối đồ gợi ý
            </h2>
            {stylistNote && (
              <p className="section-subtitle text-base text-[var(--text-secondary)] leading-relaxed">
                {stylistNote}
              </p>
            )}
          </div>

          {/* Complete Outfit CTA */}
          {!loading && items.length > 0 && (
            <div className="section-header-actions flex-wrap">
              <div className="text-left lg:text-right">
                <p className="text-xs font-mono uppercase tracking-[0.14em] text-[var(--text-muted)]">
                  Trọn bộ ({items.length + 1} món)
                </p>
                <p className="text-lg font-semibold text-[var(--text-primary)] tabular-nums">
                  {formatCurrency(totalOutfitPrice)}
                </p>
              </div>
              <button
                type="button"
                onClick={handleAddCompleteOutfit}
                disabled={addingAll}
                className="h-11 px-5 rounded-full bg-[var(--text-primary)] text-[var(--bg-page)] text-xs font-mono uppercase tracking-[0.14em] font-semibold inline-flex items-center gap-2 hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-50"
              >
                {addingAll ? (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                ) : addedAll ? (
                  <Check className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <ShoppingBag className="w-4 h-4" aria-hidden="true" />
                )}
                <span>{addedAll ? 'Đã thêm bộ phối' : 'Thêm bộ phối vào giỏ'}</span>
              </button>
            </div>
          )}
        </SectionReveal>

        {/* Outfit Grid */}
        {loading ? (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="aspect-[3/4] rounded-[10px] bg-[var(--bg-alt)] animate-pulse" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
            {items.map((entry, idx) => (
              <SectionReveal key={entry.product.id} variant="up" staggerIndex={idx} className="flex flex-col gap-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full border border-[var(--border)] bg-[var(--bg-alt)] text-[11px] font-mono uppercase tracking-[0.14em] text-[var(--accent)] font-semibold">
                    {entry.slotLabel}
                  </span>
                </div>
                <ProductCard product={entry.product} />
                {entry.reason && (
                  <p className="text-[13px] text-[var(--text-secondary)] leading-relaxed line-clamp-2">
                    {entry.reason}
                  </p>
                )}
              </SectionReveal>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};
