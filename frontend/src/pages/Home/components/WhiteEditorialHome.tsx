import React, { useEffect, useRef, useState, lazy, Suspense } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { HeroHorizontalSlider } from './HeroHorizontalSlider';
import './WhiteEditorialHome.css';

// Lazy-loaded secondary below-the-fold sections for optimal mobile LCP & minimal TBT
const AsymmetricBannerCollage = lazy(() =>
  import('./AsymmetricBannerCollage').then((m) => ({ default: m.AsymmetricBannerCollage }))
);
const ProductCarouselSection = lazy(() =>
  import('./ProductCarouselSection').then((m) => ({ default: m.ProductCarouselSection }))
);
const ParallaxSaleBanner = lazy(() =>
  import('./ParallaxSaleBanner').then((m) => ({ default: m.ParallaxSaleBanner }))
);
const IconicProductStory = lazy(() =>
  import('./IconicProductStory').then((m) => ({ default: m.IconicProductStory }))
);
const CustomerReviewsSection = lazy(() =>
  import('./CustomerReviewsSection').then((m) => ({ default: m.CustomerReviewsSection }))
);
const ShopTheLookSection = lazy(() =>
  import('./ShopTheLookSection').then((m) => ({ default: m.ShopTheLookSection }))
);
const MarqueeAndStyleGrid = lazy(() =>
  import('./MarqueeAndStyleGrid').then((m) => ({ default: m.MarqueeAndStyleGrid }))
);
const EditorialFinalSection = lazy(() =>
  import('./EditorialFinalSection').then((m) => ({ default: m.EditorialFinalSection }))
);

// Retained for sibling storefront components (e.g. Newsletter.tsx) using shared reveal observer.
export const useSectionInView = (threshold = 0.2) => {
  const ref = useRef<HTMLElement>(null);
  const [inView, setInView] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setInView(true);
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setInView(true);
          observer.disconnect();
        }
      },
      { threshold }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [threshold]);

  return [ref, inView] as const;
};



interface CategoryEditorialRow {
  id: string;
  index: string;
  label: string;
  sublabel: string;
  href: string;
  previewImage: string;
  alt: string;
}

const EDITORIAL_CATEGORIES: CategoryEditorialRow[] = [
  {
    id: 'ao',
    index: '01',
    label: 'Áo',
    sublabel: 'Sơ mi Lụa, Blazer Cấu trúc & Knitwear',
    href: '/products?q=' + encodeURIComponent('Áo'),
    previewImage:
      'https://images.unsplash.com/photo-1551028719-00167b16eac5?auto=format&fit=crop&fm=webp&w=640&h=853&q=82',
    alt: 'Tuyển chọn Áo Atelier Vérité',
  },
  {
    id: 'quan',
    index: '02',
    label: 'Quần',
    sublabel: 'Quần Tây Xếp ly & Denim Selvedge',
    href: '/products?q=' + encodeURIComponent('Quần'),
    previewImage:
      'https://images.unsplash.com/photo-1541099649105-f69ad21f3246?auto=format&fit=crop&fm=webp&w=640&h=853&q=82',
    alt: 'Tuyển chọn Quần Atelier Vérité',
  },
  {
    id: 'vay',
    index: '03',
    label: 'Váy',
    sublabel: 'Đầm Midi Cắt xéo & Silk Crepe',
    href: '/products?q=' + encodeURIComponent('Váy'),
    previewImage:
      'https://images.unsplash.com/photo-1595777457583-95e059d581b8?auto=format&fit=crop&fm=webp&w=640&h=853&q=82',
    alt: 'Tuyển chọn Váy Atelier Vérité',
  },
  {
    id: 'giay',
    index: '04',
    label: 'Giày',
    sublabel: 'Loafer & Boots Da Bê Thủ công',
    href: '/products?q=' + encodeURIComponent('Giày'),
    previewImage:
      'https://images.unsplash.com/photo-1543163521-1bf539c55dd2?auto=format&fit=crop&fm=webp&w=640&h=853&q=82',
    alt: 'Tuyển chọn Giày Atelier Vérité',
  },
  {
    id: 'tui',
    index: '05',
    label: 'Túi',
    sublabel: 'Box Calfskin Đánh số Thủ công',
    href: '/products?q=' + encodeURIComponent('Túi'),
    previewImage:
      'https://images.unsplash.com/photo-1548036328-c9fa89d128fa?auto=format&fit=crop&fm=webp&w=640&h=853&q=82',
    alt: 'Tuyển chọn Túi xách Atelier Vérité',
  },
  {
    id: 'phu-kien',
    index: '06',
    label: 'Phụ kiện',
    sublabel: 'Khăn Lụa, Thắt lưng & Trang sức',
    href: '/products?category=accessories',
    previewImage:
      'https://images.unsplash.com/photo-1509631179647-0177331693ae?auto=format&fit=crop&fm=webp&w=640&h=853&q=82',
    alt: 'Tuyển chọn Phụ kiện Atelier Vérité',
  },
];

export const WhiteEditorialHome: React.FC = () => {
  // Category list + floating preview state (desktop hover pointer only)
  const [hoveredCatIndex, setHoveredCatIndex] = useState<number | null>(null);
  const [categorySectionRef, categoryVisible] = useSectionInView(0.12);
  const previewCardRef = useRef<HTMLDivElement>(null);
  const targetPos = useRef({ x: 0, y: 0 });
  const currentPos = useRef({ x: 0, y: 0 });
  const rafRef = useRef<number | null>(null);

  // Reduced-motion detection
  const [reducedMotion, setReducedMotion] = useState(() =>
    typeof window !== 'undefined'
      ? window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false
      : false
  );
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!mq) return;
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Preload 6 floating category previews when Section 3 approaches viewport so hover displays instantly
  useEffect(() => {
    if (!categoryVisible || typeof window === 'undefined') return;
    EDITORIAL_CATEGORIES.forEach((cat) => {
      const img = new window.Image();
      img.src = cat.previewImage;
    });
  }, [categoryVisible]);

  // Section 3: Lerp floating category preview next to cursor (desktop hover capability only)
  useEffect(() => {
    const canHover = window.matchMedia?.('(hover: hover) and (pointer: fine)').matches;
    if (!canHover || reducedMotion || hoveredCatIndex === null) {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      return;
    }

    const animate = () => {
      currentPos.current.x += (targetPos.current.x - currentPos.current.x) * 0.14;
      currentPos.current.y += (targetPos.current.y - currentPos.current.y) * 0.14;
      if (previewCardRef.current) {
        previewCardRef.current.style.transform = `translate3d(${currentPos.current.x}px, ${currentPos.current.y}px, 0)`;
      }
      rafRef.current = window.requestAnimationFrame(animate);
    };

    rafRef.current = window.requestAnimationFrame(animate);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [hoveredCatIndex, reducedMotion]);

  const handleCategoryMouseMove = (e: React.MouseEvent<HTMLElement>) => {
    // Mobile: disable cursor follower strictly on touch / fine-pointer-less devices
    if (typeof window !== 'undefined' && !window.matchMedia?.('(hover: hover) and (pointer: fine)').matches) {
      return;
    }
    // Keep floating preview cleanly inside right side of viewport near cursor
    const maxX = window.innerWidth - 290;
    const x = Math.min(maxX, e.clientX + 28);
    const y = Math.min(window.innerHeight - 370, Math.max(96, e.clientY - 170));
    if (hoveredCatIndex === null) {
      currentPos.current = { x, y };
    }
    targetPos.current = { x, y };
  };

  return (
    <div className="bg-[var(--bg-page)] text-[var(--text-primary)] overflow-x-hidden">
      {/* =====================================================================
          SECTION 2: HERO HORIZONTAL SLIDER (100svh SINGLE VIEWPORT SLIDER)
          ===================================================================== */}
      <HeroHorizontalSlider />

      {/* =====================================================================
          SECTION 3: MUA THEO DANH MỤC (LARGE TYPOGRAPHIC LIST + FLOAT PREVIEW)
          ===================================================================== */}
      <section
        ref={categorySectionRef}
        aria-labelledby="home-category-index-title"
        onMouseMove={handleCategoryMouseMove}
        onMouseLeave={() => setHoveredCatIndex(null)}
        className="relative bg-[var(--bg-page)] text-[var(--text-primary)] py-14 sm:py-20 lg:py-24 border-b border-[var(--border)]"
      >
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10">
          {/* Header Row */}
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-8 border-b border-[var(--border)]">
            <h2
              id="home-category-index-title"
              className="font-mono text-[11px] uppercase tracking-[0.22em] text-[var(--accent)] font-semibold"
            >
              Mua theo danh mục
            </h2>
            <p className="text-xs text-[var(--text-muted)] font-mono uppercase tracking-[0.14em]">
              06 Phân Mục Trọng Tâm · Phom Dáng Thủ Công
            </p>
          </div>

          {/* 6 Oversized Typographic Lines */}
          <ul className="divide-y divide-[var(--border)]">
            {EDITORIAL_CATEGORIES.map((cat, idx) => {
              const isDimmed = hoveredCatIndex !== null && hoveredCatIndex !== idx;
              return (
                <li
                  key={cat.id}
                  style={{ transitionDelay: reducedMotion ? '0ms' : `${idx * 70}ms` }}
                  className={`av-reveal-item ${categoryVisible ? 'is-revealed' : ''}`}
                >
                  <Link
                    to={cat.href}
                    onMouseEnter={() => setHoveredCatIndex(idx)}
                    onFocus={() => setHoveredCatIndex(idx)}
                    onBlur={() => setHoveredCatIndex(null)}
                    className={`group flex items-center justify-between gap-4 py-6 sm:py-8 lg:py-9 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] rounded-[2px] px-2 -mx-2 ${
                      isDimmed ? 'lg:opacity-30' : 'opacity-100'
                    }`}
                  >
                    <div className="flex items-baseline gap-4 sm:gap-8 min-w-0">
                      <span className="font-mono text-[11px] text-[var(--text-muted)] tracking-widest shrink-0">
                        /{cat.index}
                      </span>
                      <span className="font-serif text-[clamp(2.15rem,5.5vw,4.5rem)] leading-[1.04] tracking-[-0.02em] text-[var(--text-primary)] group-hover:text-[var(--accent)] transition-colors duration-300">
                        {cat.label}
                      </span>
                      <span className="hidden md:inline-block text-xs text-[var(--text-muted)] font-sans tracking-wide truncate">
                        {cat.sublabel}
                      </span>
                    </div>

                    <div className="flex items-center gap-4 shrink-0">
                      {/* Mobile & Tablet crisp 3:4 inline thumbnail */}
                      <div className="lg:hidden w-14 aspect-[3/4] overflow-hidden rounded-[2px] border border-[var(--border)] bg-[var(--bg-alt)]">
                        <img
                          src={cat.previewImage}
                          alt={cat.alt}
                          width={56}
                          height={75}
                          loading="lazy"
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <ArrowUpRight className="w-6 h-6 sm:w-8 sm:h-8 text-[var(--text-primary)] group-hover:text-[var(--accent)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-1 group-hover:-translate-y-1" />
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>

        {/* Desktop Floating Cursor-Following Preview (3:4, ~260px wide) */}
        <div
          ref={previewCardRef}
          aria-hidden="true"
          className={`hidden lg:block fixed top-0 left-0 z-30 pointer-events-none w-[260px] aspect-[3/4] rounded-[3px] overflow-hidden border border-[var(--border)] shadow-2xl bg-[var(--bg-alt)] transition-opacity duration-200 ${
            hoveredCatIndex !== null && !reducedMotion ? 'opacity-100' : 'opacity-0'
          }`}
        >
          {EDITORIAL_CATEGORIES.map((cat, idx) => (
            <img
              key={cat.id}
              src={cat.previewImage}
              alt=""
              width={260}
              height={347}
              loading="eager"
              className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-200 ${
                hoveredCatIndex === idx ? 'opacity-100' : 'opacity-0'
              }`}
            />
          ))}
        </div>
      </section>

      {/* =====================================================================
          SECTIONS 4-12: LAZY LOADED BELOW-THE-FOLD SECTIONS
          ===================================================================== */}
      <Suspense fallback={<div className="w-full min-h-[300px] bg-[var(--bg-page)]" />}>
        {/* SECTION 4: COLLAGE 3 BANNER BẤT ĐỐI XỨNG (DARK BACKGROUND) */}
        <AsymmetricBannerCollage />

        {/* SECTION 5: CAROUSEL "MỚI VỀ" (LIGHT BACKGROUND) */}
        <ProductCarouselSection
          id="new-arrivals"
          sectionIndex="05"
          eyebrow="TUYỂN TẬP MỚI RA MẮT · THE EDIT (SS26)"
          title="Tuyệt tác vừa hoàn thiện từ xưởng may"
          subtitle="Mỗi sản phẩm xuất hiện trong The Edit được may đo giới hạn theo từng xấp vải nhập khẩu, kiểm định nghiêm ngặt về độ bền cơ học và phom dáng đứng."
          sortMode="newest"
          viewAllLink="/products?sort=newest"
          viewAllLabel="Xem toàn bộ The Edit"
          theme="light"
        />

        {/* SECTION 6: BANNER SALE PARALLAX NHẸ (DARK BACKGROUND) */}
        <ParallaxSaleBanner />

        {/* SECTION 7: CAROUSEL "BÁN CHẠY" (LIGHT BACKGROUND - SHARED COMPONENT) */}
        <ProductCarouselSection
          id="bestsellers"
          sectionIndex="07"
          eyebrow="KIỆT TÁC BIỂU TƯỢNG · ICONIC BESTSELLERS"
          title="Những phom dáng định hình mùa mốt"
          subtitle="Các thiết kế nhận được nhiều lượt đặt may đo nhất từ giới mộ điệu, được tôn vinh nhờ cấu trúc đường cắt sắc sảo và sự thoải mái trong đời sống thực."
          sortMode="bestseller"
          viewAllLink="/products?sort=popular"
          viewAllLabel="Xem tất cả bán chạy"
          theme="light"
        />

        {/* SECTION 8: CÂU CHUYỆN SẢN PHẨM ICON (DARK BACKGROUND) */}
        <IconicProductStory />

        {/* SECTION 9: KHÁCH HÀNG MẶC ATELIER (LIGHT BACKGROUND - FEATURED REVIEWS) */}
        <CustomerReviewsSection />

        {/* SECTION 10: SHOP THE LOOK HOTSPOTS (DARK BACKGROUND) */}
        <ShopTheLookSection />

        {/* SECTION 11: MARQUEE & STYLE ARCHETYPES (LIGHT BACKGROUND) */}
        <MarqueeAndStyleGrid />

        {/* SECTION 12: EDITORIAL QUOTE, REVIEWS, STYLING & USPs (DARK BACKGROUND) */}
        <EditorialFinalSection />
      </Suspense>
    </div>
  );
};
