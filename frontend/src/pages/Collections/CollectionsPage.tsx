import React, { useEffect, useState } from 'react';
import { collectionsApi } from '@/shared/api';
import { Collection } from '@/shared/types';
import { CollectionCard } from './components/CollectionCard';
import { Sparkles } from 'lucide-react';

export const CollectionsPage: React.FC = () => {
  const [collections, setCollections] = useState<Collection[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    collectionsApi
      .getCollections()
      .then((res: any) => {
        if (!active) return;
        const list = Array.isArray(res?.data) ? res.data : res?.data?.collections || res?.collections || [];
        setCollections(Array.isArray(list) ? list : []);
      })
      .catch(() => {
        if (!active) return;
        setCollections([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="w-full bg-[var(--bg)] text-[var(--text)] min-h-screen py-16 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto space-y-20">
        {/* Editorial Heading */}
        <div className="text-center max-w-3xl mx-auto space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-[var(--accent)]/30 text-[var(--accent)] text-[10px] uppercase tracking-widest bg-[var(--accent)]/10">
            <Sparkles className="w-3 h-3" /> Hồ sơ lưu trữ Runway
          </div>
          <h1 className="font-display text-4xl sm:text-6xl text-[var(--text)] tracking-wide">
            Bộ sưu tập & Trình diễn Runway
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-muted)] leading-relaxed font-sans font-light">
            Mỗi bộ sưu tập là một công trình nghiên cứu thực nghiệm về hình học cấu trúc, nguồn gốc nguyên liệu thô và khoảng trống không gian. Khám phá các sổ phối đồ lưu trữ và sàn diễn thời trang qua từng mùa.
          </p>
        </div>

        {/* Collections Stack */}
        {loading ? (
          <div className="space-y-12">
            {[0, 1].map((idx) => (
              <div key={idx} className="h-96 rounded-2xl bg-[var(--surface)] animate-pulse border border-[var(--border)]" />
            ))}
          </div>
        ) : (
          <div className="space-y-24">
            {collections.map((col, index) => (
              <CollectionCard key={col.id} collection={col} index={index} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
