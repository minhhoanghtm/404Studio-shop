import React, { useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { Product } from '@/shared/types';
import { AtelierImage } from '@/shared/components/AtelierImage';

gsap.registerPlugin(ScrollTrigger);

interface HorizontalCraftGalleryProps {
  product: Product;
  galleryImages: string[];
}

interface CraftChapter {
  index: string;
  key: 'FABRIC' | 'CONSTRUCTION' | 'DETAILS' | 'INTERIOR' | 'SILHOUETTE';
  title: string;
  spec: string;
  copy: string;
  image: string;
}

/**
 * 5-Chapter Horizontal Craftsmanship Gallery (`FABRIC`, `CONSTRUCTION`, `DETAILS`, `INTERIOR`, `SILHOUETTE`).
 * Desktop (`>= 1024px`, motion allowed): GSAP ScrollTrigger pins and scrubs horizontal translation.
 * Mobile & reduced-motion: Native horizontal CSS scroll-snap swipe without forced pinning.
 */
export const HorizontalCraftGallery: React.FC<HorizontalCraftGalleryProps> = ({
  product,
  galleryImages,
}) => {
  const sectionRef = useRef<HTMLElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<ScrollTrigger | null>(null);
  const [activeIndex, setActiveIndex] = useState(0);

  const pickImage = (idx: number): string => {
    const pool = galleryImages.length > 0 ? galleryImages : [product.featuredImage];
    return pool[idx % pool.length] || product.featuredImage || '';
  };

  const chapters: CraftChapter[] = useMemo(
    () => [
      {
        index: '01',
        key: 'FABRIC',
        title: 'Kết Cấu Sợi & Bề Mặt Vải',
        spec: product.composition || 'Sợi tự nhiên tuyển chọn',
        copy:
          product.composition
            ? `Sợi dệt ${product.composition} giữ độ đầm tay và khả năng phục hồi phom tự nhiên.`
            : 'Chất liệu tự nhiên định lượng chuẩn mực tạo bề mặt trầm tĩnh và cảm giác tiếp xúc êm ái.',
        image: pickImage(0),
      },
      {
        index: '02',
        key: 'CONSTRUCTION',
        title: 'Kiến Trúc Dựng Phom Vai',
        spec: product.origin || 'ATELIER VÉRITÉ TAILORING',
        copy:
          product.details?.[0] ||
          'Cấu trúc dựng thân nhiều lớp cân bằng tỷ lệ vai sắc nét với chuyển động cơ thể.',
        image: pickImage(1),
      },
      {
        index: '03',
        key: 'DETAILS',
        title: 'Chi Tiết Khuy & Đường Khâu',
        spec: product.badge || 'HOÀN THIỆN THỦ CÔNG',
        copy:
          product.details?.[1] ||
          'Mỗi đường viền ve áo và phụ kiện khóa hoàn thiện thủ công đảm bảo độ bền vượt thời gian.',
        image: pickImage(2),
      },
      {
        index: '04',
        key: 'INTERIOR',
        title: 'Lớp Lót & Bọc Mép Trong',
        spec: Array.isArray(product.careInstructions)
          ? product.careInstructions[0] || 'LÓT THOÁNG KHÍ'
          : 'LÓT THOÁNG KHÍ',
        copy:
          product.details?.[3] ||
          product.details?.[2] ||
          'Hoàn thiện mặt trong bằng đường viền bọc mép sạch sẽ cùng lớp lót thoáng khí nhẹ nhàng.',
        image: pickImage(3),
      },
      {
        index: '05',
        key: 'SILHOUETTE',
        title: 'Phom Dáng Trong Chuyển Động',
        spec: product.subCategory || product.category.toUpperCase(),
        copy:
          product.subtitle ||
          product.description ||
          'Tổng thể tỷ lệ kiến trúc liền mạch từ cầu vai tới gấu áo.',
        image: pickImage(4),
      },
    ],
    [product, galleryImages]
  );

  useEffect(() => {
    const container = sectionRef.current;
    const track = trackRef.current;
    if (!container || !track) return;

    const ctx = gsap.context(() => {
      const mm = gsap.matchMedia();

      mm.add(
        '(min-width: 1024px) and (prefers-reduced-motion: no-preference)',
        () => {
          const getDistance = () =>
            Math.max(0, track.scrollWidth - container.clientWidth + 64);

          if (getDistance() <= 0) return;

          const tween = gsap.to(track, {
            x: () => -getDistance(),
            ease: 'none',
            scrollTrigger: {
              trigger: container,
              pin: true,
              scrub: 0.75,
              anticipatePin: 1,
              invalidateOnRefresh: true,
              end: () => `+=${getDistance()}`,
              onUpdate: (self) => {
                triggerRef.current = self;
                const idx = Math.min(
                  chapters.length - 1,
                  Math.max(0, Math.round(self.progress * (chapters.length - 1)))
                );
                setActiveIndex(idx);
              },
            },
          });

          triggerRef.current = tween.scrollTrigger || null;
          ScrollTrigger.refresh();

          return () => {
            triggerRef.current = null;
            gsap.set(track, { clearProps: 'transform' });
          };
        }
      );
    }, container);

    const handleResize = () => {
      ScrollTrigger.refresh();
    };
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      ctx.revert();
    };
  }, [chapters.length, galleryImages]);

  const jumpToChapter = (idx: number) => {
    setActiveIndex(idx);
    const st = triggerRef.current;
    if (st) {
      const targetY = st.start + (st.end - st.start) * (idx / Math.max(1, chapters.length - 1));
      window.scrollTo({ top: targetY, behavior: 'smooth' });
      return;
    }
    const mobileTrack = trackRef.current;
    const card = mobileTrack?.children?.[idx] as HTMLElement | undefined;
    if (card?.scrollIntoView) {
      card.scrollIntoView({ behavior: 'smooth', inline: 'start', block: 'nearest' });
    }
  };

  return (
    <section
      ref={sectionRef}
      id="sec-horizontal-story"
      aria-label="Phòng trưng bày 5 chương chế tác"
      className="w-full bg-[#121217] text-[#F5EEEB] border-y border-white/15 py-14 sm:py-16 overflow-hidden"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6 mb-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-white/15 pb-5">
          <div className="space-y-2">
            <span className="font-mono text-[10.5px] uppercase tracking-[0.22em] text-[#D4AF37] block">
              ATELIER ANATOMY · 5 CHƯƠNG CHẾ TÁC
            </span>
            <h2 className="font-serif text-3xl sm:text-4xl font-normal text-[#F5EEEB]">
              Giải Phẫu Cấu Trúc &amp; Vật Liệu Tác Phẩm
            </h2>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-1">
            {chapters.map((ch, idx) => (
              <button
                key={ch.key}
                type="button"
                onClick={() => jumpToChapter(idx)}
                className={`min-h-[38px] px-3 py-1.5 font-mono text-[10px] tracking-[0.14em] uppercase border transition-colors whitespace-nowrap ${
                  activeIndex === idx
                    ? 'bg-[#D4AF37] text-[#121217] border-[#D4AF37] font-semibold'
                    : 'bg-[#181820] text-[#C5BEBA] border-white/15 hover:border-[#D4AF37]'
                }`}
              >
                {ch.index} · {ch.key}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Desktop pinned scrubbed horizontal track; Mobile CSS scroll-snap carousel */}
      <div className="w-full overflow-x-auto lg:overflow-visible snap-x snap-mandatory no-scrollbar px-4 sm:px-6 lg:px-8">
        <div
          ref={trackRef}
          className="flex flex-nowrap gap-5 sm:gap-7 w-max lg:pl-[max(0px,calc((100vw-80rem)/2))]"
        >
          {chapters.map((ch) => (
            <article
              key={ch.key}
              className="snap-start shrink-0 w-[82vw] sm:w-[440px] lg:w-[460px] bg-[#181820] border border-white/15 flex flex-col justify-between"
            >
              <div className="relative aspect-[4/5] bg-[#0D0D12] overflow-hidden">
                <AtelierImage
                  src={ch.image}
                  alt={`${product.name} — ${ch.key}`}
                  className="w-full h-full object-cover"
                  loading="lazy"
                />
                <span className="absolute top-4 left-4 px-3 py-1 bg-[#0D0D12]/85 border border-white/20 font-mono text-[10px] tracking-[0.18em] text-[#D4AF37] uppercase">
                  {ch.index} · {ch.key}
                </span>
              </div>
              <div className="p-6 space-y-2.5 flex-1 flex flex-col justify-between">
                <div className="space-y-2">
                  <span className="block font-mono text-[10px] uppercase tracking-[0.14em] text-[#A39B95]">
                    {ch.spec}
                  </span>
                  <h3 className="font-serif text-2xl font-normal text-[#F5EEEB] leading-snug">
                    {ch.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-[#C5BEBA] font-light leading-relaxed">
                    {ch.copy}
                  </p>
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>

      <p className="lg:hidden px-4 sm:px-6 pt-4 font-mono text-[10px] uppercase tracking-[0.16em] text-[#A39B95] text-center">
        Vuốt ngang để khám phá trọn bộ 5 chương chế tác →
      </p>
    </section>
  );
};
