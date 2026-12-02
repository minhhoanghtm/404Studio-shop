import React, { useEffect, useRef } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { MagneticLink, MaskHeading } from '../../../shared/motion';

interface StoryChapter {
  id: string;
  text: string;
  image: string;
  alt: string;
}

const STORY_CHAPTERS: StoryChapter[] = [
  {
    id: 'ch-01',
    text: 'Sợi len nguyên bản và lụa tơ tằm tuyển chọn.',
    image:
      'https://images.unsplash.com/photo-1558171813-4c088753af8f?auto=format&fit=crop&fm=webp&w=1200&h=1500&q=85',
    alt: 'Chất liệu dệt tự nhiên và đường cắt kiến trúc Atelier Vérité',
  },
  {
    id: 'ch-02',
    text: 'Đường cắt canh xéo thủ công tôn vinh chuyển động.',
    image:
      'https://images.unsplash.com/photo-1441986300917-64674bd600d8?auto=format&fit=crop&fm=webp&w=1200&h=1500&q=85',
    alt: 'Không gian chế tác thủ công tại xưởng may Atelier Vérité',
  },
  {
    id: 'ch-03',
    text: 'Hoàn thiện tỉ mỉ từng mũi khâu bền theo năm tháng.',
    image:
      'https://images.unsplash.com/photo-1556905055-8f358a7a47b2?auto=format&fit=crop&fm=webp&w=1200&h=1500&q=85',
    alt: 'Chi tiết hoàn thiện trang phục lưu trữ Atelier Vérité',
  },
];

export const IconicProductStory: React.FC = () => {
  const sectionRef = useRef<HTMLElement>(null);
  const progressFillRef = useRef<HTMLDivElement>(null);
  const textRefs = useRef<Array<HTMLParagraphElement | null>>([]);
  const photoClipRefs = useRef<Array<HTMLDivElement | null>>([]);
  const photoImgRefs = useRef<Array<HTMLImageElement | null>>([]);

  useEffect(() => {
    if (typeof window === 'undefined' || !sectionRef.current) return;

    let disposed = false;
    let mmInstance: any = null;

    void Promise.all([import('gsap'), import('gsap/ScrollTrigger')]).then(
      ([gsapMod, stMod]) => {
        if (disposed || !sectionRef.current) return;
        const gsap = gsapMod.gsap || gsapMod.default;
        const ScrollTrigger = stMod.ScrollTrigger || stMod.default;
        gsap.registerPlugin(ScrollTrigger);

        const mm = gsap.matchMedia();
        mmInstance = mm;

        // Desktop-only pinned & scrubbed story moment (disabled on mobile & reduced motion)
        mm.add(
          '(min-width: 1024px) and (prefers-reduced-motion: no-preference)',
          () => {
            const t0 = textRefs.current[0];
            const t1 = textRefs.current[1];
            const t2 = textRefs.current[2];
            const c1 = photoClipRefs.current[1];
            const c2 = photoClipRefs.current[2];
            const img0 = photoImgRefs.current[0];
            const img1 = photoImgRefs.current[1];
            const img2 = photoImgRefs.current[2];
            const prog = progressFillRef.current;

            if (!t0 || !t1 || !t2 || !c1 || !c2 || !img0 || !img1 || !img2) return;

            gsap.set(t0, { autoAlpha: 1, y: 0 });
            gsap.set([t1, t2], { autoAlpha: 0, y: 20 });
            gsap.set([c1, c2], { clipPath: 'inset(100% 0% 0% 0%)' });
            gsap.set(img0, { scale: 1 });
            gsap.set([img1, img2], { scale: 1.14 });
            if (prog) gsap.set(prog, { scaleX: 0.333 });

            const tl = gsap.timeline({
              scrollTrigger: {
                trigger: sectionRef.current,
                start: 'top top',
                end: '+=180%',
                pin: true,
                scrub: 0.6,
                anticipatePin: 1,
                invalidateOnRefresh: true,
                refreshPriority: 5,
              },
            });

            // Hold Chapter 1 briefly, then transition Chapter 1 -> Chapter 2 in tight lockstep
            tl.to({}, { duration: 0.2 })
              .to(t0, { autoAlpha: 0, y: -18, duration: 0.32, ease: 'power3.out' }, 'step1')
              .to(t1, { autoAlpha: 1, y: 0, duration: 0.42, ease: 'power3.out' }, 'step1+=0.08')
              .to(
                c1,
                { clipPath: 'inset(0% 0% 0% 0%)', duration: 0.45, ease: 'power3.out' },
                'step1'
              )
              .to(img1, { scale: 1, duration: 0.48, ease: 'power3.out' }, 'step1')
              .to(img0, { scale: 1.06, duration: 0.48, ease: 'power3.out' }, 'step1');

            if (prog) {
              tl.to(prog, { scaleX: 0.666, duration: 0.45, ease: 'power3.out' }, 'step1');
            }

            // Hold Chapter 2 briefly, then transition Chapter 2 -> Chapter 3 in tight lockstep
            tl.to({}, { duration: 0.2 })
              .to(t1, { autoAlpha: 0, y: -18, duration: 0.32, ease: 'power3.out' }, 'step2')
              .to(t2, { autoAlpha: 1, y: 0, duration: 0.42, ease: 'power3.out' }, 'step2+=0.08')
              .to(
                c2,
                { clipPath: 'inset(0% 0% 0% 0%)', duration: 0.45, ease: 'power3.out' },
                'step2'
              )
              .to(img2, { scale: 1, duration: 0.48, ease: 'power3.out' }, 'step2')
              .to(img1, { scale: 1.06, duration: 0.48, ease: 'power3.out' }, 'step2');

            if (prog) {
              tl.to(prog, { scaleX: 1, duration: 0.45, ease: 'power3.out' }, 'step2');
            }

            tl.to({}, { duration: 0.25 });

            // Refresh downstream triggers once pin spacer is inserted
            ScrollTrigger.sort();
            requestAnimationFrame(() => {
              ScrollTrigger.refresh();
            });
          },
          sectionRef
        );
      }
    );

    return () => {
      disposed = true;
      mmInstance?.revert();
    };
  }, []);

  return (
    <section
      ref={sectionRef}
      data-testid="section-iconic-story"
      aria-labelledby="iconic-story-heading"
      className="editorial-dark-section relative w-full min-h-[100svh] flex items-center bg-[#181715] text-[#FAF8F3] py-24 lg:py-[120px] overflow-hidden"
    >
      <div className="w-full max-w-[1360px] mx-auto px-6 sm:px-8 lg:px-12">
        {/* Offset Architectural Pinned Split */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-10 items-center">
          {/* Left Column: Masked Heading + Scrubbed Chapter Line + Progress Hairline + 1 Magnetic CTA */}
          <div className="lg:col-span-5 space-y-8 max-w-md">
            <MaskHeading
              as="h2"
              id="iconic-story-heading"
              lines={['Câu chuyện', 'bộ sưu tập']}
              className="font-serif font-light text-[clamp(2.25rem,3.8vw,3.5rem)] leading-[1.06] tracking-[-0.02em] text-[#FAF8F3]"
            />

            {/* Single-sentence scrubbed text stage (At any scroll point, only 1 line <=12 words is visible) */}
            <div className="relative min-h-[56px]">
              {STORY_CHAPTERS.map((chapter, idx) => (
                <p
                  key={chapter.id}
                  ref={(el) => {
                    textRefs.current[idx] = el;
                  }}
                  style={idx > 0 ? { opacity: 0, visibility: 'hidden' } : undefined}
                  className={`${
                    idx === 0 ? 'relative' : 'absolute inset-0'
                  } font-sans text-[15px] lg:text-base text-[#B8B1A6] leading-[1.6] font-normal will-change-transform`}
                >
                  {chapter.text}
                </p>
              ))}
            </div>

            {/* Subtle GPU scaleX Scrub Progress Hairline (Desktop only) */}
            <div
              aria-hidden="true"
              className="hidden lg:block w-28 h-[1.5px] bg-white/15 overflow-hidden"
            >
              <div
                ref={progressFillRef}
                style={{ transform: 'scaleX(0.333)' }}
                className="w-full h-full bg-[#FAF8F3] origin-left will-change-transform"
              />
            </div>

            <div className="pt-1">
              <MagneticLink to="/about" variant="solid-light">
                <span>Tìm hiểu Atelier</span>
                <ArrowUpRight className="w-4 h-4 stroke-[1.5]" />
              </MagneticLink>
            </div>
          </div>

          {/* Right Column: Layered Scrubbed Image Frame (Bottom-up clip-path transition) */}
          <div className="lg:col-span-6 lg:col-start-7">
            <div className="av-cover-frame relative w-full aspect-[4/5] max-h-[600px] overflow-hidden rounded-[6px] bg-[#22201D]">
              <div className="av-cover-media relative w-full h-full">
                {STORY_CHAPTERS.map((chapter, idx) => (
                  <div
                    key={chapter.id}
                    ref={(el) => {
                      photoClipRefs.current[idx] = el;
                    }}
                    style={
                      idx > 0
                        ? { clipPath: 'inset(100% 0% 0% 0%)', zIndex: idx + 1 }
                        : { zIndex: 1 }
                    }
                    className="absolute inset-0 w-full h-full overflow-hidden will-change-[clip-path]"
                  >
                    <img
                      ref={(el) => {
                        photoImgRefs.current[idx] = el;
                      }}
                      src={chapter.image}
                      alt={chapter.alt}
                      width={1200}
                      height={1500}
                      loading="eager"
                      decoding="async"
                      className="w-full h-full object-cover object-center will-change-transform"
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
