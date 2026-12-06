import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';

export const NotFoundPage: React.FC = () => {
  return (
    <div className="w-full bg-[var(--bg)] text-[var(--text)] min-h-[80vh] flex items-center justify-center p-6 text-center">
      <div className="max-w-md space-y-6">
        <span className="text-[10px] font-mono uppercase tracking-ultra text-[var(--accent)]">
          KHOẢNG TRỐNG LƯU TRỮ 404
        </span>
        <h1 className="font-display text-7xl sm:text-9xl text-[var(--text)] font-normal">
          404
        </h1>
        <h2 className="font-serif italic text-2xl text-[var(--accent)]">
          Kiểu Dáng Yêu Cầu Không Tồn Tại
        </h2>
        <p className="text-xs sm:text-sm text-[var(--text-muted)] font-sans font-light leading-relaxed">
          Tọa độ lưu trữ quý khách vừa truy cập không tương thích với bất kỳ y phục, bộ sưu tập runway hay bài khảo luận nào hiện có tại Maison.
        </p>

        <div className="pt-4 flex flex-col sm:flex-row items-center justify-center gap-3">
          <Link
            to="/"
            className="w-full sm:w-auto min-h-[44px] px-6 py-3 bg-[var(--inverse-bg)] hover:bg-[var(--accent)] text-[var(--inverse-text)] hover:text-[var(--accent-contrast)] font-mono font-semibold text-xs uppercase tracking-[0.14em] transition-colors flex items-center justify-center gap-2 rounded-[2px] whitespace-nowrap"
          >
            <span>Trở về Trang chủ</span>
            <ArrowRight className="w-4 h-4 shrink-0" />
          </Link>
          <Link
            to="/products"
            className="w-full sm:w-auto min-h-[44px] px-6 py-3 border border-[var(--border)] bg-[var(--bg-card)] text-[var(--text-primary)] hover:border-[var(--accent)] text-xs font-mono uppercase tracking-[0.14em] font-medium transition-colors flex items-center justify-center rounded-[2px] whitespace-nowrap"
          >
            Khám phá sản phẩm
          </Link>
        </div>
      </div>
    </div>
  );
};
