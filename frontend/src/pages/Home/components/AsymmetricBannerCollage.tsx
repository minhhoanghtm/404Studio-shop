import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { categoriesApi } from '@/shared/api';
import {
  MagneticLink,
  MaskHeading,
  RevealImage,
  ensureGsapSettle,
  useCurtainNavigate,
} from '../../../shared/motion';

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

interface DbCategoryRecord {
  _id?: string;
  id?: string;
  name?: string;
  slug?: string;
  image?: string;
}

function normalizeVi(text: string): string {
  return String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .trim();
}

const COLLECTION_GROUPS = {
  women: {
    keywords: ['ao nu', 'dam & vay', 'dam vay', 'dam', 'quan nu', 'quan & chan vay nu'],
  },
  men: {
    keywords: ['ao nam', 'quan nam', 'ao so mi', 'quan tay', 'vest'],
  },
  leather: {
    keywords: ['tui & ba lo', 'tui and ba lo', 'giay dep', 'phu kien'],
  },
};

export const AsymmetricBannerCollage: React.FC = () => {
  const sectionRef = useRef<HTMLElement>(null);
  const headerRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const curtainNavigate = useCurtainNavigate();
  const [dbCategories, setDbCategories] = useState<DbCategoryRecord[]>([]);

  useEffect(() => {
    let active = true;
    categoriesApi
      .getCategories()
      .then((res: any) => {
        if (!active) return;
        setDbCategories(Array.isArray(res?.data) ? res.data : []);
      })
      .catch(() => {
        // Keep verified fallback slugs
      });
    return () => {
      active = false;
    };
  }, []);

  const links = useMemo(() => {
    const resolveGroupHref = (group: { keywords: string[] }) => {
      if (!dbCategories.length) {
        return '/products';
      }
      const matchedSlugs = Array.from(
        new Set(
          dbCategories
            .filter((cat) => {
              const normName = normalizeVi(cat.name || '');
              const normSlug = normalizeVi(cat.slug || '');
              return group.keywords.some(
                (kw) =>
                  normName === kw ||
                  normName.includes(kw) ||
                  normSlug.includes(kw.replace(/\s+/g, '-'))
              );
            })
            .map((cat) => (cat.slug || cat._id || cat.id || '').trim())
            .filter(Boolean)
        )
      );
      return matchedSlugs.length > 0
        ? `/products?category=${encodeURIComponent(matchedSlugs.join(','))}`
        : '/products';
    };

    return {
      women: resolveGroupHref(COLLECTION_GROUPS.women),
      men: resolveGroupHref(COLLECTION_GROUPS.men),
      leather: resolveGroupHref(COLLECTION_GROUPS.leather),
    };
  }, [dbCategories]);

  // Coordinated 100ms stagger + editorial reveal (runs once, respects reduced motion)
  useEffect(() => {
    if (typeof window === 'undefined' || !gridRef.current) return;
    if (window.matchMedia(REDUCED_MOTION_QUERY).matches) return;

    let disposed = false;
    let observer: IntersectionObserver | null = null;
    let cancelSettle: (() => void) | null = null;
    let revertCtx: (() => void) | null = null;
    let failsafeTimer: number | null = null;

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
          if (failsafeTimer !== null) {
            window.clearTimeout(failsafeTimer);
            failsafeTimer = null;
          }
          const tl = gsap.timeline();
          if (headerRef.current) {
            tl.to(
              headerRef.current,
              { autoAlpha: 1, y: 0, duration: 0.65, ease: 'power3.out', overwrite: true },
              0
            );
          }
          tl.to(
            cards,
            { autoAlpha: 1, y: 0, duration: 0.68, stagger: 0.1, ease: 'power3.out', overwrite: true },
            0.06
          );
          if (clips && clips.length > 0) {
            tl.to(
              clips,
              {
                opacity: 1,
                duration: 0.75,
                stagger: 0.1,
                ease: 'power3.out',
                overwrite: true,
              },
              0.06
            );
          }
          if (scales && scales.length > 0) {
            tl.to(
              scales,
              {
                scale: 1,
                duration: 0.75,
                stagger: 0.1,
                ease: 'power3.out',
                overwrite: true,
              },
              0.06
            );
          }
          cancelSettle = ensureGsapSettle(gsap, 1100);
        };

        const rect = el.getBoundingClientRect();
        if (rect.bottom < 0) {
          if (headerRef.current) gsap.set(headerRef.current, { autoAlpha: 1, y: 0 });
          gsap.set(cards, { autoAlpha: 1, y: 0 });
          if (clips.length > 0) gsap.set(clips, { opacity: 1 });
          if (scales.length > 0) gsap.set(scales, { scale: 1 });
          return;
        }

        if (headerRef.current) gsap.set(headerRef.current, { autoAlpha: 0, y: 20 });
        gsap.set(cards, { autoAlpha: 0, y: 24 });
        if (clips.length > 0) gsap.set(clips, { opacity: 0 });
        if (scales.length > 0) gsap.set(scales, { scale: 1.04 });

        if (rect.top < window.innerHeight * 0.96) {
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
          { threshold: 0.05, rootMargin: '0px 0px -3% 0px' }
        );
        observer.observe(el);

        failsafeTimer = window.setTimeout(() => {
          if (!gridRef.current) return;
          const cur = gridRef.current.getBoundingClientRect();
          if (cur.top < window.innerHeight * 1.15) {
            observer?.disconnect();
            observer = null;
            playStagger();
          }
        }, 1800);
      }, sectionRef);

      revertCtx = () => ctx.revert();
    }, () => {});

    return () => {
      disposed = true;
      observer?.disconnect();
      if (failsafeTimer !== null) window.clearTimeout(failsafeTimer);
      cancelSettle?.();
      revertCtx?.();
    };
  }, []);

  const handleCardNavigate = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    curtainNavigate(href);
  };

  return (
    <section
      ref={sectionRef}
      data-testid="section-asymmetric-collage"
      aria-labelledby="collage-section-heading"
      className="w-full bg-[#F7F5EF] dark:bg-[var(--bg-alt)] text-[var(--text-primary)] py-14 sm:py-16 lg:py-20 border-y border-[#EAE5DB] dark:border-[var(--border)]"
    >
      <div className="max-w-[1360px] mx-auto px-5 sm:px-8 lg:px-12">
        {/* Editorial Header */}
        <div ref={headerRef} className="section-header mb-8 lg:mb-10">
          <div className="section-header-copy space-y-2">
            <div className="inline-flex items-center gap-2.5 text-[11px] font-mono uppercase tracking-[0.22em] text-[#536B5B]">
              <span className="w-7 h-px bg-[#C5AD7A]" aria-hidden="true" />
              <span>BỘ SƯU TẬP ĐẶC BIỆT</span>
            </div>
            <MaskHeading
              as="h2"
              id="collage-section-heading"
              lines={['Tuyển tập mùa mới']}
              className="section-title font-serif font-light text-[#34483B] dark:text-[var(--text-heading)]"
            />
            <p className="section-subtitle font-sans text-[15px] lg:text-base text-[var(--text-secondary)] leading-[1.6] font-normal">
              Ba góc nhìn định hình thẩm mỹ đương đại Atelier Vérité.
            </p>
          </div>

          <MagneticLink
            to="/collections"
            variant="solid-dark"
            className="section-header-actions group !bg-[#34483B] hover:!bg-[#536B5B] !text-[#FDFCF9] transition-colors duration-300 active:scale-[0.98]"
          >
            <span>Khám phá bộ sưu tập</span>
            <ArrowUpRight className="w-4 h-4 stroke-[1.5] transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </MagneticLink>
        </div>

        {/* Asymmetric 12-Column Editorial Mosaic (Left 58% / Right 42%) */}
        <div ref={gridRef} className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-stretch">
          {/* Frame 1: Left Hero Portrait — Trang phục Nữ (7 Cols) */}
          <Link
            to={links.women}
            data-testid="collection-card-women"
            onClick={(e) => handleCardNavigate(e, links.women)}
            className="av-collage-card av-cover-frame editorial-dark-card group lg:col-span-7 relative min-h-[380px] sm:min-h-[440px] lg:min-h-[540px] flex flex-col overflow-hidden rounded-[14px] border border-[#EAE5DB] md:hover:border-[#A8BFA9] md:hover:-translate-y-[5px] md:hover:shadow-[0_20px_42px_-16px_rgba(52,72,59,0.24)] active:scale-[0.98] transition-all duration-[360ms] ease-[cubic-bezier(0.22,1,0.36,1)] bg-[#DCE8DC]/40 will-change-transform"
          >
            <RevealImage
              src="https://images.unsplash.com/photo-1539109136881-3be0616acf4b?auto=format&fit=crop&fm=webp&w=1400&h=1200&q=85"
              alt="Trang phục Nữ Atelier Vérité"
              width={1400}
              height={1200}
              managedReveal
              parallax
              wrapperClassName="w-full h-full flex-1 flex flex-col justify-end p-7 sm:p-10"
            >
              <div
                aria-hidden="true"
                className="av-cover-scrim absolute inset-0 pointer-events-none z-[1] transition-opacity duration-300"
                style={{
                  background:
                    'linear-gradient(to top, rgba(20, 26, 22, 0.78) 0%, rgba(20, 26, 22, 0.22) 42%, transparent 70%)',
                }}
              />
              <div className="relative z-10 flex items-end justify-between gap-4">
                <div className="space-y-2 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] md:group-hover:-translate-y-0.5">
                  <span className="inline-block px-2.5 py-1 rounded-full bg-[#FDFCF9]/15 backdrop-blur-xs border border-[#C5AD7A]/60 font-mono text-[10px] uppercase tracking-[0.18em] text-[#FDFCF9]">
                    BỘ SƯU TẬP MỚI
                  </span>
                  <h3 className="av-cover-caption font-serif font-light text-[clamp(1.85rem,2.7vw,2.6rem)] text-[#FDFCF9] leading-[1.08] tracking-[-0.01em]">
                    Trang phục Nữ
                  </h3>
                  <p className="font-sans text-xs sm:text-sm text-[#FDFCF9]/85 max-w-md">
                    Lụa tơ tằm, đầm dạ tiệc và phom dáng mềm mại.
                  </p>
                </div>
                <span className="w-10 h-10 rounded-full bg-[#FDFCF9]/90 text-[#34483B] group-hover:bg-[#536B5B] group-hover:text-[#FDFCF9] flex items-center justify-center shrink-0 transition-colors duration-300">
                  <ArrowUpRight className="av-cover-arrow w-5 h-5 stroke-[1.5] transition-transform duration-300 md:group-hover:translate-x-1" />
                </span>
              </div>
            </RevealImage>
          </Link>

          {/* Right Column: 2 Stacked Horizontal Frames (5 Cols) */}
          <div className="lg:col-span-5 flex flex-col gap-5 lg:gap-6">
            {/* Frame 2: Âu phục Nam */}
            <Link
              to={links.men}
              data-testid="collection-card-men"
              onClick={(e) => handleCardNavigate(e, links.men)}
              className="av-collage-card av-cover-frame editorial-dark-card group relative min-h-[250px] lg:flex-[1.1] flex flex-col overflow-hidden rounded-[14px] border border-[#EAE5DB] md:hover:border-[#A8BFA9] md:hover:-translate-y-[4px] md:hover:shadow-[0_18px_36px_-14px_rgba(52,72,59,0.22)] active:scale-[0.98] transition-all duration-[360ms] ease-[cubic-bezier(0.22,1,0.36,1)] bg-[#DCE8DC]/40 will-change-transform"
            >
              <RevealImage
                src="https://images.unsplash.com/photo-1593030761757-71fae45fa0e7?auto=format&fit=crop&fm=webp&w=1000&h=800&q=85"
                alt="Âu phục Nam Atelier Vérité"
                width={1000}
                height={800}
                managedReveal
                parallax
                wrapperClassName="w-full h-full flex-1 flex flex-col justify-end p-6 sm:p-8"
              >
                <div
                  aria-hidden="true"
                  className="av-cover-scrim absolute inset-0 pointer-events-none z-[1]"
                  style={{
                    background:
                      'linear-gradient(to top, rgba(20, 26, 22, 0.78) 0%, rgba(20, 26, 22, 0.18) 45%, transparent 72%)',
                  }}
                />
                <div className="relative z-10 flex items-end justify-between gap-4">
                  <div className="space-y-1 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] md:group-hover:-translate-y-0.5">
                    <h3 className="av-cover-caption font-serif font-light text-[clamp(1.5rem,2.1vw,2rem)] text-[#FDFCF9] leading-[1.12]">
                      Âu phục Nam
                    </h3>
                    <p className="font-sans text-xs text-[#FDFCF9]/85">
                      Vest, sơ mi và đường cắt may chuẩn mực.
                    </p>
                  </div>
                  <span className="w-9 h-9 rounded-full bg-[#FDFCF9]/90 text-[#34483B] group-hover:bg-[#536B5B] group-hover:text-[#FDFCF9] flex items-center justify-center shrink-0 transition-colors duration-300">
                    <ArrowUpRight className="av-cover-arrow w-4 h-4 stroke-[1.5] transition-transform duration-300 md:group-hover:translate-x-1" />
                  </span>
                </div>
              </RevealImage>
            </Link>

            {/* Frame 3: Đồ da thủ công */}
            <Link
              to={links.leather}
              data-testid="collection-card-leather"
              onClick={(e) => handleCardNavigate(e, links.leather)}
              className="av-collage-card av-cover-frame editorial-dark-card group relative min-h-[230px] lg:flex-[0.9] flex flex-col overflow-hidden rounded-[14px] border border-[#EAE5DB] md:hover:border-[#A8BFA9] md:hover:-translate-y-[4px] md:hover:shadow-[0_18px_36px_-14px_rgba(52,72,59,0.22)] active:scale-[0.98] transition-all duration-[360ms] ease-[cubic-bezier(0.22,1,0.36,1)] bg-[#DCE8DC]/40 will-change-transform"
            >
              <RevealImage
                src="https://images.unsplash.com/photo-1594223274512-ad4803739b7c?auto=format&fit=crop&fm=webp&w=1000&h=750&q=85"
                alt="Đồ da thủ công Atelier Vérité"
                width={1000}
                height={750}
                managedReveal
                parallax
                wrapperClassName="w-full h-full flex-1 flex flex-col justify-end p-6 sm:p-8"
              >
                <div
                  aria-hidden="true"
                  className="av-cover-scrim absolute inset-0 pointer-events-none z-[1]"
                  style={{
                    background:
                      'linear-gradient(to top, rgba(20, 26, 22, 0.78) 0%, rgba(20, 26, 22, 0.18) 45%, transparent 72%)',
                  }}
                />
                <div className="relative z-10 flex items-end justify-between gap-4">
                  <div className="space-y-1 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] md:group-hover:-translate-y-0.5">
                    <h3 className="av-cover-caption font-serif font-light text-[clamp(1.5rem,2.1vw,2rem)] text-[#FDFCF9] leading-[1.12]">
                      Đồ da thủ công
                    </h3>
                    <p className="font-sans text-xs text-[#FDFCF9]/85">
                      Túi xách và phụ kiện da chế tác tỉ mỉ.
                    </p>
                  </div>
                  <span className="w-9 h-9 rounded-full bg-[#FDFCF9]/90 text-[#34483B] group-hover:bg-[#536B5B] group-hover:text-[#FDFCF9] flex items-center justify-center shrink-0 transition-colors duration-300">
                    <ArrowUpRight className="av-cover-arrow w-4 h-4 stroke-[1.5] transition-transform duration-300 md:group-hover:translate-x-1" />
                  </span>
                </div>
              </RevealImage>
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
};
