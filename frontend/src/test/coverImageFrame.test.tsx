import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CoverImageFrame } from '@/shared/components/CoverImageFrame';
import { CollectionCard } from '@/pages/Collections/components/CollectionCard';
import { JournalCard } from '@/pages/Journal/components/JournalCard';
import { RevealImage } from '@/shared/motion/RevealImage';

vi.mock('gsap', () => ({
  gsap: {
    registerPlugin: vi.fn(),
    context: () => ({ revert: vi.fn() }),
    set: vi.fn(),
    timeline: () => ({ to: vi.fn().mockReturnThis() }),
  },
}));

vi.mock('gsap/ScrollTrigger', () => ({
  ScrollTrigger: { sort: vi.fn(), refresh: vi.fn() },
}));

afterEach(() => {
  cleanup();
});

describe('CoverImageFrame and unified cover-hover CSS', () => {
  it('renders wrapper with overflow-hidden, border-radius, and inner cover media class', () => {
    render(
      <CoverImageFrame
        data-testid="cover-frame"
        src="https://example.com/editorial-cover.webp"
        alt="Editorial Lookbook Cover"
        width={1200}
        height={800}
        className="rounded-2xl aspect-[16/9]"
      >
        <div className="av-cover-scrim" data-testid="cover-scrim" />
      </CoverImageFrame>
    );

    const frame = screen.getByTestId('cover-frame');
    expect(frame).toHaveClass('av-cover-frame', 'overflow-hidden', 'rounded-2xl');

    const img = screen.getByRole('img', { name: 'Editorial Lookbook Cover' });
    expect(img).toHaveClass('av-cover-media', 'w-full', 'h-full', 'object-cover');
    expect(img).toHaveAttribute('src', 'https://example.com/editorial-cover.webp');
    expect(img).toHaveAttribute('width', '1200');
    expect(img).toHaveAttribute('height', '800');
    expect(screen.getByTestId('cover-scrim')).toBeInTheDocument();
  });

  it('applies unified CoverImageFrame / av-cover-frame across CollectionCard, JournalCard, and RevealImage', () => {
    const { container } = render(
      <MemoryRouter>
        <div>
          <CollectionCard
            index={0}
            collection={{
              id: 'c-1',
              slug: 'runway-aw26',
              title: 'Runway AW26',
              subtitle: 'Silhouettes',
              season: 'AW',
              year: '2026',
              description: 'Editorial collection description',
              editorialQuote: 'Form follows drape',
              heroImage: 'https://example.com/col.webp',
              lookbookImages: [],
              productSlugs: [],
            }}
          />
          <JournalCard
            article={{
              id: 'j-1',
              slug: 'silk-essay',
              title: 'Silk Draping Essay',
              category: 'Craft',
              excerpt: 'On 30-momme silk',
              coverImage: 'https://example.com/journal.webp',
              author: 'Atelier',
              date: '2026-12-01',
              readTime: '4 min',
              sections: [],
            }}
          />
          <RevealImage
            src="https://example.com/reveal.webp"
            alt="Reveal Cover"
            width={800}
            height={1000}
            hoverZoom
            parallax={false}
          />
        </div>
      </MemoryRouter>
    );

    const frames = container.querySelectorAll('.av-cover-frame');
    const media = container.querySelectorAll('.av-cover-media');
    expect(frames.length).toBe(3);
    expect(media.length).toBe(3);
  });

  it('defines unified slow zoom CSS tokens (1200ms hover-in, 1000ms hover-out, scale 1.08, fine pointer & reduced-motion guards)', () => {
    const proc = (globalThis as {
      process?: {
        cwd?: () => string;
        getBuiltinModule?: (id: string) => { readFileSync: (p: string, enc: string) => string };
      };
    }).process;
    const fsMod = proc?.getBuiltinModule?.('node:fs');
    const pathMod = proc?.getBuiltinModule?.('node:path') as unknown as
      | { resolve: (...parts: string[]) => string }
      | undefined;

    expect(fsMod).toBeDefined();
    expect(pathMod).toBeDefined();
    const css = fsMod!.readFileSync(pathMod!.resolve(proc!.cwd!(), 'src/index.css'), 'utf8');

    expect(css).toContain('.av-cover-frame');
    expect(css).toContain('.av-cover-media');
    expect(css).toContain('transform: scale(1)');
    expect(css).toContain('transform-origin: center center');
    expect(css).toContain('will-change: transform');
    expect(css).toContain('transition: transform 1000ms cubic-bezier(0.22, 1, 0.36, 1)');
    expect(css).toContain('@media (hover: hover) and (pointer: fine)');
    expect(css).toContain('transform: scale(1.08)');
    expect(css).toContain('transition: transform 1200ms cubic-bezier(0.22, 1, 0.36, 1)');
    expect(css).toContain('@media (prefers-reduced-motion: reduce)');
  });
});
