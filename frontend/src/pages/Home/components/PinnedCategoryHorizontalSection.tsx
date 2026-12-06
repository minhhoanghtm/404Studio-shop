import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import './CategoryStairs.css';

export interface CategoryHorizontalItem {
  id: string;
  num: string;
  label: string;
  href: string;
  desktopImage: string;
  mobileImage: string;
  alt: string;
}

export const HORIZONTAL_CATEGORIES: CategoryHorizontalItem[] = [
  {
    id: 'ao',
    num: '01',
    label: 'Áo',
    href: '/products?q=' + encodeURIComponent('Áo'),
    desktopImage:
      'https://images.unsplash.com/photo-1434389677669-e08b4cac3105?auto=format&fit=crop&fm=webp&w=840&h=1120&q=82',
    mobileImage:
      'https://images.unsplash.com/photo-1434389677669-e08b4cac3105?auto=format&fit=crop&fm=webp&w=540&h=720&q=75',
    alt: 'Danh mục Áo Atelier Vérité',
  },
  {
    id: 'quan',
    num: '02',
    label: 'Quần',
    href: '/products?q=' + encodeURIComponent('Quần'),
    desktopImage:
      'https://images.unsplash.com/photo-1541099649105-f69ad21f3246?auto=format&fit=crop&fm=webp&w=840&h=1120&q=82',
    mobileImage:
      'https://images.unsplash.com/photo-1541099649105-f69ad21f3246?auto=format&fit=crop&fm=webp&w=540&h=720&q=75',
    alt: 'Danh mục Quần Atelier Vérité',
  },
  {
    id: 'vay',
    num: '03',
    label: 'Váy',
    href: '/products?q=' + encodeURIComponent('Váy'),
    desktopImage:
      'https://images.unsplash.com/photo-1595777457583-95e059d581b8?auto=format&fit=crop&fm=webp&w=840&h=1120&q=82',
    mobileImage:
      'https://images.unsplash.com/photo-1595777457583-95e059d581b8?auto=format&fit=crop&fm=webp&w=540&h=720&q=75',
    alt: 'Danh mục Váy Atelier Vérité',
  },
  {
    id: 'giay',
    num: '04',
    label: 'Giày',
    href: '/products?q=' + encodeURIComponent('Giày'),
    desktopImage:
      'https://images.unsplash.com/photo-1543163521-1bf539c55dd2?auto=format&fit=crop&fm=webp&w=840&h=1120&q=82',
    mobileImage:
      'https://images.unsplash.com/photo-1543163521-1bf539c55dd2?auto=format&fit=crop&fm=webp&w=540&h=720&q=75',
    alt: 'Danh mục Giày Atelier Vérité',
  },
  {
    id: 'tui',
    num: '05',
    label: 'Túi',
    href: '/products?q=' + encodeURIComponent('Túi'),
    desktopImage:
      'https://images.unsplash.com/photo-1591561954557-26941169b49e?auto=format&fit=crop&fm=webp&w=840&h=1120&q=82',
    mobileImage:
      'https://images.unsplash.com/photo-1591561954557-26941169b49e?auto=format&fit=crop&fm=webp&w=540&h=720&q=75',
    alt: 'Danh mục Túi xách Atelier Vérité',
  },
  {
    id: 'phu-kien',
    num: '06',
    label: 'Phụ kiện',
    href: '/products?category=accessories',
    desktopImage:
      'https://images.unsplash.com/photo-1509319117193-57bab727e09d?auto=format&fit=crop&fm=webp&w=840&h=1120&q=82',
    mobileImage:
      'https://images.unsplash.com/photo-1509319117193-57bab727e09d?auto=format&fit=crop&fm=webp&w=540&h=720&q=75',
    alt: 'Danh mục Phụ kiện Atelier Vérité',
  },
];

const PINNED_QUERY = '(min-width: 768px) and (prefers-reduced-motion: no-preference)';
const LAST = HORIZONTAL_CATEGORIES.length - 1;

export const PinnedCategoryHorizontalSection: React.FC = () => {
  const section = useRef<HTMLElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const cards = useRef<Array<HTMLAnchorElement | null>>([]);
  const line = useRef<SVGPolylineElement>(null);
  const dot = useRef<SVGCircleElement>(null);
  const title = useRef<HTMLSpanElement>(null);
  const description = useRef<HTMLParagraphElement>(null);
  const refresh = useRef<(() => void) | null>(null);
  const jump = useRef<((index: number) => void) | null>(null);
  const active = useRef(0);
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (!section.current || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(([entry]) => {
      document.body.toggleAttribute('data-category-stairs-at-launcher', entry.isIntersecting);
    }, { rootMargin: '-82% 0px 0px 0px' });
    observer.observe(section.current);
    return () => {
      observer.disconnect();
      document.body.removeAttribute('data-category-stairs-at-launcher');
    };
  }, []);

  useEffect(() => {
    let disposed = false;
    let cleanup: (() => void) | undefined;
    void Promise.all([import('gsap'), import('gsap/ScrollTrigger')]).then(([{ gsap }, { ScrollTrigger }]) => {
      if (disposed || !section.current || !track.current) return;
      gsap.registerPlugin(ScrollTrigger);
      const root = section.current;
      const rail = track.current;
      const items = cards.current.filter((card): card is HTMLAnchorElement => Boolean(card));
      const mm = gsap.matchMedia();
      let frame = 0;
      refresh.current = () => {
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(() => { ScrollTrigger.sort(); ScrollTrigger.refresh(); });
      };
      mm.add(PINNED_QUERY, () => {
        let dx = 0;
        let dy = 0;
        const position = { step: 0 };
        let reveal: gsap.core.Timeline | undefined;
        let bounce: gsap.core.Tween | undefined;
        const measure = () => {
          dx = items[1].offsetLeft - items[0].offsetLeft;
          dy = items[1].offsetTop - items[0].offsetTop;
          const y = items[0].offsetHeight + 24;
          line.current?.setAttribute('points', Array.from({ length: LAST + 1 }, (_, i) =>
            i ? `${i * dx},${y + (i - 1) * dy} ${i * dx},${y + i * dy}` : `0,${y}`
          ).join(' '));
          dot.current?.setAttribute('cy', String(y));
        };
        const paint = () => {
          const step = position.step;
          const selected = Math.round(step);
          gsap.set(rail, { x: -step * dx, y: -step * dy });
          gsap.set(dot.current, { x: step * dx, y: step * dy });
          items.forEach((item, i) => {
            const distance = i - step;
            const weight = Math.min(1, Math.abs(distance));
            gsap.set(item, {
              scale: 1 - weight * (distance < 0 ? 0.10 : 0.08),
              opacity: 1 - weight * (distance < 0 ? 0.65 : 0.30),
            });
          });
          if (selected === active.current) return;
          active.current = selected;
          setIndex(selected);
          bounce?.revert();
          bounce = gsap.fromTo(items[selected], { y: -8 }, { y: 0, duration: 0.3 });
          reveal?.kill();
          reveal = gsap.timeline()
            .to(title.current, { yPercent: -105, duration: 0.2 }, 0)
            .to(description.current, { opacity: 0, duration: 0.2 }, 0)
            .call(() => {
              if (title.current) title.current.textContent = HORIZONTAL_CATEGORIES[selected].label;
              if (description.current) description.current.textContent = `Khám phá danh mục ${HORIZONTAL_CATEGORIES[selected].label.toLocaleLowerCase('vi')}.`;
            })
            .fromTo(title.current, { yPercent: 105 }, { yPercent: 0, duration: 0.4, ease: 'power2.out' })
            .to(description.current, { opacity: 1, duration: 0.4 }, '<');
        };
        measure();
        const tween = gsap.to(position, {
          step: LAST, ease: 'none', onUpdate: paint,
          scrollTrigger: {
            trigger: root, start: 'top top', end: () => '+=' + window.innerHeight * HORIZONTAL_CATEGORIES.length * 0.6,
            pin: true, scrub: 0.25, anticipatePin: 1, refreshPriority: 10,
            snap: { snapTo: 1 / LAST, duration: 0.45, delay: 0.08, ease: 'power2.inOut', inertia: false, directional: false },
            onRefresh: () => { measure(); paint(); },
          },
        });
        const trigger = tween.scrollTrigger!;
        jump.current = (target) => {
          const top = trigger.start + (trigger.end - trigger.start) * gsap.utils.clamp(0, LAST, target) / LAST;
          const lenis = (window as unknown as { lenis?: { scrollTo?: (y: number, options: { duration: number }) => void } }).lenis;
          if (lenis?.scrollTo) lenis.scrollTo(top, { duration: 0.45 });
          else window.scrollTo({ top, behavior: 'smooth' });
        };
        const keydown = (event: KeyboardEvent) => {
          if (!trigger.isActive || !['ArrowUp', 'ArrowDown'].includes(event.key) ||
            (event.target as HTMLElement)?.closest('input, textarea, select, [contenteditable], [role="dialog"]')) return;
          const target = active.current + (event.key === 'ArrowDown' ? 1 : -1);
          if (target < 0 || target > LAST) return;
          event.preventDefault();
          jump.current?.(target);
        };
        window.addEventListener('keydown', keydown);
        refresh.current?.();
        return () => {
          window.removeEventListener('keydown', keydown);
          jump.current = null;
          reveal?.revert();
          bounce?.revert();
          gsap.set([rail, ...items, dot.current, title.current, description.current], { clearProps: 'transform,opacity' });
          active.current = 0;
          setIndex(0);
          if (title.current) title.current.textContent = HORIZONTAL_CATEGORIES[0].label;
          if (description.current) description.current.textContent = 'Sáu phom dáng nền tảng cho tủ đồ thường nhật.';
        };
      }, root);
      mm.add('(max-width: 767px) and (prefers-reduced-motion: no-preference)', () => {
        items.forEach((item, i) => {
          gsap.from(item, {
            y: 20, opacity: 0, duration: 0.4, ease: 'power2.out',
            scrollTrigger: { trigger: item, start: 'top 94%', once: true, onEnter: () => setIndex(i) },
          });
        });
      }, root);
      cleanup = () => { cancelAnimationFrame(frame); refresh.current = null; mm.revert(); };
    });
    return () => { disposed = true; cleanup?.(); };
  }, []);

  return (
    <section ref={section} data-testid="section-categories" aria-labelledby="home-category-index-title"
      className="av-stairs bg-[#FAF8F3] text-[#1A1A17]">
      <div className="av-stairs-copy">
        <h2 id="home-category-index-title" className="section-title font-serif font-light">Mua theo danh mục</h2>
        <div className="av-stairs-mask" aria-hidden="true">
          <span ref={title} className="block font-serif text-6xl">{HORIZONTAL_CATEGORIES[0].label}</span>
        </div>
        <p ref={description} className="section-subtitle">Sáu phom dáng nền tảng cho tủ đồ thường nhật.</p>
        <div className="flex items-center gap-5">
          <span data-testid="category-active-counter" className="text-xs tracking-widest tabular-nums">
            {HORIZONTAL_CATEGORIES[index].num} / 06
          </span>
        </div>
      </div>
      <div ref={track} className="av-stairs-track">
        <svg className="av-stairs-line" aria-hidden="true">
          <polyline ref={line} fill="none" stroke="#a59b8e" strokeWidth="1" />
          <circle ref={dot} r="4" fill="#7b5f13" />
        </svg>
          {HORIZONTAL_CATEGORIES.map((cat, idx) => (
            <Link
              key={cat.id}
              to={cat.href}
              onClick={(event) => {
                if (!jump.current || idx === active.current || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                event.preventDefault();
                jump.current(idx);
              }}
              ref={(el) => {
                cards.current[idx] = el;
              }}
              data-testid={`category-card-${cat.id}`}
              style={{ "--step": idx } as React.CSSProperties}
              className="av-stair-card av-hcat-card av-cover-frame group focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1A1A17]"
            >
              {/* Unified Cover Hover Zoom 1.08 Layer */}
              <div className="av-hcat-zoom-layer av-cover-media">
                {/* Horizontal Counter-Parallax (±6%) Layer */}
                <div
                  className="av-hcat-parallax-layer"
                >
                  <picture className="contents">
                    <source
                      media="(max-width: 767px)"
                      srcSet={cat.mobileImage}
                      width={540}
                      height={720}
                    />
                    <img
                      src={cat.desktopImage}
                      alt={cat.alt}
                      width={840}
                      height={1120}
                      loading={idx === 0 ? 'eager' : 'lazy'}
                      decoding={idx === 0 ? 'sync' : 'async'}
                      onLoad={() => refresh.current?.()}
                      className="w-full h-full object-cover object-center select-none"
                    />
                  </picture>
                </div>
              </div>

              {/* Subtle Top & Bottom Editorial Scrim */}
              <div
                aria-hidden="true"
                className="av-cover-scrim absolute inset-0 pointer-events-none z-[1]"
                style={{
                  background:
                    'linear-gradient(180deg, rgba(20, 19, 17, 0.44) 0%, rgba(20, 19, 17, 0) 26%, rgba(20, 19, 17, 0) 54%, rgba(20, 19, 17, 0.74) 100%)',
                }}
              />

              {/* Top-Left Small Order Index ("01" .. "06") */}
              <span className="absolute top-5 left-5 z-10 font-sans text-xs font-medium tracking-[0.16em] text-[#FAF8F3] tabular-nums drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]">
                {cat.num}
              </span>

              {/* Bottom Overlay: Large Serif Category Name (Left) + Small Arrow (Right) */}
              <div className="absolute inset-x-0 bottom-0 z-10 p-6 flex items-end justify-between gap-4">
                <span className="av-cover-caption font-serif font-light text-[clamp(1.9rem,2.5vw,2.55rem)] leading-[1.08] tracking-[-0.015em] text-[#FAF8F3] block">
                  {cat.label}
                </span>

                <span
                  aria-hidden="true"
                  className="w-9 h-9 rounded-full border border-white/35 bg-black/15 flex items-center justify-center text-[#FAF8F3] shrink-0"
                >
                  <ArrowUpRight className="av-cover-arrow w-4 h-4 stroke-[1.5]" />
                </span>
              </div>
            </Link>
          ))}
          <div
            style={{ "--step": HORIZONTAL_CATEGORIES.length } as React.CSSProperties}
            className="av-stair-view-all"
          >
            <Link
              to="/products"
              data-testid="category-card-view-all"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full border border-[#1A1A17]/30 text-xs font-mono uppercase tracking-[0.14em] text-[#1A1A17] hover:bg-[#1A1A17] hover:text-[#FAF8F3] transition-colors whitespace-nowrap"
            >
              <span>Xem tất cả</span>
              <ArrowUpRight className="w-3.5 h-3.5 stroke-[1.5]" />
            </Link>
          </div>
      </div>
    </section>
  );
};
