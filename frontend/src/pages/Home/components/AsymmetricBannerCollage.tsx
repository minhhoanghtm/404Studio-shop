import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';

export const AsymmetricBannerCollage: React.FC = () => {
  return (
    <section
      data-testid="section-asymmetric-collage"
      aria-labelledby="collage-section-heading"
      className="w-full bg-[#141311] text-[#FAF8F3] py-14 sm:py-20 lg:py-24 border-b border-white/10 transition-colors duration-300"
    >
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10">
        {/* Section Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between pb-6 mb-8 sm:mb-10 border-b border-white/15 gap-4">
          <div className="space-y-2.5 max-w-2xl">
            <div className="flex items-center gap-3 text-[11px] font-mono uppercase tracking-[0.22em] text-[#FAF8F3]">
              <span className="text-[#F5E4A8] font-bold">04</span>
              <span className="w-6 h-px bg-[#FAF8F3]/60" aria-hidden="true" />
              <span className="font-medium tracking-[0.22em] text-[#FAF8F3]">
                BỘ SƯU TẬP TUYỂN CHỌN · CURATED EDITIONS
              </span>
            </div>
            <h2
              id="collage-section-heading"
              className="font-serif text-[clamp(1.75rem,4vw,3rem)] tracking-[-0.02em] font-normal text-[#FAF8F3]"
            >
              Ba phân vùng thị giác đương đại
            </h2>
            <p className="text-xs sm:text-sm text-[#FAF8F3]/75 font-light leading-relaxed">
              Khám phá ba lăng kính thẩm mỹ định hình phong cách Atelier Vérité: từ đầm lụa cắt canh xéo kiến trúc đến âu phục Savile Row và phụ kiện da thuộc thủ công đánh số.
            </p>
          </div>
          <Link
            to="/collections"
            className="inline-flex items-center gap-2 text-[11px] font-mono uppercase tracking-[0.18em] text-[#F5E4A8] hover:text-white transition-colors self-start md:self-end pb-1 border-b border-[#F5E4A8]/40 hover:border-white shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5E4A8] rounded-[2px]"
          >
            <span>Tất cả bộ sưu tập</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {/* Asymmetric 12-Column Collage */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 items-stretch">
          {/* Banner 1: Left Major Feature (7 Cols) */}
          <div className="lg:col-span-7 relative overflow-hidden rounded-[3px] border border-white/15 min-h-[440px] sm:min-h-[500px] lg:min-h-[560px] group flex flex-col justify-end p-6 sm:p-10 bg-[#1A1916]">
            <img
              src="https://images.unsplash.com/photo-1509631179647-0177331693ae?auto=format&fit=crop&fm=webp&w=1600&h=1200&q=85"
              alt="Bộ sưu tập đầm lụa và phục trang Haute Couture Atelier Vérité"
              width={1600}
              height={1200}
              loading="lazy"
              decoding="async"
              className="absolute inset-0 w-full h-full object-cover object-center transition-transform duration-700 ease-out group-hover:scale-105"
            />
            {/* Bottom-left Focused Dark Scrim for High Legibility */}
            <div
              aria-hidden="true"
              className="absolute inset-0 pointer-events-none"
              style={{
                background:
                  'radial-gradient(ellipse 85% 75% at 0% 100%, rgba(12, 11, 10, 0.92) 0%, rgba(12, 11, 10, 0.5) 45%, transparent 85%)',
              }}
            />

            <div className="relative z-10 space-y-3.5 max-w-xl">
              <span className="inline-block text-[10px] sm:text-[11px] font-mono uppercase tracking-[0.24em] text-[#F5E4A8] px-2.5 py-1 bg-black/50 border border-white/20 backdrop-blur-sm rounded-[2px]">
                HAUTE COUTURE FW26 · CAPSULE 01
              </span>
              <h3 className="font-serif text-[clamp(1.4rem,3.2vw,2.25rem)] text-[#FAF8F3] leading-[1.08] tracking-[-0.01em]">
                Kiến Trúc Điêu Khắc Hình Thể
              </h3>
              <p className="text-xs sm:text-sm text-[#FAF8F3]/85 leading-relaxed font-light line-clamp-2 sm:line-clamp-none">
                Đầm lụa cắt canh xéo 30-momme và áo măng tô len nguyên bản dệt hai mặt, hoàn thiện từng đường pick-stitching thủ công tại Atelier.
              </p>
              <div className="pt-1.5">
                <Link
                  to="/products?category=women"
                  className="min-h-[44px] px-6 py-3 rounded-[3px] bg-[#FAF8F3] text-[#1A1A17] hover:bg-[#D4AF37] hover:text-[#121217] text-[11px] font-sans font-semibold uppercase tracking-[0.18em] transition-all duration-200 inline-flex items-center gap-2 shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5E4A8]"
                >
                  <span>Khám phá BST Nữ</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          </div>

          {/* Right Column: 2 Stacked Asymmetric Banners (5 Cols) */}
          <div className="lg:col-span-5 flex flex-col gap-6 sm:gap-8">
            {/* Banner 2: Top Right (Men Tailoring) */}
            <div className="relative overflow-hidden rounded-[3px] border border-white/15 min-h-[250px] sm:min-h-[265px] group flex flex-col justify-end p-6 sm:p-7 flex-1 bg-[#1A1916]">
              <img
                src="https://images.unsplash.com/photo-1507679799987-c73779587ccf?auto=format&fit=crop&fm=webp&w=1200&h=800&q=85"
                alt="Âu phục may đo Savile Row dành cho nam Atelier Vérité"
                width={1200}
                height={800}
                loading="lazy"
                decoding="async"
                className="absolute inset-0 w-full h-full object-cover object-center transition-transform duration-700 ease-out group-hover:scale-105"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 pointer-events-none"
                style={{
                  background:
                    'radial-gradient(ellipse 75% 65% at 0% 100%, rgba(12, 11, 10, 0.88) 0%, rgba(12, 11, 10, 0.4) 45%, transparent 80%)',
                }}
              />

              <div className="relative z-10 space-y-2.5 max-w-md">
                <span className="inline-block text-[10px] font-mono uppercase tracking-[0.22em] text-[#F5E4A8]">
                  SAVILE ROW SARTORIAL
                </span>
                <h3 className="font-serif text-xl sm:text-2xl text-[#FAF8F3] leading-snug">
                  Âu Phục Len Savile Row
                </h3>
                <p className="text-xs text-[#FAF8F3]/80 leading-relaxed font-light line-clamp-2">
                  Đường cắt ve áo dứt khoát trên chất len tuyết Yorkshire, tạo độ rủ tự nhiên chuẩn mực.
                </p>
                <div className="pt-1">
                  <Link
                    to="/products?category=men"
                    className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-[0.18em] text-[#FAF8F3] hover:text-[#F5E4A8] transition-colors font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5E4A8] rounded-[2px]"
                  >
                    <span>Xem thời trang nam</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            </div>

            {/* Banner 3: Bottom Right (Leather & Accessories) */}
            <div className="relative overflow-hidden rounded-[3px] border border-white/15 min-h-[250px] sm:min-h-[265px] group flex flex-col justify-end p-6 sm:p-7 flex-1 bg-[#1A1916]">
              <img
                src="https://images.unsplash.com/photo-1548036328-c9fa89d128fa?auto=format&fit=crop&fm=webp&w=1200&h=800&q=85"
                alt="Đồ da Box Calfskin và phụ kiện cao cấp Atelier Vérité"
                width={1200}
                height={800}
                loading="lazy"
                decoding="async"
                className="absolute inset-0 w-full h-full object-cover object-center transition-transform duration-700 ease-out group-hover:scale-105"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 pointer-events-none"
                style={{
                  background:
                    'radial-gradient(ellipse 75% 65% at 0% 100%, rgba(12, 11, 10, 0.88) 0%, rgba(12, 11, 10, 0.4) 45%, transparent 80%)',
                }}
              />

              <div className="relative z-10 space-y-2.5 max-w-md">
                <span className="inline-block text-[10px] font-mono uppercase tracking-[0.22em] text-[#F5E4A8]">
                  CUIR &amp; ACCESSOIRES
                </span>
                <h3 className="font-serif text-xl sm:text-2xl text-[#FAF8F3] leading-snug">
                  Đồ Da &amp; Phụ Kiện Đánh Số
                </h3>
                <p className="text-xs text-[#FAF8F3]/80 leading-relaxed font-light line-clamp-2">
                  Chế tác từ da bê Box Calfskin thuộc thảo mộc, dập số series thứ tự cho từng bản thể.
                </p>
                <div className="pt-1">
                  <Link
                    to="/products?category=accessories"
                    className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-[0.18em] text-[#FAF8F3] hover:text-[#F5E4A8] transition-colors font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5E4A8] rounded-[2px]"
                  >
                    <span>Khám phá phụ kiện</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
