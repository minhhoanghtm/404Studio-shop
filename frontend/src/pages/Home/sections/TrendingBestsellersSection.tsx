import React, { useState } from 'react';
import { Award, TrendingUp } from 'lucide-react';
import { useHomeRecommendations } from '../hooks/useHomeRecommendations';
import { ProductCard, ProductCardSkeleton } from '../../../shared/components/ProductCard';

export const TrendingBestsellersSection: React.FC = () => {
  const [activeMode, setActiveMode] = useState<'bestseller' | 'trending'>('bestseller');
  const { products, loading } = useHomeRecommendations(activeMode === 'bestseller' ? 'best-sellers' : 'trending');

  return (
    <section
      data-testid="section-trending-bestsellers"
      className="w-full py-28 sm:py-36 px-4 sm:px-6 lg:px-8 border-b border-[var(--border)] bg-[var(--bg-page)] text-[var(--text-primary)] transition-colors duration-300"
    >
      <div className="max-w-7xl mx-auto">
        {/* Section Header Meta */}
        <div className="flex items-center justify-between pb-6 mb-16 border-b border-[var(--border)] text-[11px] font-mono tracking-[0.25em] text-[var(--accent)] uppercase font-semibold">
          <div className="flex items-center gap-3">
            <span className="px-2.5 py-0.5 rounded-full bg-[var(--accent)]/10 border border-[var(--accent)]/30">06</span>
            <span>PHOM DÁNG BIỂU TƯỢNG · ICONIC SILHOUETTES</span>
          </div>
          <span className="hidden sm:inline-block text-[var(--text-muted)]">DỰA TRÊN DỮ LIỆU ĐẶT MAY THỰC TẾ</span>
        </div>

        {/* Section Title & Mode Switcher */}
        <div className="flex flex-col md:flex-row md:items-end justify-between mb-16 gap-6">
          <div className="space-y-3 max-w-2xl">
            <span className="text-[11px] font-mono tracking-[0.2em] uppercase text-[var(--accent)] font-medium">
              DEFINITIVE PIECES
            </span>
            <h2 className="font-serif text-3xl sm:text-4xl lg:text-5xl text-[var(--text-primary)] font-normal tracking-tight">
              Những phom dáng định hình mùa mốt
            </h2>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] font-sans font-light leading-relaxed">
              Các thiết kế nhận được nhiều lượt đặt may đo nhất từ giới mộ điệu, được tôn vinh nhờ cấu trúc đường cắt sắc sảo và sự thoải mái trong đời sống thực.
            </p>
          </div>

          {/* Toggle between Best Sellers & Trending */}
          <div className="flex items-center gap-2 p-1.5 rounded-full bg-[var(--bg-card)] border border-[var(--border)] self-start md:self-end">
            <button
              type="button"
              onClick={() => setActiveMode('bestseller')}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-mono uppercase tracking-wider transition-all duration-300 ${
                activeMode === 'bestseller'
                  ? 'bg-[var(--text-primary)] text-[var(--inverse-text)] font-bold shadow-md'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Award className="w-3.5 h-3.5 text-[var(--accent)]" />
              <span>Bán Chạy Nhất</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveMode('trending')}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-mono uppercase tracking-wider transition-all duration-300 ${
                activeMode === 'trending'
                  ? 'bg-[var(--text-primary)] text-[var(--inverse-text)] font-bold shadow-md'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <TrendingUp className="w-3.5 h-3.5 text-[var(--accent)]" />
              <span>Thịnh Hành Runway</span>
            </button>
          </div>
        </div>

        {/* 4 Silhouette Cards via unified ProductCard */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
          {loading
            ? [1, 2, 3, 4].map((n) => <ProductCardSkeleton key={n} />)
            : products.slice(0, 4).map((product, idx) => (
                <ProductCard
                  key={product.id}
                  product={{
                    ...product,
                    badge: `NO. 0${idx + 1}`,
                  }}
                  priority={idx === 0}
                  scrollIndex={idx}
                />
              ))}
        </div>
      </div>
    </section>
  );
};
