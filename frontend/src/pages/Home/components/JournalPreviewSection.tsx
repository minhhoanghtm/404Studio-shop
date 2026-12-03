import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { journalApi } from '../../../shared/api';
import { JournalArticle } from '../../../shared/types';

export const JournalPreviewSection: React.FC = () => {
  const [articles, setArticles] = useState<JournalArticle[]>([]);

  useEffect(() => {
    let active = true;
    journalApi
      .getArticles()
      .then((res: any) => {
        if (!active) return;
        const list = Array.isArray(res?.data) ? res.data : res?.data?.articles || res?.articles || [];
        setArticles(Array.isArray(list) ? list.slice(0, 3) : []);
      })
      .catch(() => {
        if (active) setArticles([]);
      });
    return () => {
      active = false;
    };
  }, []);

  if (articles.length === 0) return null;

  return (
    <section className="py-24 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-12 gap-4">
        <div>
          <span className="text-[10px] font-sans font-semibold tracking-widest text-[var(--accent)] uppercase block mb-1">
            Khảo luận & Lý thuyết Thời trang
          </span>
          <h2 className="font-display text-3xl sm:text-4xl text-[var(--text-primary)] tracking-wide">
            Tạp chí Atelier Vérité
          </h2>
        </div>
        <Link
          to="/journal"
          className="group inline-flex items-center gap-2 text-xs uppercase tracking-widest text-[var(--text-secondary)] hover:text-[var(--accent)] transition-colors"
        >
          <span>Đọc tất cả bài khảo luận</span>
          <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
        </Link>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
        {articles.map((article) => (
          <article
            key={article.id}
            className="group flex flex-col space-y-4 rounded-xl overflow-hidden"
          >
            <Link
              to={`/journal/${article.slug}`}
              className="relative aspect-[16/10] overflow-hidden rounded-xl bg-[var(--bg-card)] border border-[var(--border)] block"
            >
              <img
                src={article.coverImage}
                alt={article.title}
                className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
              />
              <div className="absolute top-3 left-3">
                <span className="px-2.5 py-1 rounded bg-[var(--bg-card)]/90 backdrop-blur-md text-[10px] font-mono uppercase tracking-widest text-[var(--accent)] border border-[var(--border)] font-semibold shadow-sm">
                  {article.category}
                </span>
              </div>
            </Link>

            <div className="flex items-center gap-3 text-[11px] font-mono text-[var(--text-muted)]">
              <span>{article.date}</span>
              <span>•</span>
              <span>{article.readTime}</span>
            </div>

            <Link
              to={`/journal/${article.slug}`}
              className="font-display text-xl text-[var(--text-primary)] group-hover:text-[var(--accent)] transition-colors line-clamp-2 leading-snug"
            >
              {article.title}
            </Link>

            <p className="text-xs text-[var(--text-secondary)] font-sans line-clamp-3 font-light leading-relaxed">
              {article.excerpt}
            </p>

            <div className="pt-2">
              <Link
                to={`/journal/${article.slug}`}
                className="inline-flex items-center gap-2 text-xs uppercase tracking-widest text-[var(--accent)] hover:underline transition-colors"
              >
                <span>Đọc toàn văn khảo luận</span>
                <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-1" />
              </Link>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
};
