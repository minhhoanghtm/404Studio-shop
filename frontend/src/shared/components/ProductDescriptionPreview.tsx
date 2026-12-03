import { useLayoutEffect, useRef } from 'react';
import type { RefObject } from 'react';
import { createPortal } from 'react-dom';

interface Props {
  anchor: RefObject<HTMLElement | null>;
  description: string;
  id: string;
}

export function ProductDescriptionPreview({ anchor, description, id }: Props) {
  const panel = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const node = panel.current;
    const card = anchor.current;
    if (!node || !card) return;
    let frame = 0;

    const place = () => {
      frame = 0;
      const bounds = card.getBoundingClientRect();
      const { clientWidth, clientHeight } = document.documentElement;
      const margin = 12;
      const right = clientWidth - bounds.right;
      const left = bounds.left;
      const side = right >= 284 || right >= left ? 'right' : 'left';
      const room = side === 'right' ? right : left;
      const useSide = room >= 192;
      const width = Math.min(272, useSide ? room - margin * 2 : clientWidth - margin * 2);
      node.style.width = `${width}px`;
      const height = node.offsetHeight;
      const x = useSide
        ? side === 'right' ? bounds.right + margin : bounds.left - margin - width
        : Math.max(margin, Math.min(bounds.left, clientWidth - width - margin));
      const y = useSide || bounds.bottom + margin + height <= clientHeight
        ? useSide ? bounds.top : bounds.bottom + margin
        : bounds.top - height - margin;
      node.style.left = `${x}px`;
      node.style.top = `${Math.max(margin, Math.min(y, clientHeight - height - margin))}px`;
      node.style.visibility = bounds.bottom > 0 && bounds.top < clientHeight &&
        bounds.right > 0 && bounds.left < clientWidth ? 'visible' : 'hidden';
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(place);
    };

    place();
    window.addEventListener('resize', schedule);
    window.addEventListener('scroll', schedule, true);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', schedule);
      window.removeEventListener('scroll', schedule, true);
    };
  }, [anchor, description]);

  return createPortal(
    <div
      ref={panel}
      id={id}
      role="tooltip"
      style={{ visibility: 'hidden', maxHeight: 'calc(100dvh - 24px)' }}
      className="pointer-events-none fixed z-[65] overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--bg-card)] p-4 text-sm leading-relaxed text-[var(--text-primary)] shadow-lg"
    >
      <p className="line-clamp-8 whitespace-pre-line break-words">{description}</p>
    </div>,
    document.body
  );
}
