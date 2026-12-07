import React from 'react';
import { Globe, Search } from 'lucide-react';

interface Props {
  productName: string;
  seoTitle: string;
  onSeoTitleChange: (v: string) => void;
  seoDescription: string;
  onSeoDescriptionChange: (v: string) => void;
  slug: string;
  onSlugChange: (v: string) => void;
  isEdit?: boolean;
  seoKeywordsText: string;
  onSeoKeywordsTextChange: (v: string) => void;
  canonicalUrl: string;
  onCanonicalUrlChange: (v: string) => void;
  aiSuggestedFields?: Set<string>;
}

export const ProductSeoPanel: React.FC<Props> = ({
  productName,
  seoTitle,
  onSeoTitleChange,
  seoDescription,
  onSeoDescriptionChange,
  slug,
  onSlugChange,
  isEdit = false,
  seoKeywordsText,
  onSeoKeywordsTextChange,
  canonicalUrl,
  onCanonicalUrlChange,
  aiSuggestedFields,
}) => {
  const previewTitle = seoTitle.trim() || `${productName || 'Tên sản phẩm'} | Atelier Vérité`;
  const previewDesc =
    seoDescription.trim() || 'Khám phá thiết kế thời trang tinh giản cao cấp tại Atelier Vérité.';
  const previewSlug = slug.trim() || 'ten-san-pham';

  const titleLen = seoTitle.length;
  const descLen = seoDescription.length;

  const badge = (field: string) =>
    aiSuggestedFields?.has(field) ? (
      <span className="ml-1.5 px-1.5 py-0.5 rounded bg-[var(--accent)]/15 text-[var(--accent)] font-mono text-[9px] uppercase">
        AI đề xuất
      </span>
    ) : null;

  return (
    <div className="space-y-4 p-4 rounded-sm bg-[var(--surface)] border border-[var(--border)] text-xs">
      <div className="flex items-center gap-2 font-bold text-[var(--text)]">
        <Search className="w-4 h-4 text-[var(--accent)]" />
        <span>SEO Manager & Xem Trước Kết Quả Tìm Kiếm</span>
      </div>

      {/* Live Google SERP Preview */}
      <div className="p-4 rounded-lg bg-[var(--bg-card)] border border-[var(--border)] space-y-1">
        <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
          <Globe className="w-3.5 h-3.5" />
          <span>{canonicalUrl.trim() || `https://atelierverite.vn/products/${previewSlug}`}</span>
        </div>
        <div className="text-base font-medium text-[#1a0dab] dark:text-[#8ab4f8] leading-snug line-clamp-1">
          {previewTitle}
        </div>
        <p className="text-xs text-[var(--text-muted)] line-clamp-2 leading-relaxed">
          {previewDesc}
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="text-[var(--text-muted)]">SEO Title {badge('seoTitle')}</label>
            <span className={`font-mono text-[10px] ${titleLen > 60 ? 'text-amber-500' : 'text-[var(--text-muted)]'}`}>
              {titleLen}/60 ký tự
            </span>
          </div>
          <input
            value={seoTitle}
            onChange={(e) => onSeoTitleChange(e.target.value)}
            placeholder="Tiêu đề hiển thị trên Google (tối ưu <= 60 ký tự)"
            className="w-full px-3 py-2 rounded bg-[var(--bg-card)] border border-[var(--border)] text-[var(--text)]"
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="text-[var(--text-muted)]">URL Slug {badge('slug')}</label>
            {isEdit && <span className="font-mono text-[10px] text-[var(--text-muted)]">Ổn định sau khi tạo</span>}
          </div>
          <input
            value={slug}
            disabled={isEdit}
            onChange={(e) => onSlugChange(e.target.value)}
            placeholder="ao-khoac-da-wool-toi-gian"
            className="w-full px-3 py-2 rounded bg-[var(--bg-card)] border border-[var(--border)] text-[var(--text)] font-mono disabled:opacity-60"
          />
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between mb-1">
          <label className="text-[var(--text-muted)]">Meta Description {badge('seoDescription')}</label>
          <span className={`font-mono text-[10px] ${descLen > 160 ? 'text-amber-500' : 'text-[var(--text-muted)]'}`}>
            {descLen}/160 ký tự
          </span>
        </div>
        <textarea
          rows={2}
          value={seoDescription}
          onChange={(e) => onSeoDescriptionChange(e.target.value)}
          placeholder="Mô tả tóm tắt hấp dẫn cho kết quả tìm kiếm (tối ưu 120-160 ký tự)"
          className="w-full px-3 py-2 rounded bg-[var(--bg-card)] border border-[var(--border)] text-[var(--text)]"
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div>
          <label className="block text-[var(--text-muted)] mb-1">SEO Keywords (phân cách bằng dấu phẩy) {badge('seoKeywords')}</label>
          <input
            value={seoKeywordsText}
            onChange={(e) => onSeoKeywordsTextChange(e.target.value)}
            placeholder="áo khoác dạ, blazer nữ cao cấp, thời trang tối giản"
            className="w-full px-3 py-2 rounded bg-[var(--bg-card)] border border-[var(--border)] text-[var(--text)]"
          />
        </div>
        <div>
          <label className="block text-[var(--text-muted)] mb-1">Canonical URL (tùy chọn)</label>
          <input
            value={canonicalUrl}
            onChange={(e) => onCanonicalUrlChange(e.target.value)}
            placeholder="https://atelierverite.vn/products/..."
            className="w-full px-3 py-2 rounded bg-[var(--bg-card)] border border-[var(--border)] text-[var(--text)] font-mono"
          />
        </div>
      </div>
    </div>
  );
};
