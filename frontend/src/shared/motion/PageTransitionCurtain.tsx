import React from 'react';
import { Z_INDEX } from '../config/zIndex';
import { useCurtainTransition } from './CurtainTransitionContext';

/**
 * Single global Light Sage Luxury Curtain Close & Open overlay:
 * - position: fixed; inset: 0; z-index: 300
 * - Left panel (#A8BFA9, 50% width) + Right panel (#A2BBA3, 50% width)
 * - Soft #FDFCF9 center seam backdrop and centered Atelier Vérité wordmark while closed
 * - GPU transform: translateX(...) with easing cubic-bezier(0.76, 0, 0.24, 1)
 * - Hidden and non-blocking when idle or prefers-reduced-motion: reduce
 */
export const PageTransitionCurtain: React.FC = () => {
  const ctx = useCurtainTransition();
  const phase = ctx?.phase ?? 'idle';

  return (
    <div
      data-testid="page-transition-curtain"
      data-curtain-phase={phase}
      aria-hidden="true"
      aria-busy={phase === 'closing' || phase === 'covered' ? 'true' : undefined}
      style={{ zIndex: Z_INDEX.pageTransition }}
      className="av-curtain-overlay"
    >
      <div className="av-curtain-backdrop" />
      <div className="av-curtain-panel av-curtain-panel--left" />
      <div className="av-curtain-panel av-curtain-panel--right" />
      <div className="av-curtain-emblem">
        <div className="av-curtain-emblem-card">
          <span className="av-curtain-wordmark font-display">ATELIER VÉRITÉ</span>
          <span className="av-curtain-subline font-sans">MAISON DE COUTURE</span>
        </div>
      </div>
    </div>
  );
};
