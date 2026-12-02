import React, { useEffect, lazy, Suspense } from 'react';
import { useLocation } from 'react-router-dom';
import { useConsentStore } from './useConsentStore';
import { ConsentBanner } from './ConsentBanner';
import { TrackingRegistry } from '../tracking/TrackingRegistry';
import { useTrafficAttribution } from '../tracking/useTrafficAttribution';

const ConsentPreferencesModal = lazy(() =>
  import('./ConsentPreferencesModal').then((m) => ({ default: m.ConsentPreferencesModal }))
);

export const ConsentProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const initializeConsent = useConsentStore((state) => state.initializeConsent);
  const isPreferencesOpen = useConsentStore((state) => state.isPreferencesOpen);
  const [bannerReady, setBannerReady] = React.useState(false);
  const location = useLocation();
  useTrafficAttribution(location.pathname);

  // Initialize consent on mount, yield banner UI to next frame to avoid main-thread blocking
  useEffect(() => {
    initializeConsent();
    const raf = window.requestAnimationFrame(() => {
      React.startTransition(() => setBannerReady(true));
    });
    return () => window.cancelAnimationFrame(raf);
  }, [initializeConsent]);

  // Synchronize across browser tabs
  useEffect(() => {
    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === 'atelier_privacy_consent') {
        initializeConsent();
      }
    };

    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, [initializeConsent]);

  // Track pageviews safely (stubs drop automatically if analytics not allowed)
  useEffect(() => {
    TrackingRegistry.trackPageView(location.pathname + location.search);
  }, [location]);

  return (
    <>
      {children}
      {bannerReady && <ConsentBanner />}
      {isPreferencesOpen && (
        <Suspense fallback={null}>
          <ConsentPreferencesModal />
        </Suspense>
      )}
    </>
  );
};
