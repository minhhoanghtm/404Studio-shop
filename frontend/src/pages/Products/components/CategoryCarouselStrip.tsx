import React, { useEffect, useRef, useState } from 'react';
import { LayoutGrid } from 'lucide-react';
import { categoriesApi } from '@/shared/api';

interface RawCategory {
  _id?: string;
  id?: string;
  name?: string;
  slug?: string;
  image?: string;
}

export interface CategoryStripItem {
  key: string;
  name: string;
  value: string; // comma-separated slugs when multiple DB records share a display name
  image?: string;
}

interface CategoryCarouselStripProps {
  selectedCategory: string;
  searchQuery?: string;
  onSelectCategory: (category: string) => void;
}

const isTimestampedSlug = (slug: string) => /\d{10,}$/.test(slug);

function normalizeCategoryText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .trim();
}

export const CategoryCarouselStrip: React.FC<CategoryCarouselStripProps> = ({
  selectedCategory,
  searchQuery = '',
  onSelectCategory,
}) => {
  const [items, setItems] = useState<CategoryStripItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const trackRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError(false);
    categoriesApi
      .getCategories()
      .then((res: any) => {
        if (!active) return;
        const raw: RawCategory[] = Array.isArray(res?.data) ? res.data : [];
        const grouped = new Map<string, RawCategory[]>();

        for (const cat of raw) {
          const name = (cat.name || '').trim();
          const slug = (cat.slug || cat._id || cat.id || '').trim();
          if (!name || !slug) continue;
          const norm = name.toLowerCase();
          const list = grouped.get(norm) || [];
          list.push(cat);
          grouped.set(norm, list);
        }

        const normalized: CategoryStripItem[] = [];
        for (const [, group] of grouped) {
          // Prefer clean slug & image from the newer record if duplicates exist
          const sorted = [...group].sort((a, b) => {
            const aOld = isTimestampedSlug(a.slug || '') ? 1 : 0;
            const bOld = isTimestampedSlug(b.slug || '') ? 1 : 0;
            return aOld - bOld;
          });
          const primary = sorted[0];
          const slugs = Array.from(
            new Set(sorted.map((c) => (c.slug || c._id || c.id || '').trim()).filter(Boolean))
          );
          const image = sorted.find((c) => c.image)?.image;
          normalized.push({
            key: primary._id || primary.id || slugs[0],
            name: (primary.name || '').trim(),
            value: slugs.join(','),
            image,
          });
        }

        setItems(normalized);
      })
      .catch(() => {
        if (active) {
          setItems([]);
          setLoadError(true);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [retryCount]);

  const normQuery = normalizeCategoryText(searchQuery);
  const hasExplicitCategory = Boolean(selectedCategory && selectedCategory !== 'all');
  const matchedQueryItem =
    !hasExplicitCategory && normQuery
      ? items.find((it) => normalizeCategoryText(it.name) === normQuery) ||
        items.find((it) => normalizeCategoryText(it.name).startsWith(normQuery)) ||
        items.find((it) => normalizeCategoryText(it.name).includes(normQuery)) ||
        null
      : null;

  useEffect(() => {
    const activeItem =
      items.find((it) => {
        if (hasExplicitCategory) {
          const selectedTokens = selectedCategory.split(',').map((s) => s.trim()).filter(Boolean);
          const valueTokens = it.value.split(',').map((s) => s.trim()).filter(Boolean);
          return valueTokens.some((t) => selectedTokens.includes(t));
        }
        return matchedQueryItem ? it.key === matchedQueryItem.key : false;
      }) || null;

    if (activeItem) {
      itemRefs.current[activeItem.key]?.scrollIntoView?.({
        behavior: 'smooth',
        inline: 'center',
        block: 'nearest',
      });
    }
  }, [items, selectedCategory, hasExplicitCategory, matchedQueryItem]);

  if (!loading && loadError) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-lg border border-red-500/30 bg-red-500/5 px-4 py-2.5 text-xs text-[var(--text-primary)]">
        <span>Không thể tải danh mục sản phẩm.</span>
        <button
          type="button"
          onClick={() => setRetryCount((c) => c + 1)}
          className="px-3 py-1 rounded border border-[var(--border)] bg-[var(--bg-card)] hover:border-[var(--accent)] font-medium cursor-pointer"
        >
          Thử lại
        </button>
      </div>
    );
  }

  if (!loading && items.length === 0) {
    return (
      <div className="py-2 text-xs text-[var(--text-muted)]">
        Chưa có danh mục.
      </div>
    );
  }

  const isSelected = (value: string, key?: string) => {
    if (value === 'all') {
      return !hasExplicitCategory && !matchedQueryItem;
    }
    if (!hasExplicitCategory && matchedQueryItem) {
      return key === matchedQueryItem.key;
    }
    const selectedTokens = selectedCategory.split(',').map((s) => s.trim()).filter(Boolean);
    const valueTokens = value.split(',').map((s) => s.trim()).filter(Boolean);
    return valueTokens.some((t) => selectedTokens.includes(t));
  };

  return (
    <section aria-label="Danh mục sản phẩm" className="w-full">
      <div
        ref={trackRef}
        className="flex items-start gap-5 sm:gap-7 overflow-x-auto no-scrollbar scroll-smooth py-2 px-1 touch-pan-x"
      >
        {/* All categories circle */}
        <button
          type="button"
          onClick={() => onSelectCategory('all')}
          className="group flex flex-col items-center gap-2.5 shrink-0 w-[88px] sm:w-[100px] cursor-pointer focus:outline-none"
        >
          <span
            className={`w-20 h-20 sm:w-24 sm:h-24 rounded-full bg-[var(--bg-alt)] flex items-center justify-center transition-all duration-200 ${
              isSelected('all')
                ? 'ring-1 ring-[var(--text-primary)] ring-offset-4 ring-offset-[var(--bg-page)]'
                : 'group-hover:ring-1 group-hover:ring-[var(--border)] group-hover:ring-offset-2 group-hover:ring-offset-[var(--bg-page)]'
            }`}
          >
            <LayoutGrid className="w-6 h-6 text-[var(--text-secondary)] group-hover:text-[var(--text-primary)] transition-colors" strokeWidth={1.4} />
          </span>
          <span
            className={`text-xs sm:text-[13px] text-center leading-snug line-clamp-2 transition-colors ${
              isSelected('all')
                ? 'text-[var(--text-primary)] font-medium'
                : 'text-[var(--text-secondary)] group-hover:text-[var(--text-primary)]'
            }`}
          >
            Tất cả
          </span>
        </button>

        {loading
          ? Array.from({ length: 8 }).map((_, idx) => (
              <div key={idx} className="flex flex-col items-center gap-2.5 shrink-0 w-[88px] sm:w-[100px] animate-pulse">
                <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-full bg-[var(--bg-alt)]" />
                <div className="h-3 w-14 rounded bg-[var(--bg-alt)]" />
              </div>
            ))
          : items.map((item) => {
              const active = isSelected(item.value, item.key);
              return (
                <button
                  key={item.key}
                  ref={(el) => {
                    itemRefs.current[item.key] = el;
                  }}
                  type="button"
                  onClick={() => onSelectCategory(active ? 'all' : item.value)}
                  className="group flex flex-col items-center gap-2.5 shrink-0 w-[88px] sm:w-[100px] cursor-pointer focus:outline-none"
                >
                  <span
                    className={`w-20 h-20 sm:w-24 sm:h-24 rounded-full bg-[var(--bg-alt)] overflow-hidden flex items-center justify-center transition-all duration-200 ${
                      active
                        ? 'ring-1 ring-[var(--text-primary)] ring-offset-4 ring-offset-[var(--bg-page)]'
                        : 'group-hover:ring-1 group-hover:ring-[var(--border)] group-hover:ring-offset-2 group-hover:ring-offset-[var(--bg-page)]'
                    }`}
                  >
                    {item.image ? (
                      <img
                        src={item.image}
                        alt={item.name}
                        loading="lazy"
                        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    ) : (
                      <span className="font-serif text-lg text-[var(--text-muted)]">
                        {item.name.charAt(0).toUpperCase()}
                      </span>
                    )}
                  </span>
                  <span
                    className={`text-xs sm:text-[13px] text-center leading-snug line-clamp-2 transition-colors ${
                      active
                        ? 'text-[var(--text-primary)] font-medium'
                        : 'text-[var(--text-secondary)] group-hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {item.name}
                  </span>
                </button>
              );
            })}
      </div>
    </section>
  );
};
