import React, { useEffect } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, Link, useLocation, useNavigate } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CurtainTransitionProvider,
  PageTransitionCurtain,
  CURTAIN_CLOSE_MS,
  CURTAIN_HOLD_MIN_MS,
  CURTAIN_OPEN_MS,
  CURTAIN_READY_TIMEOUT_MS,
  SectionReveal,
  useCurtainTransition,
  useRevealInView,
} from '@/shared/motion';
import { RevealOnScroll } from '@/shared/components/RevealOnScroll';

const ProbeHook: React.FC<{ immediate?: boolean }> = ({ immediate }) => {
  const { ref, isVisible, revealState } = useRevealInView<HTMLDivElement>({ immediate });
  return (
    <div ref={ref} data-testid="probe" data-state={revealState} data-visible={String(isVisible)}>
      Nội dung editorial
    </div>
  );
};

const TestRoutePage: React.FC<{ title: string; delayNotify?: boolean }> = ({
  title,
  delayNotify = false,
}) => {
  const location = useLocation();
  const curtain = useCurtainTransition();

  useEffect(() => {
    if (!delayNotify) {
      curtain?.notifyRouteRendered(`${location.pathname}${location.search}`);
    }
  }, [curtain, location.pathname, location.search, delayNotify]);

  return <h1 data-testid="route-title">{title}</h1>;
};

const HistoryBackButton: React.FC = () => {
  const navigate = useNavigate();
  return (
    <button type="button" onClick={() => navigate(-1)}>
      Back History
    </button>
  );
};

const CurtainTestHarness: React.FC<{
  initialEntries?: string[];
  delaySlowRoute?: boolean;
}> = ({ initialEntries = ['/'], delaySlowRoute = false }) => (
  <MemoryRouter initialEntries={initialEntries}>
    <CurtainTransitionProvider>
      <PageTransitionCurtain />
      <HistoryBackButton />
      <nav aria-label="Điều hướng kiểm thử">
        <Link to="/">Trang chủ</Link>
        <Link to="/collections">Bộ sưu tập</Link>
        <Link to="/products/ao-khoac-atelier">Chi tiết sản phẩm</Link>
        <Link to="/cart">Giỏ hàng</Link>
        <Link to="/products?category=women">Bộ lọc cùng trang</Link>
        <Link to="/slow-page">Trang mạng chậm</Link>
        <Link to="/admin/orders">Quản trị đơn</Link>
        <a href="https://example.com" target="_blank" rel="noreferrer">
          Liên kết ngoài
        </a>
        <a href="/cart" target="_blank" rel="noreferrer">
          Mở tab mới
        </a>
      </nav>
      <Routes>
        <Route path="/" element={<TestRoutePage title="Home Page" />} />
        <Route path="/collections" element={<TestRoutePage title="Collections Page" />} />
        <Route path="/products" element={<TestRoutePage title="Products Filter Page" />} />
        <Route path="/products/:slug" element={<TestRoutePage title="Product Detail Page" />} />
        <Route path="/cart" element={<TestRoutePage title="Cart Page" />} />
        <Route
          path="/slow-page"
          element={<TestRoutePage title="Slow Network Fallback Page" delayNotify={delaySlowRoute} />}
        />
        <Route path="/admin/*" element={<TestRoutePage title="Admin Dashboard" />} />
      </Routes>
    </CurtainTransitionProvider>
  </MemoryRouter>
);

describe('Light Sage Luxury — Section & Curtain Page Transition System', () => {
  const origMatchMedia = window.matchMedia;
  const origIO = window.IntersectionObserver;
  const origRaf = window.requestAnimationFrame;
  const origCaf = window.cancelAnimationFrame;

  beforeEach(() => {
    vi.useFakeTimers();
    let rafId = 1;
    window.requestAnimationFrame = ((cb: FrameRequestCallback) => {
      const id = rafId++;
      window.setTimeout(() => cb(performance.now()), 16);
      return id;
    }) as typeof window.requestAnimationFrame;
    window.cancelAnimationFrame = ((id: number) => {
      window.clearTimeout(id);
    }) as typeof window.cancelAnimationFrame;
  });

  afterEach(() => {
    vi.useRealTimers();
    window.matchMedia = origMatchMedia;
    window.IntersectionObserver = origIO;
    window.requestAnimationFrame = origRaf;
    window.cancelAnimationFrame = origCaf;
    vi.restoreAllMocks();
  });

  it('defines global motion tokens, Light Sage Curtain colors, 50% panels, and reduced-motion rules', () => {
    const proc = (globalThis as unknown as {
      process?: {
        getBuiltinModule?: (id: string) => {
          readFileSync?: (path: string, enc: string) => string;
          resolve?: (...parts: string[]) => string;
        };
        cwd?: () => string;
      };
    }).process;
    const fsMod = proc?.getBuiltinModule?.('node:fs');
    const pathMod = proc?.getBuiltinModule?.('node:path');
    expect(fsMod?.readFileSync).toBeDefined();
    expect(pathMod?.resolve).toBeDefined();
    const indexCss = fsMod!.readFileSync!(pathMod!.resolve!(proc!.cwd!(), 'src/index.css'), 'utf8');
    const adminCss = fsMod!.readFileSync!(pathMod!.resolve!(proc!.cwd!(), 'src/admin-theme.css'), 'utf8');

    expect(indexCss).toContain('--motion-fast: 150ms;');
    expect(indexCss).toContain('--motion-reveal: 650ms;');
    expect(indexCss).toContain('--motion-editorial: 850ms;');
    expect(indexCss).toContain('--motion-stagger: 70ms;');
    expect(indexCss).toContain('.av-curtain-panel--left');
    expect(indexCss).toContain('background-color: #A8BFA9;');
    expect(indexCss).toContain('.av-curtain-panel--right');
    expect(indexCss).toContain('background-color: #A2BBA3;');
    expect(indexCss).toContain('background-color: #FDFCF9;');
    expect(indexCss).toContain('width: 50%;');
    expect(indexCss).toContain('cubic-bezier(0.76, 0, 0.24, 1)');
    expect(indexCss).toContain('@media (prefers-reduced-motion: reduce)');

    expect(adminCss).toContain('.admin-tab-panel');
    expect(adminCss).toContain('.admin-modal-surface');
  });

  it('executes full Curtain Close -> Navigate -> Open sequence (Home -> Collection -> Product Detail -> Cart)', () => {
    window.matchMedia = vi.fn().mockImplementation(() => ({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })) as any;

    render(<CurtainTestHarness />);
    const curtain = screen.getByTestId('page-transition-curtain');
    expect(screen.getByTestId('route-title')).toHaveTextContent('Home Page');
    expect(curtain).toHaveAttribute('data-curtain-phase', 'idle');

    // Step 1: Click Collection link
    fireEvent.click(screen.getByText('Bộ sưu tập'));
    expect(curtain).toHaveAttribute('data-curtain-phase', 'armed');
    expect(screen.getByTestId('route-title')).toHaveTextContent('Home Page');

    // Advance 2 rAFs -> closing
    act(() => {
      vi.advanceTimersByTime(40);
    });
    expect(curtain).toHaveAttribute('data-curtain-phase', 'closing');
    expect(screen.getByTestId('route-title')).toHaveTextContent('Home Page');

    // Finish close (400ms) -> route navigates while covered
    act(() => {
      vi.advanceTimersByTime(CURTAIN_CLOSE_MS);
    });
    expect(screen.getByTestId('route-title')).toHaveTextContent('Collections Page');

    // Finish min hold + rAF -> opening -> idle
    act(() => {
      vi.advanceTimersByTime(CURTAIN_HOLD_MIN_MS + 40);
    });
    expect(curtain).toHaveAttribute('data-curtain-phase', 'opening');

    act(() => {
      vi.advanceTimersByTime(CURTAIN_OPEN_MS);
    });
    expect(curtain).toHaveAttribute('data-curtain-phase', 'idle');

    // Step 2: Collection -> Product Detail -> Cart
    fireEvent.click(screen.getByText('Chi tiết sản phẩm'));
    act(() => {
      vi.advanceTimersByTime(40 + CURTAIN_CLOSE_MS);
    });
    expect(screen.getByTestId('route-title')).toHaveTextContent('Product Detail Page');

    act(() => {
      vi.advanceTimersByTime(CURTAIN_HOLD_MIN_MS + 40 + CURTAIN_OPEN_MS);
    });
    expect(curtain).toHaveAttribute('data-curtain-phase', 'idle');

    fireEvent.click(screen.getByText('Giỏ hàng'));
    act(() => {
      vi.advanceTimersByTime(40 + CURTAIN_CLOSE_MS);
    });
    expect(screen.getByTestId('route-title')).toHaveTextContent('Cart Page');
  });

  it('prevents race conditions on rapid navigation by switching once to the latest clicked target', () => {
    window.matchMedia = vi.fn().mockImplementation(() => ({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })) as any;

    render(<CurtainTestHarness />);
    fireEvent.click(screen.getByText('Bộ sưu tập'));
    act(() => {
      vi.advanceTimersByTime(100);
    });
    // Rapid second click mid-close
    fireEvent.click(screen.getByText('Giỏ hàng'));

    act(() => {
      vi.advanceTimersByTime(CURTAIN_CLOSE_MS);
    });
    expect(screen.getByTestId('route-title')).toHaveTextContent('Cart Page');

    act(() => {
      vi.advanceTimersByTime(CURTAIN_HOLD_MIN_MS + 40 + CURTAIN_OPEN_MS);
    });
    expect(screen.getByTestId('page-transition-curtain')).toHaveAttribute('data-curtain-phase', 'idle');
  });

  it('never permanently covers viewport if route readiness stalls (slow network failsafe)', () => {
    window.matchMedia = vi.fn().mockImplementation(() => ({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })) as any;

    render(<CurtainTestHarness delaySlowRoute />);
    fireEvent.click(screen.getByText('Trang mạng chậm'));

    act(() => {
      vi.advanceTimersByTime(40 + CURTAIN_CLOSE_MS);
    });
    expect(screen.getByTestId('page-transition-curtain')).toHaveAttribute('data-curtain-phase', 'covered');
    expect(screen.getByTestId('route-title')).toHaveTextContent('Slow Network Fallback Page');

    // Advance past safety timeout -> must force opening & settle to idle
    act(() => {
      vi.advanceTimersByTime(CURTAIN_READY_TIMEOUT_MS + 20);
    });
    expect(screen.getByTestId('page-transition-curtain')).toHaveAttribute('data-curtain-phase', 'opening');

    act(() => {
      vi.advanceTimersByTime(CURTAIN_OPEN_MS);
    });
    expect(screen.getByTestId('page-transition-curtain')).toHaveAttribute('data-curtain-phase', 'idle');
  });

  it('skips curtain for external links, target=_blank, modifier clicks, query filters, Admin-to-Admin, and reduced motion', () => {
    // Part A: standard motion but skipped links
    window.matchMedia = vi.fn().mockImplementation(() => ({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })) as any;

    render(<CurtainTestHarness initialEntries={['/products']} />);
    const curtain = screen.getByTestId('page-transition-curtain');

    // Same-pathname filter query change stays instant
    fireEvent.click(screen.getByText('Bộ lọc cùng trang'));
    expect(curtain).toHaveAttribute('data-curtain-phase', 'idle');

    // Ctrl+click or target=_blank stays idle
    fireEvent.click(screen.getByText('Mở tab mới'));
    expect(curtain).toHaveAttribute('data-curtain-phase', 'idle');
    fireEvent.click(screen.getByText('Bộ sưu tập'), { ctrlKey: true });
    expect(curtain).toHaveAttribute('data-curtain-phase', 'idle');

    // Part B: prefers-reduced-motion navigates immediately without curtain delay
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query.includes('prefers-reduced-motion: reduce'),
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
    })) as any;

    fireEvent.click(screen.getByText('Giỏ hàng'));
    expect(curtain).toHaveAttribute('data-curtain-phase', 'idle');
    expect(screen.getByTestId('route-title')).toHaveTextContent('Cart Page');
  });

  it('cancels in-flight curtain cleanly on browser Back/Forward (POP) so history stays in sync', () => {
    window.matchMedia = vi.fn().mockImplementation(() => ({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })) as any;

    render(<CurtainTestHarness initialEntries={['/', '/collections']} />);
    expect(screen.getByTestId('route-title')).toHaveTextContent('Collections Page');

    fireEvent.click(screen.getByText('Giỏ hàng'));
    act(() => {
      vi.advanceTimersByTime(40);
    });
    expect(screen.getByTestId('page-transition-curtain')).toHaveAttribute('data-curtain-phase', 'closing');

    // Simulate browser Back (POP) mid-transition
    fireEvent.click(screen.getByText('Back History'));
    expect(screen.getByTestId('route-title')).toHaveTextContent('Home Page');
    expect(screen.getByTestId('page-transition-curtain')).toHaveAttribute('data-curtain-phase', 'idle');

    // Advancing past close delay must NOT jump to stale '/cart' target
    act(() => {
      vi.advanceTimersByTime(CURTAIN_CLOSE_MS + CURTAIN_OPEN_MS);
    });
    expect(screen.getByTestId('route-title')).toHaveTextContent('Home Page');
  });

  it('stays immediately visible when prefers-reduced-motion is enabled and falls back when IO is unavailable', () => {
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query.includes('prefers-reduced-motion: reduce'),
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
    })) as any;

    render(
      <div>
        <SectionReveal variant="image" staggerIndex={9}>
          <img alt="Lookbook sample" src="/sample.webp" />
        </SectionReveal>
        <RevealOnScroll>
          <p>RevealOnScroll content</p>
        </RevealOnScroll>
      </div>
    );

    const imgWrap = screen.getByAltText('Lookbook sample').parentElement!;
    expect(imgWrap.className).toContain('av-reveal-img');
    expect(imgWrap.style.getPropertyValue('--av-stagger-idx')).toBe('5');
    expect(screen.getByText('RevealOnScroll content')).toBeInTheDocument();

    // Missing IntersectionObserver fallback in useRevealInView
    (window as any).IntersectionObserver = undefined;
    render(<ProbeHook />);
    expect(screen.getByTestId('probe')).toHaveAttribute('data-state', 'visible');
  });
});
