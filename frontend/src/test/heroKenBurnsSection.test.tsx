import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import {
  HERO_CROSSFADE_MS,
  HERO_DISPLAY_MS,
  HeroHorizontalSlider,
} from '@/pages/Home/components/HeroHorizontalSlider';

describe('Homepage Section 1 — Ken Burns Auto-Crossfade Hero', () => {
  const origMatchMedia = window.matchMedia;
  const origIO = window.IntersectionObserver;

  beforeEach(() => {
    vi.useFakeTimers();
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query.includes('hover: hover'),
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })) as any;

    window.IntersectionObserver = class {
      observe = vi.fn();
      disconnect = vi.fn();
      unobserve = vi.fn();
    } as any;
  });

  afterEach(() => {
    vi.useRealTimers();
    window.matchMedia = origMatchMedia;
    window.IntersectionObserver = origIO;
    vi.restoreAllMocks();
  });

  it('renders zero manual controls (no arrows, no tablist) and ignores ArrowRight/ArrowLeft', () => {
    render(
      <MemoryRouter>
        <HeroHorizontalSlider />
      </MemoryRouter>
    );

    expect(screen.queryByRole('tablist')).toBeNull();
    expect(screen.queryByRole('button', { name: /Slide trước/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Slide tiếp theo/i })).toBeNull();

    const hero = screen.getByTestId('hero-ken-burns');
    expect(hero).toHaveAttribute('data-active-slide', '0');

    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(hero).toHaveAttribute('data-active-slide', '0');
  });

  it('waits for idle + image load before crossfading every 7s, keeps exiting slide during 1400ms crossfade, and updates copy at 500ms', () => {
    const { container } = render(
      <MemoryRouter>
        <HeroHorizontalSlider />
      </MemoryRouter>
    );

    const hero = screen.getByTestId('hero-ken-burns');
    expect(hero).toHaveAttribute('data-active-slide', '0');

    // Trigger idle load of slides 2 & 3 (fallback timer 1200ms)
    act(() => {
      vi.advanceTimersByTime(1500);
    });

    const imgs = container.querySelectorAll('img');
    expect(imgs.length).toBe(3);

    // Without onLoad on slide 2, advancing past 7000ms holds slide 0 safely
    act(() => {
      vi.advanceTimersByTime(HERO_DISPLAY_MS);
    });
    expect(hero).toHaveAttribute('data-active-slide', '0');

    // Once slide 2 finishes loading, it crossfades in immediately
    act(() => {
      fireEvent.load(imgs[1]);
      fireEvent.load(imgs[2]);
    });
    expect(hero).toHaveAttribute('data-active-slide', '1');
    expect(container.querySelector('[data-hero-slide="0"]')).toHaveAttribute('data-slide-state', 'exiting');
    expect(screen.getByTestId('hero-copy-block')).toHaveAttribute('data-text-phase', 'exiting');

    // At 500ms, copy swaps to Slide 2 and enters
    act(() => {
      vi.advanceTimersByTime(520);
    });
    expect(screen.getByTestId('hero-copy-block')).toHaveAttribute('data-text-phase', 'entering');
    expect(screen.getByText(/Đường cắt/i)).toBeInTheDocument();

    // After 1400ms crossfade completes, slide 0 hides cleanly and slide 1 MUST remain active for the full 7s (no 120ms spin bug)
    act(() => {
      vi.advanceTimersByTime(HERO_CROSSFADE_MS);
    });
    expect(container.querySelector('[data-hero-slide="0"]')).toHaveAttribute('data-slide-state', 'hidden');
    expect(hero).toHaveAttribute('data-active-slide', '1');

    // Advancing another 4000ms (total ~5.9s into Slide 2) must still stay on Slide 2
    act(() => {
      vi.advanceTimersByTime(4000);
    });
    expect(hero).toHaveAttribute('data-active-slide', '1');

    // Advancing past the full 7000ms moves cleanly to Slide 3 (index 2)
    act(() => {
      vi.advanceTimersByTime(1500);
    });
    expect(hero).toHaveAttribute('data-active-slide', '2');
  });

  it('keeps animating on background hover and pauses only when hovering the CTA button', () => {
    render(
      <MemoryRouter>
        <HeroHorizontalSlider />
      </MemoryRouter>
    );

    const hero = screen.getByTestId('hero-ken-burns');
    expect(hero).toHaveAttribute('data-paused', 'false');

    fireEvent.mouseEnter(hero);
    expect(hero).toHaveAttribute('data-paused', 'false');

    const ctaLink = screen.getByRole('link');
    fireEvent.mouseEnter(ctaLink);
    expect(hero).toHaveAttribute('data-paused', 'true');
    expect(hero.className).toContain('is-paused');

    fireEvent.mouseLeave(ctaLink);
    expect(hero).toHaveAttribute('data-paused', 'false');
  });

  it('respects prefers-reduced-motion by staying statically on slide 1 without mounting extra slides', () => {
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query.includes('prefers-reduced-motion: reduce'),
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })) as any;

    const { container } = render(
      <MemoryRouter>
        <HeroHorizontalSlider />
      </MemoryRouter>
    );

    const hero = screen.getByTestId('hero-ken-burns');
    expect(hero).toHaveAttribute('data-paused', 'true');
    expect(hero.className).toContain('is-reduced-motion');

    act(() => {
      vi.advanceTimersByTime(20000);
    });
    expect(hero).toHaveAttribute('data-active-slide', '0');
    expect(container.querySelectorAll('img').length).toBe(1);
  });
});
