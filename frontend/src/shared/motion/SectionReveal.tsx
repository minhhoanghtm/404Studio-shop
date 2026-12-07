import React, { useEffect, useRef } from 'react';
import { prefersReducedMotion, useRevealInView } from './useRevealInView';

export type SectionRevealVariant = 'up' | 'image' | 'line';

interface SectionRevealProps {
  children: React.ReactNode;
  variant?: SectionRevealVariant;
  /** Capped automatically at 6 concurrent slots (index 0..5 -> 0..350ms at 70ms step) */
  staggerIndex?: number;
  immediate?: boolean;
  as?: React.ElementType;
  className?: string;
  style?: React.CSSProperties;
}

const VARIANT_CLASS: Record<SectionRevealVariant, string> = {
  up: 'av-reveal-up',
  image: 'av-reveal-img',
  line: 'av-reveal-line',
};

/**
 * Shared viewport reveal wrapper aligned with Light Sage Luxury motion tokens:
 * - up:    opacity 0->1, translateY 24px->0, 650ms, ease-luxury
 * - image: opacity 0->1, scale 1.04->1, 850ms, ease-luxury
 * - line:  opacity 0->1, translateY 18px->0, 850ms, ease-luxury
 * - staggerIndex: 70ms per slot (capped to 6 slots to avoid blocking lazy content)
 */
export const SectionReveal: React.FC<SectionRevealProps> = ({
  children,
  variant = 'up',
  staggerIndex = 0,
  immediate = false,
  as: Component = 'div',
  className = '',
  style,
}) => {
  const { ref, revealState } = useRevealInView<HTMLElement>({ immediate });
  const cappedIndex = Math.max(0, Math.min(staggerIndex, 5));

  return (
    <Component
      ref={ref}
      data-reveal-state={revealState}
      className={`${VARIANT_CLASS[variant]} ${className}`.trim()}
      style={{
        ...style,
        ['--av-stagger-idx' as string]: cappedIndex,
      }}
    >
      {children}
    </Component>
  );
};

/**
 * Bounded subtle scroll parallax hook strictly for Hero and Lookbook visual containers.
 * Updates CSS custom property `--av-parallax-y` directly in rAF without React re-renders.
 * Disabled automatically under prefers-reduced-motion or on compact viewports.
 */
export function useSubtleParallax<T extends HTMLElement = HTMLElement>(
  enabled: boolean,
  maxOffsetPx = 16
) {
  const containerRef = useRef<T | null>(null);

  useEffect(() => {
    if (!enabled || typeof window === 'undefined' || prefersReducedMotion()) {
      if (containerRef.current) {
        containerRef.current.style.setProperty('--av-parallax-y', '0px');
      }
      return;
    }

    let rafId = 0;
    const update = () => {
      rafId = 0;
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight || 800;
      if (rect.bottom < -40 || rect.top > vh + 40) return;

      const centerProgress = (rect.top + rect.height * 0.5 - vh * 0.5) / Math.max(vh, 1);
      const clamped = Math.max(-1, Math.min(1, centerProgress));
      const offset = Number((clamped * -maxOffsetPx).toFixed(2));
      el.style.setProperty('--av-parallax-y', `${offset}px`);
    };

    const scheduleUpdate = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(update);
    };

    update();
    window.addEventListener('scroll', scheduleUpdate, { passive: true });
    window.addEventListener('resize', scheduleUpdate, { passive: true });

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', scheduleUpdate);
      window.removeEventListener('resize', scheduleUpdate);
    };
  }, [enabled, maxOffsetPx]);

  return containerRef;
}
