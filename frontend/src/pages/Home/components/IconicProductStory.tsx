import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Sparkles } from 'lucide-react';

interface StoryPillar {
  index: string;
  categoryTag: string;
  title: string;
  specs: string;
  excerpt: string;
  image: string;
  productSlug: string;
}

const STORY_PILLARS: StoryPillar[] = [
  {
    index: '01',
    categoryTag: 'CẤU TRÚC ĐIÊU KHẮC',
    title: 'Áo Khoác Kiến Trúc Len Biella',
    specs: 'Len Virgin Wool 650g · 36 Giờ May Canh Nổi · Cầu Vai Kiến Trúc',
    excerpt:
      'Cầu vai dựng canh tóc ngựa nổi (floating horsehair canvas) kết hợp đường ve áo pick-stitching tay tỉ mỉ, định hình cấu trúc bề thế mà vẫn chuyển động linh hoạt tự nhiên.',
    image: 'https://images.unsplash.com/photo-1539109136881-3be0616acf4b?auto=format&fit=crop&fm=webp&w=800&h=600&q=85',
    productSlug: 'sculpted-wool-coat',
  },
  {
    index: '02',
    categoryTag: 'CHUYỂN ĐỘNG NGUYÊN BẢN',
    title: 'Đầm Lụa Charmeuse Canh Xéo 30-Momme',
    specs: 'Lụa Tơ Tằm Grade 6A · Kỹ Thuật Bias-Cut 45° · Rủ Quét Sàn 15cm',
    excerpt:
      'Kỹ nghệ cắt xéo 45 độ chuẩn xưởng dệt Lyon giải phóng hoàn toàn gò bó của đường may, đưa từng thước lụa dâu tằm hữu cơ ôm trọn và lướt êm theo từng bước chân.',
    image: 'https://images.unsplash.com/photo-1566174053879-31528523f8ae?auto=format&fit=crop&fm=webp&w=800&h=600&q=85',
    productSlug: 'liquid-silk-evening-dress',
  },
  {
    index: '03',
    categoryTag: 'DI SẢN ĐÁNH SỐ',
    title: 'Túi Da Box Calfskin Lưu Trữ Độc Bản',
    specs: 'Da Bê Box Calf Thuộc Thảo Mộc · Chỉ Sáp Fil Au Chinois · Dập Số Series',
    excerpt:
      'Chế tác thủ công từ da bê Box Calfskin danh tiếng với lớp patina bóng mờ theo năm tháng. Từng bản thể được dập số lưu trữ vĩnh viễn tại kho văn khố y phục Paris.',
    image: 'https://images.unsplash.com/photo-1548036328-c9fa89d128fa?auto=format&fit=crop&fm=webp&w=800&h=600&q=85',
    productSlug: 'obsidian-leather-tote',
  },
];

export const IconicProductStory: React.FC = () => {
  const [activeCard, setActiveCard] = useState<number>(0);

  return (
    <section
      data-testid="section-iconic-story"
      aria-labelledby="iconic-story-heading"
      className="relative w-full bg-[#11100E] text-[#FAF8F3] py-14 sm:py-20 lg:py-24 border-b border-white/10 overflow-hidden"
    >
      {/* Ambient Atmospheric Background Image with Radial Scrim */}
      <div className="absolute inset-0 pointer-events-none z-0">
        <img
          src="https://images.unsplash.com/photo-1441986300917-64674bd600d8?auto=format&fit=crop&fm=webp&w=1920&q=80"
          alt=""
          role="presentation"
          width={1920}
          height={1080}
          loading="lazy"
          decoding="async"
          className="w-full h-full object-cover object-center opacity-15 filter grayscale contrast-125 scale-105"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 90% 70% at 50% 30%, rgba(17, 16, 14, 0.85) 0%, rgba(17, 16, 14, 0.98) 75%)',
          }}
        />
      </div>

      <div className="relative z-10 max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10">
        {/* Section Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between pb-6 mb-10 sm:mb-12 border-b border-white/15 gap-6">
          <div className="space-y-3 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2 sm:gap-3 text-[11px] font-mono uppercase tracking-[0.16em] sm:tracking-[0.22em] text-[#F5E4A8]">
              <span className="font-bold">08</span>
              <span className="w-6 h-px bg-[#F5E4A8]/60" aria-hidden="true" />
              <span className="font-medium tracking-[0.16em] sm:tracking-[0.22em]">
                CÂU CHUYỆN BIỂU TƯỢNG · THE CRAFT SAGA
              </span>
            </div>
            <h2
              id="iconic-story-heading"
              className="font-serif text-[clamp(1.75rem,4vw,3rem)] text-[#FAF8F3] tracking-[-0.02em] font-normal leading-[1.12]"
            >
              Bản thể trường tồn: Khi đường may trở thành kiến trúc
            </h2>
            <p className="text-xs sm:text-sm text-[#FAF8F3]/75 font-light leading-relaxed">
              Từ những thước len Biella chải mượt hai mặt, lụa hữu cơ Charmeuse 30-momme cắt xéo 45 độ, đến da thuộc thảo mộc đánh số series — mỗi tác phẩm tại Atelier Vérité là hiện thân của di sản may đo couture vĩnh cửu.
            </p>
          </div>

          <Link
            to="/about"
            className="inline-flex items-center gap-2 text-[11px] font-mono uppercase tracking-[0.2em] text-[#F5E4A8] hover:text-white transition-colors self-start md:self-end pb-1 border-b border-[#F5E4A8]/40 hover:border-white shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5E4A8] rounded-[2px]"
          >
            <span>Khám phá triết lý Atelier</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {/* 3 Thẻ Ngang Hiện Lần Lượt (Horizontal Sequential Craft Cards) */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 sm:gap-8 items-stretch mb-10 sm:mb-12">
          {STORY_PILLARS.map((pillar, idx) => {
            const isActive = activeCard === idx;
            return (
              <article
                key={pillar.index}
                onMouseEnter={() => setActiveCard(idx)}
                className={`group relative rounded-[3px] border transition-all duration-300 flex flex-col justify-between overflow-hidden p-6 sm:p-7 ${
                  isActive
                    ? 'bg-[#181714] border-[#F5E4A8]/60 shadow-2xl ring-1 ring-[#F5E4A8]/30 -translate-y-1'
                    : 'bg-[#141310]/80 border-white/10 hover:border-white/30'
                }`}
              >
                {/* Image Aspect Box */}
                <div className="relative aspect-[16/10] overflow-hidden rounded-[2px] mb-5 bg-black/40 border border-white/10">
                  <img
                    src={pillar.image}
                    alt={pillar.title}
                    width={800}
                    height={500}
                    loading="lazy"
                    decoding="async"
                    className="w-full h-full object-cover object-center transition-transform duration-700 ease-out group-hover:scale-105"
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent"
                  />
                  <span className="absolute bottom-2.5 left-3 text-[10px] font-mono uppercase tracking-[0.2em] text-[#F5E4A8] bg-black/60 px-2 py-0.5 rounded-[2px] backdrop-blur-sm border border-white/10">
                    {pillar.index} · {pillar.categoryTag}
                  </span>
                </div>

                {/* Text Content */}
                <div className="flex-1 flex flex-col justify-between space-y-3">
                  <div className="space-y-2">
                    <span className="block text-[10px] font-mono uppercase tracking-[0.18em] text-[#FAF8F3]/60">
                      {pillar.specs}
                    </span>
                    <h3 className="font-serif text-[clamp(1.2rem,2.5vw,1.5rem)] text-[#FAF8F3] group-hover:text-[#F5E4A8] transition-colors leading-snug">
                      {pillar.title}
                    </h3>
                    <p className="text-xs sm:text-[13px] text-[#FAF8F3]/75 font-light leading-relaxed">
                      {pillar.excerpt}
                    </p>
                  </div>

                  {/* Card Footer Link */}
                  <div className="pt-3 border-t border-white/10 flex items-center justify-between">
                    <Link
                      to={`/products/${pillar.productSlug}`}
                      className="min-h-[44px] inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-[0.18em] text-[#FAF8F3] group-hover:text-[#F5E4A8] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5E4A8] rounded-[2px]"
                    >
                      <span>Chi tiết kiệt tác</span>
                      <ArrowUpRight className="w-3 h-3 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                    </Link>
                    <span className="text-[10px] font-mono text-white/30">
                      ATELIER ARCHIVE
                    </span>
                  </div>
                </div>
              </article>
            );
          })}
        </div>

        {/* Global CTA Bar: Nút Khám Phá */}
        <div className="flex flex-col sm:flex-row items-center justify-between p-6 sm:p-8 rounded-[3px] bg-gradient-to-r from-[#181714] via-[#1C1A17] to-[#181714] border border-white/15 gap-5">
          <div className="space-y-1 text-center sm:text-left">
            <div className="flex items-center justify-center sm:justify-start gap-2 text-[11px] font-mono uppercase tracking-[0.2em] text-[#F5E4A8]">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Dịch vụ bespoke may đo riêng biệt</span>
            </div>
            <p className="text-xs sm:text-sm text-[#FAF8F3]/80 font-light">
              Đặt lịch hẹn riêng cùng Giám đốc Sáng tạo để hiện thực hóa bản vẽ độc bản theo số đo cá nhân.
            </p>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <Link
              to="/about"
              className="min-h-[44px] px-6 py-2.5 rounded-[2px] bg-[#FAF8F3] text-[#12110F] hover:bg-[#D4AF37] hover:text-[#121217] text-[11px] font-mono uppercase tracking-[0.18em] font-semibold transition-all duration-200 inline-flex items-center gap-2 shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5E4A8]"
            >
              <span>Khám phá di sản</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
};
