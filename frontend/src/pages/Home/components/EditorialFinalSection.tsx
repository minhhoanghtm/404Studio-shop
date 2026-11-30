import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Quote,
  Star,
  Sparkles,
  Scissors,
  ShieldCheck,
  Truck,
  Award,
  CheckCircle2,
} from 'lucide-react';

interface Testimonial {
  id: string;
  quote: string;
  author: string;
  role: string;
  location: string;
  rating: number;
}

const TESTIMONIALS: Testimonial[] = [
  {
    id: 't-01',
    quote:
      'Từng đường may bọc mép lụa và cảm giác ve áo đè lên vai mang lại trải nghiệm hoàn mỹ tương đương các nhà mốt may đo lâu đời nhất tại Place Vendôme.',
    author: 'Madame Hélène Laurent',
    role: 'Hội viên Patron Haute Couture',
    location: 'Paris, Pháp',
    rating: 5,
  },
  {
    id: 't-02',
    quote:
      'Len lông cừu Biella định lượng 650g có độ đầm và độ rủ phi thường. Một kiệt tác may đo giải cấu trúc hiếm có ở thời đại thời trang nhanh.',
    author: 'Arthur Sterling',
    role: 'Nhà sưu tập may đo Savile Row',
    location: 'London, Vương quốc Anh',
    rating: 5,
  },
  {
    id: 't-03',
    quote:
      'Đầm lụa cắt xéo 30-momme ôm trọn lấy từng cử động mà không cần gọng siết gò bó. Dịch vụ thử đồ tại gia với xe chuyên dụng vô cùng chu đáo.',
    author: 'Trần Mai Anh',
    role: 'Giám đốc Nghệ thuật & Nhà sưu tập',
    location: 'TP. Hồ Chí Minh, Việt Nam',
    rating: 5,
  },
  {
    id: 't-04',
    quote:
      'Chiếc túi Box Calfskin đánh số series thứ 014 có độ sâu màu patina tuyệt mỹ theo thời gian. Đây không đơn thuần là phụ kiện, đây là một tài sản văn khố.',
    author: 'Maximilian von Berg',
    role: 'Giám tuyển Văn khố Y phục',
    location: 'Zürich, Thụy Sĩ',
    rating: 5,
  },
];

const PHOTO_COLUMNS = [
  {
    id: 'col-01',
    label: '01 · SÀN DIỄN RUNWAY',
    title: 'Phom dáng kiến trúc đương đại',
    image: 'https://images.unsplash.com/photo-1509631179647-0177331693ae?auto=format&fit=crop&fm=webp&w=800&h=1200&q=85',
    link: '/collections',
  },
  {
    id: 'col-02',
    label: '02 · XƯỞNG DỆT CHẾ TÁC',
    title: 'Len Biella & Lụa tơ tằm Lyon',
    image: 'https://images.unsplash.com/photo-1441986300917-64674bd600d8?auto=format&fit=crop&fm=webp&w=800&h=1200&q=85',
    link: '/about',
  },
  {
    id: 'col-03',
    label: '03 · DA THUỘC & KIM LOẠI',
    title: 'Khâu tay chỉ sáp & Dập số series',
    image: 'https://images.unsplash.com/photo-1548036328-c9fa89d128fa?auto=format&fit=crop&fm=webp&w=800&h=1200&q=85',
    link: '/products?category=accessories',
  },
];

const USP_LIST = [
  {
    id: 'usp-01',
    icon: Scissors,
    title: '100% Nguyên Liệu Thượng Hạng',
    description:
      'Len Biella dệt hai mặt, lụa dâu tằm hữu cơ Charmeuse 30-momme và da bê Box Calf thuộc thảo mộc nguyên bản.',
  },
  {
    id: 'usp-02',
    icon: ShieldCheck,
    title: 'Bảo Hành Phom Dáng Trọn Đời',
    description:
      'Miễn phí cân chỉnh số đo định kỳ, hấp ủi hơi nước chuyên sâu và phục hồi cấu trúc y phục vĩnh viễn tại xưởng.',
  },
  {
    id: 'usp-03',
    icon: Truck,
    title: 'Vận Chuyển Hỏa Tốc Riêng Biệt',
    description:
      'Y phục treo mắc gỗ tuyết tùng trong túi bọc lụa chống bụi, giao nhận bằng xe chuyên dụng trực tiếp tới tư gia.',
  },
  {
    id: 'usp-04',
    icon: Award,
    title: 'Bản Thể Đánh Số Độc Bản',
    description:
      'Mỗi thiết kế đi kèm chứng thư xác thực bằng thẻ đồng khắc số series, lưu trữ trọn đời trong văn khố Maison.',
  },
];

export const EditorialFinalSection: React.FC = () => {
  const [activeReviewIndex, setActiveReviewIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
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

  // Carousel tự chuyển động mỗi 6 giây (tắt khi hover hoặc khi bật prefers-reduced-motion)
  useEffect(() => {
    if (isPaused || reducedMotion) return;
    const interval = setInterval(() => {
      setActiveReviewIndex((prev) => (prev + 1) % TESTIMONIALS.length);
    }, 6000);
    return () => clearInterval(interval);
  }, [isPaused, reducedMotion]);

  const currentReview = TESTIMONIALS[activeReviewIndex];

  return (
    <section
      id="editorial-final"
      data-testid="section-editorial-final"
      aria-labelledby="editorial-final-heading"
      className="editorial-dark-section w-full bg-[#11100E] text-[#FAF8F3] pt-14 sm:pt-20 lg:pt-24 pb-12 sm:pb-16 transition-colors duration-300"
    >
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10">
        {/* =====================================================================
            1. TRÍCH DẪN NGHỆ THUẬT (EDITORIAL QUOTE)
            ===================================================================== */}
        <div className="text-center max-w-4xl mx-auto pb-12 sm:pb-16 border-b border-white/15">
          <div className="flex justify-center mb-5">
            <span className="w-12 h-12 rounded-full bg-[#F5E4A8]/10 border border-[#F5E4A8]/30 flex items-center justify-center text-[#F5E4A8]">
              <Quote className="w-5 h-5 fill-current" />
            </span>
          </div>
          <blockquote className="font-serif italic text-[clamp(1.35rem,3.2vw,2.25rem)] leading-[1.3] text-[#FAF8F3] tracking-[-0.01em] mb-6">
            &ldquo;Thời trang đích thực không nhằm tạo ra sự ồn ào thoáng chốc, mà là kiến tạo nên những phom dáng tĩnh lặng đủ sức vượt qua mọi đổi thay của thời gian.&rdquo;
          </blockquote>
          <div className="space-y-1">
            <cite className="not-italic font-mono text-xs sm:text-[13px] uppercase tracking-[0.24em] text-[#F5E4A8] font-bold">
              Giám Đốc Sáng Tạo Atelier Vérité
            </cite>
            <span className="block text-[11px] font-mono text-white/50 tracking-widest">
              PARIS · PLACE VENDÔME
            </span>
          </div>
        </div>

        {/* =====================================================================
            2. CAROUSEL ĐÁNH GIÁ TỰ CHUYỂN 6S (TESTIMONIALS CAROUSEL)
            ===================================================================== */}
        <div
          onMouseEnter={() => setIsPaused(true)}
          onMouseLeave={() => setIsPaused(false)}
          className="py-12 sm:py-16 border-b border-white/15 max-w-3xl mx-auto"
        >
          <div className="flex items-center justify-between gap-4 mb-6">
            <div className="flex items-center gap-1.5 text-[#F5E4A8]">
              {Array.from({ length: 5 }).map((_, i) => (
                <Star key={i} className="w-4 h-4 fill-current" />
              ))}
              <span className="font-mono text-xs font-semibold ml-2 text-[#FAF8F3]">
                5.0 / 5.0 (Hội Viên Patron)
              </span>
            </div>

            {/* Arrows */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setActiveReviewIndex(
                    (prev) => (prev - 1 + TESTIMONIALS.length) % TESTIMONIALS.length
                  )
                }
                aria-label="Đánh giá trước"
                className="min-w-[44px] min-h-[44px] rounded-full border border-white/20 hover:border-[#F5E4A8] hover:text-[#F5E4A8] text-white flex items-center justify-center transition-all duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5E4A8]"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() =>
                  setActiveReviewIndex((prev) => (prev + 1) % TESTIMONIALS.length)
                }
                aria-label="Đánh giá kế tiếp"
                className="min-w-[44px] min-h-[44px] rounded-full border border-white/20 hover:border-[#F5E4A8] hover:text-[#F5E4A8] text-white flex items-center justify-center transition-all duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5E4A8]"
              >
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Review Card with fade */}
          <div className="min-h-[140px] sm:min-h-[120px] flex flex-col justify-between">
            <p className="font-serif text-lg sm:text-xl text-[#FAF8F3] leading-relaxed italic mb-4">
              &ldquo;{currentReview.quote}&rdquo;
            </p>
            <div className="flex items-center justify-between border-t border-white/10 pt-3">
              <div>
                <span className="font-mono text-xs font-bold text-[#F5E4A8] uppercase tracking-[0.16em]">
                  {currentReview.author}
                </span>
                <span className="block text-[11px] font-mono text-white/60">
                  {currentReview.role} · {currentReview.location}
                </span>
              </div>
              <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-[#FAF8F3]/40">
                XÁC THỰC PATRON
              </span>
            </div>
          </div>

          {/* 6-Second Animated Progress Indicators */}
          <div className="flex items-center justify-center gap-1.5 mt-8">
            {TESTIMONIALS.map((t, idx) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveReviewIndex(idx)}
                aria-label={`Xem đánh giá ${idx + 1}`}
                className="p-2.5 -m-1 inline-flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5E4A8] rounded-full"
              >
                <span
                  className={`h-1 rounded-full transition-all duration-300 block ${
                    activeReviewIndex === idx
                      ? 'w-10 bg-[#F5E4A8]'
                      : 'w-2 bg-white/20 hover:bg-white/40'
                  }`}
                />
              </button>
            ))}
          </div>
        </div>

        {/* =====================================================================
            3. KHỐI TƯ VẤN PHỐI ĐỒ (ẢNH + 3 MỤC ICON SVG)
            ===================================================================== */}
        <div id="personal-styling-concierge" className="py-14 sm:py-20 border-b border-white/15">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 sm:gap-12 items-center">
            {/* Left 5 Cols: Large Atmospheric Styling Photo */}
            <div className="lg:col-span-5 relative aspect-[4/5] rounded-[3px] overflow-hidden border border-white/15 shadow-2xl bg-[#161512]">
              <img
                src="https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&fm=webp&w=1000&h=1250&q=85"
                alt="Chuyên gia cố vấn may đo và phối đồ riêng tư Atelier Vérité"
                width={1000}
                height={1250}
                loading="lazy"
                decoding="async"
                className="w-full h-full object-cover object-top"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/50 to-transparent pointer-events-none"
              />
              <div className="absolute bottom-5 inset-x-5 z-10 space-y-1.5">
                <span className="text-[10px] font-mono uppercase tracking-[0.24em] text-[#F5E4A8] bg-black/80 px-2.5 py-1 rounded-[2px] backdrop-blur-md border border-white/20 inline-block shadow-md">
                  SALON PRIVÉ · PLACE VENDÔME
                </span>
                <p className="font-serif text-sm sm:text-base text-[#FAF8F3] drop-shadow-md">
                  Phòng may đo thử đồ riêng tư cùng Giám đốc Phong cách
                </p>
              </div>
            </div>

            {/* Right 7 Cols: Title & 3 SVG Icon Feature Items */}
            <div className="lg:col-span-7 space-y-8">
              <div className="space-y-3">
                <div className="flex items-center gap-3 text-[11px] font-mono uppercase tracking-[0.24em] text-[#F5E4A8]">
                  <span className="font-bold">12</span>
                  <span className="w-6 h-px bg-[#F5E4A8]/60" aria-hidden="true" />
                  <span>DỊCH VỤ CỐ VẤN RIÊNG BIỆT · STYLIST CONCIERGE</span>
                </div>
                <h3
                  id="editorial-final-heading"
                  className="font-serif text-[clamp(1.6rem,3.5vw,2.25rem)] text-[#FAF8F3] tracking-[-0.01em] leading-snug"
                >
                  Trải nghiệm thử trang phục thượng khách tại gia
                </h3>
                <p className="text-xs sm:text-sm text-[#FAF8F3]/75 font-light leading-relaxed">
                  Chúng tôi mang cả không gian Maison danh giá đến tận phòng khách của quý khách, với sự đồng hành của chuyên gia cố vấn trang phục cao cấp và xe giao nhận chuyên dụng.
                </p>
              </div>

              {/* 3 Mục Icon SVG */}
              <div className="space-y-6">
                {/* Item 1 */}
                <div className="flex items-start gap-4">
                  <div className="w-12 h-12 rounded-[2px] bg-[#181714] border border-[#F5E4A8]/30 shadow-md flex items-center justify-center shrink-0 text-[#F5E4A8]">
                    <Scissors className="w-5 h-5" />
                  </div>
                  <div className="space-y-1">
                    <h4 className="font-serif text-lg text-[#FAF8F3]">
                      Lấy số đo nhân trắc học 1-1 riêng biệt
                    </h4>
                    <p className="text-xs sm:text-[13px] text-[#FAF8F3]/70 font-light leading-relaxed">
                      Đo đạc 28 chỉ số cơ học hình thể để tinh chỉnh độ rủ ve áo, hạ nách và vòng eo theo chuẩn Haute Couture.
                    </p>
                  </div>
                </div>

                {/* Item 2 */}
                <div className="flex items-start gap-4">
                  <div className="w-12 h-12 rounded-[2px] bg-[#181714] border border-[#F5E4A8]/30 shadow-md flex items-center justify-center shrink-0 text-[#F5E4A8]">
                    <Sparkles className="w-5 h-5" />
                  </div>
                  <div className="space-y-1">
                    <h4 className="font-serif text-lg text-[#FAF8F3]">
                      Bản phối trang phục độc bản theo sự kiện
                    </h4>
                    <p className="text-xs sm:text-[13px] text-[#FAF8F3]/70 font-light leading-relaxed">
                      Tuyển chọn sẵn 3 bản phối sàn diễn hoàn chỉnh từ áo măng tô, âu phục đến phụ kiện túi da ăn khớp với lịch trình quý khách.
                    </p>
                  </div>
                </div>

                {/* Item 3 */}
                <div className="flex items-start gap-4">
                  <div className="w-12 h-12 rounded-[2px] bg-[#181714] border border-[#F5E4A8]/30 shadow-md flex items-center justify-center shrink-0 text-[#F5E4A8]">
                    <Truck className="w-5 h-5" />
                  </div>
                  <div className="space-y-1">
                    <h4 className="font-serif text-lg text-[#FAF8F3]">
                      Giao nhận y phục bằng xe chuyên dụng
                    </h4>
                    <p className="text-xs sm:text-[13px] text-[#FAF8F3]/70 font-light leading-relaxed">
                      Trang phục treo mắc áo tuyết tùng phủ túi bọc lụa chống nhăn bụi, vận chuyển bằng xe chuyên dụng tới tư gia hoặc khách sạn.
                    </p>
                  </div>
                </div>
              </div>

              <div className="pt-2">
                <Link
                  to="/about"
                  className="min-h-[44px] px-7 py-3 rounded-[2px] bg-[#FAF8F3] text-[#12110F] hover:bg-[#D4AF37] hover:text-[#121217] text-[11px] font-mono uppercase tracking-[0.18em] font-semibold transition-all duration-200 inline-flex items-center gap-2 shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5E4A8]"
                >
                  <span>Đặt lịch hẹn cố vấn Stylist</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          </div>
        </div>

        {/* =====================================================================
            4. 3 CỘT ẢNH LỚN (3 LARGE EDITORIAL PHOTO COLUMNS)
            ===================================================================== */}
        <div id="editorial-visual-columns" className="py-14 sm:py-20 border-b border-white/15">
          <div className="flex items-center justify-between pb-3 mb-8 border-b border-white/10">
            <span className="text-[11px] font-mono uppercase tracking-[0.2em] text-[#F5E4A8]">
              KHÔNG GIAN NGHỆ THUẬT · GALLERY ARCHIVE
            </span>
            <span className="text-[10px] font-mono text-white/40">
              TRIPTYCH EDITIONS
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 sm:gap-8">
            {PHOTO_COLUMNS.map((col) => (
              <Link
                key={col.id}
                to={col.link}
                className="group relative aspect-[3/4] sm:aspect-[4/5] rounded-[3px] overflow-hidden border border-white/15 flex flex-col justify-end p-6 sm:p-7 bg-[#161512] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5E4A8]"
              >
                <img
                  src={col.image}
                  alt={col.title}
                  width={800}
                  height={1000}
                  loading="lazy"
                  decoding="async"
                  className="absolute inset-0 w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-105"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent pointer-events-none"
                />
                <div className="relative z-10 space-y-1.5">
                  <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-[#F5E4A8]">
                    {col.label}
                  </span>
                  <h4 className="font-serif text-xl sm:text-2xl text-[#FAF8F3] group-hover:text-[#F5E4A8] transition-colors leading-snug">
                    {col.title}
                  </h4>
                  <div className="flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-[0.16em] text-[#F5E4A8] group-hover:text-white pt-1">
                    <span>Xem tác phẩm</span>
                    <ArrowUpRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </div>

        {/* =====================================================================
            5. 4 USP (4 UNIQUE SELLING PROPOSITIONS)
            ===================================================================== */}
        <div id="editorial-usps" className="pt-12 sm:pt-16">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 sm:gap-8">
            {USP_LIST.map((usp) => {
              const IconComp = usp.icon;
              return (
                <div
                  key={usp.id}
                  className="p-5 sm:p-6 rounded-[3px] bg-[#161512]/60 border border-white/10 hover:border-[#F5E4A8]/40 transition-colors flex flex-col justify-between space-y-3"
                >
                  <div className="w-10 h-10 rounded-[2px] bg-[#F5E4A8]/10 border border-[#F5E4A8]/30 flex items-center justify-center text-[#F5E4A8] mb-1">
                    <IconComp className="w-5 h-5" />
                  </div>
                  <div className="space-y-1.5 flex-1">
                    <h5 className="font-serif text-base text-[#FAF8F3]">
                      {usp.title}
                    </h5>
                    <p className="text-xs text-[#FAF8F3]/70 font-light leading-relaxed">
                      {usp.description}
                    </p>
                  </div>
                  <div className="pt-2 border-t border-white/10 flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-[0.18em] text-[#F5E4A8]">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>CAM KẾT MAISON</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
};
