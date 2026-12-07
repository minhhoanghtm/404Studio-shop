import React, { useEffect, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { recommendationsApi } from '@/shared/api';
import { adaptBackendProduct } from '@/shared/utils/productAdapter';
import { Product } from '@/shared/types';
import { ProductCard } from '@/shared/components/ProductCard';
import { SectionReveal } from '@/shared/motion';

interface FrequentlyBoughtTogetherSectionProps {
  currentProduct: Product;
}

export const FrequentlyBoughtTogetherSection: React.FC<FrequentlyBoughtTogetherSectionProps> = ({
  currentProduct,
}) => {
  const [products, setProducts] = useState<Product[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let active = true;
    if (!currentProduct?.id) return;

    async function loadFbt() {
      setIsLoading(true);
      try {
        const res = await recommendationsApi.getFrequentlyBoughtTogether(currentProduct.id, 4);
        if (!active) return;
        const data = (res as any)?.data ?? res;
        const raw = Array.isArray(data?.products) ? data.products : [];
        const adapted = raw
          .map((item: any) => adaptBackendProduct(item))
          .filter((p: Product) => Boolean(p?.id) && p.id !== currentProduct.id && p.inStock !== false);
        setProducts(adapted);
      } catch {
        if (active) setProducts([]);
      } finally {
        if (active) setIsLoading(false);
      }
    }

    void loadFbt();
    return () => {
      active = false;
    };
  }, [currentProduct?.id]);

  if (!isLoading && products.length === 0) {
    return null;
  }

  return (
    <section
      aria-label="Thường được mua cùng"
      data-testid="frequently-bought-together-section"
      className="w-full py-14 sm:py-16 px-4 sm:px-6 lg:px-8 border-t border-[var(--border)] bg-[var(--bg-page)]"
    >
      <div className="max-w-7xl mx-auto space-y-8">
        <SectionReveal variant="up" className="space-y-1.5">
          <span className="inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-[0.2em] text-[var(--accent)] font-semibold">
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>THƯỜNG ĐƯỢC MUA CÙNG · GỢI Ý PHỐI ĐỒ AI</span>
          </span>
          <h2 className="font-serif text-2xl sm:text-3xl text-[var(--text-primary)] font-normal">
            Thường Được Mua Cùng
          </h2>
        </SectionReveal>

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
            {products.map((product, idx) => (
              <SectionReveal key={product.id} variant="up" staggerIndex={idx}>
                <ProductCard product={product} />
              </SectionReveal>
            ))}
          </div>
        )}
      </div>
    </section>
  );
};
