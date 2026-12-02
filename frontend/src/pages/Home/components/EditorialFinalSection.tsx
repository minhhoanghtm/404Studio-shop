import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, ArrowUpRight, Star } from 'lucide-react';
import { MagneticLink, MaskHeading, RevealImage } from '../../../shared/motion';

interface Testimonial {
  id: string;
  quote: string;
  author: string;
  location: string;
}

const TESTIMONIALS: Testimonial[] = [
  {
    id: 't-01',
    quote:
      'Từng đường may bọc mép lụa và phom vai chuẩn mực mang lại cảm giác vừa vặn hiếm thấy.',
    author: 'Hélène Laurent',
    location: 'Paris',
  },
  {
    id: 't-02',
    quote:
      'Chất len Biella có độ đầm và độ rủ tự nhiên, giữ phom thanh lịch suốt cả ngày dài.',
    author: 'Arthur Sterling',
    location: 'London',
  },
  {
    id: 't-03',
    quote:
      'Đầm lụa cắt xéo ôm nhẹ theo từng cử động, dịch vụ thử đồ tại tư gia rất chu đáo.',
    author: 'Trần Mai Anh',
    location: 'TP. Hồ Chí Minh',
  },
];

export const EditorialFinalSection: React.FC = () => {
  const [activeReviewIndex, setActiveReviewIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const quoteRef = useRef<HTMLQuoteElement>(null);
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

  useEffect(() => {
    if (isPaused || reducedMotion) return;
    const interval = setInterval(() => {
      setActiveReviewIndex((prev) => (prev + 1) % TESTIMONIALS.length);
    }, 6000);
    return () => clearInterval(interval);
  }, [isPaused, reducedMotion]);

  // Smooth opacity + transform settle when testimonial quote changes
  useEffect(() => {
    if (reducedMotion || typeof window === 'undefined' || !quoteRef.current) return;
    let disposed = false;
    void import('gsap').then((mod) => {
      if (disposed || !quoteRef.current) return;
      const gsap = mod.gsap || mod.default;
      gsap.fromTo(
        quoteRef.current,
        { autoAlpha: 0, y: 10 },
        { autoAlpha: 1, y: 0, duration: 0.55, ease: 'power3.out', overwrite: true }
      );
    });
    return () => {
      disposed = true;
    };
  }, [activeReviewIndex, reducedMotion]);

  const currentReview = TESTIMONIALS[activeReviewIndex];

  return (
    <section
      id="editorial-final"
      data-testid="section-editorial-final"
      aria-labelledby="editorial-final-heading"
      className="w-full bg-[#F4F0E8] text-[#1A1A17] pt-[clamp(24px,4vh,40px)] pb-24 lg:pb-[120px]"
    >
      <div className="max-w-[1360px] mx-auto px-6 sm:px-8 lg:px-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-12 items-center">
          {/* Left 5 Cols: Large Salon Portrait (Bottom-Up Clip-Path + Scale 1.15->1 + Parallax ±8% + Hover Zoom 1.04) */}
          <div className="lg:col-span-5">
            <RevealImage
              src="https://images.unsplash.com/photo-1531746020798-e6953c6e8e04?auto=format&fit=crop&fm=webp&w=1000&h=1250&q=85"
              alt="Không gian tư vấn phong cách riêng tư Atelier Vérité"
              width={1000}
              height={1250}
              parallax
              hoverZoom
              wrapperClassName="aspect-[4/5] max-h-[580px] bg-[#EAE4D8] rounded-[6px]"
            />
          </div>

          {/* Right 6 Cols: Styling Concierge (1 Masked Title + 1 Desc + 1 Magnetic Button) + Patron Testimonial */}
          <div className="lg:col-span-6 lg:col-start-7 flex flex-col justify-between space-y-12 lg:space-y-16">
            <div className="space-y-5 max-w-lg">
              <MaskHeading
                as="h2"
                id="editorial-final-heading"
                lines={['Dịch vụ', 'tư vấn riêng']}
                className="font-serif font-light text-[clamp(2.25rem,3.8vw,3.5rem)] leading-[1.06] tracking-[-0.02em] text-[#1A1A17]"
              />
              <p className="font-sans text-[15px] lg:text-base text-[#6E685F] leading-[1.6] font-normal">
                Trải nghiệm thử đồ riêng tư tại salon hoặc tư gia.
              </p>
              <div className="pt-2">
                <MagneticLink to="/contact" variant="solid-dark">
                  <span>Đặt lịch hẹn</span>
                  <ArrowUpRight className="w-4 h-4 stroke-[1.5]" />
                </MagneticLink>
              </div>
            </div>

            {/* Bottom: Quiet Patron Testimonial Switcher */}
            <div
              onMouseEnter={() => setIsPaused(true)}
              onMouseLeave={() => setIsPaused(false)}
              className="pt-10 border-t border-[#DFD9CC] space-y-6"
            >
              <div className="flex items-center gap-1 text-[#7B5F13]">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Star key={i} className="w-3.5 h-3.5 fill-current" />
                ))}
              </div>

              <blockquote
                ref={quoteRef}
                className="font-serif italic font-light text-[clamp(1.35rem,2.2vw,1.75rem)] leading-[1.42] text-[#1A1A17] min-h-[96px] will-change-transform"
              >
                &ldquo;{currentReview.quote}&rdquo;
              </blockquote>

              <div className="flex items-center justify-between gap-4">
                <p className="font-sans text-[14px] text-[#6E685F]">
                  {currentReview.author} · {currentReview.location}
                </p>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setActiveReviewIndex(
                        (prev) => (prev - 1 + TESTIMONIALS.length) % TESTIMONIALS.length
                      )
                    }
                    aria-label="Nhận xét trước"
                    className="w-11 h-11 rounded-full border border-[#DFD9CC] text-[#1A1A17] hover:opacity-70 flex items-center justify-center transition-opacity duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer"
                  >
                    <ArrowLeft className="w-4 h-4 stroke-[1.5]" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setActiveReviewIndex((prev) => (prev + 1) % TESTIMONIALS.length)
                    }
                    aria-label="Nhận xét kế tiếp"
                    className="w-11 h-11 rounded-full border border-[#DFD9CC] text-[#1A1A17] hover:opacity-70 flex items-center justify-center transition-opacity duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer"
                  >
                    <ArrowRight className="w-4 h-4 stroke-[1.5]" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
