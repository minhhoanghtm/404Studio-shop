import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Bookmark, BookmarkCheck, Clock } from 'lucide-react';
import type { JournalArticle } from '@/shared/types';

interface JournalCardProps {
  article: JournalArticle;
  isSaved?: boolean;
  onToggleSave?: (article: JournalArticle) => void;
  staggerIndex?: number;
}

export const JournalCard: React.FC<JournalCardProps> = ({
  article,
  isSaved = false,
  onToggleSave,
  staggerIndex = 0,
}) => {
  const [imgError, setImgError] = useState(false);
  const articleId = article._id || article.id || article.slug;
  const hasValidImg = Boolean(article.coverImage) && !imgError;

  return (
    <article
      style={{ animationDelay: `${Math.min(staggerIndex, 8) * 75}ms` }}
      className="av-journal-card av-journal-card-stagger group flex flex-col overflow-hidden rounded-2xl border border-[#EAE5DB] bg-[#FDFCF9] shadow-[0_6px_22px_-16px_rgba(52,72,59,0.14)] hover:border-[#A8BFA9] hover:shadow-[0_14px_30px_-16px_rgba(52,72,59,0.22)]"
    >
      {/* Image Container (3:2 ratio) */}
      <div className="av-cover-frame relative aspect-[3/2] w-full overflow-hidden bg-[#F7F5EF]">
        <Link to={`/journal/${article.slug}`} className="block h-full w-full">
          {hasValidImg ? (
            <img
              src={article.coverImage}
              alt={article.title}
              loading="lazy"
              decoding="async"
              onError={() => setImgError(true)}
              className="av-cover-media av-journal-card-img h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#F7F5EF] to-[#DCE8DC]/70 p-6 text-center">
              <span className="font-mono text-[10px] uppercase tracking-[0.25em] text-[#536B5B]">
                ATELIER VÉRITÉ
              </span>
              <span className="mt-1 font-serif text-lg text-[#34483B] line-clamp-1">
                {article.category || 'Tạp chí'}
              </span>
            </div>
          )}
        </Link>

        {/* Category Badge */}
        {article.category && (
          <div className="pointer-events-none absolute top-3 left-3 z-10">
            <span className="inline-block rounded-full border border-[#EAE5DB] bg-[#FDFCF9]/92 px-3 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[#34483B] backdrop-blur-sm">
              {article.category}
            </span>
          </div>
        )}

        {/* Bookmark Button (isolated click so it doesn't navigate) */}
        {onToggleSave && (
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onToggleSave(article);
            }}
            aria-label={isSaved ? `Bỏ lưu bài ${article.title}` : `Lưu bài ${article.title}`}
            aria-pressed={isSaved}
            title={isSaved ? 'Đã lưu bài viết' : 'Lưu bài viết'}
            data-testid={`bookmark-btn-${articleId}`}
            className={`absolute top-3 right-3 z-10 inline-flex h-9 w-9 items-center justify-center rounded-full border backdrop-blur-sm transition-colors cursor-pointer ${
              isSaved
                ? 'border-[#34483B] bg-[#34483B] text-[#FDFCF9]'
                : 'border-[#EAE5DB] bg-[#FDFCF9]/92 text-[#34483B] hover:border-[#536B5B] hover:bg-[#DCE8DC]'
            }`}
          >
            {isSaved ? (
              <BookmarkCheck className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Bookmark className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        )}
      </div>

      {/* Content */}
      <div className="flex flex-1 flex-col justify-between p-5 sm:p-6 space-y-4">
        <div className="space-y-3">
          {(article.date || article.readTime) && (
            <div className="flex flex-wrap items-center gap-2.5 text-[11px] font-mono text-[#536B5B]">
              {article.date && <span>{article.date}</span>}
              {article.date && article.readTime && <span aria-hidden="true">•</span>}
              {article.readTime && (
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3 w-3 text-[#536B5B]" aria-hidden="true" />
                  <span>{article.readTime}</span>
                </span>
              )}
            </div>
          )}

          <h3 className="font-serif text-xl sm:text-[22px] font-medium leading-snug text-[#34483B] transition-colors group-hover:text-[#536B5B]">
            <Link to={`/journal/${article.slug}`} className="hover:underline underline-offset-4">
              {article.title}
            </Link>
          </h3>

          {article.excerpt && (
            <p className="text-xs sm:text-sm leading-relaxed text-[#343B35]/80 line-clamp-3">
              {article.excerpt}
            </p>
          )}
        </div>

        <div className="pt-2 border-t border-[#EAE5DB]/80">
          <Link
            to={`/journal/${article.slug}`}
            className="inline-flex items-center gap-2 font-mono text-xs font-semibold uppercase tracking-[0.14em] text-[#34483B] transition-colors group-hover:text-[#536B5B]"
          >
            <span>ĐỌC BÀI KHẢO LUẬN</span>
            <ArrowRight
              className="h-3.5 w-3.5 transition-transform duration-300 group-hover:translate-x-1"
              aria-hidden="true"
            />
          </Link>
        </div>
      </div>
    </article>
  );
};
