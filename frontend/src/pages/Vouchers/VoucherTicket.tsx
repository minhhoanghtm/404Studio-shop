import type { ComponentPropsWithoutRef } from 'react';
import './VoucherTicket.css';

export function VoucherTicket({ children, className = '', copying = false, variant = 'wallet', ...props }:
  ComponentPropsWithoutRef<'article'> & { copying?: boolean; variant?: 'wallet' | 'home' }) {
  return <article {...props} data-copying={copying}
    className={variant === 'home' ? className : `av-wallet-ticket ${className}`}
    onPointerMove={variant === 'wallet' ? (event) => {
      if (event.pointerType !== 'mouse' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const box = event.currentTarget.getBoundingClientRect();
      const slope = (position: number, start: number, size: number) => Math.max(-4, Math.min(4, ((position - start) / size - 0.5) * 8));
      event.currentTarget.style.setProperty('--ticket-y', `${slope(event.clientX, box.left, box.width)}deg`);
      event.currentTarget.style.setProperty('--ticket-x', `${-slope(event.clientY, box.top, box.height)}deg`);
    } : undefined}>{children}</article>;
}

export function VoucherBarcode({ code }: { code: string }) {
  const bars = Array.from(code).flatMap((letter) =>
    Array.from({ length: 7 }, (_, bit) => (letter.charCodeAt(0) >> bit) & 1)
  );
  return <svg aria-hidden="true" width="76" height="17" viewBox={`0 0 ${bars.length * 2 || 1} 17`}
    preserveAspectRatio="none" className="opacity-60">
    {bars.map((bar, index) => bar ? <rect key={index} x={index * 2} width="1.4" height="17" fill="currentColor" /> : null)}
  </svg>;
}
