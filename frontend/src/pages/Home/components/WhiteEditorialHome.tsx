import React, { useEffect, useRef, useState, useCallback, lazy, Suspense } from 'react';
import { HeroHorizontalSlider } from './HeroHorizontalSlider';
import { PinnedCategoryHorizontalSection } from './PinnedCategoryHorizontalSection';
import './WhiteEditorialHome.css';

const AsymmetricBannerCollage = lazy(() =>
  import('./AsymmetricBannerCollage').then((m) => ({ default: m.AsymmetricBannerCollage }))
);
const ProductCarouselSection = lazy(() =>
  import('./ProductCarouselSection').then((m) => ({ default: m.ProductCarouselSection }))
);
const CustomerVoucherSection = lazy(() =>
  import('./CustomerVoucherSection').then((m) => ({ default: m.CustomerVoucherSection }))
);
const SaleCountdownSection = lazy(() =>
  import('./SaleCountdownSection').then((m) => ({ default: m.SaleCountdownSection }))
);
const CustomerReviewsSection = lazy(() =>
  import('./CustomerReviewsSection').then((m) => ({ default: m.CustomerReviewsSection }))
);
const EditorialFinalSection = lazy(() =>
  import('./EditorialFinalSection').then((m) => ({ default: m.EditorialFinalSection }))
);

// Retained for sibling storefront components using shared reveal observer.
export const useSectionInView = (threshold = 0.2) => {
  const ref = useRef<HTMLElement>(null);
  const [inView, setInView] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      setInView(true);
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setInView(true);
          observer.disconnect();
        }
      },
      { threshold }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [threshold]);

  return [ref, inView] as const;
};

// Static editorial image tokens used outside ProductCarouselSection & CustomerReviewsSection
const STATIC_EDITORIAL_IMAGE_TOKENS = [
  '1490481651871',
  '1445205170230',
  '1483985988355',
  '1434389677669',
  '1541099649105',
  '1595777457583',
  '1543163521',
  '1591561954557',
  '1509319117193',
  '1539109136881',
  '1593030761757',
  '1594223274512',
  '1558171813',
  '1441986300917',
  '1556905055',
  '1531746020798',
  '1539571696357',
  '1506629905607',
];

export const WhiteEditorialHome: React.FC = () => {
  const [mountBelowFold, setMountBelowFold] = useState(false);
  const homeRootRef = useRef<HTMLDivElement>(null);
  const belowFoldSentinelRef = useRef<HTMLDivElement>(null);

  const [reviewUsedProductKeys, setReviewUsedProductKeys] = useState<string[]>([]);
  const [reviewUsedImageKeys, setReviewUsedImageKeys] = useState<string[]>([]);

  const handleReviewAssetsResolved = useCallback(
    (payload: { productKeys: string[]; imageKeys: string[] }) => {
      setReviewUsedProductKeys(payload.productKeys);
      setReviewUsedImageKeys(payload.imageKeys);
    },
    []
  );

  const [reducedMotion, setReducedMotion] = useState(() =>
    typeof window !== 'undefined'
      ? window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false
      : false
  );

  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    const onRm = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq?.addEventListener('change', onRm);
    return () => {
      mq?.removeEventListener('change', onRm);
    };
  }, []);

  // Trigger below-the-fold sections on first scroll/wheel/touch or when approaching Section 3
  useEffect(() => {
    if (mountBelowFold || typeof window === 'undefined') return;

    const triggerMount = () => setMountBelowFold(true);

    window.addEventListener('scroll', triggerMount, { passive: true, once: true });
    window.addEventListener('wheel', triggerMount, { passive: true, once: true });
    window.addEventListener('touchstart', triggerMount, { passive: true, once: true });

    let observer: IntersectionObserver | null = null;
    if (belowFoldSentinelRef.current) {
      observer = new IntersectionObserver(
        ([entry]) => {
          if (entry.isIntersecting) {
            triggerMount();
            observer?.disconnect();
          }
        },
        { rootMargin: '200px 0px' }
      );
      observer.observe(belowFoldSentinelRef.current);
    }

    return () => {
      window.removeEventListener('scroll', triggerMount);
      window.removeEventListener('wheel', triggerMount);
      window.removeEventListener('touchstart', triggerMount);
      observer?.disconnect();
    };
  }, [mountBelowFold]);

  // Sort & refresh ScrollTriggers whenever lazy sections or API carousels resize document height
  useEffect(() => {
    if (reducedMotion || typeof window === 'undefined' || !homeRootRef.current) return;
    let timer: number | null = null;
    const observer = new ResizeObserver(() => {
      if (timer) window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        const st = (window as any).ScrollTrigger;
        if (st) {
          st.sort?.();
          st.refresh?.();
        }
      }, 140);
    });
    observer.observe(homeRootRef.current);
    return () => {
      if (timer) window.clearTimeout(timer);
      observer.disconnect();
    };
  }, [reducedMotion]);

  return (
    <div ref={homeRootRef} className="bg-[var(--bg-page)] text-[var(--text-primary)] overflow-x-clip">
      {/* SECTION 1: HERO SLIDER (FULL-BLEED 100svh) */}
      <HeroHorizontalSlider />

      {/* SECTION 2: DANH MỤC (PINNED HORIZONTAL TRACK ON DESKTOP · SNAP TRACK ON MOBILE) */}
      <PinnedCategoryHorizontalSection />

      {/* Zero-height sentinel so zero extra gap exists between Section 2 and Section 3 */}
      <div ref={belowFoldSentinelRef} aria-hidden="true" className="w-full h-0 overflow-hidden pointer-events-none" />

      {mountBelowFold ? (
        <Suspense fallback={<div className="w-full min-h-[1800px] bg-[var(--bg-alt)]" />}>
          {/* SECTION 3: COLLAGE BẤT ĐỐI XỨNG (SECONDARY CREAM) */}
          <AsymmetricBannerCollage />

          {/* SECTION 4: NHỮNG SẢN PHẨM BẠN CÓ THỂ THÍCH — 20 SẢN PHẨM */}
          <ProductCarouselSection
            id="new-arrivals"
            titleLines={['Những sản phẩm bạn có thể thích']}
            subtitle="Gợi ý dành riêng cho phong cách của bạn."
            sortMode="recommended"
            layout="grid"
            viewAllLink="/products"
            viewAllLabel="Xem tất cả"
          />

          {/* SECTION 4B: ƯU ĐÃI DÀNH CHO BẠN — VÉ VOUCHER CÔNG KHAI (SOFT CREAM & SAGE) */}
          <CustomerVoucherSection />

          {/* SECTION 5: SALE CÓ ĐẾM NGƯỢC (LIGHT SAGE LUXURY · GET /sales/active) */}
          <SaleCountdownSection />

          {/* SECTION 6: KHÁCH HÀNG MẶC ATELIER (PORCELAIN LIGHT) */}
          <CustomerReviewsSection
            excludeImageKeys={STATIC_EDITORIAL_IMAGE_TOKENS}
            onAssetsResolved={handleReviewAssetsResolved}
          />

          {/* SECTION 7: DỊCH VỤ TƯ VẤN + ĐÁNH GIÁ (SECONDARY CREAM) */}
          <EditorialFinalSection />
        </Suspense>
      ) : (
        <div aria-hidden="true" className="w-full min-h-[1800px] bg-[var(--bg-alt)]" />
      )}
    </div>
  );
};
