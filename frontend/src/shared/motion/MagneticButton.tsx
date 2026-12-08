import React, { useEffect, useRef } from 'react';
import { Link, LinkProps } from 'react-router-dom';

type ButtonVariant = 'solid-dark' | 'outline-dark' | 'solid-light';

interface SharedMagneticProps {
  variant?: ButtonVariant;
  className?: string;
  children: React.ReactNode;
}

const DESKTOP_HOVER_QUERY = '(min-width: 1024px) and (hover: hover) and (pointer: fine)';
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

function useMagneticEffect(
  containerRef: React.RefObject<HTMLElement | null>,
  innerRef: React.RefObject<HTMLElement | null>
) {
  useEffect(() => {
    const el = containerRef.current;
    const inner = innerRef.current;
    if (!el || typeof window === 'undefined') return;

    const canHover = window.matchMedia(DESKTOP_HOVER_QUERY).matches;
    const reduced = window.matchMedia(REDUCED_MOTION_QUERY).matches;
    if (!canHover || reduced) return;

    let disposed = false;
    let cleanupListeners: (() => void) | null = null;

    void import('gsap').then((gsapMod) => {
      if (disposed || !containerRef.current) return;
      const gsap = gsapMod.gsap || gsapMod.default;

      const xTo = gsap.quickTo(el, 'x', { duration: 0.45, ease: 'power3.out' });
      const yTo = gsap.quickTo(el, 'y', { duration: 0.45, ease: 'power3.out' });
      const innerXTo = inner
        ? gsap.quickTo(inner, 'x', { duration: 0.45, ease: 'power3.out' })
        : null;
      const innerYTo = inner
        ? gsap.quickTo(inner, 'y', { duration: 0.45, ease: 'power3.out' })
        : null;

      const onMove = (e: MouseEvent) => {
        const rect = el.getBoundingClientRect();
        const relX = e.clientX - (rect.left + rect.width / 2);
        const relY = e.clientY - (rect.top + rect.height / 2);
        const pullX = Math.max(-7, Math.min(7, relX * 0.18));
        const pullY = Math.max(-5, Math.min(5, relY * 0.22));
        xTo(pullX);
        yTo(pullY);
        innerXTo?.(pullX * 0.35);
        innerYTo?.(pullY * 0.35);
      };

      const onLeave = () => {
        xTo(0);
        yTo(0);
        innerXTo?.(0);
        innerYTo?.(0);
      };

      el.addEventListener('mousemove', onMove, { passive: true });
      el.addEventListener('mouseleave', onLeave, { passive: true });

      cleanupListeners = () => {
        el.removeEventListener('mousemove', onMove);
        el.removeEventListener('mouseleave', onLeave);
        gsap.set(el, { clearProps: 'transform' });
        if (inner) gsap.set(inner, { clearProps: 'transform' });
      };
    }, () => {});

    return () => {
      disposed = true;
      cleanupListeners?.();
    };
  }, [containerRef, innerRef]);
}

function getVariantSpec(variant: ButtonVariant): {
  shell: string;
  fillHex: string;
  labelClass: string;
} {
  switch (variant) {
    case 'solid-dark':
      return {
        shell: 'bg-[#536B5B] text-[#FFFFFF] dark:bg-[#A8BFA9] dark:text-[#121714]',
        fillHex: '#34483B',
        labelClass: 'text-[#FFFFFF] dark:text-[#121714] av-btn-outline-label',
      };
    case 'outline-dark':
      return {
        shell: 'bg-transparent border border-[#536B5B] text-[#34483B] dark:border-[#A8BFA9] dark:text-[#EEF3EE]',
        fillHex: '#536B5B',
        labelClass: 'text-[#34483B] dark:text-[#EEF3EE] av-btn-outline-label',
      };
    case 'solid-light':
      return {
        shell: 'bg-[#FDFCF9] text-[#34483B]',
        fillHex: '#536B5B',
        labelClass: 'text-[#34483B] av-btn-light-label',
      };
  }
}

export type MagneticLinkProps = Omit<LinkProps, 'children'> & SharedMagneticProps;

export const MagneticLink: React.FC<MagneticLinkProps> = ({
  variant = 'solid-dark',
  className = '',
  children,
  ...linkProps
}) => {
  const linkRef = useRef<HTMLAnchorElement>(null);
  const innerRef = useRef<HTMLSpanElement>(null);
  useMagneticEffect(linkRef, innerRef);

  const spec = getVariantSpec(variant);

  return (
    <Link
      ref={linkRef}
      {...linkProps}
      className={`av-magnetic-btn relative overflow-hidden min-h-[46px] px-7 py-3 text-[12px] font-sans font-medium uppercase tracking-[0.12em] inline-flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${spec.shell} ${className}`}
    >
      <span
        aria-hidden="true"
        style={{ backgroundColor: spec.fillHex }}
        className="av-btn-slide-fill"
      />
      <span
        ref={innerRef}
        className={`relative z-10 inline-flex items-center gap-2.5 ${spec.labelClass}`}
      >
        {children}
      </span>
    </Link>
  );
};

export type MagneticButtonProps = Omit<
  React.ButtonHTMLAttributes<HTMLButtonElement>,
  'children'
> &
  SharedMagneticProps;

export const MagneticButton: React.FC<MagneticButtonProps> = ({
  variant = 'solid-light',
  className = '',
  children,
  ...btnProps
}) => {
  const btnRef = useRef<HTMLButtonElement>(null);
  const innerRef = useRef<HTMLSpanElement>(null);
  useMagneticEffect(btnRef, innerRef);

  const spec = getVariantSpec(variant);

  return (
    <button
      ref={btnRef}
      {...btnProps}
      className={`av-magnetic-btn relative overflow-hidden min-h-[46px] px-7 py-3 text-[12px] font-sans font-medium uppercase tracking-[0.12em] inline-flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] ${spec.shell} ${className}`}
    >
      <span
        aria-hidden="true"
        style={{ backgroundColor: spec.fillHex }}
        className="av-btn-slide-fill"
      />
      <span
        ref={innerRef}
        className={`relative z-10 inline-flex items-center gap-2.5 ${spec.labelClass}`}
      >
        {children}
      </span>
    </button>
  );
};
