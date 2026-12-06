import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { journalApi } from '@/shared/api';
import { JournalArticle } from '@/shared/types';
import { JournalCard } from './components/JournalCard';
import { CoverImageFrame } from '@/shared/components/CoverImageFrame';
import { ArrowRight } from 'lucide-react';

export const JournalPage: React.FC = () => {
  const [articles, setArticles] = useState<JournalArticle[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    journalApi
      .getArticles()
      .then((res: any) => {
        if (!active) return;
        const list = Array.isArray(res?.data) ? res.data : res?.data?.articles || res?.articles || [];
        setArticles(Array.isArray(list) ? list : []);
      })
      .catch(() => {
        if (!active) return;
        setArticles([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const featured = articles[0];
  const others = articles.slice(1);

  return (
    <div className="w-full bg-[var(--bg)] text-[var(--text)] min-h-screen py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto space-y-12">

        {/* Featured First Article */}
        {featured && (
          <div className="border border-[var(--border)] rounded-2xl overflow-hidden bg-[var(--surface)] grid grid-cols-1 lg:grid-cols-12 gap-8 items-center shadow-xl">
            <div className="lg:col-span-7 aspect-[16/10] overflow-hidden bg-[var(--bg-alt)]">
              <Link to={`/journal/${featured.slug}`} className="block w-full h-full">
                <CoverImageFrame
                  src={featured.coverImage}
                  alt={featured.title}
                  className="w-full h-full rounded-none"
                >
                  <div
                    aria-hidden="true"
                    className="av-cover-scrim absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-transparent pointer-events-none"
                  />
                </CoverImageFrame>
              </Link>
            </div>
            <div className="lg:col-span-5 p-8 sm:p-12 space-y-6">
              <div className="flex items-center gap-3 text-[10px] font-mono uppercase tracking-widest text-[var(--accent)]">
                <span>Khảo luận Tiêu điểm</span>
                <span>•</span>
                <span>{featured.readTime}</span>
              </div>
              <h2 className="font-display text-2xl sm:text-3xl text-[var(--text)] hover:text-[var(--accent)] transition-colors leading-snug">
                <Link to={`/journal/${featured.slug}`}>
                  {featured.title}
                </Link>
              </h2>
              <p className="text-xs sm:text-sm text-[var(--text-muted)] leading-relaxed font-sans font-light">
                {featured.excerpt}
              </p>
              <div className="pt-2">
                <Link
                  to={`/journal/${featured.slug}`}
                  className="inline-flex items-center gap-2 text-xs uppercase tracking-widest text-[var(--accent)] font-semibold hover:underline"
                >
                  <span>Đọc toàn văn khảo luận</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>
          </div>
        )}

        {/* Other Articles Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 pt-8 border-t border-[var(--border)]">
          {others.map((art) => (
            <JournalCard key={art.id} article={art} />
          ))}
        </div>
      </div>
    </div>
  );
};
