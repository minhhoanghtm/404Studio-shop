import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Bookmark,
  BookmarkCheck,
  ChevronLeft,
  ChevronRight,
  Clock,
  Loader2,
  Plus,
  RefreshCw,
} from 'lucide-react';
import { journalApi } from '@/shared/api';
import type { JournalArticle } from '@/shared/types';
import { useAuthStore } from '@/shared/stores/useAuthStore';
import { useToastStore } from '@/shared/stores/useToastStore';
import {
  getLocalJournalBookmarks,
  setLocalJournalBookmarks,
  toggleLocalJournalBookmark,
} from '@/shared/utils/journalBookmarks';
import { JournalCard } from './components/JournalCard';
import { CURATED_JOURNAL_ARTICLES } from './data/curatedArticles';
import './Journal.css';

const PAGE_SIZE = 6;

function normalizeArticle(raw: any): JournalArticle {
  return {
    ...raw,
    id: String(raw._id || raw.id || raw.slug),
    _id: raw._id ? String(raw._id) : undefined,
    sections: Array.isArray(raw.sections) ? raw.sections : [],
  };
}

function getErrMsg(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

export const JournalPage: React.FC = () => {
  const authenticated = useAuthStore((s) => s.isAuthenticated);
  const addToast = useToastStore((s) => s.addToast);

  // Catalog & Featured state
  const [featuredList, setFeaturedList] = useState<JournalArticle[]>([]);
  const [featuredIndex, setFeaturedIndex] = useState(0);
  const [articles, setArticles] = useState<JournalArticle[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [activeCategory, setActiveCategory] = useState<string>('all');

  // Pagination & Loading/Error states
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const [filtering, setFiltering] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  // Bookmark state
  const [savedIds, setSavedIds] = useState<string[]>(() => getLocalJournalBookmarks());
  const savedSet = useMemo(() => new Set(savedIds), [savedIds]);

  const activeCategoryRef = useRef(activeCategory);
  activeCategoryRef.current = activeCategory;

  // Dynamic SEO metadata for Atelier Journal landing
  useEffect(() => {
    const prevTitle = document.title;
    document.title = 'Tạp chí chuyên đề | Atelier Journal – Atelier Vérité';

    let metaDesc = document.querySelector<HTMLMetaElement>('meta[name="description"]');
    const createdMeta = !metaDesc;
    const prevDesc = metaDesc?.getAttribute('content') || '';
    if (!metaDesc) {
      metaDesc = document.createElement('meta');
      metaDesc.name = 'description';
      document.head.appendChild(metaDesc);
    }
    metaDesc.setAttribute(
      'content',
      'Câu chuyện về thời trang, phong cách và những giá trị thẩm mỹ bền vững tại Atelier Vérité.'
    );

    return () => {
      document.title = prevTitle;
      if (createdMeta && metaDesc) {
        metaDesc.remove();
      } else if (metaDesc) {
        metaDesc.setAttribute('content', prevDesc);
      }
    };
  }, []);

  // Load bookmarks when authenticated
  useEffect(() => {
    if (!authenticated) {
      setSavedIds(getLocalJournalBookmarks());
      return;
    }
    let active = true;
    journalApi
      .getBookmarks()
      .then((res) => {
        if (!active) return;
        const ids = Array.isArray(res?.data) ? res.data.map(String) : [];
        setSavedIds(ids);
        setLocalJournalBookmarks(ids);
      })
      .catch(() => {
        if (active) setSavedIds(getLocalJournalBookmarks());
      });
    return () => {
      active = false;
    };
  }, [authenticated]);

  // Fetch initial page or category change
  useEffect(() => {
    let active = true;
    const isInitial = reloadTick === 0 && articles.length === 0 && activeCategory === 'all';
    if (isInitial) setInitialLoading(true);
    else setFiltering(true);
    setErrorMsg(null);

    journalApi
      .getArticlesPaginated({ page: 1, limit: PAGE_SIZE, category: activeCategory })
      .then((res) => {
        if (!active) return;
        const payload = res?.data;
        const rawArticles = Array.isArray(payload?.articles) ? payload.articles : [];
        const normalized = rawArticles.map(normalizeArticle);

        if (normalized.length === 0) {
          const curated =
            activeCategory === 'all'
              ? CURATED_JOURNAL_ARTICLES
              : CURATED_JOURNAL_ARTICLES.filter((a) => a.category === activeCategory);
          setArticles(curated);
          setPage(1);
          setHasMore(false);
          setCategories(Array.from(new Set(CURATED_JOURNAL_ARTICLES.map((a) => a.category))));
          if (activeCategory === 'all') {
            setFeaturedList(CURATED_JOURNAL_ARTICLES.filter((a) => a.is_featured));
            setFeaturedIndex(0);
          }
          return;
        }

        setArticles(normalized);
        setPage(payload?.pagination?.page ?? 1);
        setHasMore(Boolean(payload?.pagination?.hasMore));

        if (Array.isArray(payload?.categories) && payload.categories.length > 0) {
          setCategories(payload.categories);
        }

        if (activeCategory === 'all' && Array.isArray(payload?.featured)) {
          setFeaturedList(payload.featured.map(normalizeArticle));
          setFeaturedIndex(0);
        }
      })
      .catch((err) => {
        if (!active) return;
        setErrorMsg(getErrMsg(err, 'Chưa tải được danh sách bài viết lúc này. Vui lòng thử lại.'));
      })
      .finally(() => {
        if (!active) return;
        setInitialLoading(false);
        setFiltering(false);
      });

    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCategory, reloadTick]);

  // Auto-advance featured carousel gently when there are multiple featured articles
  useEffect(() => {
    if (featuredList.length <= 1) return;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }
    const timer = window.setInterval(() => {
      setFeaturedIndex((curr) => (curr + 1) % featuredList.length);
    }, 7500);
    return () => window.clearInterval(timer);
  }, [featuredList.length]);

  const handleCategoryChange = (nextCategory: string) => {
    if (nextCategory === activeCategory) return;
    setActiveCategory(nextCategory);
  };

  const handleLoadMore = async () => {
    if (loadingMore || !hasMore) return;
    const nextPage = page + 1;
    setLoadingMore(true);
    try {
      const res = await journalApi.getArticlesPaginated({
        page: nextPage,
        limit: PAGE_SIZE,
        category: activeCategoryRef.current,
      });
      const payload = res?.data;
      const incoming = (Array.isArray(payload?.articles) ? payload.articles : []).map(normalizeArticle);
      setArticles((prev) => {
        const seen = new Set(prev.map((a) => a.id));
        const unique = incoming.filter((a) => !seen.has(a.id));
        return [...prev, ...unique];
      });
      setPage(payload?.pagination?.page ?? nextPage);
      setHasMore(Boolean(payload?.pagination?.hasMore));
    } catch (err) {
      addToast(getErrMsg(err, 'Không thể tải thêm bài viết.'), 'error');
    } finally {
      setLoadingMore(false);
    }
  };

  const handleToggleSave = useCallback(
    async (article: JournalArticle) => {
      const articleId = article._id || article.id;
      if (!articleId) return;

      if (!authenticated) {
        const nowSaved = toggleLocalJournalBookmark(articleId);
        setSavedIds(getLocalJournalBookmarks());
        addToast(
          nowSaved ? 'Đã lưu bài viết vào danh sách đọc.' : 'Đã bỏ lưu bài viết.',
          nowSaved ? 'success' : 'info'
        );
        return;
      }

      const wasSaved = savedSet.has(articleId);
      // Optimistic toggle
      setSavedIds((prev) =>
        wasSaved ? prev.filter((id) => id !== articleId) : [articleId, ...prev]
      );
      try {
        const res = await journalApi.toggleBookmark(articleId);
        const bookmarked = Boolean(res?.data?.bookmarked);
        addToast(
          bookmarked ? 'Đã lưu bài viết vào tài khoản.' : 'Đã bỏ lưu bài viết.',
          bookmarked ? 'success' : 'info'
        );
      } catch (err) {
        // Revert on failure
        setSavedIds((prev) =>
          wasSaved ? [articleId, ...prev] : prev.filter((id) => id !== articleId)
        );
        addToast(getErrMsg(err, 'Không thể cập nhật trạng thái lưu bài viết.'), 'error');
      }
    },
    [authenticated, savedSet, addToast]
  );

  const activeFeatured = featuredList[featuredIndex] || null;

  // Avoid duplicating the single featured item in the "all" grid only when there's >1 total item,
  // or keep all grid articles cleanly if filtered by category.
  const gridArticles = useMemo(() => {
    if (activeCategory !== 'all' || !activeFeatured) return articles;
    const filtered = articles.filter((a) => a.id !== activeFeatured.id);
    return filtered.length > 0 ? filtered : articles;
  }, [articles, activeCategory, activeFeatured]);

  return (
    <main className="min-h-screen bg-[#FDFCF9] text-[#343B35] font-sans overflow-x-clip">
      {/* ===================================================================
          PHASE 3: ATELIER JOURNAL HERO
         =================================================================== */}
      <header className="relative overflow-hidden border-b border-[#EAE5DB] bg-gradient-to-br from-[#F7F5EF] via-[#FDFCF9] to-[#DCE8DC]/55">
        <div className="mx-auto grid max-w-7xl gap-8 px-5 py-10 sm:px-8 lg:grid-cols-[1.25fr_0.9fr] lg:items-center lg:py-14">
          <div className="av-journal-fade-up space-y-4">
            <span className="inline-block rounded-full border border-[#A8BFA9]/70 bg-[#DCE8DC]/60 px-3.5 py-1 font-mono text-[11px] font-semibold uppercase tracking-[0.22em] text-[#34483B]">
              ATELIER JOURNAL
            </span>

            <h1 className="font-serif text-4xl font-light tracking-tight text-[#34483B] sm:text-5xl lg:text-6xl leading-[1.08]">
              Tạp chí chuyên đề
            </h1>

            <p className="max-w-xl text-sm sm:text-base leading-relaxed text-[#536B5B]">
              Câu chuyện về thời trang, phong cách và những giá trị thẩm mỹ bền vững.
            </p>
          </div>

          {/* Right Editorial Visual / Botanical Accent */}
          <div className="av-journal-reveal hidden sm:flex justify-end">
            <div className="relative w-full max-w-md overflow-hidden rounded-2xl border border-[#EAE5DB] bg-[#F7F5EF] p-6 shadow-[0_12px_28px_-16px_rgba(52,72,59,0.16)]">
              <div className="flex items-center justify-between border-b border-[#EAE5DB] pb-3">
                <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.22em] text-[#536B5B]">
                  XUẤT BẢN ĐỊNH KỲ
                </span>
                <span className="font-serif italic text-sm text-[#C5AD7A]">
                  Light Sage Edition
                </span>
              </div>
              <div className="mt-4 flex items-center gap-4">
                <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl border border-[#A8BFA9]/70 bg-[#DCE8DC]/55">
                  <svg
                    viewBox="0 0 48 48"
                    className="h-9 w-9 text-[#34483B]"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.4"
                    aria-hidden="true"
                  >
                    <path d="M10 38C10 20 22 10 38 10C38 26 28 38 10 38Z" />
                    <path d="M10 38C18 30 26 22 38 10" />
                  </svg>
                </div>
                <p className="font-serif text-lg leading-snug text-[#34483B]">
                  Lưu giữ tinh hoa chất liệu, đường cắt may thủ công và nhịp sống đương đại.
                </p>
              </div>
            </div>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-7xl space-y-14 px-5 py-10 sm:px-8 lg:py-12">
        {/* Initial Loading Skeleton */}
        {initialLoading && (
          <div className="space-y-10" aria-label="Đang tải tạp chí">
            <div className="h-[360px] w-full animate-pulse rounded-2xl border border-[#EAE5DB] bg-[#F7F5EF]" />
            <div className="grid grid-cols-1 gap-7 md:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3].map((n) => (
                <div
                  key={n}
                  className="h-80 animate-pulse rounded-2xl border border-[#EAE5DB] bg-[#F7F5EF]"
                />
              ))}
            </div>
          </div>
        )}

        {/* API Error State */}
        {!initialLoading && errorMsg && articles.length === 0 && (
          <div
            role="alert"
            className="rounded-2xl border border-rose-200 bg-rose-50/75 p-10 text-center space-y-3"
          >
            <AlertCircle className="mx-auto h-9 w-9 text-rose-600" aria-hidden="true" />
            <h2 className="font-serif text-2xl text-[#34483B]">Không thể tải bài viết</h2>
            <p className="text-sm text-[#536B5B]">{errorMsg}</p>
            <button
              type="button"
              onClick={() => setReloadTick((t) => t + 1)}
              className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[#34483B] px-6 font-mono text-xs font-semibold uppercase tracking-wider text-[#FDFCF9] hover:bg-[#536B5B] cursor-pointer"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>Thử lại</span>
            </button>
          </div>
        )}

        {/* ===================================================================
            PHASE 4: FEATURED ARTICLE (58-60% Image / 40-42% Content)
           =================================================================== */}
        {!initialLoading && activeFeatured && (
          <section aria-label="Khảo luận tiêu điểm" className="av-journal-reveal">
            <article
              key={activeFeatured.id}
              className="overflow-hidden rounded-2xl border border-[#EAE5DB] bg-white shadow-[0_12px_34px_-18px_rgba(52,72,59,0.18)] grid grid-cols-1 lg:grid-cols-12"
            >
              {/* Image (7 cols ~ 58.3%) */}
              <div className="relative lg:col-span-7 aspect-[16/10] lg:aspect-auto lg:min-h-[400px] overflow-hidden bg-[#F7F5EF]">
                <Link to={`/journal/${activeFeatured.slug}`} className="block h-full w-full">
                  <img
                    src={activeFeatured.coverImage}
                    alt={activeFeatured.title}
                    className="h-full w-full object-cover transition-transform duration-500 hover:scale-[1.03]"
                  />
                </Link>
                {activeFeatured.category && (
                  <span className="pointer-events-none absolute top-4 left-4 rounded-full border border-[#EAE5DB] bg-[#FDFCF9]/92 px-3.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-[#34483B]">
                    {activeFeatured.category}
                  </span>
                )}
              </div>

              {/* Content (5 cols ~ 41.7%) */}
              <div className="av-journal-fade-up lg:col-span-5 flex flex-col justify-between p-6 sm:p-8 lg:p-10 space-y-6">
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.2em] text-[#536B5B]">
                      KHẢO LUẬN TIÊU ĐIỂM
                    </span>
                    {activeFeatured.readTime && (
                      <span className="inline-flex items-center gap-1.5 font-mono text-xs text-[#536B5B]">
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{activeFeatured.readTime}</span>
                      </span>
                    )}
                  </div>

                  <h2 className="font-serif text-2xl sm:text-3xl lg:text-[34px] font-medium leading-[1.2] text-[#34483B]">
                    <Link
                      to={`/journal/${activeFeatured.slug}`}
                      className="hover:text-[#536B5B] transition-colors"
                    >
                      {activeFeatured.title}
                    </Link>
                  </h2>

                  {activeFeatured.excerpt && (
                    <p className="text-sm leading-relaxed text-[#343B35]/85">
                      {activeFeatured.excerpt}
                    </p>
                  )}
                </div>

                <div className="space-y-5 pt-2 border-t border-[#EAE5DB]">
                  <div className="flex flex-wrap items-center gap-3">
                    <Link
                      to={`/journal/${activeFeatured.slug}`}
                      className="group inline-flex min-h-11 items-center gap-2 rounded-full bg-[#34483B] px-6 font-mono text-xs font-semibold uppercase tracking-[0.14em] text-[#FDFCF9] transition-colors hover:bg-[#536B5B]"
                    >
                      <span>ĐỌC TOÀN VĂN KHẢO LUẬN</span>
                      <ArrowRight
                        className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1"
                        aria-hidden="true"
                      />
                    </Link>

                    <button
                      type="button"
                      onClick={() => void handleToggleSave(activeFeatured)}
                      aria-pressed={savedSet.has(activeFeatured._id || activeFeatured.id)}
                      className={`inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-xs font-medium transition-colors cursor-pointer ${
                        savedSet.has(activeFeatured._id || activeFeatured.id)
                          ? 'border-[#34483B] bg-[#DCE8DC]/70 text-[#34483B]'
                          : 'border-[#EAE5DB] bg-[#FDFCF9] text-[#34483B] hover:border-[#A8BFA9]'
                      }`}
                    >
                      {savedSet.has(activeFeatured._id || activeFeatured.id) ? (
                        <BookmarkCheck className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Bookmark className="h-4 w-4" aria-hidden="true" />
                      )}
                      <span>
                        {savedSet.has(activeFeatured._id || activeFeatured.id)
                          ? 'Đã lưu'
                          : 'Lưu bài viết'}
                      </span>
                    </button>
                  </div>

                  {/* Carousel Navigation — ONLY rendered when > 1 featured article */}
                  {featuredList.length > 1 && (
                    <div className="flex items-center justify-between pt-2">
                      <span className="font-mono text-xs font-semibold tracking-wider text-[#536B5B] tabular-nums">
                        {String(featuredIndex + 1).padStart(2, '0')} /{' '}
                        {String(featuredList.length).padStart(2, '0')}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          aria-label="Bài tiêu điểm trước"
                          onClick={() =>
                            setFeaturedIndex(
                              (curr) => (curr - 1 + featuredList.length) % featuredList.length
                            )
                          }
                          className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#EAE5DB] bg-[#FDFCF9] text-[#34483B] hover:border-[#536B5B] hover:bg-[#DCE8DC]/50 cursor-pointer"
                        >
                          <ChevronLeft className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          aria-label="Bài tiêu điểm tiếp theo"
                          onClick={() =>
                            setFeaturedIndex((curr) => (curr + 1) % featuredList.length)
                          }
                          className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[#EAE5DB] bg-[#FDFCF9] text-[#34483B] hover:border-[#536B5B] hover:bg-[#DCE8DC]/50 cursor-pointer"
                        >
                          <ChevronRight className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </article>
          </section>
        )}

        {/* ===================================================================
            PHASE 5 & 6: LATEST ARTICLES + CATEGORY FILTER
           =================================================================== */}
        {!initialLoading && !errorMsg && (
          <section aria-labelledby="latest-articles-heading" className="space-y-8">
            <div className="flex flex-col gap-4 border-b border-[#EAE5DB] pb-5 md:flex-row md:items-end md:justify-between">
              <h2
                id="latest-articles-heading"
                className="font-serif text-3xl sm:text-4xl font-light text-[#34483B]"
              >
                Bài viết mới nhất
              </h2>

              {/* Category Filter Pills (Only real DB categories) */}
              <div
                role="tablist"
                aria-label="Lọc bài viết theo chuyên mục"
                className="flex gap-2 overflow-x-auto pb-1 no-scrollbar"
              >
                {['all', ...categories].map((cat) => {
                  const isActive = activeCategory === cat;
                  const label = cat === 'all' ? 'Tất cả' : cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => handleCategoryChange(cat)}
                      className={`shrink-0 rounded-full border px-4 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                        isActive
                          ? 'border-[#34483B] bg-[#536B5B] text-[#FDFCF9]'
                          : 'border-[#EAE5DB] bg-[#FDFCF9] text-[#34483B] hover:border-[#A8BFA9] hover:bg-[#DCE8DC]/60'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Category Filtering Skeleton */}
            {filtering && (
              <div className="grid grid-cols-1 gap-7 md:grid-cols-2 lg:grid-cols-3">
                {[1, 2, 3].map((n) => (
                  <div
                    key={n}
                    className="h-80 animate-pulse rounded-2xl border border-[#EAE5DB] bg-[#F7F5EF]"
                  />
                ))}
              </div>
            )}

            {/* Empty State */}
            {!filtering && gridArticles.length === 0 && (
              <div className="rounded-2xl border border-dashed border-[#A8BFA9] bg-[#F7F5EF]/70 p-12 text-center space-y-3">
                <p className="font-serif text-2xl text-[#34483B]">
                  Chưa có bài viết nào trong chuyên mục này.
                </p>
                {activeCategory !== 'all' && (
                  <button
                    type="button"
                    onClick={() => setActiveCategory('all')}
                    className="inline-flex min-h-10 items-center rounded-full border border-[#34483B] px-5 text-xs font-mono uppercase tracking-wider text-[#34483B] hover:bg-[#34483B] hover:text-white cursor-pointer"
                  >
                    Xem tất cả bài viết
                  </button>
                )}
              </div>
            )}

            {/* 3-Column Editorial Article Grid */}
            {!filtering && gridArticles.length > 0 && (
              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 lg:gap-7">
                {gridArticles.map((art, idx) => {
                  const key = art._id || art.id || art.slug;
                  return (
                    <JournalCard
                      key={key}
                      article={art}
                      isSaved={savedSet.has(key)}
                      onToggleSave={(target) => void handleToggleSave(target)}
                      staggerIndex={idx}
                    />
                  );
                })}
              </div>
            )}

            {/* Load More Button */}
            {!filtering && hasMore && (
              <div className="flex justify-center pt-4">
                <button
                  type="button"
                  disabled={loadingMore}
                  onClick={() => void handleLoadMore()}
                  className="inline-flex min-h-12 w-full sm:w-auto items-center justify-center gap-2 rounded-full border border-[#34483B] bg-[#FDFCF9] px-8 font-mono text-xs font-semibold uppercase tracking-[0.16em] text-[#34483B] transition-colors hover:bg-[#34483B] hover:text-[#FDFCF9] disabled:opacity-60 cursor-pointer"
                >
                  {loadingMore ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      <span>ĐANG TẢI THÊM…</span>
                    </>
                  ) : (
                    <>
                      <span>XEM THÊM BÀI VIẾT</span>
                      <Plus className="h-4 w-4" aria-hidden="true" />
                    </>
                  )}
                </button>
              </div>
            )}
          </section>
        )}
      </div>
    </main>
  );
};
