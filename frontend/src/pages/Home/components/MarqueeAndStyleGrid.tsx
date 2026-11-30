import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Scissors, Archive } from 'lucide-react';

interface StyleCard {
  id: string;
  number: string;
  name: string;
  frenchName: string;
  description: string;
  image: string;
  link: string;
}

const STYLE_CARDS: StyleCard[] = [
  {
    id: 'style-01',
    number: '01',
    name: 'Kiến Trúc Điêu Khắc',
    frenchName: 'TAILLEUR ARCHITECTURAL',
    description: 'Ve áo dứt khoát, đệm vai cấu trúc mềm dựng canh tóc ngựa nổi, tôn vinh hình khối bề thế.',
    image: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&fm=webp&w=600&h=800&q=85',
    link: '/products?category=women',
  },
  {
    id: 'style-02',
    number: '02',
    name: 'Lụa Rủ Tự Nhiên',
    frenchName: 'DRAPÉ SOIE LIQUIDE',
    description: 'Kỹ nghệ cắt xéo bias-cut 45° từ lụa dâu tằm 30-momme, giải phóng hoàn toàn gò bó.',
    image: 'https://images.unsplash.com/photo-1566174053879-31528523f8ae?auto=format&fit=crop&fm=webp&w=600&h=800&q=85',
    link: '/products?category=women',
  },
  {
    id: 'style-03',
    number: '03',
    name: 'Sang Trọng Tĩnh Lặng',
    frenchName: 'ÉLÉGANCE SILENCIEUSE',
    description: 'Âu phục may đo Savile Row len lông cừu nguyên bản, không phô trương nhãn mác bề ngoài.',
    image: 'https://images.unsplash.com/photo-1507679799987-c73779587ccf?auto=format&fit=crop&fm=webp&w=600&h=800&q=85',
    link: '/products?category=men',
  },
  {
    id: 'style-04',
    number: '04',
    name: 'Đồ Da Đánh Số',
    frenchName: 'CUIR NUMÉROTÉ',
    description: 'Da bê Box Calf thuộc thảo mộc, khâu tay chỉ sáp dập chìm số thứ tự series văn khố lưu trữ.',
    image: 'https://images.unsplash.com/photo-1548036328-c9fa89d128fa?auto=format&fit=crop&fm=webp&w=600&h=800&q=85',
    link: '/products?category=accessories',
  },
];

const QUICK_CHIPS = [
  { label: '#HauteCoutureFW26', link: '/collections?q=couture' },
  { label: '#SavileRowTailoring', link: '/products?category=men' },
  { label: '#SilkDress30Momme', link: '/products?q=lụa' },
  { label: '#BoxCalfskinTote', link: '/products?category=accessories' },
  { label: '#VirginWoolCoat', link: '/products?q=áo+khoác' },
  { label: '#BespokeAtelier', link: '/about' },
  { label: '#LimitedArchive', link: '/collections' },
  { label: '#QuietLuxury', link: '/products' },
  { label: '#MadeInLyon', link: '/about' },
  { label: '#CashmereKnitwear', link: '/products?q=len' },
];

const BRAND_PARTNERS = [
  { name: 'VITALE BARBERIS CANONICO', origin: 'Biella · 1663' },
  { name: 'DORMEUIL HAUTE COUTURE', origin: 'Paris & London' },
  { name: 'LORO PIANA CASHMERE', origin: 'Quarona · Italia' },
  { name: 'SCABAL SAVILE ROW', origin: 'London Bespoke' },
  { name: 'SOIERIES DE LYON', origin: 'Lyon · France' },
  { name: 'TANNERIES HAAS', origin: 'Alsace · 1842' },
];

export const MarqueeAndStyleGrid: React.FC = () => {
  return (
    <section
      id="marquee-style-grid"
      data-testid="section-marquee-style-grid"
      aria-labelledby="marquee-style-heading"
      className="w-full bg-[var(--bg-page)] text-[var(--text-primary)] border-b border-[var(--border)] transition-colors duration-300 overflow-hidden"
    >
      {/* =====================================================================
          1. MARQUEE CHỮ CHẠY NGANG (CSS THUẦN, CHẬM, DỪNG KHI HOVER)
          ===================================================================== */}
      <div
        className="av-marquee-container w-full border-y border-[var(--border)] bg-[var(--bg-card)] py-3 sm:py-3.5 overflow-hidden cursor-pointer"
        title="Dừng cuộn khi rê chuột"
      >
        <div className="av-marquee-left flex items-center gap-8 sm:gap-12 whitespace-nowrap">
          {Array.from({ length: 4 }).map((_, repeatIdx) => (
            <div key={`m1-${repeatIdx}`} className="flex items-center gap-8 sm:gap-12">
              <span className="font-serif text-sm sm:text-base tracking-[0.16em] uppercase text-[var(--text-primary)]">
                ATELIER VÉRITÉ
              </span>
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)]" aria-hidden="true" />
              <span className="font-mono text-xs sm:text-[13px] tracking-[0.24em] uppercase text-[var(--text-secondary)]">
                DI SẢN MAY ĐO PARIS
              </span>
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)]" aria-hidden="true" />
              <span className="font-serif text-sm sm:text-base tracking-[0.16em] uppercase text-[var(--text-primary)]">
                PHOM DÁNG KIẾN TRÚC
              </span>
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)]" aria-hidden="true" />
              <span className="font-mono text-xs sm:text-[13px] tracking-[0.24em] uppercase text-[var(--text-secondary)]">
                LỤA HỮU CƠ 30-MOMME
              </span>
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)]" aria-hidden="true" />
              <span className="font-serif text-sm sm:text-base tracking-[0.16em] uppercase text-[var(--text-primary)]">
                DA BÊ BOX CALFSKIN ĐÁNH SỐ
              </span>
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)]" aria-hidden="true" />
              <span className="font-mono text-xs sm:text-[13px] tracking-[0.24em] uppercase text-[var(--text-secondary)]">
                HAUTE COUTURE FW26
              </span>
              <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)]" aria-hidden="true" />
            </div>
          ))}
        </div>
      </div>

      {/* =====================================================================
          2. DẢI LOGO THƯƠNG HIỆU CHẠY NGƯỢC CHIỀU (REVERSE MARQUEE)
          ===================================================================== */}
      <div
        className="av-marquee-container w-full border-b border-[var(--border)] bg-[var(--bg-alt)]/60 py-3 sm:py-3.5 overflow-hidden cursor-pointer"
        title="Dừng cuộn khi rê chuột"
      >
        <div className="av-marquee-right flex items-center gap-10 sm:gap-16 whitespace-nowrap">
          {Array.from({ length: 4 }).map((_, repeatIdx) => (
            <div key={`m2-${repeatIdx}`} className="flex items-center gap-10 sm:gap-16">
              {BRAND_PARTNERS.map((brand) => (
                <div key={`${brand.name}-${repeatIdx}`} className="flex items-center gap-3 opacity-60 hover:opacity-100 transition-opacity">
                  <span className="font-mono text-[11px] sm:text-xs uppercase tracking-[0.2em] font-semibold text-[var(--text-primary)]">
                    {brand.name}
                  </span>
                  <span className="text-[9px] font-mono uppercase tracking-[0.16em] text-[var(--text-muted)] border-l border-[var(--border)] pl-2">
                    {brand.origin}
                  </span>
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>

      {/* =====================================================================
          3. NỘI DUNG CHÍNH: TIÊU ĐỀ, LƯỚI 2 Ô LỚN & 4 THẺ PHONG CÁCH
          ===================================================================== */}
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-14 sm:py-20 lg:py-24">
        {/* Section Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between pb-6 mb-10 sm:mb-12 border-b border-[var(--border)] gap-6">
          <div className="space-y-2.5 max-w-2xl">
            <div className="flex items-center gap-3 text-[11px] font-mono uppercase tracking-[0.24em] text-[var(--accent)]">
              <span className="font-bold">11</span>
              <span className="w-6 h-px bg-[var(--accent)]/50" aria-hidden="true" />
              <span className="font-medium tracking-[0.22em]">
                PHONG CÁCH &amp; BẢN THỂ · STYLE UNIVERSE
              </span>
            </div>
            <h2
              id="marquee-style-heading"
              className="font-serif text-[clamp(1.75rem,4vw,3rem)] tracking-[-0.02em] font-normal"
            >
              Hệ quy chiếu thẩm mỹ Maison
            </h2>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] font-light leading-relaxed">
              Khám phá hai không gian may đo biểu tượng cùng bốn phong cách định hình chuẩn mực Haute Couture đương đại.
            </p>
          </div>

          <Link
            to="/collections"
            className="inline-flex items-center gap-2 text-[11px] font-mono uppercase tracking-[0.18em] text-[var(--text-primary)] hover:text-[var(--accent)] transition-colors self-start md:self-end pb-1 border-b border-[var(--border)] hover:border-[var(--accent)] shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] rounded-[2px]"
          >
            <span>Tất cả vũ trụ phong cách</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        {/* ===================================================================
            LƯỚI 2 Ô LỚN (2 LARGE EDITORIAL BOXES)
            =================================================================== */}
        <div id="bespoke-atelier-box" className="grid grid-cols-1 lg:grid-cols-2 gap-6 sm:gap-8 mb-12 sm:mb-16">
          {/* Box 1: Sartorial Bespoke Atelier */}
          <div className="relative aspect-[16/11] sm:aspect-[16/10] rounded-[3px] overflow-hidden border border-[var(--border)] group flex flex-col justify-end p-6 sm:p-10 bg-black/90">
            <img
              src="https://images.unsplash.com/photo-1507679799987-c73779587ccf?auto=format&fit=crop&fm=webp&w=1200&h=800&q=85"
              alt="Dịch vụ may đo bespoke riêng biệt Atelier Vérité"
              width={1200}
              height={800}
              loading="lazy"
              decoding="async"
              className="absolute inset-0 w-full h-full object-cover object-center transition-transform duration-700 ease-out group-hover:scale-105"
            />
            {/* Scrim Overlay */}
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-[#11100E]/95 via-[#11100E]/50 to-transparent pointer-events-none"
            />

            <div className="relative z-10 space-y-3 max-w-lg">
              <span className="inline-flex items-center gap-2 text-[10px] font-mono uppercase tracking-[0.24em] text-[#F5E4A8] bg-black/60 px-2.5 py-1 rounded-[2px] border border-white/15 backdrop-blur-sm">
                <Scissors className="w-3 h-3" />
                <span>SALON DE SUR-MESURE</span>
              </span>
              <h3 className="font-serif text-[clamp(1.4rem,3vw,2.25rem)] text-[#FAF8F3] leading-snug">
                Dịch Vụ May Đo Bespoke Riêng Biệt
              </h3>
              <p className="text-xs sm:text-sm text-[#FAF8F3]/80 font-light leading-relaxed line-clamp-2 sm:line-clamp-none">
                Lấy số đo thủ công tại phòng may kín và dựng canh tóc ngựa nổi trực tiếp theo từng cử động cơ thể.
              </p>
              <div className="pt-2">
                <Link
                  to="/about"
                  className="min-h-[44px] px-6 py-2.5 rounded-[2px] bg-[#FAF8F3] text-[#12110F] hover:bg-[#D4AF37] hover:text-[#121217] text-[11px] font-mono uppercase tracking-[0.18em] font-semibold transition-all duration-200 inline-flex items-center gap-2 shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5E4A8]"
                >
                  <span>Đặt hẹn may đo bespoke</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          </div>

          {/* Box 2: The Private Vault Archive */}
          <div className="relative aspect-[16/11] sm:aspect-[16/10] rounded-[3px] overflow-hidden border border-[var(--border)] group flex flex-col justify-end p-6 sm:p-10 bg-black/90">
            <img
              src="https://images.unsplash.com/photo-1548036328-c9fa89d128fa?auto=format&fit=crop&fm=webp&w=1200&h=800&q=85"
              alt="Kho lưu trữ văn khố độc bản Private Vault"
              width={1200}
              height={800}
              loading="lazy"
              decoding="async"
              className="absolute inset-0 w-full h-full object-cover object-center transition-transform duration-700 ease-out group-hover:scale-105"
            />
            {/* Scrim Overlay */}
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-[#11100E]/95 via-[#11100E]/50 to-transparent pointer-events-none"
            />

            <div className="relative z-10 space-y-3 max-w-lg">
              <span className="inline-flex items-center gap-2 text-[10px] font-mono uppercase tracking-[0.24em] text-[#F5E4A8] bg-black/60 px-2.5 py-1 rounded-[2px] border border-white/15 backdrop-blur-sm">
                <Archive className="w-3 h-3" />
                <span>ARCHIVES EXCLUSIVES</span>
              </span>
              <h3 className="font-serif text-[clamp(1.4rem,3vw,2.25rem)] text-[#FAF8F3] leading-snug">
                Kho Văn Khố Di Sản Độc Bản
              </h3>
              <p className="text-xs sm:text-sm text-[#FAF8F3]/80 font-light leading-relaxed line-clamp-2 sm:line-clamp-none">
                Các bản thể giới hạn đánh số series độc bản và đầm dạ hội couture chỉ phục vụ hội viên Patron đặc quyền.
              </p>
              <div className="pt-2">
                <Link
                  to="/collections"
                  className="min-h-[44px] px-6 py-2.5 rounded-[2px] bg-[#FAF8F3] text-[#12110F] hover:bg-[#D4AF37] hover:text-[#121217] text-[11px] font-mono uppercase tracking-[0.18em] font-semibold transition-all duration-200 inline-flex items-center gap-2 shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5E4A8]"
                >
                  <span>Truy cập kho văn khố</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          </div>
        </div>

        {/* ===================================================================
            4 THẺ PHONG CÁCH (4 STYLE ARCHETYPE CARDS)
            =================================================================== */}
        <div id="style-archetypes-grid" className="mb-12 sm:mb-16">
          <div className="flex items-center justify-between pb-3 mb-6 border-b border-[var(--border)]">
            <span className="text-[11px] font-mono uppercase tracking-[0.2em] text-[var(--accent)] font-semibold">
              BỐN TRỤ CỘT THẨM MỸ · FOUR STYLE PILLARS
            </span>
            <span className="text-[10px] font-mono text-[var(--text-muted)]">
              CURATED FW26
            </span>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-6">
            {STYLE_CARDS.map((style) => (
              <Link
                key={style.id}
                to={style.link}
                className="group flex flex-col justify-between bg-[var(--bg-card)] border border-[var(--border)] rounded-[3px] overflow-hidden hover:border-[var(--accent)] hover:shadow-xl transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              >
                {/* Image */}
                <div className="relative aspect-[4/5] sm:aspect-[3/4] overflow-hidden bg-[var(--bg-alt)]">
                  <img
                    src={style.image}
                    alt={style.name}
                    width={600}
                    height={800}
                    loading="lazy"
                    decoding="async"
                    className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-105"
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent pointer-events-none"
                  />
                  <span className="absolute top-2.5 left-2.5 sm:top-3 sm:left-3 text-[9px] sm:text-[10px] font-mono uppercase tracking-[0.2em] text-[#F5E4A8] bg-black/70 px-1.5 py-0.5 sm:px-2 rounded-[2px] border border-white/10 backdrop-blur-sm">
                    {style.number}
                  </span>
                  <span className="absolute bottom-2 left-2 sm:bottom-3 sm:left-3 text-[8px] sm:text-[9px] font-mono uppercase tracking-[0.16em] sm:tracking-[0.2em] text-white/90 line-clamp-1">
                    {style.frenchName}
                  </span>
                </div>

                {/* Body */}
                <div className="p-3 sm:p-5 flex-1 flex flex-col justify-between space-y-2 sm:space-y-3">
                  <div className="space-y-1 sm:space-y-1.5">
                    <h4 className="font-serif text-sm sm:text-base lg:text-lg text-[var(--text-primary)] group-hover:text-[var(--accent)] transition-colors leading-snug">
                      {style.name}
                    </h4>
                    <p className="text-[11px] sm:text-xs text-[var(--text-secondary)] font-light leading-relaxed line-clamp-2 sm:line-clamp-3">
                      {style.description}
                    </p>
                  </div>

                  <div className="pt-2 border-t border-[var(--border)] flex items-center justify-between text-[9px] sm:text-[11px] font-mono uppercase tracking-[0.14em] sm:tracking-[0.16em] text-[var(--text-primary)] group-hover:text-[var(--accent)] transition-colors">
                    <span className="truncate">Khám phá</span>
                    <ArrowUpRight className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </div>

        {/* ===================================================================
            5. HÀNG CHIP LIÊN KẾT NHANH (QUICK-LINK CHIP ROW)
            =================================================================== */}
        <div id="style-chips-row" className="pt-6 border-t border-[var(--border)]">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-6">
            <span className="text-[10px] font-mono uppercase tracking-[0.22em] text-[var(--text-muted)] shrink-0">
              TÌM KIẾM NHANH:
            </span>
            <div className="flex items-center gap-2 overflow-x-auto scrollbar-none py-1 -mx-4 px-4 sm:mx-0 sm:px-0 touch-pan-x overscroll-x-contain">
              {QUICK_CHIPS.map((chip) => (
                <Link
                  key={chip.label}
                  to={chip.link}
                  className="min-h-[44px] px-4 py-2 inline-flex items-center rounded-full bg-[var(--bg-card)] border border-[var(--border)] hover:border-[var(--accent)] hover:text-[var(--accent)] text-xs font-mono text-[var(--text-secondary)] transition-all whitespace-nowrap cursor-pointer shadow-sm hover:shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                >
                  {chip.label}
                </Link>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
