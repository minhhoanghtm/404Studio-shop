import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Tag, ShieldCheck } from 'lucide-react';

export const ParallaxSaleBanner: React.FC = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const [reducedMotion, setReducedMotion] = useState(() =>
    typeof window !== 'undefined'
      ? window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false
      : false
  );

  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!mq) return;
    const onMqChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener('change', onMqChange);
    return () => mq.removeEventListener('change', onMqChange);
  }, []);

  useEffect(() => {
    if (reducedMotion) return;

    let ticking = false;
    const updateParallax = () => {
      ticking = false;
      const container = containerRef.current;
      const img = imageRef.current;
      if (!container || !img) return;

      const rect = container.getBoundingClientRect();
      const windowHeight = window.innerHeight || 900;

      // Only calculate when in or near viewport
      if (rect.bottom >= -100 && rect.top <= windowHeight + 100) {
        // Calculate relative position: -1 (top of screen) to +1 (bottom of screen)
        const centerOffset = (rect.top + rect.height / 2 - windowHeight / 2) / (windowHeight / 2);
        // Subtle translate between -40px and +40px
        const translateY = Math.max(-48, Math.min(48, centerOffset * 32));
        img.style.transform = `translate3d(0, ${translateY.toFixed(1)}px, 0) scale(1.08)`;
      }
    };

    const onScroll = () => {
      if (!ticking) {
        ticking = true;
        window.requestAnimationFrame(updateParallax);
      }
    };

    updateParallax();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', updateParallax, { passive: true });

    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', updateParallax);
    };
  }, [reducedMotion]);

  return (
    <section
      ref={containerRef}
      data-testid="section-parallax-sale-banner"
      aria-labelledby="sale-banner-heading"
      className="relative w-full overflow-hidden bg-[#12110F] text-[#FAF8F3] py-16 sm:py-22 lg:py-24 border-b border-white/10"
    >
      {/* Background Image with Parallax Drift */}
      <img
        ref={imageRef}
        src="https://images.unsplash.com/photo-1558769132-cb1aea458c5e?auto=format&fit=crop&fm=webp&w=1920&h=1080&q=85"
        alt="Không gian trình diễn Atelier Vérité Private Archive Sale"
        width={1920}
        height={1080}
        loading="lazy"
        decoding="async"
        className="absolute inset-0 w-full h-[120%] -top-[10%] object-cover object-center pointer-events-none will-change-transform"
        style={{ transform: reducedMotion ? 'none' : 'scale(1.08)' }}
      />

      {/* Layered Gradient Scrims: Dark focused on Left for High Text Contrast */}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(ellipse 85% 75% at 0% 50%, rgba(12, 11, 10, 0.94) 0%, rgba(12, 11, 10, 0.68) 45%, rgba(12, 11, 10, 0.25) 75%, transparent 100%)',
        }}
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-black/35 pointer-events-none"
      />

      {/* Editorial Content */}
      <div className="relative z-10 max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10">
        <div className="max-w-2xl space-y-6">
          {/* Eyebrow */}
          <div className="flex flex-wrap items-center gap-2 sm:gap-3 text-[11px] font-mono uppercase tracking-[0.16em] sm:tracking-[0.24em] text-[#FAF8F3]">
            <span className="text-[#F5E4A8] font-bold">06</span>
            <span className="w-6 h-px bg-[#FAF8F3]/60" aria-hidden="true" />
            <span className="font-medium tracking-[0.16em] sm:tracking-[0.22em] text-[#FAF8F3] drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)] break-words">
              ĐẶC QUYỀN HỘI VIÊN KÍN · ƯU ĐÃI LƯU TRỮ
            </span>
          </div>

          {/* Heading */}
          <h2
            id="sale-banner-heading"
            className="font-serif text-[clamp(1.85rem,5vw,3.75rem)] text-[#FAF8F3] tracking-[-0.02em] leading-[1.04] drop-shadow-[0_2px_6px_rgba(0,0,0,0.7)]"
          >
            Tuyển Tập Lưu Trữ Theo Mùa · Ưu Đãi Đến 40%
          </h2>

          {/* Subtitle */}
          <p className="text-sm sm:text-base text-[#FAF8F3]/85 font-light leading-relaxed max-w-xl drop-shadow-[0_1px_2px_rgba(0,0,0,0.6)]">
            Tuyển tập các thiết kế may đo kiến trúc và đầm lụa tơ tằm nguyên bản từ các mùa mốt trước. Số lượng giới hạn theo từng xấp vải nhập khẩu, kiểm định thủ công trước khi xuất xưởng.
          </p>

          {/* Voucher Capsule Pill */}
          <div className="inline-flex flex-wrap items-center gap-3 p-2.5 sm:px-4 sm:py-2.5 rounded-[3px] bg-black/60 border border-white/20 backdrop-blur-md">
            <span className="inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider text-[#F5E4A8] font-bold">
              <Tag className="w-3.5 h-3.5" />
              MÃ ƯU ĐÃI: ARCHIVE40
            </span>
            <span className="hidden sm:inline w-px h-3.5 bg-white/30" aria-hidden="true" />
            <span className="text-xs text-[#FAF8F3]/80 font-mono">
              Giảm thêm 10% tại giỏ hàng cho đơn hàng đầu tiên
            </span>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <Link
              to="/products"
              className="min-h-[44px] px-6 py-3 rounded-[3px] bg-[#FAF8F3] text-[#1A1A17] hover:bg-[#D4AF37] hover:text-[#121217] text-[11px] font-sans font-semibold uppercase tracking-[0.18em] transition-all duration-200 inline-flex items-center gap-2 shadow-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5E4A8]"
            >
              <span>Khám phá Archive Sale</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>

            <Link
              to="/account"
              className="min-h-[44px] px-6 py-3 rounded-[3px] border border-[#FAF8F3]/70 text-[#FAF8F3] hover:bg-[#FAF8F3]/15 hover:border-[#FAF8F3] text-[11px] font-sans font-medium uppercase tracking-[0.18em] transition-all duration-200 inline-flex items-center gap-2 shadow-lg backdrop-blur-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FAF8F3]"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-[#F5E4A8]" />
              <span>Đặc quyền Patron</span>
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
};
