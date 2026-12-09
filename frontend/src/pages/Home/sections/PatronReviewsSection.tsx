import React from 'react';
import { Link } from 'react-router-dom';
import { Award } from 'lucide-react';

/**
 * Deprecated static review showcase retained only for barrel compatibility.
 * Production storefront uses CustomerReviewsSection backed by real /reviews/featured API data.
 */
export const PatronReviewsSection: React.FC = () => {
  return (
    <section
      aria-label="Đánh giá từ khách hàng"
      className="py-16 border-t border-[var(--border)] bg-[var(--bg-card)] transition-colors duration-300"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
        <div>
          <div className="flex items-center gap-2 text-xs uppercase tracking-[0.25em] text-[var(--accent)] font-medium mb-2">
            <Award className="w-3.5 h-3.5" />
            <span>TRẢI NGHIỆM KHÁCH HÀNG THỰC TẾ</span>
          </div>
          <h2 className="font-serif text-2xl sm:text-3xl tracking-tight text-[var(--text-primary)]">
            Đánh Giá Từ Khách Hàng Đã Mua Hàng
          </h2>
        </div>
        <Link
          to="/products"
          className="px-6 py-3 border border-[var(--border)] text-xs uppercase tracking-widest text-[var(--text-primary)] hover:border-[var(--text-primary)] transition-colors"
        >
          Khám phá sản phẩm
        </Link>
      </div>
    </section>
  );
};
