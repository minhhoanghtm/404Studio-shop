import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ProductHeroSection } from '@/pages/ProductDetail/components/ProductHeroSection';
import { ProductDetailPage } from '@/pages/ProductDetail/ProductDetailPage';
import { Product } from '@/shared/types';
import { productsApi } from '@/shared/api';
import { useCartStore } from '@/shared/stores/useCartStore';
import { useToastStore } from '@/shared/stores/useToastStore';

// Mock lower non-Section-1 widgets in ProductDetailPage unit tests so tests focus strictly on Section 1 + page flow
vi.mock('@/pages/ProductDetail/components/ProductStoryDeckSection', () => ({
  ProductStoryDeckSection: () => (
    <div data-testid="mock-story-deck">
      <section id="product-size-guide-section" />
      <section id="customer-reviews" data-testid="mock-reviews-section" />
    </div>
  ),
}));
vi.mock('@/pages/ProductDetail/components/discovery', () => ({
  CompleteTheLookSection: () => <div />,
  ProductRecentlyViewedSection: () => <div />,
  ProductRecommendationsSection: () => <div />,
}));

const makeProduct = (overrides: Partial<Product> = {}): Product => ({
  id: '65f000000000000000000011',
  slug: 'áo-khoác-len-cashmere',
  name: 'Áo Khoác Len Cashmere Hai Mặt Kiến Trúc',
  subtitle: 'Sợi Cashmere Ý 380gsm',
  brand: 'ATELIER VÉRITÉ',
  sku: 'AV-CASH-011',
  price: 8500000,
  originalPrice: 10000000,
  discountPercent: 15,
  category: 'women',
  subCategory: 'Áo khoác',
  description: 'Thiết kế may đo cấu trúc vai kiến trúc.',
  details: ['Cắt may thủ công'],
  composition: '100% Cashmere',
  origin: 'Atelier Vérité',
  careInstructions: ['Giặt khô chuyên nghiệp'],
  featuredImage: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=800&fm=webp',
  galleryImages: [
    'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=800&fm=webp',
    'https://images.unsplash.com/photo-1509631179647-0177331693ae?w=800&fm=webp',
    'https://images.unsplash.com/photo-1558769132-cb1aea458c5e?w=800&fm=webp',
    'https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?w=800&fm=webp',
    'https://images.unsplash.com/photo-1485230895905-ec40ba36b9bc?w=800&fm=webp',
  ],
  rating: 4.8,
  avgRating: 4.8,
  reviewCount: 126,
  soldCount: 1200,
  inStock: true,
  stockCount: 18,
  variants: [
    {
      id: 'var-black',
      colorName: 'Đen Noir',
      colorHex: '#121215',
      images: [
        'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=800&fm=webp',
        'https://images.unsplash.com/photo-1509631179647-0177331693ae?w=800&fm=webp',
        'https://images.unsplash.com/photo-1558769132-cb1aea458c5e?w=800&fm=webp',
        'https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?w=800&fm=webp',
        'https://images.unsplash.com/photo-1485230895905-ec40ba36b9bc?w=800&fm=webp',
      ],
      sizes: [
        { size: 'S', inStock: true, stockCount: 3, variantId: 'var-black-s' },
        { size: 'M', inStock: false, stockCount: 0, variantId: 'var-black-m' },
        { size: 'L', inStock: true, stockCount: 12, variantId: 'var-black-l' },
      ],
    },
    {
      id: 'var-camel',
      colorName: 'Nâu Camel',
      colorHex: '#A2703F',
      images: [
        'https://images.unsplash.com/photo-1558769132-cb1aea458c5e?w=800&fm=webp',
        'https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?w=800&fm=webp',
      ],
      sizes: [
        { size: 'S', inStock: true, stockCount: 4, variantId: 'var-camel-s' },
        { size: 'M', inStock: true, stockCount: 9, variantId: 'var-camel-m' },
      ],
    },
  ],
  ...overrides,
});

function installMatchMedia(matchesFn: (query: string) => boolean) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({
      matches: matchesFn(query),
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }),
  });
}

describe('ProductDetail Section 1', () => {
  const originalAddItem = useCartStore.getState().addItem;
  const originalCloseDrawer = useCartStore.getState().closeDrawer;
  const originalInnerWidth = window.innerWidth;

  beforeEach(() => {
    installMatchMedia(() => false);
    Object.defineProperty(window, 'innerWidth', {
      writable: true,
      configurable: true,
      value: 1440,
    });
    useToastStore.setState({ toasts: [] });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    useCartStore.setState({ addItem: originalAddItem, closeDrawer: originalCloseDrawer, items: [], isDrawerOpen: false });
    Object.defineProperty(window, 'innerWidth', {
      writable: true,
      configurable: true,
      value: originalInnerWidth,
    });
  });

  it('renders Section 1 layout: all active color images (eager first, lazy rest), glass purchase content order, stats, and counter', () => {
    const product = makeProduct();
    const { container } = render(
      <ProductHeroSection
        product={product}
        activeVariant={product.variants[0]}
        selectedVariantIndex={0}
        onSelectVariant={vi.fn()}
        images={product.variants[0].images}
        selectedSize=""
        onSelectSize={vi.fn()}
        quantity={1}
        onQuantityChange={vi.fn()}
        isAvailable={true}
        effectiveStockCount={18}
        sizeError={false}
        shakeKey={0}
        heartPopKey={0}
        isAdding={false}
        justAdded={false}
        isBuyingNow={false}
        onAddToCart={vi.fn()}
        onBuyNow={vi.fn()}
        isWishlisted={false}
        wishlistPending={false}
        onToggleWishlist={vi.fn()}
        onShare={vi.fn()}
        onScrollToSizeGuide={vi.fn()}
        onScrollToReviews={vi.fn()}
      />
    );

    const imgs = Array.from(container.querySelectorAll('.av-pd-slide-img')) as HTMLImageElement[];
    expect(imgs).toHaveLength(5);
    expect(imgs[0].getAttribute('loading')).toBe('eager');
    expect(imgs.slice(1).every((img) => img.getAttribute('loading') === 'lazy')).toBe(true);

    const panel = screen.getByRole('complementary', { name: 'Bảng mua hàng' });
    const panelQueries = within(panel);

    // Purchase panel required fields
    expect(panelQueries.getByRole('heading', { level: 1 }).textContent).toContain('Áo Khoác Len Cashmere');
    expect(panelQueries.getByText('ATELIER VÉRITÉ')).toBeInTheDocument();
    expect(panelQueries.getByText('AV-CASH-011')).toBeInTheDocument();
    expect(panelQueries.getByText('4.8')).toBeInTheDocument();
    expect(panelQueries.getByText('· 126 đánh giá')).toBeInTheDocument();
    expect(panelQueries.getByText('đã bán 1,2k')).toBeInTheDocument();
    expect(panelQueries.getByText('-15%')).toBeInTheDocument();
    expect(panelQueries.getByTestId('pd-selected-color')).toHaveTextContent('Đen Noir');
    expect(panelQueries.getByRole('button', { name: 'Bảng size' })).toBeInTheDocument();
    expect(panelQueries.getByRole('button', { name: 'Size M, hết hàng' })).toBeDisabled();
    expect(panelQueries.getByRole('button', { name: 'MUA NGAY' })).toBeInTheDocument();
    expect(panelQueries.getByRole('button', { name: 'THÊM VÀO GIỎ' })).toBeInTheDocument();
    expect(panelQueries.getByRole('button', { name: 'Lưu vào yêu thích' })).toBeInTheDocument();
    expect(panelQueries.getByRole('button', { name: 'Chia sẻ sản phẩm' })).toBeInTheDocument();
    expect(screen.getByTestId('pd-mobile-sticky-cta')).toBeInTheDocument();
    expect(screen.getByTestId('pd-gallery-counter')).toHaveTextContent('01 / 05');
  });

  it('handles wheel horizontal scroll inside gallery and cleanly releases vertical scroll at start/end boundaries and on glass panel', () => {
    const product = makeProduct();
    const { container } = render(
      <ProductHeroSection
        product={product}
        activeVariant={product.variants[0]}
        selectedVariantIndex={0}
        onSelectVariant={vi.fn()}
        images={product.variants[0].images}
        selectedSize="L"
        onSelectSize={vi.fn()}
        quantity={1}
        onQuantityChange={vi.fn()}
        isAvailable={true}
        effectiveStockCount={12}
        sizeError={false}
        shakeKey={0}
        heartPopKey={0}
        isAdding={false}
        justAdded={false}
        isBuyingNow={false}
        onAddToCart={vi.fn()}
        onBuyNow={vi.fn()}
        isWishlisted={false}
        wishlistPending={false}
        onToggleWishlist={vi.fn()}
        onShare={vi.fn()}
        onScrollToSizeGuide={vi.fn()}
        onScrollToReviews={vi.fn()}
      />
    );

    const viewport = container.querySelector('.av-pd-gallery-viewport') as HTMLDivElement;
    const track = container.querySelector('.av-pd-gallery-track') as HTMLDivElement;
    const glassPanel = screen.getByRole('complementary', { name: 'Bảng mua hàng' });

    Object.defineProperty(viewport, 'clientWidth', { configurable: true, value: 1000 });
    Object.defineProperty(track, 'scrollWidth', { configurable: true, value: 2200 });

    // At start (0), wheeling UP should NOT prevent vertical scroll
    const wheelUpAtStart = new WheelEvent('wheel', { deltaY: -120, cancelable: true, bubbles: true });
    act(() => {
      viewport.dispatchEvent(wheelUpAtStart);
    });
    expect(wheelUpAtStart.defaultPrevented).toBe(false);
    expect(viewport.hasAttribute('data-lenis-prevent')).toBe(false);

    // Wheeling DOWN while room remains should prevent vertical scroll and mark data-lenis-prevent
    const wheelDownMid = new WheelEvent('wheel', { deltaY: 300, cancelable: true, bubbles: true });
    act(() => {
      viewport.dispatchEvent(wheelDownMid);
    });
    expect(wheelDownMid.defaultPrevented).toBe(true);
    expect(viewport.getAttribute('data-lenis-prevent')).toBe('true');

    // Scroll remaining room to reach maxScroll (1200)
    const wheelDownToEnd = new WheelEvent('wheel', { deltaY: 1000, cancelable: true, bubbles: true });
    act(() => {
      viewport.dispatchEvent(wheelDownToEnd);
    });
    expect(wheelDownToEnd.defaultPrevented).toBe(true);

    // Now at END: further wheel DOWN must release page vertical scroll without getting stuck
    const wheelDownPastEnd = new WheelEvent('wheel', { deltaY: 160, cancelable: true, bubbles: true });
    act(() => {
      viewport.dispatchEvent(wheelDownPastEnd);
    });
    expect(wheelDownPastEnd.defaultPrevented).toBe(false);
    expect(viewport.hasAttribute('data-lenis-prevent')).toBe(false);

    // From end, wheeling UP consumes wheel again to slide back left
    const wheelUpFromEnd = new WheelEvent('wheel', { deltaY: -200, cancelable: true, bubbles: true });
    act(() => {
      viewport.dispatchEvent(wheelUpFromEnd);
    });
    expect(wheelUpFromEnd.defaultPrevented).toBe(true);
    expect(viewport.getAttribute('data-lenis-prevent')).toBe('true');

    // Wheeling on the right glass purchase panel must never be prevented
    const wheelOnPanel = new WheelEvent('wheel', { deltaY: 200, cancelable: true, bubbles: true });
    act(() => {
      glassPanel.dispatchEvent(wheelOnPanel);
    });
    expect(wheelOnPanel.defaultPrevented).toBe(false);
  });

  it('supports ArrowRight/ArrowLeft navigation, lightbox modal, and prefers-reduced-motion immediate wheel offset', () => {
    installMatchMedia((q) => q === '(prefers-reduced-motion: reduce)');
    const product = makeProduct();
    const { container } = render(
      <ProductHeroSection
        product={product}
        activeVariant={product.variants[0]}
        selectedVariantIndex={0}
        onSelectVariant={vi.fn()}
        images={product.variants[0].images}
        selectedSize="L"
        onSelectSize={vi.fn()}
        quantity={1}
        onQuantityChange={vi.fn()}
        isAvailable={true}
        sizeError={false}
        shakeKey={0}
        heartPopKey={0}
        isAdding={false}
        justAdded={false}
        isBuyingNow={false}
        onAddToCart={vi.fn()}
        onBuyNow={vi.fn()}
        isWishlisted={false}
        wishlistPending={false}
        onToggleWishlist={vi.fn()}
        onShare={vi.fn()}
        onScrollToSizeGuide={vi.fn()}
        onScrollToReviews={vi.fn()}
      />
    );

    const viewport = container.querySelector('.av-pd-gallery-viewport') as HTMLDivElement;
    const track = container.querySelector('.av-pd-gallery-track') as HTMLDivElement;
    Object.defineProperty(viewport, 'clientWidth', { configurable: true, value: 1000 });
    Object.defineProperty(track, 'scrollWidth', { configurable: true, value: 2600 });

    const panel = screen.getByRole('complementary', { name: 'Bảng mua hàng' });
    expect(panel).toHaveAttribute('data-docked', 'false');

    // Immediate wheel update without lerp under reduced motion
    act(() => {
      viewport.dispatchEvent(new WheelEvent('wheel', { deltaY: 400, cancelable: true, bubbles: true }));
    });
    expect(track.style.transform).toBe('translate3d(-400px, 0, 0)');
    expect(screen.getByTestId('pd-gallery-counter')).toHaveTextContent('02 / 05');
    expect(panel).toHaveAttribute('data-docked', 'true');

    // Hovering docked panel restores it, mouseLeave re-docks it
    fireEvent.mouseEnter(panel);
    expect(panel).toHaveAttribute('data-docked', 'false');
    fireEvent.mouseLeave(panel);
    expect(panel).toHaveAttribute('data-docked', 'true');

    // Keyboard navigation from 02 -> 03 -> 02 -> 01
    fireEvent.keyDown(viewport, { key: 'ArrowRight' });
    expect(screen.getByTestId('pd-gallery-counter')).toHaveTextContent('03 / 05');
    fireEvent.keyDown(viewport, { key: 'ArrowLeft' });
    expect(screen.getByTestId('pd-gallery-counter')).toHaveTextContent('02 / 05');
    fireEvent.keyDown(viewport, { key: 'ArrowLeft' });
    expect(screen.getByTestId('pd-gallery-counter')).toHaveTextContent('01 / 05');
    expect(panel).toHaveAttribute('data-docked', 'false');

    // Click image to open lightbox
    fireEvent.click(screen.getByRole('button', { name: `Phóng to ảnh 1 của ${product.name}` }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('validates unselected size (shake + error message), shows low stock, switches color, adds to cart, buys now, and copies share link', async () => {
    const product = makeProduct();
    vi.spyOn(productsApi, 'getProductBySlug').mockResolvedValue({
      success: true,
      data: product,
    } as any);

    const addItemSpy = vi.fn().mockResolvedValue(true);
    const closeDrawerSpy = vi.fn();
    useCartStore.setState({ addItem: addItemSpy, closeDrawer: closeDrawerSpy });

    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    const { container } = render(
      <MemoryRouter initialEntries={[`/products/${product.slug}`]}>
        <Routes>
          <Route path="/products/:slug" element={<ProductDetailPage />} />
          <Route path="/checkout" element={<div data-testid="checkout-route">Checkout Route</div>} />
        </Routes>
      </MemoryRouter>
    );

    const panel = await screen.findByRole('complementary', { name: 'Bảng mua hàng' });
    const panelQueries = within(panel);

    // Clicking THÊM VÀO GIỎ before selecting size shows warning and shakes panel
    fireEvent.click(panelQueries.getByRole('button', { name: 'THÊM VÀO GIỎ' }));
    expect(panelQueries.getByRole('alert')).toHaveTextContent('Vui lòng chọn size');
    expect(container.querySelector('[data-shaking="true"]')).toBeInTheDocument();
    expect(addItemSpy).not.toHaveBeenCalled();

    // Selecting low-stock size S (stockCount = 3) shows remaining indicator
    fireEvent.click(panelQueries.getByRole('button', { name: 'Size S' }));
    expect(panelQueries.getByText('Còn 3 sản phẩm')).toBeInTheDocument();

    // Switch color variant -> updates active color name, switches lead image, and resets counter to 01
    fireEvent.click(panelQueries.getByRole('button', { name: 'Chọn màu Nâu Camel' }));
    expect(panelQueries.getByTestId('pd-selected-color')).toHaveTextContent('Nâu Camel');
    expect(screen.getByTestId('pd-gallery-counter').textContent).toMatch(/^01 \//);
    const firstSlideImg = container.querySelector(
      '[data-gallery-layer="active"] .av-pd-slide-img'
    ) as HTMLImageElement;
    expect(firstSlideImg?.getAttribute('src')).toBe(product.variants[1].images[0]);

    // Share copies URL & adds toast
    await act(async () => {
      fireEvent.click(panelQueries.getByRole('button', { name: 'Chia sẻ sản phẩm' }));
    });
    expect(writeTextMock).toHaveBeenCalled();
    expect(useToastStore.getState().toasts.some((t) => t.title === 'Đã sao chép liên kết')).toBe(true);

    // Select size M on Nâu Camel and add to cart
    fireEvent.click(panelQueries.getByRole('button', { name: 'Size M' }));
    await act(async () => {
      fireEvent.click(panelQueries.getByRole('button', { name: 'THÊM VÀO GIỎ' }));
    });
    expect(addItemSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        productId: product.id,
        selectedColor: 'Nâu Camel',
        selectedSize: 'M',
      })
    );
    expect(panelQueries.getByRole('button', { name: 'ĐÃ THÊM VÀO GIỎ' })).toBeInTheDocument();

    // Buy now adds item, closes drawer, and navigates to /checkout
    await act(async () => {
      fireEvent.click(panelQueries.getByRole('button', { name: 'MUA NGAY' }));
    });
    expect(closeDrawerSpy).toHaveBeenCalled();
    expect(await screen.findByTestId('checkout-route')).toBeInTheDocument();
  });

  it('deduplicates repeated image URLs, differentiates duplicate colorHex with labeled pills, and marks body data-pd-hero-visible', () => {
    const dupColorProduct = makeProduct({
      variants: [
        {
          id: 'var-a',
          colorName: 'Xanh Wash',
          colorHex: '#1E3A8A',
          images: [
            'https://images.unsplash.com/photo-1576566588028-4147f3842f27?w=600&q=80',
            'https://images.unsplash.com/photo-1576566588028-4147f3842f27?w=600&q=80&fm=webp',
            'https://images.unsplash.com/photo-1598033129183-c4f50c736f10?w=600&q=80',
          ],
          sizes: [{ size: 'M', inStock: true, stockCount: 10 }],
        },
        {
          id: 'var-b',
          colorName: 'Xanh Đậm',
          colorHex: '#1E3A8A',
          images: ['https://images.unsplash.com/photo-1598033129183-c4f50c736f10?w=600&q=80'],
          sizes: [{ size: 'M', inStock: true, stockCount: 10 }],
        },
      ],
    });

    const { container, unmount } = render(
      <ProductHeroSection
        product={dupColorProduct}
        activeVariant={dupColorProduct.variants[0]}
        selectedVariantIndex={0}
        onSelectVariant={vi.fn()}
        images={dupColorProduct.variants[0].images}
        selectedSize="M"
        onSelectSize={vi.fn()}
        quantity={1}
        onQuantityChange={vi.fn()}
        isAvailable={true}
        sizeError={false}
        shakeKey={0}
        heartPopKey={0}
        isAdding={false}
        justAdded={false}
        isBuyingNow={false}
        onAddToCart={vi.fn()}
        onBuyNow={vi.fn()}
        isWishlisted={false}
        wishlistPending={false}
        onToggleWishlist={vi.fn()}
        onShare={vi.fn()}
        onScrollToSizeGuide={vi.fn()}
        onScrollToReviews={vi.fn()}
      />
    );

    // Duplicate ?w=600&q=80 and ?w=600&q=80&fm=webp collapsed into 2 unique slides
    const imgs = container.querySelectorAll('[data-gallery-layer="active"] .av-pd-slide-img');
    expect(imgs).toHaveLength(2);
    expect(screen.getByTestId('pd-gallery-counter')).toHaveTextContent('01 / 02');

    // Duplicate colorHex renders labeled pills with visible color names
    expect(screen.getByRole('button', { name: 'Chọn màu Xanh Wash' })).toHaveTextContent('Xanh Wash');
    expect(screen.getByRole('button', { name: 'Chọn màu Xanh Đậm' })).toHaveTextContent('Xanh Đậm');

    // Marks body attribute so Stylist AI hides over Section 1, then cleans up on unmount
    expect(document.body.getAttribute('data-pd-hero-visible')).toBe('true');
    unmount();
    expect(document.body.hasAttribute('data-pd-hero-visible')).toBe(false);
  });
});
