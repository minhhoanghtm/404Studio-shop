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
    <div className="w-full bg-[var(--bg)] text-[var(--text)] min-h-screen py-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto space-y-16">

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
              <CollectionCard key={col.id || (col as { _id?: string })._id || index} collection={col} index={index} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
