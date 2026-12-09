import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  ArrowLeft,
  Bookmark,
  BookmarkCheck,
  Calendar,
  Check,
  ChevronRight,
  Clock,
  Link2,
  Share2,
  User,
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

function normalizeArticle(raw: any): JournalArticle {
  return {
    ...raw,
    id: String(raw._id || raw.id || raw.slug),
    _id: raw._id ? String(raw._id) : undefined,
    sections: Array.isArray(raw.sections) ? raw.sections : [],
    relatedArticles: Array.isArray(raw.relatedArticles)
      ? raw.relatedArticles.map(normalizeArticle)
      : [],
  };
}

export const JournalDetailPage: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const authenticated = useAuthStore((s) => s.isAuthenticated);
  const addToast = useToastStore((s) => s.addToast);

  const [article, setArticle] = useState<JournalArticle | null>(null);
  const [loading, setLoading] = useState(true);
  const [coverError, setCoverError] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [readProgress, setReadProgress] = useState(0);
  const [savedIds, setSavedIds] = useState<string[]>(() => getLocalJournalBookmarks());
  const articleBodyRef = useRef<HTMLDivElement>(null);

  const savedSet = useMemo(() => new Set(savedIds), [savedIds]);

  // Load article + related articles
  useEffect(() => {
    let active = true;
    setLoading(true);
    setCoverError(false);
    setReadProgress(0);

    journalApi
      .getArticleBySlug(slug || '', true)
      .then((res: any) => {
        if (!active) return;
        const doc = res?.data?.article || res?.data || res?.article || null;
        if (doc) {
          setArticle(normalizeArticle(doc));
          return;
        }
        const curated = CURATED_JOURNAL_ARTICLES.find((a) => a.slug === slug) || null;
        if (curated) {
          const related = CURATED_JOURNAL_ARTICLES.filter((a) => a.slug !== slug).slice(0, 3);
          setArticle({ ...curated, relatedArticles: related });
        } else {
          setArticle(null);
        }
      })
      .catch(() => {
        if (!active) return;
        const curated = CURATED_JOURNAL_ARTICLES.find((a) => a.slug === slug) || null;
        if (curated) {
          const related = CURATED_JOURNAL_ARTICLES.filter((a) => a.slug !== slug).slice(0, 3);
          setArticle({ ...curated, relatedArticles: related });
        } else {
          setArticle(null);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [slug]);

  // Load bookmarks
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

  // Reading Progress Bar scroll tracker
  useEffect(() => {
    if (!article) return;
    const handleScroll = () => {
      const docEl = document.documentElement;
      const scrollTop = window.scrollY || docEl.scrollTop || 0;
      const maxScroll = Math.max(1, docEl.scrollHeight - window.innerHeight);
      const pct = Math.min(100, Math.max(0, Math.round((scrollTop / maxScroll) * 100)));
      setReadProgress(pct);
    };
    handleScroll();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, [article]);

  // Dynamic SEO Metadata & JSON-LD BlogPosting + BreadcrumbList
  useEffect(() => {
    if (!article) return;
    const prevTitle = document.title;
    document.title = `${article.seoTitle || article.title} | Atelier Journal`;

    const setOrUpdateMeta = (selector: string, attrs: Record<string, string>) => {
      let el = document.head.querySelector<HTMLMetaElement>(selector);
      const created = !el;
      const prev = el?.getAttribute('content') || '';
      if (!el) {
        el = document.createElement('meta');
        Object.entries(attrs).forEach(([k, v]) => {
          if (k !== 'content') el!.setAttribute(k, v);
        });
        document.head.appendChild(el);
      }
      el.setAttribute('content', attrs.content);
      return () => {
        if (created) el?.remove();
        else el?.setAttribute('content', prev);
      };
    };

    const cleanupDesc = setOrUpdateMeta('meta[name="description"]', {
      name: 'description',
      content: article.metaDescription || article.excerpt || article.title,
    });
    const cleanupOgImg = article.coverImage
      ? setOrUpdateMeta('meta[property="og:image"]', {
          property: 'og:image',
          content: article.coverImage,
        })
      : () => {};

    let canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    const createdCanonical = !canonical;
    const prevHref = canonical?.getAttribute('href') || '';
    if (!canonical) {
      canonical = document.createElement('link');
      canonical.rel = 'canonical';
      document.head.appendChild(canonical);
    }
    canonical.href = `${window.location.origin}/journal/${article.slug}`;

    const ldScript = document.createElement('script');
    ldScript.type = 'application/ld+json';
    ldScript.text = JSON.stringify([
      {
        '@context': 'https://schema.org',
        '@type': 'BlogPosting',
        headline: article.title,
        description: article.metaDescription || article.excerpt,
        image: article.coverImage ? [article.coverImage] : [],
        author: { '@type': 'Person', name: article.author || 'Atelier Vérité' },
        datePublished: article.date || undefined,
      },
      {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Trang chủ', item: window.location.origin },
          { '@type': 'ListItem', position: 2, name: 'Tạp chí chuyên đề', item: `${window.location.origin}/journal` },
          { '@type': 'ListItem', position: 3, name: article.title, item: `${window.location.origin}/journal/${article.slug}` },
        ],
      },
    ]);
    document.head.appendChild(ldScript);

    return () => {
      document.title = prevTitle;
      cleanupDesc();
      cleanupOgImg();
      if (createdCanonical) canonical?.remove();
      else if (canonical) canonical.href = prevHref;
      ldScript.remove();
    };
  }, [article]);

  const handleToggleSave = useCallback(
    async (target: JournalArticle) => {
      const articleId = target._id || target.id;
      if (!articleId) return;

      if (!authenticated) {
        const saved = toggleLocalJournalBookmark(articleId);
        setSavedIds(getLocalJournalBookmarks());
        addToast(saved ? 'Đã lưu bài viết vào danh sách đọc.' : 'Đã bỏ lưu bài viết.', saved ? 'success' : 'info');
        return;
      }

      const wasSaved = savedSet.has(articleId);
      setSavedIds((prev) =>
        wasSaved ? prev.filter((id) => id !== articleId) : [articleId, ...prev]
      );
      try {
        const res = await journalApi.toggleBookmark(articleId);
        const bookmarked = Boolean(res?.data?.bookmarked);
        addToast(bookmarked ? 'Đã lưu bài viết vào tài khoản.' : 'Đã bỏ lưu bài viết.', bookmarked ? 'success' : 'info');
      } catch {
        setSavedIds((prev) =>
          wasSaved ? [articleId, ...prev] : prev.filter((id) => id !== articleId)
        );
        addToast('Không thể cập nhật trạng thái lưu bài viết.', 'error');
      }
    },
    [authenticated, savedSet, addToast]
  );

  const handleCopyLink = async () => {
    const url = window.location.href;
    try {
      await navigator.clipboard?.writeText(url);
      setCopiedLink(true);
      addToast('Đã sao chép liên kết bài viết.', 'success');
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      addToast('Không thể sao chép liên kết tự động.', 'error');
    }
  };

  const handleShare = async () => {
    if (!article) return;
    if (navigator.share) {
      try {
        await navigator.share({
          title: article.title,
          text: article.excerpt,
          url: window.location.href,
        });
        return;
      } catch {
        // User cancelled or fallback to copy
      }
    }
    await handleCopyLink();
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FDFCF9] py-16 px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-4xl space-y-6">
          <div className="h-5 w-48 animate-pulse rounded bg-[#F7F5EF]" />
          <div className="h-14 w-3/4 animate-pulse rounded bg-[#F7F5EF]" />
          <div className="aspect-[16/9] w-full animate-pulse rounded-2xl bg-[#F7F5EF]" />
          <div className="h-40 w-full animate-pulse rounded-2xl bg-[#F7F5EF]" />
        </div>
      </div>
    );
  }

  if (!article) {
    return (
      <main className="min-h-screen bg-[#FDFCF9] text-[#343B35] flex flex-col items-center justify-center px-4 text-center space-y-4">
        <p className="font-serif text-3xl text-[#34483B]">Không tìm thấy bài viết.</p>
        <p className="text-sm text-[#536B5B]">
          Bài viết bạn đang tìm có thể đã được ẩn hoặc không còn tồn tại.
        </p>
        <Link
          to="/journal"
          className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[#34483B] px-6 font-mono text-xs font-semibold uppercase tracking-wider text-[#FDFCF9] hover:bg-[#536B5B]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Trở lại Tạp chí chuyên đề</span>
        </Link>
      </main>
    );
  }

  const currentId = article._id || article.id;
  const isSaved = savedSet.has(currentId);

  return (
    <main className="min-h-screen bg-[#FDFCF9] text-[#343B35] font-sans overflow-x-clip">
      {/* Reading Progress Bar */}
      <div
        role="progressbar"
        aria-label="Tiến độ đọc bài viết"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={readProgress}
        className="fixed inset-x-0 top-0 z-50 h-1 bg-[#EAE5DB]"
      >
        <div
          className="h-full bg-[#536B5B] transition-[width] duration-150 ease-out"
          style={{ width: `${readProgress}%` }}
        />
      </div>

      <article className="mx-auto max-w-5xl px-5 py-10 sm:px-8 lg:py-14 space-y-10">
        {/* Breadcrumb */}
        <nav aria-label="Đường dẫn bài viết" className="flex flex-wrap items-center gap-2 text-xs text-[#536B5B]">
          <Link to="/" className="hover:text-[#34483B] hover:underline">
            Trang chủ
          </Link>
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          <Link to="/journal" className="hover:text-[#34483B] hover:underline">
            Tạp chí chuyên đề
          </Link>
          {article.category && (
            <>
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="font-medium text-[#34483B]">{article.category}</span>
            </>
          )}
        </nav>

        {/* Back Link */}
        <div>
          <Link
            to="/journal"
            className="inline-flex items-center gap-2 font-mono text-xs font-semibold uppercase tracking-[0.16em] text-[#536B5B] hover:text-[#34483B]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Trở lại danh mục tạp chí</span>
          </Link>
        </div>

        {/* Article Header */}
        <header className="av-journal-fade-up space-y-5">
          {article.category && (
            <span className="inline-block rounded-full border border-[#A8BFA9]/70 bg-[#DCE8DC]/60 px-3.5 py-1 font-mono text-[11px] font-semibold uppercase tracking-[0.2em] text-[#34483B]">
              {article.category}
            </span>
          )}

          <h1 className="font-serif text-3xl sm:text-5xl lg:text-6xl font-light leading-[1.1] tracking-tight text-[#34483B]">
            {article.title}
          </h1>

          {article.excerpt && (
            <p className="max-w-3xl text-base sm:text-lg leading-relaxed text-[#536B5B]">
              {article.excerpt}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-4 border-y border-[#EAE5DB] py-4">
            <div className="flex flex-wrap items-center gap-4 text-xs text-[#536B5B]">
              {article.author && (
                <span className="inline-flex items-center gap-1.5 font-medium text-[#34483B]">
                  <User className="h-3.5 w-3.5 text-[#536B5B]" aria-hidden="true" />
                  <span>{article.author}</span>
                </span>
              )}
              {article.date && (
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5 text-[#536B5B]" aria-hidden="true" />
                  <span>{article.date}</span>
                </span>
              )}
              {article.readTime && (
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5 text-[#536B5B]" aria-hidden="true" />
                  <span>{article.readTime}</span>
                </span>
              )}
            </div>

            {/* Share, Copy Link & Bookmark Actions */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleShare()}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-[#EAE5DB] bg-white px-3.5 text-xs font-medium text-[#34483B] hover:border-[#A8BFA9] cursor-pointer"
              >
                <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Chia sẻ</span>
              </button>

              <button
                type="button"
                onClick={() => void handleCopyLink()}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-[#EAE5DB] bg-white px-3.5 text-xs font-medium text-[#34483B] hover:border-[#A8BFA9] cursor-pointer"
              >
                {copiedLink ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                    <span>Đã sao chép</span>
                  </>
                ) : (
                  <>
                    <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Sao chép liên kết</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => void handleToggleSave(article)}
                aria-pressed={isSaved}
                className={`inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3.5 text-xs font-medium transition-colors cursor-pointer ${
                  isSaved
                    ? 'border-[#34483B] bg-[#DCE8DC]/75 text-[#34483B]'
                    : 'border-[#EAE5DB] bg-white text-[#34483B] hover:border-[#A8BFA9]'
                }`}
              >
                {isSaved ? (
                  <BookmarkCheck className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>{isSaved ? 'Đã lưu' : 'Lưu bài'}</span>
              </button>
            </div>
          </div>
        </header>

        {/* Cover Image */}
        {article.coverImage && !coverError && (
          <div className="av-journal-reveal aspect-[16/9] overflow-hidden rounded-2xl border border-[#EAE5DB] bg-[#F7F5EF] shadow-[0_14px_34px_-18px_rgba(52,72,59,0.2)]">
            <img
              src={article.coverImage}
              alt={article.title}
              onError={() => setCoverError(true)}
              className="h-full w-full object-cover"
            />
          </div>
        )}

        {/* Article Body (680-760px ideal reading measure) */}
        <div
          ref={articleBodyRef}
          className="mx-auto max-w-[740px] space-y-8 text-[15px] sm:text-base leading-[1.82] text-[#343B35]"
        >
          {article.sections.map((sec, idx) => (
            <section key={idx} className="space-y-4">
              {sec.heading && (
                <h2 className="font-serif text-2xl sm:text-3xl font-medium text-[#34483B] pt-3">
                  {sec.heading}
                </h2>
              )}
              {sec.paragraph && <p className="whitespace-pre-line">{sec.paragraph}</p>}
              {sec.quote && (
                <blockquote className="my-6 rounded-2xl border border-[#C5AD7A]/60 bg-[#F7F5EF] p-6 font-serif text-xl italic leading-relaxed text-[#34483B]">
                  “{sec.quote}”
                </blockquote>
              )}
              {sec.image && (
                <figure className="my-6 overflow-hidden rounded-2xl border border-[#EAE5DB] bg-[#F7F5EF]">
                  <img
                    src={sec.image}
                    alt={sec.heading || article.title}
                    loading="lazy"
                    decoding="async"
                    className="aspect-[16/10] w-full object-cover"
                  />
                </figure>
              )}
            </section>
          ))}
        </div>

        {/* Bottom Navigation */}
        <div className="mx-auto max-w-[740px] flex flex-wrap items-center justify-between gap-4 border-t border-[#EAE5DB] pt-8">
          <Link
            to="/journal"
            className="inline-flex items-center gap-2 font-mono text-xs font-semibold uppercase tracking-wider text-[#34483B] hover:text-[#536B5B]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Khám phá các khảo luận khác</span>
          </Link>
          <Link
            to="/products"
            className="font-mono text-xs font-semibold uppercase tracking-wider text-[#536B5B] hover:text-[#34483B]"
          >
            Xem bộ sưu tập tại Atelier →
          </Link>
        </div>

        {/* Related Articles */}
        {Array.isArray(article.relatedArticles) && article.relatedArticles.length > 0 && (
          <section
            aria-labelledby="related-articles-heading"
            className="space-y-6 border-t border-[#EAE5DB] pt-12"
          >
            <h2
              id="related-articles-heading"
              className="font-serif text-3xl font-light text-[#34483B]"
            >
              Bài viết liên quan
            </h2>
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {article.relatedArticles.map((rel, idx) => {
                const relKey = rel._id || rel.id || rel.slug;
                return (
                  <JournalCard
                    key={relKey}
                    article={rel}
                    isSaved={savedSet.has(relKey)}
                    onToggleSave={(target) => void handleToggleSave(target)}
                    staggerIndex={idx}
                  />
                );
              })}
            </div>
          </section>
        )}
      </article>
    </main>
  );
};
