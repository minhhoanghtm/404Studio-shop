import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, ArrowUpRight, Play, Volume2, VolumeX, Plus, Check } from 'lucide-react';
import { formatCurrency } from '../../../shared/utils/formatters';
import { useCartStore } from '../../../shared/stores/useCartStore';

interface LookbookItem {
  id: string;
  lookNumber: string;
  title: string;
  videoSrc: string;
  posterSrc: string;
  product: {
    id: string;
    slug: string;
    name: string;
    category: string;
    price: number;
    image: string;
    colorName: string;
    colorHex: string;
  };
}

const LOOKBOOK_ITEMS: LookbookItem[] = [
  {
    id: 'reel-01',
    lookNumber: 'BỘ PHỐI 01',
    title: 'Áo Khoác Len Biella Cấu Trúc',
    videoSrc: '/videos/lookbook/lookbook-01.mp4',
    posterSrc: '/videos/lookbook/lookbook-01-poster.webp',
    product: {
      id: 'prod-w-01',
      slug: 'sculpted-wool-coat',
      name: 'Áo Khoác Dạ Kiến Trúc Len Nguyên Chất',
      category: 'Haute Couture FW26',
      price: 58500000,
      image: 'https://images.unsplash.com/photo-1509631179647-0177331693ae?auto=format&fit=crop&fm=webp&w=400&q=80',
      colorName: 'Đen Mã Não',
      colorHex: '#121215',
    },
  },
  {
    id: 'reel-02',
    lookNumber: 'BỘ PHỐI 02',
    title: 'Đầm Lụa Charmeuse Canh Xéo',
    videoSrc: '/videos/lookbook/lookbook-02.mp4',
    posterSrc: '/videos/lookbook/lookbook-02-poster.webp',
    product: {
      id: 'prod-w-02',
      slug: 'liquid-silk-evening-dress',
      name: 'Đầm Dạ Hội Lụa Tơ Tằm Cắt Xéo',
      category: 'Bản Giới Hạn',
      price: 74000000,
      image: 'https://images.unsplash.com/photo-1566174053879-31528523f8ae?auto=format&fit=crop&fm=webp&w=400&q=80',
      colorName: 'Kem Champagne',
      colorHex: '#EAE2D0',
    },
  },
  {
    id: 'reel-03',
    lookNumber: 'BỘ PHỐI 03',
    title: 'Âu Phục Hai Hàng Khuy Savile Row',
    videoSrc: '/videos/lookbook/lookbook-03.mp4',
    posterSrc: '/videos/lookbook/lookbook-03-poster.webp',
    product: {
      id: 'prod-m-01',
      slug: 'oversized-double-breasted-suit',
      name: 'Bộ Suit Hai Hàng Khuy Phom Rủ',
      category: 'May đo Savile Row',
      price: 68500000,
      image: 'https://images.unsplash.com/photo-1507679799987-c73779587ccf?auto=format&fit=crop&fm=webp&w=400&q=80',
      colorName: 'Xanh Navy Đậm',
      colorHex: '#0A192F',
    },
  },
  {
    id: 'reel-04',
    lookNumber: 'BỘ PHỐI 04',
    title: 'Blazer Corset Điêu Khắc Peplum',
    videoSrc: '/videos/lookbook/lookbook-04.mp4',
    posterSrc: '/videos/lookbook/lookbook-04-poster.webp',
    product: {
      id: 'prod-w-03',
      slug: 'sculptural-corset-blazer',
      name: 'Áo Blazer Corset Điêu Khắc Peplum',
      category: 'Thủ Công Mỹ Nghệ',
      price: 47500000,
      image: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&fm=webp&w=400&q=80',
      colorName: 'Đen Dạ Khúc',
      colorHex: '#0B0B0D',
    },
  },
  {
    id: 'reel-05',
    lookNumber: 'BỘ PHỐI 05',
    title: 'Túi Da Box Calfskin & Khoá Khối',
    videoSrc: '/videos/lookbook/lookbook-05.mp4',
    posterSrc: '/videos/lookbook/lookbook-05-poster.webp',
    product: {
      id: 'prod-a-01',
      slug: 'obsidian-leather-tote',
      name: 'Túi Da Box Calfskin Lưu Trữ',
      category: 'Đồ Da & Phụ Kiện',
      price: 34000000,
      image: 'https://images.unsplash.com/photo-1548036328-c9fa89d128fa?auto=format&fit=crop&fm=webp&w=400&q=80',
      colorName: 'Đen Thuộc Mộc',
      colorHex: '#181716',
    },
  },
];

export const VideoLookbookSection: React.FC = () => {
  const trackRef = useRef<HTMLDivElement>(null);
  const [canScrollPrev, setCanScrollPrev] = useState(false);
  const [canScrollNext, setCanScrollNext] = useState(true);

  const checkScrollState = () => {
    const el = trackRef.current;
    if (!el) return;
    const { scrollLeft, scrollWidth, clientWidth } = el;
    setCanScrollPrev(scrollLeft > 10);
    setCanScrollNext(scrollLeft < scrollWidth - clientWidth - 10);
  };

  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;
    checkScrollState();
    el.addEventListener('scroll', checkScrollState, { passive: true });
    return () => el.removeEventListener('scroll', checkScrollState);
  }, []);

  const handleScroll = (direction: 'prev' | 'next') => {
    const el = trackRef.current;
    if (!el) return;
    const scrollAmount = el.clientWidth * 0.75;
    el.scrollBy({
      left: direction === 'next' ? scrollAmount : -scrollAmount,
      behavior: 'smooth',
    });
  };

  return (
    <section
      id="video-lookbook"
      data-testid="section-video-lookbook"
      aria-labelledby="video-lookbook-heading"
      className="w-full py-14 sm:py-18 lg:py-20 bg-[var(--bg-page)] text-[var(--text-primary)] border-b border-[var(--border)] transition-colors duration-300"
    >
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10">
        {/* Section Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between pb-4 mb-6 sm:mb-8 border-b border-[var(--border)] gap-4">
          <div className="space-y-2 max-w-2xl">
            <div className="flex items-center gap-3 text-[11px] font-mono uppercase tracking-[0.24em] text-[var(--accent)]">
              <span className="font-bold">09</span>
              <span className="w-6 h-px bg-[var(--accent)]/50" aria-hidden="true" />
              <span className="font-medium tracking-[0.22em]">
                THỊ GIÁC CHUYỂN ĐỘNG · VIDEO LOOKBOOK
              </span>
            </div>
            <h2
              id="video-lookbook-heading"
              className="font-serif text-[clamp(1.75rem,4vw,3rem)] tracking-[-0.02em] font-normal"
            >
              Chuyển động sàn diễn &amp; Nếp gấp thực thể
            </h2>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] font-light leading-relaxed">
              Trải nghiệm độ rủ tự nhiên của tơ lụa và phom dáng kiến trúc trong không gian chuyển động thực tế. Tự động phát khi xuất hiện trên màn hình.
            </p>
          </div>

          {/* Carousel Arrows */}
          <div className="flex items-center gap-4 self-start md:self-end shrink-0">
            <Link
              to="/lookbooks"
              className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-[0.18em] text-[var(--text-primary)] hover:text-[var(--accent)] transition-colors pb-1 border-b border-[var(--border)] hover:border-[var(--accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] rounded-[2px]"
            >
              <span>Xem toàn bộ Lookbook</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleScroll('prev')}
                disabled={!canScrollPrev}
                aria-label="Xem video trước"
                className={`min-w-[44px] min-h-[44px] rounded-full border border-[var(--border)] flex items-center justify-center transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
                  canScrollPrev
                    ? 'hover:border-[var(--accent)] hover:text-[var(--accent)] text-[var(--text-primary)] cursor-pointer'
                    : 'opacity-35 cursor-not-allowed'
                }`}
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => handleScroll('next')}
                disabled={!canScrollNext}
                aria-label="Xem video tiếp theo"
                className={`min-w-[44px] min-h-[44px] rounded-full border border-[var(--border)] flex items-center justify-center transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
                  canScrollNext
                    ? 'hover:border-[var(--accent)] hover:text-[var(--accent)] text-[var(--text-primary)] cursor-pointer'
                    : 'opacity-35 cursor-not-allowed'
                }`}
              >
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Carousel Reel Track */}
        <div
          ref={trackRef}
          className="flex gap-4 sm:gap-6 overflow-x-auto scrollbar-none snap-x snap-mandatory py-2 -mx-4 px-4 sm:mx-0 sm:px-0 touch-pan-x overscroll-x-contain"
        >
          {LOOKBOOK_ITEMS.map((item) => (
            <VideoLookbookCard key={item.id} item={item} />
          ))}
        </div>
      </div>
    </section>
  );
};

interface VideoLookbookCardProps {
  item: LookbookItem;
}

const VideoLookbookCard: React.FC<VideoLookbookCardProps> = ({ item }) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const [isAdded, setIsAdded] = useState(false);
  const [shouldLoadVideo, setShouldLoadVideo] = useState(false);

  const addItem = useCartStore((s) => s.addItem);

  // Near-viewport observer: Only load video resource when nearing screen (300px margin)
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const nearObserver = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setShouldLoadVideo(true);
          nearObserver.disconnect();
        }
      },
      { rootMargin: '300px 0px' }
    );

    nearObserver.observe(container);
    return () => nearObserver.disconnect();
  }, []);

  // Play video ONLY when in screen & when reduced-motion is not requested
  useEffect(() => {
    const video = videoRef.current;
    const container = containerRef.current;
    if (!video || !container || !shouldLoadVideo) return;

    const prefersReduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      video.pause();
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && entry.intersectionRatio >= 0.35) {
          video
            .play()
            .then(() => setIsPlaying(true))
            .catch(() => {
              // Autoplay policy fallback
              setIsPlaying(false);
            });
        } else {
          video.pause();
          setIsPlaying(false);
        }
      },
      { threshold: [0, 0.35, 0.7] }
    );

    observer.observe(container);
    return () => observer.disconnect();
  }, [shouldLoadVideo]);

  const togglePlay = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      video.play().then(() => setIsPlaying(true)).catch(() => {});
    } else {
      video.pause();
      setIsPlaying(false);
    }
  };

  const toggleMute = (e: React.MouseEvent) => {
    e.stopPropagation();
    const video = videoRef.current;
    if (!video) return;
    video.muted = !video.muted;
    setIsMuted(video.muted);
  };

  const handleQuickAdd = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    addItem({
      productId: item.product.id,
      productSlug: item.product.slug,
      name: item.product.name,
      price: item.product.price,
      quantity: 1,
      selectedColor: item.product.colorName,
      selectedColorHex: item.product.colorHex,
      selectedSize: '38 FR (M)',
      image: item.product.image,
    });
    setIsAdded(true);
    setTimeout(() => setIsAdded(false), 1800);
  };

  return (
    <div
      ref={containerRef}
      className="group w-[68vw] sm:w-[280px] lg:w-[calc(20%-19px)] min-w-[230px] shrink-0 snap-start flex flex-col justify-between bg-[var(--bg-card)] border border-[var(--border)] rounded-[3px] overflow-hidden hover:border-[var(--accent)] hover:shadow-xl transition-all duration-300"
    >
      {/* 9:16 Vertical Video Frame */}
      <div
        onClick={togglePlay}
        className="relative aspect-[9/16] overflow-hidden bg-black cursor-pointer"
      >
        <video
          ref={videoRef}
          src={shouldLoadVideo ? item.videoSrc : undefined}
          poster={item.posterSrc}
          muted={isMuted}
          loop
          playsInline
          preload={shouldLoadVideo ? 'metadata' : 'none'}
          width="280"
          height="498"
          className="w-full h-full object-cover object-center"
        />

        {/* Top Floating Badge & Look Index */}
        <div className="absolute top-3 inset-x-3 flex items-center justify-between z-10 pointer-events-none">
          <span className="text-[10px] font-mono uppercase tracking-[0.2em] px-2 py-0.5 rounded-[2px] bg-black/65 text-[#F5E4A8] border border-white/10 backdrop-blur-sm">
            {item.lookNumber}
          </span>
          <button
            type="button"
            onClick={toggleMute}
            aria-label={isMuted ? 'Bật âm thanh' : 'Tắt âm thanh'}
            className="min-w-[44px] min-h-[44px] rounded-full bg-black/60 hover:bg-black/90 text-white border border-white/20 inline-flex items-center justify-center transition-colors pointer-events-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5E4A8]"
          >
            {isMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>
        </div>

        {/* Center Play Indicator on Pause */}
        {!isPlaying && (
          <div className="absolute inset-0 flex items-center justify-center z-10 pointer-events-none bg-black/25">
            <div className="w-10 h-10 rounded-full bg-white/80 dark:bg-black/80 flex items-center justify-center shadow-lg">
              <Play className="w-4 h-4 fill-current ml-0.5 text-[var(--text-primary)]" />
            </div>
          </div>
        )}

        {/* Bottom Video Caption Scrim */}
        <div
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/80 via-black/30 to-transparent pointer-events-none"
        />
        <div className="absolute bottom-2.5 inset-x-3 z-10 pointer-events-none">
          <p className="text-xs text-white font-serif line-clamp-1">
            {item.title}
          </p>
        </div>
      </div>

      {/* Thẻ Sản Phẩm Nhỏ Bên Dưới (Attached Mini Product Card) */}
      <div className="p-3 bg-[var(--bg-card)] border-t border-[var(--border)] flex items-center justify-between gap-3">
        {/* Product Thumbnail & Details */}
        <Link
          to={`/products/${item.product.slug}`}
          className="flex items-center gap-2.5 min-w-0 flex-1 group/item focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent)] rounded-[2px]"
        >
          <img
            src={item.product.image}
            alt={item.product.name}
            width={48}
            height={48}
            loading="lazy"
            decoding="async"
            className="w-10 h-10 rounded-[2px] object-cover border border-[var(--border)] shrink-0"
          />
          <div className="min-w-0 flex-1">
            <span className="block text-[9px] font-mono uppercase tracking-[0.16em] text-[var(--text-muted)] truncate">
              {item.product.category}
            </span>
            <h4 className="font-serif text-xs text-[var(--text-primary)] group-hover/item:text-[var(--accent)] transition-colors truncate">
              {item.product.name}
            </h4>
            <span className="block font-mono text-[11px] font-semibold text-[var(--text-primary)]">
              {formatCurrency(item.product.price)}
            </span>
          </div>
        </Link>

        {/* Quick Add Button */}
        <button
          type="button"
          onClick={handleQuickAdd}
          aria-label={`Thêm nhanh ${item.product.name} vào giỏ hàng`}
          className={`min-w-[44px] min-h-[44px] rounded-full border border-[var(--border)] inline-flex items-center justify-center shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${
            isAdded
              ? 'bg-green-600 border-green-600 text-white'
              : 'hover:border-[var(--accent)] hover:text-[var(--accent)] text-[var(--text-primary)]'
          }`}
        >
          {isAdded ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
        </button>
      </div>
    </div>
  );
};
