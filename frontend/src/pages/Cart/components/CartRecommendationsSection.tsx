import React, { useEffect, useMemo, useState } from 'react';
import { Sparkles, Tag } from 'lucide-react';
import { recommendationsApi } from '@/shared/api';
import { adaptBackendProduct } from '@/shared/utils/productAdapter';
import { Product } from '@/shared/types';
import { ProductCard } from '@/shared/components/ProductCard';
import { formatCurrency } from '@/shared/utils/formatters';

interface VoucherNudge {
  code: string;
  minOrderValue: number;
  remainingAmount: number;
  discountLabel: string;
  description?: string;
}

interface CartRecommendationsSectionProps {
  cartProductIds: string[];
  subtotal: number;
}

export const CartRecommendationsSection: React.FC<CartRecommendationsSectionProps> = ({
  cartProductIds,
  subtotal,
}) => {
  const [products, setProducts] = useState<Product[]>([]);
  const [voucherNudge, setVoucherNudge] = useState<VoucherNudge | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);

  const idsKey = useMemo(() => [...new Set(cartProductIds)].sort().join(','), [cartProductIds]);

  useEffect(() => {
    let active = true;
    const validIds = idsKey ? idsKey.split(',').filter((id) => /^[a-f\d]{24}$/i.test(id)) : [];

    async function fetchCartRecs() {
      setIsLoading(true);
      setHasError(false);
      try {
        const res = await recommendationsApi.getCartRecommendations({
          productIds: validIds,
          subtotal,
          limit: 4,
        });
        if (!active) return;
        const data = (res as any)?.data ?? res;
        const rawList = Array.isArray(data?.products) ? data.products : [];
        const adapted = rawList
          .map((item: any) => adaptBackendProduct(item))
          .filter((p: Product) => Boolean(p?.id) && p.inStock !== false);
        setProducts(adapted);
        setVoucherNudge(data?.voucherNudge || null);
      } catch {
        if (active) {
          setHasError(true);
          setProducts([]);
        }
      } finally {
        if (active) setIsLoading(false);
      }
    }

    void fetchCartRecs();
    return () => {
      active = false;
    };
  }, [idsKey, subtotal]);

  if (!isLoading && (hasError || products.length === 0)) {
    return null;
  }

  return (
    <section
      aria-label="Gợi ý hoàn thiện bộ sản phẩm"
      data-testid="cart-recommendations-section"
      className="pt-12 border-t border-[var(--border)] space-y-6"
    >
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1">
          <span className="inline-flex items-center gap-1.5 text-[10.5px] font-mono uppercase tracking-[0.2em] text-[var(--accent)] font-semibold">
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>HOÀN THIỆN BỘ SẢN PHẨM · AI CURATED</span>
          </span>
          <h2 className="font-serif text-2xl sm:text-3xl text-[var(--text-primary)] font-normal">
            Có Thể Bạn Quan Tâm
          </h2>
        </div>

        {voucherNudge && voucherNudge.remainingAmount > 0 && (
          <div className="inline-flex items-center gap-2 px-4 py-2.5 rounded-[2px] border border-[var(--accent)]/40 bg-[var(--accent)]/8 text-xs text-[var(--text-primary)]">
            <Tag className="w-4 h-4 text-[var(--accent)] shrink-0" aria-hidden="true" />
            <span>
              Mua thêm <strong className="font-mono text-[var(--accent)]">{formatCurrency(voucherNudge.remainingAmount)}</strong> để áp dụng mã{' '}
              <strong className="font-mono">{voucherNudge.code}</strong> ({voucherNudge.discountLabel})
            </span>
          </div>
        )}
      </div>

      {isLoading ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-5">
          {[0, 1, 2, 3].map((idx) => (
            <div key={idx} className="space-y-2.5 animate-pulse">
              <div className="aspect-[3/4] bg-[var(--skeleton-bg)] rounded-[2px]" />
              <div className="h-3.5 w-3/4 bg-[var(--skeleton-bg)] rounded" />
              <div className="h-3 w-1/3 bg-[var(--skeleton-bg)] rounded" />
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-5">
          {products.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      )}
    </section>
  );
};
