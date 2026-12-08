import React, { useState, useEffect, useRef } from 'react';
import { NavLink, Link, Outlet, useNavigate, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Shirt,
  FolderTree,
  ShoppingBag,
  Users,
  Ticket,
  MessageSquare,
  Settings,
  ArrowLeft,
  Sparkles,
  Shield,
  ShieldCheck,
  LogOut,
  FileText,
  Activity,
  Award,
  Palette,
  Menu,
  X,
  Sun,
  Moon,
  ChevronsLeft,
  ChevronsRight,
  Star,
  Ruler,
  PackageCheck,
  AlertTriangle,
} from 'lucide-react';
import { useAuthStore } from '@/shared/stores/useAuthStore';
import { useWebsiteSettingsStore } from '@/shared/stores/useWebsiteSettingsStore';
import { useThemeStore } from '@/shared/stores/useThemeStore';
import { motion, useReducedMotion } from 'motion/react';
import { Z_INDEX } from '@/shared/config/zIndex';
import { PERMISSIONS } from '@/shared/config/routePermissions';
import { UserProfileModal } from '@/shared/components/profile';
import { AdminAiSidebar } from '@/shared/components/adminAi/AdminAiSidebar';
import { useAdminAiStore } from '@/shared/stores/useAdminAiStore';
import { inventoryApi, type InventoryConfig } from '@/shared/api/inventoryApi';
import { InventoryConfigContext } from '@/shared/contexts/InventoryConfigContext';

interface AdminLayoutProps {
  children: React.ReactNode;
  title?: string;
  subtitle?: string;
  fullHeight?: boolean;
}

const AdminChrome: React.FC<AdminLayoutProps> = ({
  children,
  title = 'Bảng Điều Khiển Quản Trị',
  subtitle = 'Hệ Thống Vận Hành Atelier Vérité Haute Couture',
  fullHeight = false,
}) => {
  const { user, permissions, logout } = useAuthStore();
  const siteName = useWebsiteSettingsStore((s) => s.siteName) || 'Atelier Vérité';
  const logoUrl = useWebsiteSettingsStore((s) => s.logoUrl);
  const brandInitial = siteName.trim().charAt(0).toUpperCase() || 'A';
  const { theme, toggleTheme } = useThemeStore();
  const { toggleSidebar: toggleAdminAi } = useAdminAiStore();
  const navigate = useNavigate();
  const location = useLocation();
  const prefersReducedMotion = useReducedMotion();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);
  const [avatarError, setAvatarError] = useState(false);

  useEffect(() => {
    setAvatarError(false);
  }, [user?.avatar]);
  const [inventoryConfig, setInventoryConfig] = useState<InventoryConfig>({
    enabled: false,
    remoteDatabase: false,
    allowRemoteWrites: false,
    lowStockThreshold: 5,
    environment: 'development',
  });
  const [inventoryConfigLoading, setInventoryConfigLoading] = useState(true);
  const [remoteWriteConfirmed, setRemoteWriteConfirmed] = useState(false);

  useEffect(() => {
    let mounted = true;
    inventoryApi
      .getConfig()
      .then((cfg) => {
        if (mounted && cfg) setInventoryConfig(cfg);
      })
      .catch(() => {})
      .finally(() => {
        if (mounted) setInventoryConfigLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const remoteWriteRequired = Boolean(inventoryConfig.remoteDatabase && inventoryConfig.allowRemoteWrites);
  const remoteWriteBlocked = remoteWriteRequired && !remoteWriteConfirmed;

  const contentScrollRef = useRef<HTMLDivElement>(null);
  const sidebarNavRef = useRef<HTMLElement>(null);
  const activeNavRef = useRef<HTMLAnchorElement | null>(null);
  const mobileMenuBtnRef = useRef<HTMLButtonElement>(null);
  const mobileCloseBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isMobileMenuOpen) return;
    mobileCloseBtnRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsMobileMenuOpen(false);
        requestAnimationFrame(() => mobileMenuBtnRef.current?.focus());
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isMobileMenuOpen]);

  // Lock HTML and Body scrolling while anywhere in Admin Portal
  useEffect(() => {
    const html = document.documentElement;
    const body = document.body;
    const prevHtmlOverflow = html.style.overflow;
    const prevBodyOverflow = body.style.overflow;

    html.classList.add('admin-active');
    body.classList.add('admin-active');
    html.style.overflow = 'hidden';
    body.style.overflow = 'hidden';

    return () => {
      html.classList.remove('admin-active');
      body.classList.remove('admin-active');
      html.style.overflow = prevHtmlOverflow;
      body.style.overflow = prevBodyOverflow;
    };
  }, []);

  // On subroute change: auto-scroll main content area to top (0, 0)
  useEffect(() => {
    if (typeof contentScrollRef.current?.scrollTo === 'function') {
      contentScrollRef.current.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    }
  }, [location.pathname]);

  // Sidebar navigation: keep scroll position and smoothly scroll active link into view if outside viewport
  useEffect(() => {
    if (typeof activeNavRef.current?.scrollIntoView === 'function') {
      activeNavRef.current.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [location.pathname]);

  // Observe and automatically lock content scroll when any modal or drawer is open
  useEffect(() => {
    const container = contentScrollRef.current;
    if (!container) return;

    const checkModalState = () => {
      const modalInContainer = container.querySelector(
        '[class*="fixed"][class*="inset-0"], [role="dialog"], [aria-modal="true"]'
      );
      const modalInBody = document.querySelector(
        'body > [class*="fixed"][class*="inset-0"], body > [role="dialog"]'
      );
      const shouldLock = Boolean(modalInContainer || modalInBody || isMobileMenuOpen);

      if (shouldLock) {
        container.style.overflowY = 'hidden';
      } else if (!fullHeight) {
        container.style.overflowY = 'auto';
      }
    };

    let rafId = 0;
    const scheduleCheckModalState = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        checkModalState();
      });
    };

    checkModalState();

    const observer = new MutationObserver(scheduleCheckModalState);
    observer.observe(container, { childList: true, subtree: true });
    observer.observe(document.body, { childList: true });

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, [fullHeight, isMobileMenuOpen]);

  const allNavLinks = [
    { group: 'TỔNG QUAN', label: 'Thống Kê Doanh Thu', to: '/admin', icon: LayoutDashboard, end: true, permission: PERMISSIONS.DASHBOARD_VIEW, roles: ['admin', 'manager', 'staff'] },
    { group: 'TỔNG QUAN', label: 'Trung Tâm Trí Tuệ AI', to: '/admin/ai-intelligence', icon: Sparkles, permission: PERMISSIONS.DASHBOARD_VIEW, roles: ['admin', 'manager', 'staff'] },
    { group: 'THƯƠNG MẠI & KHO', label: 'Quản Lý Đơn Hàng', to: '/admin/orders', icon: ShoppingBag, permission: PERMISSIONS.ORDER_VIEW, roles: ['admin', 'manager', 'staff'] },
    { group: 'THƯƠNG MẠI & KHO', label: 'Quản Lý Sản Phẩm', to: '/admin/products', icon: Shirt, permission: PERMISSIONS.PRODUCT_VIEW, roles: ['admin', 'manager', 'stockkeeper', 'staff'] },
    { group: 'THƯƠNG MẠI & KHO', label: 'Kho Hàng', to: '/admin/inventory', icon: PackageCheck, permission: PERMISSIONS.INVENTORY_VIEW, roles: ['admin', 'manager', 'stockkeeper', 'staff'], requiresInventoryEnabled: true },
    { group: 'THƯƠNG MẠI & KHO', label: 'Danh Mục Thời Trang', to: '/admin/categories', icon: FolderTree, permission: PERMISSIONS.PRODUCT_VIEW, roles: ['admin', 'manager', 'staff'] },
    { group: 'THƯƠNG MẠI & KHO', label: 'Bảng Size Chuẩn', to: '/admin/size-charts', icon: Ruler, permission: PERMISSIONS.PRODUCT_VIEW, roles: ['admin', 'manager', 'staff'] },
    { group: 'KHÁCH HÀNG & ƯU ĐÃI', label: 'Hồ Sơ Khách Hàng', to: '/admin/customers', icon: Users, permission: PERMISSIONS.USER_VIEW, roles: ['admin', 'manager', 'staff'] },
    { group: 'KHÁCH HÀNG & ƯU ĐÃI', label: 'Kiểm Duyệt Đánh Giá', to: '/admin/reviews', icon: Star, roles: ['admin', 'manager', 'staff'] },
    { group: 'KHÁCH HÀNG & ƯU ĐÃI', label: 'Hội Viên & Điểm Thưởng', to: '/admin/loyalty', icon: Award, permission: PERMISSIONS.DASHBOARD_VIEW, roles: ['admin', 'manager', 'staff'] },
    { group: 'KHÁCH HÀNG & ƯU ĐÃI', label: 'Chiến Dịch & Popup Sale', to: '/admin/campaigns', icon: Sparkles, permission: PERMISSIONS.COUPON_MANAGE, roles: ['admin', 'manager', 'staff'] },
    { group: 'KHÁCH HÀNG & ƯU ĐÃI', label: 'Mã Giảm Giá & Ưu Đãi', to: '/admin/coupons', icon: Ticket, permission: PERMISSIONS.COUPON_MANAGE, roles: ['admin', 'manager', 'staff'] },
    { group: 'KHÁCH HÀNG & ƯU ĐÃI', label: 'Trò Chuyện CSKH', to: '/admin/chats', icon: MessageSquare, permission: PERMISSIONS.CHAT_REPLY, roles: ['admin', 'manager', 'staff'] },
    { group: 'NỘI DUNG & HỆ THỐNG', label: 'Quản Lý Tạp Chí (Journal)', to: '/admin/journal', icon: FileText, permission: PERMISSIONS.CONTENT_MANAGE, roles: ['admin', 'manager'] },
    { group: 'NỘI DUNG & HỆ THỐNG', label: 'Thiết Kế Trang & Bố Cục', to: '/admin/page-builder', icon: Palette, permission: PERMISSIONS.CONTENT_MANAGE, roles: ['admin', 'manager'] },
    { group: 'NỘI DUNG & HỆ THỐNG', label: 'Phân Tích & Tracking', to: '/admin/tracking', icon: Activity, permission: PERMISSIONS.ROLE_MANAGE, roles: ['admin'] },
    { group: 'NỘI DUNG & HỆ THỐNG', label: 'Chính Sách Doanh Nghiệp', to: '/admin/policies', icon: FileText, permission: PERMISSIONS.ROLE_MANAGE, roles: ['admin'] },
    { group: 'NỘI DUNG & HỆ THỐNG', label: 'Phân Quyền & Vai Trò', to: '/admin/roles', icon: ShieldCheck, permission: PERMISSIONS.ROLE_MANAGE, roles: ['admin'] },
    { group: 'HỆ THỐNG', label: 'Cấu Hình Hệ Thống', to: '/admin/settings', icon: Settings, permission: PERMISSIONS.ROLE_MANAGE, roles: ['admin'] },
  ];

  // RBAC & Role Filtering: Only render menu items matching user role and sufficient permissions (Admins always see all)
  const navLinks = allNavLinks.filter((link: any) => {
    if (link.requiresInventoryEnabled && !inventoryConfig.enabled) return false;
    if (user?.role === 'admin' || user?.vipTier === 'admin') return true;
    if (link.roles && user?.role && !link.roles.includes(user.role)) return false;
    if (!link.permission) return true;
    return permissions.includes(link.permission);
  });

  return (
    <InventoryConfigContext.Provider
      value={{
        config: inventoryConfig,
        loading: inventoryConfigLoading,
        remoteWriteRequired,
        remoteWriteConfirmed,
        setRemoteWriteConfirmed,
        remoteWriteBlocked,
      }}
    >
    <div className="admin-shell h-screen h-[100dvh] max-h-screen max-h-[100dvh] w-full overflow-hidden bg-[var(--bg)] text-[var(--text)] flex flex-row">
      {/* Mobile Drawer Backdrop (<= 1024px) */}
      {isMobileMenuOpen && (
        <div
          className="fixed inset-0 bg-[var(--bg-overlay)] backdrop-blur-sm lg:hidden transition-opacity"
          style={{ zIndex: Z_INDEX.drawerOverlay }}
          onClick={() => setIsMobileMenuOpen(false)}
          aria-label="Đóng menu điều hướng"
        />
      )}

      {/* Sidebar Navigation (Desktop: Collapsible 260px/76px; Mobile: Slide-out Drawer <= 1024px) */}
      <aside
        className={`fixed inset-y-0 left-0 max-w-[85vw] h-full bg-[var(--bg-sidebar)] border-r border-[var(--border)] flex flex-col justify-between shrink-0 overscroll-contain transition-all duration-300 ease-in-out lg:static lg:z-auto lg:h-full lg:max-w-none lg:translate-x-0 lg:shadow-none ${
          isSidebarCollapsed ? 'w-[260px] lg:w-[76px]' : 'w-[260px]'
        } ${isMobileMenuOpen ? 'translate-x-0 shadow-2xl' : '-translate-x-full lg:translate-x-0'}`}
        style={{
          overscrollBehavior: 'contain',
          zIndex: isMobileMenuOpen ? Z_INDEX.drawer : undefined,
        }}
        aria-label="Menu quản trị"
      >
        {/* Sidebar Header: Brand & Logo (Fixed at top) */}
        <div className="p-4 border-b border-[var(--border)] flex items-center justify-between gap-2 shrink-0 bg-[var(--bg-sidebar)]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="av-brand-wordmark w-9 h-9 rounded-[4px] bg-[var(--color-sage-light)] dark:bg-[var(--accent)]/15 border border-[var(--color-sage-fresh)] dark:border-[var(--accent)]/40 flex items-center justify-center text-[var(--text-heading)] dark:text-[var(--accent)] font-serif text-lg font-semibold shrink-0 overflow-hidden">
              {logoUrl ? (
                <img src={logoUrl} alt={siteName} className="w-full h-full object-contain p-0.5" />
              ) : (
                brandInitial
              )}
            </div>
            {!isSidebarCollapsed && (
              <div className="min-w-0">
                <span className="av-brand-wordmark font-serif text-[15px] tracking-[0.14em] text-[var(--text-heading)] uppercase block leading-tight whitespace-nowrap font-medium truncate max-w-[148px]">
                  {siteName}
                </span>
                <span className="text-[9.5px] font-sans tracking-[0.1em] text-[var(--accent)] uppercase block font-semibold whitespace-nowrap">
                  Điều Hành Hệ Thống
                </span>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => setIsSidebarCollapsed((prev) => !prev)}
            className="hidden lg:inline-flex p-1.5 text-[var(--text-muted)] hover:text-[var(--accent)] border border-[var(--border)] bg-[var(--surface)] rounded-sm transition-colors cursor-pointer shrink-0"
            title={isSidebarCollapsed ? 'Mở rộng thanh điều hướng' : 'Thu gọn thanh điều hướng'}
            aria-label={isSidebarCollapsed ? 'Mở rộng thanh điều hướng' : 'Thu gọn thanh điều hướng'}
          >
            {isSidebarCollapsed ? <ChevronsRight className="w-4 h-4" /> : <ChevronsLeft className="w-4 h-4" />}
          </button>
          <button
            ref={mobileCloseBtnRef}
            type="button"
            onClick={() => {
              setIsMobileMenuOpen(false);
              requestAnimationFrame(() => mobileMenuBtnRef.current?.focus());
            }}
            className="lg:hidden p-1.5 text-[var(--text-muted)] hover:text-[var(--text)] hover:bg-[var(--bg-alt)] border border-[var(--border)] rounded-[4px] transition-all cursor-pointer"
            aria-label="Đóng menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Sidebar Nav: Scrollable Menu with 5 Operational Groupings */}
        <nav
          ref={sidebarNavRef}
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3 space-y-1 text-xs font-sans admin-sidebar-scrollbar"
          style={{ overscrollBehavior: 'contain' }}
          aria-label="Danh mục chức năng admin"
        >
          {navLinks.map((link, idx) => {
            const Icon = link.icon;
            const prevGroup = idx > 0 ? navLinks[idx - 1].group : null;
            const showGroupHeading = !isSidebarCollapsed && link.group !== prevGroup;
            const isCurrentActive = link.end
              ? location.pathname === link.to
              : location.pathname === link.to || location.pathname.startsWith(link.to + '/');

            return (
              <React.Fragment key={link.to}>
                {showGroupHeading && (
                  <div className="px-3 pt-3 pb-1 font-mono text-[9.5px] uppercase tracking-[0.16em] text-[var(--text-muted)]">
                    {link.group}
                  </div>
                )}
                <NavLink
                  to={link.to}
                  end={link.end}
                  title={link.label}
                  ref={isCurrentActive ? activeNavRef : undefined}
                  onClick={() => setIsMobileMenuOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center ${isSidebarCollapsed ? 'justify-center px-2' : 'gap-3 px-3.5'} py-2.5 rounded-sm transition-all font-medium tracking-wide ${
                      isActive
                        ? 'admin-tab-active'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--table-row-hover)] border border-transparent'
                    }`
                  }
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  {!isSidebarCollapsed && <span className="truncate">{link.label}</span>}
                </NavLink>
              </React.Fragment>
            );
          })}
        </nav>

        {/* Sidebar Footer: User Info & Actions (Fixed at bottom) */}
        <div className="p-4 border-t border-[var(--border)] space-y-3 shrink-0 bg-[var(--bg-sidebar)]">
          <Link
            to="/"
            className="w-full py-2.5 px-3 border border-[var(--border)] hover:border-[var(--accent)] hover:text-[var(--accent)] text-[var(--text)] text-xs uppercase tracking-wider transition-colors flex items-center justify-center gap-2 rounded-sm"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Về Cửa Hàng Khách</span>
          </Link>

          <div className="flex items-center justify-between text-xs text-[var(--text-muted)] px-1">
            <button
              type="button"
              onClick={() => setIsProfileModalOpen(true)}
              className="flex items-center gap-2.5 truncate text-left p-1.5 -ml-1.5 rounded-lg hover:bg-[var(--bg-alt)] transition-colors group cursor-pointer focus:outline-none focus:ring-1 focus:ring-[var(--accent)]"
              title="Xem thông tin cá nhân & mật khẩu"
              aria-label="Xem thông tin cá nhân và quản lý mật khẩu"
            >
              <div className="w-7 h-7 rounded-full bg-[var(--accent)]/15 border border-[var(--accent)]/40 flex items-center justify-center text-[var(--accent)] font-semibold text-xs shrink-0 group-hover:border-[var(--accent)] transition-colors overflow-hidden">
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
                  <Shield className="w-3.5 h-3.5" />
                )}
              </div>
              <div className="truncate text-left">
                <span className="truncate block font-medium text-[var(--text)] text-xs group-hover:text-[var(--accent)] transition-colors">
                  {user?.name || 'Quản Trị Viên'}
                </span>
                <span className="text-[9px] font-mono uppercase tracking-wider text-[var(--accent)] block font-semibold">
                  {user?.role === 'admin'
                    ? 'Tổng Quản Trị'
                    : user?.role === 'manager'
                      ? 'Quản Lý Vận Hành'
                      : user?.role === 'staff'
                        ? 'Nhân Viên CSKH'
                        : 'Thành Viên'}
                </span>
              </div>
            </button>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={toggleTheme}
                className="text-[var(--text-muted)] hover:text-[var(--accent)] border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--bg-alt)] p-1.5 rounded-lg shadow-xs hover:shadow-sm transition-all cursor-pointer"
                title={theme === 'dark' ? 'Chuyển sang Chế độ Sáng' : 'Chuyển sang Chế độ Tối'}
                aria-label="Đổi giao diện sáng tối"
              >
                {theme === 'dark' ? <Sun className="w-3.5 h-3.5 text-[var(--accent)]" /> : <Moon className="w-3.5 h-3.5 text-[var(--accent)]" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  logout();
                  navigate('/login');
                }}
                className="text-[var(--text-muted)] hover:text-red-500 border border-[var(--border)] bg-[var(--surface)] hover:bg-red-500/10 p-1.5 rounded-lg shadow-xs hover:shadow-sm transition-all cursor-pointer"
                title="Đăng xuất"
                aria-label="Đăng xuất"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content Area Column (Flex-1, min-w-0, height 100%, independent scroll) */}
      <main className="flex-1 flex flex-col min-w-0 min-h-0 h-full bg-[var(--bg-page)] overflow-hidden relative">
        {remoteWriteRequired && (
          <div
            role="alert"
            className="bg-red-700 text-white px-4 py-2 text-xs flex flex-wrap items-center justify-between gap-2 shrink-0 z-20 border-b border-red-900"
          >
            <div className="flex items-center gap-2 font-semibold">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>ĐANG GHI VÀO DATABASE TỪ XA: mọi thao tác kho là dữ liệu thật</span>
            </div>
            <label className="inline-flex items-center gap-2 cursor-pointer font-mono text-[11px] bg-red-900/60 px-2.5 py-1 rounded-sm">
              <input
                type="checkbox"
                checked={remoteWriteConfirmed}
                onChange={(e) => setRemoteWriteConfirmed(e.target.checked)}
              />
              <span>Tôi hiểu đây là dữ liệu thật</span>
            </label>
          </div>
        )}
        {/* Topbar: Fixed at top of column */}
        <header className="px-4 lg:px-6 py-3.5 lg:py-4 border-b border-[var(--border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3 lg:gap-4 bg-[var(--bg-card)] shrink-0 z-10">
          <div className="flex items-center gap-3">
            <button
              ref={mobileMenuBtnRef}
              type="button"
              onClick={() => setIsMobileMenuOpen(true)}
              aria-expanded={isMobileMenuOpen}
              className="lg:hidden p-2 text-[var(--text)] hover:text-[var(--accent)] border border-[var(--border)] hover:border-[var(--accent)] rounded-[4px] transition-all cursor-pointer"
              title="Mở menu quản trị"
              aria-label="Mở menu quản trị"
            >
              <Menu className="w-4 h-4 text-[var(--accent)]" />
            </button>
            <div>
              <h1 className="font-sans text-lg md:text-xl font-semibold text-[var(--text-heading)] tracking-tight">{title}</h1>
              <p className="text-xs text-[var(--text-muted)] mt-0.5">{subtitle}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleAdminAi}
              className="flex items-center gap-2 px-3.5 py-1.5 bg-[var(--accent)] text-[var(--accent-contrast)] hover:bg-[var(--color-accent-hover)] rounded-xl text-xs font-bold uppercase tracking-wider transition-colors shadow-xs cursor-pointer"
              title="Mở Trợ Lý Admin AI Copilot"
            >
              <Sparkles className="w-4 h-4" />
              <span>AI Copilot</span>
            </button>
          </div>
        </header>

        {/* Scrollable Content Body with Independent Scrollbar */}
        {/* Single stable tree: toggling fullHeight must NOT remount children (would reset page state) */}
        <div
          ref={contentScrollRef}
          className={
            fullHeight
              ? 'flex-1 min-h-0 min-w-0 overflow-y-auto flex flex-col p-2 sm:p-3 md:p-4 admin-content-scrollbar'
              : 'flex-1 min-h-0 min-w-0 overflow-y-auto overscroll-contain admin-content-scrollbar'
          }
          style={{ overscrollBehavior: 'contain', scrollbarGutter: 'stable' }}
        >
          <motion.div
            key={location.pathname}
            initial={prefersReducedMotion === false ? { opacity: 0, y: 4 } : false}
            animate={{ opacity: 1, y: 0 }}
            transition={prefersReducedMotion === false ? { duration: 0.2, ease: [0.22, 1, 0.36, 1] } : { duration: 0 }}
            className={fullHeight ? 'flex-1 min-h-0 flex flex-col' : 'p-4 sm:p-6 lg:p-8 min-h-full flex flex-col'}
          >
            {children}
          </motion.div>
        </div>      </main>

      {/* Admin AI Copilot Right Sidebar (Accessible on any Admin page) */}
      <AdminAiSidebar />

      {/* User Personal Information & OTP Password Modal */}
      <UserProfileModal
        isOpen={isProfileModalOpen}
        onClose={() => setIsProfileModalOpen(false)}
      />
    </div>
    </InventoryConfigContext.Provider>
  );
};

interface AdminShellConfig {
  title?: string;
  subtitle?: string;
  fullHeight?: boolean;
}

const ADMIN_SHELL_CTX_KEY = '__ATELIER_ADMIN_SHELL_CONTEXT__';
const AdminShellContext: React.Context<((cfg: AdminShellConfig) => void) | null> =
  ((globalThis as Record<string, any>)[ADMIN_SHELL_CTX_KEY] ??=
    React.createContext<((cfg: AdminShellConfig) => void) | null>(null));

/**
 * Persistent shell used as a layout route: sidebar/topbar stay mounted across
 * /admin/* navigation; only the <Outlet /> content re-renders.
 */
export const AdminShell: React.FC = () => {
  const [config, setConfig] = React.useState<AdminShellConfig>({});
  return (
    <AdminShellContext.Provider value={setConfig}>
      <AdminChrome {...config}>
        <Outlet />
      </AdminChrome>
    </AdminShellContext.Provider>
  );
};

/**
 * Page-level wrapper. Inside AdminShell it only registers title/subtitle and
 * renders children; standalone it renders the full chrome.
 */
export const AdminLayout: React.FC<AdminLayoutProps> = (props) => {
  const setShellConfig = React.useContext(AdminShellContext);
  const { title, subtitle, fullHeight } = props;
  React.useEffect(() => {
    setShellConfig?.({ title, subtitle, fullHeight });
  }, [setShellConfig, title, subtitle, fullHeight]);
  if (setShellConfig) return <>{props.children}</>;
  return <AdminChrome {...props} />;
};