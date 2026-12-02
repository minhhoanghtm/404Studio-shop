import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { Product } from '@/shared/types';
import { productsApi } from '@/shared/api';
import { adaptBackendProduct } from '@/shared/utils/productAdapter';
import { CompactProductCard } from '@/shared/components/ProductCard';

interface YouMayAlsoLikeProps {
  currentProduct: Product;
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

function fanPose(index: number, count: number) {
  const center = (count - 1) / 2;
  const normalized = center === 0 ? 0 : (index - center) / center;
  const spread = typeof window === 'undefined' ? 430 : Math.min(window.innerWidth * 0.36, (count - 1) * 88);
  return {
    x: normalized * spread,
    y: -34 - (1 - normalized * normalized) * 116,
    rotation: normalized * 30,
  };
}

export const YouMayAlsoLikeSection: React.FC<YouMayAlsoLikeProps> = ({ currentProduct }) => {
  const [items, setItems] = useState<Product[]>([]);
  const [isReady, setIsReady] = useState(false);
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [mobileActiveIndex, setMobileActiveIndex] = useState(0);
  const sectionRef = useRef<HTMLElement>(null);
  const fanPlaneRef = useRef<HTMLDivElement>(null);
  const mobileTrackRef = useRef<HTMLDivElement>(null);
  const tiltTargetRef = useRef(0);
  const tiltCurrentRef = useRef(0);
  const dragRotationRef = useRef(0);
  const dragStartRef = useRef<{ x: number; moved: boolean } | null>(null);
  const scrollRafRef = useRef<number | null>(null);

  useEffect(() => {
    let active = true;
    setIsReady(false);
    productsApi
      .getSimilarProducts(currentProduct.id)
      .then((response: any) => {
        if (!active) return;
        const raw = response?.data?.products || response?.data || [];
        const adapted = Array.isArray(raw)
          ? raw.map(adaptBackendProduct).filter((product) => product.id && product.id !== currentProduct.id).slice(0, 7)
          : [];
        setItems(adapted);
      })
      .catch(() => {
        if (active) setItems([]);
      })
      .finally(() => {
        if (active) setIsReady(true);
      });
    return () => {
      active = false;
    };
  }, [currentProduct.id]);

  useEffect(() => {
    const section = sectionRef.current;
    if (!section || items.length < 3 || typeof window === 'undefined') return;
    if (typeof window.matchMedia === 'function' && !window.matchMedia('(min-width: 900px)').matches) {
      return;
    }

    let cancelled = false;
    let mm: { revert: () => void } | null = null;

    void Promise.all([import('gsap'), import('gsap/ScrollTrigger')]).then(
      ([{ default: gsap }, { ScrollTrigger }]) => {
        if (cancelled) return;
        gsap.registerPlugin(ScrollTrigger);
        const cards = gsap.utils.toArray<HTMLElement>('.av-fan-slot', section);
        const titleLines = gsap.utils.toArray<HTMLElement>('.av-fan-title-line', section);
        const matchMedia = gsap.matchMedia();
        mm = matchMedia;

        matchMedia.add(
          '(min-width: 900px) and (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)',
          () => {
            gsap.set(titleLines, { yPercent: 112 });
            gsap.set(cards, {
              xPercent: -50,
              x: 0,
              y: 64,
              rotation: 0,
              scale: 0.94,
              transformOrigin: '50% 120%',
            });

            const setWillChange = (enabled: boolean) => {
              cards.forEach((card) => {
                card.style.willChange = enabled ? 'transform' : 'auto';
              });
            };

            const timeline = gsap.timeline({
              defaults: { ease: 'none' },
              scrollTrigger: {
                id: `similar-fan-${currentProduct.id}`,
                trigger: section,
                start: 'top top',
                end: () => `+=${Math.max(980, items.length * 190)}`,
                pin: true,
                pinSpacing: true,
                scrub: 0.55,
                anticipatePin: 1,
                invalidateOnRefresh: true,
                onEnter: () => setWillChange(true),
                onEnterBack: () => setWillChange(true),
                onLeave: () => setWillChange(false),
                onLeaveBack: () => setWillChange(false),
              },
            });

            timeline.to(titleLines, { yPercent: 0, duration: 0.2, stagger: 0.07 }, 0);
            timeline.to(
              cards,
              {
                x: (index) => fanPose(index, cards.length).x,
                y: (index) => fanPose(index, cards.length).y,
                rotation: (index) => fanPose(index, cards.length).rotation,
                scale: 1,
                duration: 0.78,
                stagger: { each: 0.055, from: 'center' },
              },
              0.12
            );

            const refreshRaf = window.requestAnimationFrame(() => ScrollTrigger.refresh());
            return () => {
              window.cancelAnimationFrame(refreshRaf);
              setWillChange(false);
            };
          }
        );

        matchMedia.add('(min-width: 900px) and (prefers-reduced-motion: reduce)', () => {
          gsap.set(titleLines, { yPercent: 0 });
          gsap.set(cards, {
            xPercent: -50,
            x: (index) => fanPose(index, cards.length).x,
            y: (index) => fanPose(index, cards.length).y,
            rotation: (index) => fanPose(index, cards.length).rotation,
            scale: 1,
            transformOrigin: '50% 120%',
          });
        });
      }
    );

    return () => {
      cancelled = true;
      mm?.revert();
    };
  }, [currentProduct.id, items.length]);

  const tiltRafRef = useRef<number | null>(null);

  const scheduleTiltLoop = () => {
    if (typeof window === 'undefined' || tiltRafRef.current !== null || items.length < 3) return;
    const desktopMotionMq = window.matchMedia(
      '(min-width: 900px) and (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)'
    );
    if (!desktopMotionMq.matches) return;

    const tick = () => {
      const target = tiltTargetRef.current + (items.length > 5 ? dragRotationRef.current : 0);
      const diff = target - tiltCurrentRef.current;
      if (Math.abs(diff) < 0.01 && !dragStartRef.current) {
        tiltCurrentRef.current = target;
        if (fanPlaneRef.current) {
          fanPlaneRef.current.style.transformOrigin = '50% 112%';
          fanPlaneRef.current.style.transform = `rotate(${target}deg)`;
        }
        tiltRafRef.current = null;
        return;
      }
      tiltCurrentRef.current += diff * 0.085;
      if (fanPlaneRef.current) {
        fanPlaneRef.current.style.transformOrigin = '50% 112%';
        fanPlaneRef.current.style.transform = `rotate(${tiltCurrentRef.current}deg)`;
      }
      tiltRafRef.current = window.requestAnimationFrame(tick);
    };
    tiltRafRef.current = window.requestAnimationFrame(tick);
  };

  useEffect(() => () => {
    if (tiltRafRef.current !== null) {
      window.cancelAnimationFrame(tiltRafRef.current);
      tiltRafRef.current = null;
    }
    if (fanPlaneRef.current) fanPlaneRef.current.style.transform = '';
    if (scrollRafRef.current !== null) {
      window.cancelAnimationFrame(scrollRafRef.current);
      scrollRafRef.current = null;
    }
  }, [currentProduct.id]);

  const angles = useMemo(() => items.map((_, index) => fanPose(index, items.length).rotation), [items]);

  if (!isReady || items.length < 3) return null;

  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (window.matchMedia('(max-width: 899px)').matches) return;
    const rect = event.currentTarget.getBoundingClientRect();
    tiltTargetRef.current = clamp(((event.clientX - rect.left) / rect.width - 0.5) * 6, -3, 3);
    if (dragStartRef.current) {
      const delta = event.clientX - dragStartRef.current.x;
      dragStartRef.current.moved = dragStartRef.current.moved || Math.abs(delta) > 7;
      dragRotationRef.current = clamp(delta * 0.035, -10, 10);
    }
    scheduleTiltLoop();
  };

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (items.length <= 5 || window.matchMedia('(max-width: 899px)').matches) return;
    dragStartRef.current = { x: event.clientX, moved: false };
    event.currentTarget.setPointerCapture(event.pointerId);
    scheduleTiltLoop();
  };

  const finishPointer = () => {
    dragRotationRef.current = 0;
    tiltTargetRef.current = 0;
    window.setTimeout(() => {
      dragStartRef.current = null;
      scheduleTiltLoop();
    }, 0);
  };

  const onMobileScroll = () => {
    if (scrollRafRef.current !== null) return;
    scrollRafRef.current = window.requestAnimationFrame(() => {
      scrollRafRef.current = null;
      const track = mobileTrackRef.current;
      if (!track) return;
      const center = track.getBoundingClientRect().left + track.clientWidth / 2;
      let closest = 0;
      let distance = Number.POSITIVE_INFINITY;
      Array.from(fanPlaneRef.current?.children || []).forEach((child, index) => {
        const rect = (child as HTMLElement).getBoundingClientRect();
        const nextDistance = Math.abs(rect.left + rect.width / 2 - center);
        if (nextDistance < distance) {
          closest = index;
          distance = nextDistance;
        }
      });
      setMobileActiveIndex(closest);
    });
  };

  return (
    <section ref={sectionRef} className="av-similar-fan-section" aria-labelledby="similar-fan-heading">
      <div className="av-similar-fan-shell">
        <div className="av-fan-heading-wrap">
          <h2 id="similar-fan-heading" className="av-fan-heading" aria-label="Các sản phẩm liên quan">
            <span className="av-fan-title-mask"><span className="av-fan-title-line">Các sản phẩm</span></span>
            <span className="av-fan-title-mask"><span className="av-fan-title-line">liên quan</span></span>
          </h2>
          <p>Những thiết kế liên quan cùng phong cách và khoảng giá với sản phẩm bạn đang xem.</p>
        </div>

        <div
          ref={mobileTrackRef}
          className={`av-fan-stage ${items.length > 5 ? 'is-draggable' : ''}`}
          onPointerMove={onPointerMove}
          onPointerDown={onPointerDown}
          onPointerUp={finishPointer}
          onPointerCancel={finishPointer}
          onPointerLeave={() => {
            if (!dragStartRef.current) tiltTargetRef.current = 0;
          }}
          onClickCapture={(event) => {
            if (dragStartRef.current?.moved) event.preventDefault();
          }}
          onScroll={onMobileScroll}
        >
          <div ref={fanPlaneRef} className={`av-fan-plane ${hoveredIndex !== null ? 'has-hover' : ''}`}>
            {items.map((product, index) => {
              const neighborShift = hoveredIndex === null ? 0 : index < hoveredIndex ? -26 : index > hoveredIndex ? 26 : 0;
              return (
                <div
                  key={product.id}
                  className={`av-fan-slot ${mobileActiveIndex === index ? 'is-mobile-active' : ''} ${hoveredIndex === index ? 'is-hovered' : ''}`}
                  style={{
                    zIndex: hoveredIndex === index ? items.length + 2 : index + 1,
                    '--fan-counter-rotation': `${-angles[index]}deg`,
                    '--fan-neighbor-shift': `${neighborShift}px`,
                  } as React.CSSProperties}
                  onMouseEnter={() => setHoveredIndex(index)}
                  onMouseLeave={() => setHoveredIndex(null)}
                  onFocusCapture={() => setHoveredIndex(index)}
                  onBlurCapture={(event) => {
                    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setHoveredIndex(null);
                  }}
                >
                  <div className="av-fan-card-surface">
                    <CompactProductCard product={product} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="av-fan-footer">
          <span>{items.length > 5 ? 'Kéo ngang để nghiêng quạt' : `${items.length} lựa chọn đồng điệu`}</span>
          <Link to={`/products?category=${encodeURIComponent(currentProduct.category)}`}>
            Xem tất cả <ArrowUpRight aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  );
};
