import React, { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { MagneticLink, MaskHeading, RevealImage, ensureGsapSettle } from '../../../shared/motion';

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

export const AsymmetricBannerCollage: React.FC = () => {
  const gridRef = useRef<HTMLDivElement>(null);

  // Coordinated 100ms stagger + bottom-up clip-path reveal + scale 1.15 -> 1
  useEffect(() => {
    if (typeof window === 'undefined' || !gridRef.current) return;
    if (window.matchMedia(REDUCED_MOTION_QUERY).matches) return;

    let disposed = false;
    let observer: IntersectionObserver | null = null;
    let cancelSettle: (() => void) | null = null;
    let revertCtx: (() => void) | null = null;

    void import('gsap').then((gsapMod) => {
      if (disposed || !gridRef.current) return;
      const gsap = gsapMod.gsap || gsapMod.default;
      const el = gridRef.current;

      const ctx = gsap.context(() => {
        const cards = el.querySelectorAll('.av-collage-card');
        const clips = el.querySelectorAll('[data-reveal-clip]');
        const scales = el.querySelectorAll('[data-reveal-scale]');
        if (!cards || cards.length === 0) return;

        const playStagger = () => {
          const tl = gsap.timeline();
          tl.to(
            cards,
            { autoAlpha: 1, y: 0, duration: 0.75, stagger: 0.1, ease: 'power3.out', overwrite: true },
            0
          );
          if (clips && clips.length > 0) {
            tl.to(
              clips,
              {
                clipPath: 'inset(0% 0% 0% 0%)',
                duration: 0.85,
                stagger: 0.1,
                ease: 'power3.out',
                overwrite: true,
              },
              0
            );
          }
          if (scales && scales.length > 0) {
            tl.to(
              scales,
              {
                scale: 1,
                duration: 0.98,
                stagger: 0.1,
                ease: 'power3.out',
                overwrite: true,
              },
              0
            );
          }
          cancelSettle = ensureGsapSettle(gsap, 1300);
        };

        const rect = el.getBoundingClientRect();
        if (rect.bottom < 0) {
          gsap.set(cards, { autoAlpha: 1, y: 0 });
          if (clips.length > 0) gsap.set(clips, { clipPath: 'inset(0% 0% 0% 0%)' });
          if (scales.length > 0) gsap.set(scales, { scale: 1 });
          return;
        }

        gsap.set(cards, { autoAlpha: 0, y: 24 });
        if (clips.length > 0) gsap.set(clips, { clipPath: 'inset(100% 0% 0% 0%)' });
        if (scales.length > 0) gsap.set(scales, { scale: 1.15 });

        if (rect.top < window.innerHeight * 0.95) {
          playStagger();
          return;
        }

        observer = new IntersectionObserver(
          ([entry]) => {
            if (entry.isIntersecting) {
              observer?.disconnect();
              observer = null;
              playStagger();
            }
          },
          { threshold: 0.03, rootMargin: '0px 0px -3% 0px' }
        );
        observer.observe(el);
      }, gridRef);

      revertCtx = () => ctx.revert();
    });

    return () => {
      disposed = true;
      observer?.disconnect();
      cancelSettle?.();
      revertCtx?.();
    };
  }, []);

  return (
    <section
      data-testid="section-asymmetric-collage"
      aria-labelledby="collage-section-heading"
      className="w-full bg-[#F4F0E8] text-[#1A1A17] py-24 lg:py-[140px]"
    >
      <div className="max-w-[1360px] mx-auto px-6 sm:px-8 lg:px-12">
        {/* Section Header: 1 Masked Title (<=6 words) + 1 Description (<=12 words) + 1 Magnetic Button */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12 lg:mb-16">
          <div className="space-y-3 max-w-xl">
            <MaskHeading
              as="h2"
              id="collage-section-heading"
              lines={['Tuyển tập', 'mùa mới']}
              className="font-serif font-light text-[clamp(2.25rem,3.8vw,3.5rem)] leading-[1.06] tracking-[-0.02em] text-[#1A1A17]"
            />
            <p className="font-sans text-[15px] lg:text-base text-[#6E685F] leading-[1.6] font-normal">
              Ba góc nhìn định hình thẩm mỹ đương đại Atelier Vérité.
            </p>
          </div>

          <MagneticLink to="/collections" variant="solid-dark" className="self-start md:self-end shrink-0">
            <span>Khám phá bộ sưu tập</span>
            <ArrowUpRight className="w-4 h-4 stroke-[1.5]" />
          </MagneticLink>
        </div>

        {/* Asymmetric 12-Column Editorial Mosaic (Stagger 100ms, Hover Zoom 1.04, Parallax ±8%) */}
        <div ref={gridRef} className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-stretch">
          {/* Frame 1: Left Tall Portrait (7 Cols) */}
          <Link
            to="/products?category=women"
            className="av-collage-card av-cover-frame editorial-dark-card lg:col-span-7 relative min-h-[440px] sm:min-h-[540px] lg:min-h-[640px] flex flex-col overflow-hidden rounded-[6px] bg-[#EAE4D8] will-change-transform"
          >
            <RevealImage
              src="https://images.unsplash.com/photo-1539109136881-3be0616acf4b?auto=format&fit=crop&fm=webp&w=1400&h=1200&q=85"
              alt="Trang phục Nữ Atelier Vérité"
              width={1400}
              height={1200}
              managedReveal
              parallax
              wrapperClassName="w-full h-full flex-1 flex flex-col justify-end p-8 sm:p-10"
            >
              <div
                aria-hidden="true"
                className="av-cover-scrim absolute inset-0 pointer-events-none z-[1]"
                style={{
                  background:
                    'linear-gradient(to top, rgba(18, 17, 15, 0.72) 0%, rgba(18, 17, 15, 0.18) 38%, transparent 65%)',
                }}
              />
              <div className="relative z-10 flex items-end justify-between gap-4">
                <h3 className="av-cover-caption font-serif font-light text-[clamp(1.75rem,2.6vw,2.5rem)] text-[#FAF8F3] leading-[1.1] tracking-[-0.01em]">
                  Trang phục Nữ
                </h3>
                <ArrowUpRight className="av-cover-arrow w-6 h-6 text-[#FAF8F3] stroke-[1.4] shrink-0" />
              </div>
            </RevealImage>
          </Link>

          {/* Right Column: 2 Unequal Stacked Frames (5 Cols) */}
          <div className="lg:col-span-5 flex flex-col gap-6 lg:gap-8">
            {/* Frame 2: Menswear Tailoring */}
            <Link
              to="/products?category=men"
              className="av-collage-card av-cover-frame editorial-dark-card relative min-h-[280px] lg:flex-[1.15] flex flex-col overflow-hidden rounded-[6px] bg-[#EAE4D8] will-change-transform"
            >
              <RevealImage
                src="https://images.unsplash.com/photo-1593030761757-71fae45fa0e7?auto=format&fit=crop&fm=webp&w=1000&h=800&q=85"
                alt="Âu phục Nam Atelier Vérité"
                width={1000}
                height={800}
                managedReveal
                parallax
                wrapperClassName="w-full h-full flex-1 flex flex-col justify-end p-7 sm:p-8"
              >
                <div
                  aria-hidden="true"
                  className="av-cover-scrim absolute inset-0 pointer-events-none z-[1]"
                  style={{
                    background:
                      'linear-gradient(to top, rgba(18, 17, 15, 0.72) 0%, rgba(18, 17, 15, 0.16) 42%, transparent 70%)',
                  }}
                />
                <div className="relative z-10 flex items-end justify-between gap-4">
                  <h3 className="av-cover-caption font-serif font-light text-[clamp(1.5rem,2.1vw,2rem)] text-[#FAF8F3] leading-[1.12]">
                    Âu phục Nam
                  </h3>
                  <ArrowUpRight className="av-cover-arrow w-5 h-5 text-[#FAF8F3] stroke-[1.4] shrink-0" />
                </div>
              </RevealImage>
            </Link>

            {/* Frame 3: Handcrafted Leather */}
            <Link
              to="/products?category=accessories"
              className="av-collage-card av-cover-frame editorial-dark-card relative min-h-[240px] lg:flex-[0.85] flex flex-col overflow-hidden rounded-[6px] bg-[#EAE4D8] will-change-transform"
            >
              <RevealImage
                src="https://images.unsplash.com/photo-1594223274512-ad4803739b7c?auto=format&fit=crop&fm=webp&w=1000&h=750&q=85"
                alt="Đồ da thủ công Atelier Vérité"
                width={1000}
                height={750}
                managedReveal
                parallax
                wrapperClassName="w-full h-full flex-1 flex flex-col justify-end p-7 sm:p-8"
              >
                <div
                  aria-hidden="true"
                  className="av-cover-scrim absolute inset-0 pointer-events-none z-[1]"
                  style={{
                    background:
                      'linear-gradient(to top, rgba(18, 17, 15, 0.72) 0%, rgba(18, 17, 15, 0.16) 42%, transparent 70%)',
                  }}
                />
                <div className="relative z-10 flex items-end justify-between gap-4">
                  <h3 className="av-cover-caption font-serif font-light text-[clamp(1.5rem,2.1vw,2rem)] text-[#FAF8F3] leading-[1.12]">
                    Đồ da thủ công
                  </h3>
                  <ArrowUpRight className="av-cover-arrow w-5 h-5 text-[#FAF8F3] stroke-[1.4] shrink-0" />
                </div>
              </RevealImage>
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
};
