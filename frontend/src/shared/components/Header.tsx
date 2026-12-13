import React, { useEffect, useState, useRef, FormEvent } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useCurtainNavigate } from '../motion';
import {
  Heart,
  Menu,
  Moon,
  Search,
  ShoppingBag,
  Sun,
  User,
  X,
  LogOut,
  Package,
  Shield,
  KeyRound,
  ChevronDown,
  ArrowRight,
  ArrowUpRight,
} from 'lucide-react';
import { useCartStore } from '../stores/useCartStore';
import { useSearchStore } from '../stores/useSearchStore';
import { useWishlistStore } from '../stores/useWishlistStore';
import { useThemeStore } from '../stores/useThemeStore';
import { useAuth } from '../hooks/useAuth';
import { useToastStore } from '../stores/useToastStore';
import { useWebsiteSettingsStore } from '../stores/useWebsiteSettingsStore';
import { useModal, ModalPortal } from '../context/ModalContext';
import { Z_INDEX } from '../config/zIndex';
import { productsApi, categoriesApi, collectionsApi, salesApi } from '../api';
import {
  resolveHeaderMenuConfig,
  getLocalizedMenuLabel,
  HeaderMenuItem,
} from '../config/headerMenu';
import { adaptBackendProduct } from '../utils/productAdapter';
import { Product } from '../types';
import { formatCurrency } from '../utils/formatters';
import { useBehaviorTracking } from '../tracking/useBehaviorTracking';
import { useLocaleCurrencyStore, StoreCurrency, StoreLanguage } from '../stores/useLocaleCurrencyStore';
import { AtelierImage } from './AtelierImage';

const UserProfileModal = React.lazy(() =>
  import('./profile').then((m) => ({ default: m.UserProfileModal }))
);

interface HeaderCategoryItem {
  id: string;
  name: string;
  slug: string;
}

interface FeaturedCollectionInfo {
  title: string;
  subtitle: string;
  href: string;
  image: string;
  alt: string;
}

const DEFAULT_FEATURED_COLLECTION: FeaturedCollectionInfo = {
  title: 'Lưu Trữ Sàn Diễn & Bộ Sưu Tập Mới',
  subtitle: 'ATELIER VÉRITÉ',
  href: '/collections',
  image: '/assets/atelier/hero-editorial-1.webp',
  alt: 'Bộ sưu tập trình diễn Atelier Vérité',
};

const POPULAR_SEARCHES = ['Áo khoác dạ', 'Váy lụa midi', 'Quần tây xếp ly', 'Túi da', 'Áo polo'];
const FEATURED_CATEGORIES = [
  { label: 'Tất cả sản phẩm', href: '/products' },
  { label: 'Bộ sưu tập', href: '/collections' },
  { label: 'Sale', href: '/sale' },
  { label: 'Voucher', href: '/vouchers' },
  { label: 'Tạp chí', href: '/journal' },
];

export const Header: React.FC = () => {
  const [scrolled, setScrolled] = useState(false);
  const [activeMegaId, setActiveMegaId] = useState<string | null>(null);
  const [searchDrawerOpen, setSearchDrawerOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [openAccordions, setOpenAccordions] = useState<Record<string, boolean>>({});
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [featuredProducts, setFeaturedProducts] = useState<Product[]>([]);
  const [searchInput, setSearchInput] = useState('');

  const dropdownRef = useRef<HTMLDivElement>(null);
  const headerWrapperRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const mobileCloseButtonRef = useRef<HTMLButtonElement>(null);
  const closeTimerRef = useRef<number | null>(null);

  const location = useLocation();
  const navigate = useCurtainNavigate();
  const { isAuthenticated, user, logout } = useAuth();
  const addToast = useToastStore((state) => state.addToast);

  const cartCount = useCartStore((state) => state.getItemsCount());
  const openCart = useCartStore((state) => state.openDrawer);
  const wishlistCount = useWishlistStore((state) => state.items.length);
  const addRecentSearch = useSearchStore((state) => state.addRecentSearch);
  const recentSearches = useSearchStore((state) => state.recentSearches);
  const { theme, toggleTheme } = useThemeStore();
  const { currency, language, setCurrency, setLanguage } = useLocaleCurrencyStore();
  const { trackSearch } = useBehaviorTracking();
  const brandName = (useWebsiteSettingsStore((state) => state.siteName) || 'ATELIER VÉRITÉ').toUpperCase();
  const logoUrl = useWebsiteSettingsStore((state) => state.logoUrl);
  const homeContent = useWebsiteSettingsStore((state) => state.homeContent);
  const [avatarError, setAvatarError] = useState(false);
  const [dbCategories, setDbCategories] = useState<HeaderCategoryItem[]>([]);
  const [featuredCollection, setFeaturedCollection] = useState<FeaturedCollectionInfo>(DEFAULT_FEATURED_COLLECTION);
  const [hasActiveSale, setHasActiveSale] = useState(false);

  const navItemRefs = useRef<Array<HTMLAnchorElement | null>>([]);
  const megaMenuRef = useRef<HTMLDivElement>(null);

  const menuConfig = React.useMemo(() => resolveHeaderMenuConfig(homeContent), [homeContent]);
  const visibleNavItems = React.useMemo(
    () => menuConfig.items.filter((item) => item.visible !== false),
    [menuConfig]
  );

  useEffect(() => {
    setAvatarError(false);
  }, [user?.avatar]);

  const isHome = location.pathname === '/';

  const { contentZIndex: mobileZIndex, isTop: isMobileMenuTop } = useModal({
    id: 'header-mobile-menu',
    isOpen: mobileOpen,
    onClose: () => setMobileOpen(false),
  });

  useEffect(() => {
    if (!mobileOpen || !isMobileMenuTop) return;
    const frame = window.requestAnimationFrame(() => {
      mobileCloseButtonRef.current?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [mobileOpen, isMobileMenuTop]);

  const handleMobileMenuKeyDown = (event: React.KeyboardEvent<HTMLElement>) => {
    if (event.key !== 'Tab' || !isMobileMenuTop) return;
    const controls = Array.from(
      event.currentTarget.querySelectorAll<HTMLElement>('a[href], button, select, [tabindex]')
    ).filter((element) => element.tabIndex >= 0 && !element.matches(':disabled') && element.getClientRects().length > 0);
    const first = controls[0];
    const last = controls.at(-1);
    if (!first || !last) return;

    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 80);
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, []);

  // Fetch live categories, featured collection, and active sale status for header
  useEffect(() => {
    let active = true;

    categoriesApi
      .getCategories()
      .then((res: any) => {
        if (!active) return;
        const raw = Array.isArray(res?.data) ? res.data : res?.data?.categories || [];
        const mapped: HeaderCategoryItem[] = raw
          .filter((c: any) => c && (c.slug || c._id) && c.name)
          .slice(0, 8)
          .map((c: any) => ({
            id: String(c._id || c.id || c.slug),
            name: String(c.name).trim(),
            slug: String(c.slug || c._id).trim(),
          }));
        setDbCategories(mapped);
      })
      .catch(() => {});

    collectionsApi
      .getCollections()
      .then((res: any) => {
        if (!active) return;
        const list = Array.isArray(res?.data) ? res.data : [];
        if (list.length === 0) return;
        const targetSlug = menuConfig.featuredCollectionSlug;
        const chosen =
          (targetSlug ? list.find((c: any) => c.slug === targetSlug) : null) ||
          list[list.length - 1] ||
          list[0];
        if (chosen) {
          setFeaturedCollection({
            title: chosen.title || DEFAULT_FEATURED_COLLECTION.title,
            subtitle: [chosen.season, chosen.year].filter(Boolean).join(' · ') || 'ATELIER VÉRITÉ',
            href: chosen.slug ? `/collections/${chosen.slug}` : '/collections',
            image: chosen.heroImage || DEFAULT_FEATURED_COLLECTION.image,
            alt: chosen.title || DEFAULT_FEATURED_COLLECTION.alt,
          });
        }
      })
      .catch(() => {});

    salesApi
      .getActiveSale()
      .then((res: any) => {
        if (!active) return;
        const campaign = res?.data?.campaign;
        const items = res?.data?.products;
        const isLive = Boolean(campaign && (campaign._id || campaign.id)) || (Array.isArray(items) && items.length > 0);
        setHasActiveSale(isLive);
      })
      .catch(() => {
        if (active) setHasActiveSale(false);
      });

    return () => {
      active = false;
    };
  }, [menuConfig.featuredCollectionSlug]);

  // Load featured products for the slide-down Search Panel from live API when opened
  useEffect(() => {
    if (!searchDrawerOpen) return;
    let active = true;
    productsApi
      .getProducts({ limit: 8 })
      .then((res) => {
        if (!active) return;
        const list = Array.isArray(res?.data)
          ? res.data
          : Array.isArray((res?.data as any)?.products)
          ? (res.data as any).products
          : [];
        if (list.length > 0) {
          setFeaturedProducts(list.map(adaptBackendProduct));
        }
      })
      .catch(() => {
        if (active) setFeaturedProducts((prev) => prev);
      });

    const timer = window.setTimeout(() => searchInputRef.current?.focus(), 60);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [searchDrawerOpen]);

  // Close panels on outside click or Escape
  useEffect(() => {
    const onDocClick = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setUserDropdownOpen(false);
      }
      if (headerWrapperRef.current && !headerWrapperRef.current.contains(event.target as Node)) {
        setSearchDrawerOpen(false);
        setActiveMegaId(null);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setUserDropdownOpen(false);
        setSearchDrawerOpen(false);
        setActiveMegaId(null);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  useEffect(() => {
    setUserDropdownOpen(false);
    setMobileOpen(false);
    setSearchDrawerOpen(false);
    setActiveMegaId(null);
  }, [location.pathname, location.search]);

  const handleLogout = () => {
    setUserDropdownOpen(false);
    logout();
    addToast('Đã đăng xuất tài khoản thành công.', 'info');
    navigate('/');
  };

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    const term = searchInput.trim();
    if (!term) return;
    trackSearch(term);
    addRecentSearch(term);
    setSearchDrawerOpen(false);
    navigate(`/search?q=${encodeURIComponent(term)}`);
  };

  const handleQuickTerm = (term: string) => {
    trackSearch(term);
    addRecentSearch(term);
    setSearchDrawerOpen(false);
    navigate(`/products?q=${encodeURIComponent(term)}`);
  };

  const scheduleCloseMega = () => {
    if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
    closeTimerRef.current = window.setTimeout(() => setActiveMegaId(null), 130);
  };

  const cancelCloseMega = () => {
    if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
  };

  const toggleAccordion = (id: string) => {
    setOpenAccordions((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  // Solid header when scrolled past 80px, when mega/search panels open, or on inner routes
  const isSolid = !isHome || scrolled || Boolean(activeMegaId) || searchDrawerOpen;

  const itemHasSubmenu = (item: HeaderMenuItem): boolean => {
    if (item.id === 'collections' || item.hasSubmenu) {
      return menuConfig.showCollectionsSubmenu;
    }
    return Boolean(item.children && item.children.length > 0);
  };

  const activeMegaItem = visibleNavItems.find((n) => n.id === activeMegaId && itemHasSubmenu(n)) || null;

  const isNavItemActive = (item: HeaderMenuItem) => {
    if (item.href === '/') return location.pathname === '/';
    return location.pathname === item.href || location.pathname.startsWith(`${item.href}/`);
  };

  const handleDesktopNavKeyDown = (e: React.KeyboardEvent<HTMLAnchorElement>, index: number, item: HeaderMenuItem) => {
    const hasSub = itemHasSubmenu(item);
    if (e.key === 'ArrowDown' && hasSub) {
      e.preventDefault();
      setSearchDrawerOpen(false);
      setActiveMegaId(item.id);
      window.requestAnimationFrame(() => {
        const firstLink = megaMenuRef.current?.querySelector<HTMLAnchorElement>('a[href]');
        firstLink?.focus();
      });
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      const next = navItemRefs.current[(index + 1) % visibleNavItems.length];
      next?.focus();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      const prev = navItemRefs.current[(index - 1 + visibleNavItems.length) % visibleNavItems.length];
      prev?.focus();
    } else if (e.key === 'Escape') {
      setActiveMegaId(null);
    }
  };

  const filteredSearchProducts = searchInput.trim()
    ? featuredProducts
        .filter((p) => {
          const q = searchInput.toLowerCase();
          return (
            p.name.toLowerCase().includes(q) ||
            (p.subtitle || '').toLowerCase().includes(q) ||
            (p.category || '').toLowerCase().includes(q)
          );
        })
        .slice(0, 4)
    : featuredProducts.slice(0, 4);

  const navToneClass = isSolid
    ? 'text-[var(--text-primary)] hover:text-[var(--accent)]'
    : 'text-[#FDFCF9] hover:text-[#DCE8DC]';

  return (
    <div
      ref={headerWrapperRef}
      className="relative"
      onMouseLeave={scheduleCloseMega}
      onMouseEnter={cancelCloseMega}
    >
      <header
        className={`relative w-full ${
          isSolid ? 'text-[var(--text-primary)]' : 'text-[#FDFCF9]'
        }`}
      >
        {/* Top Hero Scrim Layer (Opacity-only cross-fade) */}
        <div
          aria-hidden="true"
          className={`absolute inset-0 pointer-events-none bg-gradient-to-b from-black/50 via-black/18 to-transparent border-b border-white/10 transition-opacity duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            isSolid ? 'opacity-0' : 'opacity-100'
          }`}
        />
        {/* Solid Glass Surface Layer (Opacity-only cross-fade) */}
        <div
          aria-hidden="true"
          className={`absolute inset-0 pointer-events-none bg-[#FDFCF9]/95 dark:bg-[#121714]/95 backdrop-blur-md border-b border-[var(--border)] shadow-[0_4px_16px_rgba(52,72,59,0.06)] transition-opacity duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            isSolid ? 'opacity-100' : 'opacity-0'
          }`}
        />

        <div className="relative z-10 max-w-[1440px] mx-auto h-16 sm:h-[72px] px-4 sm:px-6 lg:px-10 grid grid-cols-[1fr_auto] lg:grid-cols-[1fr_auto_1fr] items-center gap-4">
          {/* Logo Left (centered on <lg mobile-tablet if needed, kept crisp on left) */}
          <Link
            to="/"
            className={`justify-self-start inline-flex items-center gap-2.5 font-serif font-medium tracking-[0.14em] text-lg sm:text-[22px] leading-none whitespace-nowrap transition-colors ${
              isSolid ? 'text-[var(--text-heading)]' : 'text-[#FDFCF9]'
            }`}
            aria-label={`Trang chủ ${brandName}`}
          >
            {logoUrl && (
              <img
                src={logoUrl}
                alt={brandName}
                className="h-7 sm:h-8 w-auto max-w-[120px] object-contain shrink-0"
              />
            )}
            <span>{brandName}</span>
          </Link>

          {/* Desktop 4-Item Main Navigation */}
          <nav className="hidden lg:flex items-center gap-6 xl:gap-8" aria-label="Điều hướng chính">
            {visibleNavItems.map((item, idx) => {
              const hasSub = itemHasSubmenu(item);
              const isOpen = hasSub && activeMegaId === item.id;
              const isCurrent = isNavItemActive(item);
              const showDot = Boolean(item.showSaleDot || item.id === 'sale') && hasActiveSale;
              const labelText = getLocalizedMenuLabel(item, language);
              return (
                <div
                  key={item.id}
                  className="relative py-2"
                  onMouseEnter={() => {
                    cancelCloseMega();
                    setSearchDrawerOpen(false);
                    setActiveMegaId(hasSub ? item.id : null);
                  }}
                >
                  <Link
                    ref={(el) => {
                      navItemRefs.current[idx] = el;
                    }}
                    to={item.href}
                    onClick={() => setActiveMegaId(null)}
                    onKeyDown={(e) => handleDesktopNavKeyDown(e, idx, item)}
                    aria-expanded={hasSub ? isOpen : undefined}
                    aria-controls={hasSub ? `header-megamenu-${item.id}` : undefined}
                    aria-current={isCurrent ? 'page' : undefined}
                    className={`relative inline-flex items-center gap-1.5 py-2 text-[11.5px] font-sans font-medium uppercase tracking-[0.14em] transition-colors whitespace-nowrap ${navToneClass} after:content-[''] after:absolute after:left-0 after:bottom-1 after:h-[1.5px] after:w-full after:bg-current after:origin-left after:transition-transform after:duration-300 after:ease-[cubic-bezier(0.22,1,0.36,1)] ${
                      isOpen || isCurrent ? 'after:scale-x-100' : 'after:scale-x-0 hover:after:scale-x-100'
                    }`}
                  >
                    <span>{labelText}</span>
                    {showDot && (
                      <span
                        data-testid="header-sale-active-dot"
                        aria-label="Đang có chương trình giảm giá"
                        className="inline-block w-1.5 h-1.5 rounded-full bg-[var(--accent)] shrink-0"
                      />
                    )}
                  </Link>
                </div>
              );
            })}
          </nav>

          {/* Right Utility Actions */}
          <div className="justify-self-end flex items-center gap-1 sm:gap-2">
            {/* Search Drawer Toggle */}
            <button
              type="button"
              onClick={() => {
                setActiveMegaId(null);
                setSearchDrawerOpen((v) => !v);
              }}
              aria-expanded={searchDrawerOpen}
              aria-label="Tìm kiếm bộ sưu tập"
              className={`min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-[4px] transition-colors cursor-pointer ${navToneClass}`}
            >
              {searchDrawerOpen ? <X className="w-[18px] h-[18px]" /> : <Search className="w-[18px] h-[18px]" />}
            </button>

            {/* Wishlist */}
            <Link
              to="/wishlist"
              aria-label={`Danh sách yêu thích (${wishlistCount})`}
              className={`relative hidden sm:inline-flex min-w-[44px] min-h-[44px] items-center justify-center rounded-[4px] transition-colors ${navToneClass}`}
            >
              <Heart className="w-[18px] h-[18px]" />
              {wishlistCount > 0 && (
                <span className="absolute top-1.5 right-1 min-w-[16px] h-4 px-1 rounded-full bg-[var(--accent)] text-[var(--accent-contrast)] text-[9.5px] font-sans font-semibold flex items-center justify-center av-num-tabular">
                  {wishlistCount}
                </span>
              )}
            </Link>

            {/* Auth / User Account Dropdown (Exact preserved selectors for tests) */}
            {!isAuthenticated ? (
              <Link
                to="/login"
                state={{ from: location.pathname }}
                className={`hidden sm:inline-flex min-w-[44px] min-h-[44px] items-center justify-center rounded-[4px] transition-colors ${navToneClass}`}
                aria-label="Đăng nhập tài khoản"
                title="Đăng nhập tài khoản"
              >
                <User className="w-[18px] h-[18px]" />
              </Link>
            ) : (
              <div className="relative hidden sm:block" ref={dropdownRef}>
                <button
                  type="button"
                  onClick={() => setUserDropdownOpen((prev) => !prev)}
                  className={`min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-[4px] transition-colors cursor-pointer ${navToneClass}`}
                  aria-label="Tài khoản Patron"
                  aria-expanded={userDropdownOpen}
                  title={`Tài khoản: ${user?.name || 'Patron'}`}
                >
                  {user?.avatar && !avatarError ? (
                    <img
                      src={user.avatar}
                      alt={user.name || 'Avatar'}
                      referrerPolicy="no-referrer"
                      onError={() => setAvatarError(true)}
                      className="w-6 h-6 rounded-full object-cover border border-[var(--accent)]"
                    />
                  ) : (
                    <User className="w-[18px] h-[18px]" />
                  )}
                </button>

                {userDropdownOpen && (
                  <div
                    style={{ zIndex: Z_INDEX.dropdown }}
                    className="absolute right-0 top-full mt-2 w-64 rounded-[4px] bg-[var(--bg-card)] border border-[var(--border)] shadow-2xl p-3 text-[var(--text-primary)]"
                  >
                    <div className="px-3 py-2.5 border-b border-[var(--border)] pb-3 mb-2">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-full bg-[var(--accent)]/15 border border-[var(--accent)]/40 flex items-center justify-center font-sans font-semibold text-sm text-[var(--accent)] shrink-0 overflow-hidden">
                          {user?.avatar && !avatarError ? (
                            <img
                              src={user.avatar}
                              alt={user.name || 'Avatar'}
                              referrerPolicy="no-referrer"
                              onError={() => setAvatarError(true)}
                              className="w-full h-full object-cover"
                            />
                          ) : user?.name ? (
                            user.name.charAt(0).toUpperCase()
                          ) : (
                            'P'
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-sans font-semibold truncate text-[var(--text-primary)]">
                            {user?.name || 'Khách Quý Patron'}
                          </div>
                          <div className="text-[11px] font-sans text-[var(--text-muted)] truncate">
                            {user?.email || 'patron@verite-atelier.com'}
                          </div>
                        </div>
                      </div>
                      <div className="mt-2.5 flex items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded-[2px] bg-[var(--accent)]/10 text-[var(--accent)] text-[9.5px] font-mono uppercase tracking-widest border border-[var(--accent)]/25 font-medium">
                          {user?.role === 'admin' ? 'Quản trị viên' : user?.vipTier || 'Thành viên'}
                        </span>
                      </div>
                    </div>

                    <div className="space-y-0.5 text-xs font-sans">
                      <Link
                        to="/account"
                        onClick={() => setUserDropdownOpen(false)}
                        className="flex items-center gap-2.5 px-3 py-2 rounded-[4px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-alt)] transition-colors"
                      >
                        <User size={15} className="text-[var(--accent)]" />
                        <span>Hồ sơ &amp; Tài khoản</span>
                      </Link>

                      <button
                        type="button"
                        onClick={() => {
                          setUserDropdownOpen(false);
                          setIsProfileModalOpen(true);
                        }}
                        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-[4px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-alt)] transition-colors text-left cursor-pointer"
                      >
                        <KeyRound size={15} className="text-[var(--accent)]" />
                        <span>Thông tin cá nhân &amp; Mật khẩu</span>
                      </button>

                      <Link
                        to="/orders"
                        onClick={() => setUserDropdownOpen(false)}
                        className="flex items-center gap-2.5 px-3 py-2 rounded-[4px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-alt)] transition-colors"
                      >
                        <Package size={15} className="text-[var(--accent)]" />
                        <span>Đơn hàng &amp; Biên lai</span>
                      </Link>

                      {(user?.role === 'admin' || user?.role === 'manager' || user?.role === 'staff') && (
                        <Link
                          to="/admin"
                          onClick={() => setUserDropdownOpen(false)}
                          className="flex items-center gap-2.5 px-3 py-2 rounded-[4px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-alt)] transition-colors"
                        >
                          <Shield size={15} className="text-[var(--accent)]" />
                          <span>Cổng Quản Trị (CMS)</span>
                        </Link>
                      )}
                    </div>

                    <div className="my-2 border-t border-[var(--border)]" />

                    <button
                      type="button"
                      onClick={handleLogout}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-[4px] text-xs font-sans text-red-600 dark:text-red-400 hover:bg-red-500/10 transition-colors text-left cursor-pointer"
                    >
                      <LogOut size={15} />
                      <span>Đăng xuất</span>
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Cart Button with Count */}
            <button
              type="button"
              onClick={openCart}
              aria-label={`Giỏ hàng (${cartCount})`}
              className={`relative min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-[4px] transition-colors cursor-pointer ${navToneClass}`}
            >
              <ShoppingBag className="w-[18px] h-[18px]" />
              <span
                aria-hidden="true"
                className={`absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full text-[9px] font-sans font-semibold flex items-center justify-center av-num-tabular transition-opacity ${
                  cartCount > 0
                    ? 'bg-[var(--accent)] text-[var(--accent-contrast)] opacity-100'
                    : isSolid
                    ? 'bg-[var(--border)] text-[var(--text-primary)] opacity-85'
                    : 'bg-white/25 text-[#FDFCF9] opacity-90'
                }`}
              >
                {cartCount}
              </span>
            </button>

            {/* Theme Toggle */}
            <button
              type="button"
              data-testid="theme-toggle-button"
              onClick={toggleTheme}
              className={`min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-[4px] transition-colors cursor-pointer ${navToneClass}`}
              aria-label={theme === 'dark' ? 'Chuyển sang chế độ sáng' : 'Chuyển sang chế độ tối'}
              aria-pressed={theme === 'dark'}
              title={theme === 'dark' ? 'Chuyển sang chế độ sáng' : 'Chuyển sang chế độ tối'}
            >
              {theme === 'dark' ? <Sun className="w-[17px] h-[17px]" /> : <Moon className="w-[17px] h-[17px]" />}
            </button>

            {/* Mobile Hamburger Trigger (< 1024px) */}
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Mở bảng điều hướng"
              aria-expanded={mobileOpen}
              className={`lg:hidden min-w-[44px] min-h-[44px] mr-0.5 inline-flex items-center justify-center rounded-[2px] transition-colors cursor-pointer ${navToneClass}`}
            >
              <Menu className="w-5 h-5" />
            </button>
          </div>
        </div>
      </header>

      {/* DESKTOP COMPACT MEGA MENU PANEL (Only when BỘ SƯU TẬP submenu or custom children enabled) */}
      {activeMegaItem && (
        <div
          id={`header-megamenu-${activeMegaItem.id}`}
          ref={megaMenuRef}
          role="region"
          aria-label={`Menu con ${getLocalizedMenuLabel(activeMegaItem, language)}`}
          onMouseEnter={cancelCloseMega}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setActiveMegaId(null);
              const idx = visibleNavItems.findIndex((i) => i.id === activeMegaItem.id);
              if (idx >= 0) navItemRefs.current[idx]?.focus();
            }
          }}
          className="hidden lg:block absolute left-0 right-0 top-full bg-[#FDFCF9] dark:bg-[#121714] border-b border-[var(--border)] shadow-[0_10px_28px_rgba(52,72,59,0.08)] transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] animate-[megaSlideIn_220ms_cubic-bezier(0.22,1,0.36,1)_forwards]"
          style={{ zIndex: Z_INDEX.dropdown }}
        >
          <div className="max-w-[1440px] mx-auto px-10 py-8 grid grid-cols-12 gap-8 items-start">
            {activeMegaItem.children && activeMegaItem.children.length > 0 ? (
              <div className="col-span-7 space-y-4">
                <p className="font-mono text-[10.5px] uppercase tracking-[0.18em] text-[var(--accent)] border-b border-[var(--border)] pb-2">
                  {getLocalizedMenuLabel(activeMegaItem, language)}
                </p>
                <ul className="grid grid-cols-2 gap-x-6 gap-y-2.5">
                  {activeMegaItem.children.map((sub) => (
                    <li key={sub.href + sub.label}>
                      <Link
                        to={sub.href}
                        onClick={() => setActiveMegaId(null)}
                        className="group inline-flex items-center gap-2 text-sm text-[var(--text-primary)] hover:text-[var(--accent)] transition-colors"
                      >
                        <span>{getLocalizedMenuLabel(sub, language)}</span>
                        <ArrowRight className="w-3.5 h-3.5 opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-transform duration-200" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <div className="col-span-7 space-y-6">
                <div className="grid grid-cols-2 gap-8">
                  <div className="space-y-3">
                    <p className="font-mono text-[10.5px] uppercase tracking-[0.18em] text-[var(--accent)] border-b border-[var(--border)] pb-2">
                      {language === 'EN' ? 'Explore' : 'Khám phá'}
                    </p>
                    <ul className="space-y-2.5">
                      <li>
                        <Link
                          to="/products"
                          onClick={() => setActiveMegaId(null)}
                          className="group inline-flex items-center gap-2 text-sm text-[var(--text-primary)] hover:text-[var(--accent)] transition-colors"
                        >
                          <span>{language === 'EN' ? 'All Products' : 'Tất cả sản phẩm'}</span>
                          <ArrowRight className="w-3.5 h-3.5 opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-transform duration-200" />
                        </Link>
                      </li>
                      <li>
                        <Link
                          to="/products?sort=newest"
                          onClick={() => setActiveMegaId(null)}
                          className="group inline-flex items-center gap-2 text-sm text-[var(--text-primary)] hover:text-[var(--accent)] transition-colors"
                        >
                          <span>{language === 'EN' ? 'New Arrivals' : 'Hàng mới về'}</span>
                          <ArrowRight className="w-3.5 h-3.5 opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-transform duration-200" />
                        </Link>
                      </li>
                      <li>
                        <Link
                          to="/collections"
                          onClick={() => setActiveMegaId(null)}
                          className="group inline-flex items-center gap-2 text-sm text-[var(--text-primary)] hover:text-[var(--accent)] transition-colors"
                        >
                          <span>{language === 'EN' ? 'Curated Collections' : 'Bộ sưu tập chọn lọc'}</span>
                          <ArrowRight className="w-3.5 h-3.5 opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-transform duration-200" />
                        </Link>
                      </li>
                    </ul>
                  </div>

                  <div className="space-y-3">
                    <p className="font-mono text-[10.5px] uppercase tracking-[0.18em] text-[var(--accent)] border-b border-[var(--border)] pb-2">
                      {language === 'EN' ? 'Categories' : 'Danh mục sản phẩm'}
                    </p>
                    <ul className="grid grid-cols-2 gap-x-4 gap-y-2">
                      {dbCategories.slice(0, 8).map((cat) => (
                        <li key={cat.id}>
                          <Link
                            to={`/products?category=${encodeURIComponent(cat.slug)}`}
                            onClick={() => setActiveMegaId(null)}
                            className="text-sm text-[var(--text-primary)] hover:text-[var(--accent)] transition-colors truncate block"
                          >
                            {cat.name}
                          </Link>
                        </li>
                      ))}
                      <li>
                        <Link
                          to="/products"
                          onClick={() => setActiveMegaId(null)}
                          className="text-sm font-medium text-[var(--accent)] hover:underline inline-flex items-center gap-1"
                        >
                          <span>{language === 'EN' ? 'View all' : 'Xem tất cả'}</span>
                          <ArrowRight className="w-3 h-3" />
                        </Link>
                      </li>
                    </ul>
                  </div>
                </div>

                {/* Small gender filter row */}
                <div className="pt-3 border-t border-[var(--border)] flex items-center gap-3 text-xs font-sans text-[var(--text-muted)]">
                  <span className="uppercase tracking-[0.14em] text-[10.5px] font-mono">
                    {language === 'EN' ? 'Browse by:' : 'Xem theo:'}
                  </span>
                  <div className="flex items-center gap-2">
                    <Link
                      to="/products?gender=Nam"
                      onClick={() => setActiveMegaId(null)}
                      className="text-[var(--text-primary)] hover:text-[var(--accent)] transition-colors"
                    >
                      Nam
                    </Link>
                    <span aria-hidden="true">·</span>
                    <Link
                      to="/products?gender=N%E1%BB%AF"
                      onClick={() => setActiveMegaId(null)}
                      className="text-[var(--text-primary)] hover:text-[var(--accent)] transition-colors"
                    >
                      Nữ
                    </Link>
                    <span aria-hidden="true">·</span>
                    <Link
                      to="/products?gender=Unisex"
                      onClick={() => setActiveMegaId(null)}
                      className="text-[var(--text-primary)] hover:text-[var(--accent)] transition-colors"
                    >
                      Unisex
                    </Link>
                  </div>
                </div>
              </div>
            )}

            <div className="col-span-5">
              <Link
                to={featuredCollection.href}
                onClick={() => setActiveMegaId(null)}
                className="group grid grid-cols-12 gap-5 items-center p-4 bg-[var(--bg-alt)] border border-[var(--border)] rounded-[4px] hover:border-[var(--accent)] transition-colors"
              >
                <div className="col-span-5 aspect-[3/4] overflow-hidden rounded-[2px] bg-[var(--bg-page)]">
                  <img
                    src={featuredCollection.image}
                    alt={featuredCollection.alt}
                    width={360}
                    height={480}
                    className="w-full h-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.03]"
                  />
                </div>
                <div className="col-span-7 space-y-2">
                  <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-[var(--accent)] block">
                    {featuredCollection.subtitle}
                  </span>
                  <p className="font-serif text-xl text-[var(--text-primary)] leading-snug">
                    {featuredCollection.title}
                  </p>
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-[0.14em] text-[var(--text-primary)] group-hover:text-[var(--accent)] pt-2">
                    {language === 'EN' ? 'Explore now' : 'Khám phá ngay'} <ArrowUpRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* SLIDE-DOWN SEARCH PANEL (Tìm kiếm phổ biến | Sản phẩm nổi bật | Danh mục nổi bật) */}
      {searchDrawerOpen && (
        <div
          className="absolute left-0 right-0 top-full bg-[var(--bg-card)] border-b border-[var(--border)] shadow-2xl animate-[megaSlideIn_240ms_cubic-bezier(0.22,1,0.36,1)_forwards]"
          style={{ zIndex: Z_INDEX.dropdown }}
          role="region"
          aria-label="Bảng tìm kiếm nhanh"
        >
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-8 space-y-7">
            <form onSubmit={handleSearchSubmit} className="relative flex items-center gap-3 border-b border-[var(--text-primary)] pb-3">
              <Search className="w-5 h-5 text-[var(--text-muted)] shrink-0" />
              <input
                ref={searchInputRef}
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Tìm thiết kế, chất liệu (Ví dụ: Đầm lụa, Blazer, Cashmere...)"
                className="w-full !bg-transparent !border-0 text-base sm:text-lg font-serif text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none !shadow-none"
              />
              <button
                type="submit"
                className="min-h-[40px] px-5 rounded-[3px] bg-[var(--text-primary)] text-[var(--bg-page)] text-[11px] font-mono uppercase tracking-[0.16em] hover:bg-[var(--accent)] hover:text-[var(--accent-contrast)] transition-colors shrink-0 cursor-pointer"
              >
                Tìm kiếm
              </button>
            </form>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-8">
              {/* Col 1: Tìm kiếm phổ biến */}
              <div className="md:col-span-3 space-y-3">
                <h3 className="font-mono text-[10.5px] uppercase tracking-[0.18em] text-[var(--accent)]">
                  Tìm kiếm phổ biến
                </h3>
                <div className="flex flex-wrap gap-2">
                  {[...new Set([...recentSearches, ...POPULAR_SEARCHES])].slice(0, 6).map((term) => (
                    <button
                      key={term}
                      type="button"
                      onClick={() => handleQuickTerm(term)}
                      className="min-h-[36px] px-3 py-1.5 rounded-[3px] bg-[var(--bg-alt)] border border-[var(--border)] hover:border-[var(--accent)] text-xs text-[var(--text-primary)] transition-colors cursor-pointer"
                    >
                      {term}
                    </button>
                  ))}
                </div>
              </div>

              {/* Col 2: Sản phẩm nổi bật */}
              <div className="md:col-span-6 space-y-3">
                <h3 className="font-mono text-[10.5px] uppercase tracking-[0.18em] text-[var(--accent)]">
                  Sản phẩm nổi bật
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
                  {filteredSearchProducts.map((p) => (
                    <Link
                      key={p.id}
                      to={`/products/${p.slug}`}
                      onClick={() => setSearchDrawerOpen(false)}
                      className="group space-y-2"
                    >
                      <div className="aspect-[3/4] overflow-hidden rounded-[2px] bg-[var(--bg-alt)] border border-[var(--border)]">
                        <AtelierImage
                          src={p.featuredImage}
                          alt={p.name}
                          loading="eager"
                          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                        />
                      </div>
                      <p className="text-xs font-medium text-[var(--text-primary)] line-clamp-1 group-hover:text-[var(--accent)]">
                        {p.name}
                      </p>
                      <span className="font-mono text-[11px] text-[var(--text-muted)] av-num-tabular block">
                        {formatCurrency(p.price)}
                      </span>
                    </Link>
                  ))}
                </div>
              </div>

              {/* Col 3: Danh mục nổi bật */}
              <div className="md:col-span-3 space-y-3">
                <h3 className="font-mono text-[10.5px] uppercase tracking-[0.18em] text-[var(--accent)]">
                  Danh mục nổi bật
                </h3>
                <ul className="space-y-2 border-l border-[var(--border)] pl-4">
                  {FEATURED_CATEGORIES.map((cat) => (
                    <li key={cat.label}>
                      <Link
                        to={cat.href}
                        onClick={() => setSearchDrawerOpen(false)}
                        className="flex items-center justify-between py-1 text-sm text-[var(--text-primary)] hover:text-[var(--accent)] transition-colors"
                      >
                        <span>{cat.label}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MOBILE DRAWER MENU (Slide in from LEFT with expandable sub-category accordions) */}
      {mobileOpen && (
        <ModalPortal>
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
            style={{ zIndex: mobileZIndex }}
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside
            role="dialog"
            aria-modal="true"
            aria-label="Menu điều hướng"
            onKeyDown={handleMobileMenuKeyDown}
            style={{ zIndex: mobileZIndex + 1 }}
            className="fixed top-0 bottom-0 left-0 w-[min(88vw,380px)] bg-[var(--bg-page)] text-[var(--text-primary)] border-r border-[var(--border)] shadow-2xl flex flex-col animate-[drawerSlideLeft_300ms_cubic-bezier(0.22,1,0.36,1)_forwards]"
          >
            <div className="flex items-center justify-between px-5 h-16 border-b border-[var(--border)] shrink-0">
              <Link
                to="/"
                onClick={() => setMobileOpen(false)}
                className="inline-flex items-center gap-2 font-serif tracking-[0.12em] text-base text-[var(--text-primary)]"
              >
                {logoUrl && (
                  <img
                    src={logoUrl}
                    alt={brandName}
                    className="h-6 w-auto max-w-[100px] object-contain shrink-0"
                  />
                )}
                <span>{brandName}</span>
              </Link>
              <button
                ref={mobileCloseButtonRef}
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Đóng menu"
                className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center text-[var(--text-primary)] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4 divide-y divide-[var(--border)]">
              {visibleNavItems.map((item) => {
                const hasSub = itemHasSubmenu(item);
                const isExpanded = Boolean(openAccordions[item.id]);
                const showDot = Boolean(item.showSaleDot || item.id === 'sale') && hasActiveSale;
                const labelText = getLocalizedMenuLabel(item, language);
                return (
                  <div key={item.id} className="py-1">
                    <div className="flex items-center justify-between min-h-[48px]">
                      <Link
                        to={item.href}
                        onClick={() => setMobileOpen(false)}
                        className="font-serif text-xl text-[var(--text-primary)] py-2.5 min-h-[44px] flex-1 inline-flex items-center gap-2"
                      >
                        <span>{labelText}</span>
                        {showDot && (
                          <span
                            aria-label="Đang có chương trình giảm giá"
                            className="inline-block w-2 h-2 rounded-full bg-[var(--accent)] shrink-0"
                          />
                        )}
                      </Link>
                      {hasSub && (
                        <button
                          type="button"
                          onClick={() => toggleAccordion(item.id)}
                          aria-expanded={isExpanded}
                          aria-label={`Mở rộng danh mục ${labelText}`}
                          className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center text-[var(--text-muted)] cursor-pointer"
                        >
                          <ChevronDown
                            className={`w-4 h-4 transition-transform duration-200 ${
                              isExpanded ? 'rotate-180 text-[var(--accent)]' : ''
                            }`}
                          />
                        </button>
                      )}
                    </div>
                    {hasSub && isExpanded && (
                      <div className="pb-3 pl-3 space-y-3">
                        {item.children && item.children.length > 0 ? (
                          <ul className="space-y-1">
                            {item.children.map((sub) => (
                              <li key={sub.href + sub.label}>
                                <Link
                                  to={sub.href}
                                  onClick={() => setMobileOpen(false)}
                                  className="flex items-center min-h-[44px] py-2 text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                                >
                                  {getLocalizedMenuLabel(sub, language)}
                                </Link>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <>
                            <ul className="space-y-1">
                              <li>
                                <Link
                                  to="/products"
                                  onClick={() => setMobileOpen(false)}
                                  className="flex items-center min-h-[44px] py-2 text-sm text-[var(--text-primary)]"
                                >
                                  Tất cả sản phẩm
                                </Link>
                              </li>
                              <li>
                                <Link
                                  to="/products?sort=newest"
                                  onClick={() => setMobileOpen(false)}
                                  className="flex items-center min-h-[44px] py-2 text-sm text-[var(--text-primary)]"
                                >
                                  Hàng mới về
                                </Link>
                              </li>
                              {dbCategories.slice(0, 8).map((cat) => (
                                <li key={cat.id}>
                                  <Link
                                    to={`/products?category=${encodeURIComponent(cat.slug)}`}
                                    onClick={() => setMobileOpen(false)}
                                    className="flex items-center min-h-[44px] py-2 text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                                  >
                                    {cat.name}
                                  </Link>
                                </li>
                              ))}
                            </ul>
                            <div className="pt-2 border-t border-[var(--border)] flex flex-wrap items-center gap-3 text-xs text-[var(--text-muted)]">
                              <span className="font-mono uppercase tracking-[0.12em]">Xem theo:</span>
                              <Link to="/products?gender=Nam" onClick={() => setMobileOpen(false)} className="min-h-[44px] inline-flex items-center text-[var(--text-primary)]">
                                Nam
                              </Link>
                              <span>·</span>
                              <Link to="/products?gender=N%E1%BB%AF" onClick={() => setMobileOpen(false)} className="min-h-[44px] inline-flex items-center text-[var(--text-primary)]">
                                Nữ
                              </Link>
                              <span>·</span>
                              <Link to="/products?gender=Unisex" onClick={() => setMobileOpen(false)} className="min-h-[44px] inline-flex items-center text-[var(--text-primary)]">
                                Unisex
                              </Link>
                            </div>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}

              {/* Shortcuts at bottom of drawer */}
              <div className="py-3 flex items-center gap-4">
                <Link
                  to="/products"
                  onClick={() => setMobileOpen(false)}
                  className="min-h-[44px] inline-flex items-center text-sm font-medium text-[var(--text-primary)] hover:text-[var(--accent)]"
                >
                  {language === 'EN' ? 'All Products' : 'Tất cả sản phẩm'}
                </Link>
                <span className="text-[var(--border)]">·</span>
                <Link
                  to="/journal"
                  onClick={() => setMobileOpen(false)}
                  className="min-h-[44px] inline-flex items-center text-sm font-medium text-[var(--text-primary)] hover:text-[var(--accent)]"
                >
                  {language === 'EN' ? 'Journal' : 'Tạp chí'}
                </Link>
              </div>

              {/* Quick support links */}
              <div className="pt-4 space-y-2 text-xs text-[var(--text-secondary)]">
                <div className="flex items-center justify-between py-2">
                  <Link to="/support" onClick={() => setMobileOpen(false)} className="hover:text-[var(--accent)]">
                    Cần hỗ trợ? FAQ
                  </Link>
                  <Link to="/contact" onClick={() => setMobileOpen(false)} className="hover:text-[var(--accent)]">
                    Liên hệ
                  </Link>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value as StoreCurrency)}
                    className="flex-1 px-3 py-2 text-xs font-mono border border-[var(--border)] rounded-[3px]"
                    aria-label="Đơn vị tiền tệ"
                  >
                    <option value="VND">VND (₫)</option>
                  </select>
                  <select
                    value={language}
                    onChange={(e) => setLanguage(e.target.value as StoreLanguage)}
                    className="flex-1 px-3 py-2 text-xs font-mono border border-[var(--border)] rounded-[3px]"
                    aria-label="Ngôn ngữ hiển thị"
                  >
                    <option value="VI">Tiếng Việt</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Mobile Account Footer */}
            <div className="p-5 border-t border-[var(--border)] bg-[var(--bg-alt)] space-y-3 shrink-0">
              {!isAuthenticated ? (
                <Link
                  to="/login"
                  state={{ from: location.pathname }}
                  onClick={() => setMobileOpen(false)}
                  className="flex items-center justify-center gap-2 w-full min-h-[44px] px-4 rounded-[3px] bg-[var(--accent)] text-[var(--accent-contrast)] text-xs font-mono uppercase tracking-[0.16em] font-semibold"
                >
                  <User className="w-4 h-4" />
                  <span>Đăng nhập / Đăng ký</span>
                </Link>
              ) : (
                <div className="space-y-2.5">
                  <div className="text-xs font-serif font-medium truncate">
                    {user?.name} · <span className="font-mono text-[10px] text-[var(--text-muted)]">{user?.email}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs font-mono">
                    <Link
                      to="/account"
                      onClick={() => setMobileOpen(false)}
                      className="min-h-[44px] flex items-center justify-center border border-[var(--border)] bg-[var(--bg-card)] rounded-[3px]"
                    >
                      Hồ sơ
                    </Link>
                    <Link
                      to="/orders"
                      onClick={() => setMobileOpen(false)}
                      className="min-h-[44px] flex items-center justify-center border border-[var(--border)] bg-[var(--bg-card)] rounded-[3px]"
                    >
                      Đơn hàng
                    </Link>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileOpen(false);
                      handleLogout();
                    }}
                    className="w-full min-h-[44px] text-xs font-sans text-red-600 dark:text-red-400 hover:bg-red-500/10 rounded-[3px] flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Đăng xuất</span>
                  </button>
                </div>
              )}
            </div>
          </aside>
        </ModalPortal>
      )}

      {isProfileModalOpen && (
        <React.Suspense fallback={null}>
          <UserProfileModal isOpen={isProfileModalOpen} onClose={() => setIsProfileModalOpen(false)} />
        </React.Suspense>
      )}
    </div>
  );
};
