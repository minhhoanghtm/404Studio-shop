import React from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../../shared/stores/useAuthStore';
import { useLoyalty } from '../../shared/hooks/useLoyalty';
import { User, Package, MapPin, Settings, LogOut, Sparkles, Tag, Award } from 'lucide-react';
import { vi } from '../../shared/locales/vi/common';

export const AccountLayout: React.FC<{ children: React.ReactNode; activeTab?: string }> = ({ children }) => {
  const { user, logout } = useAuthStore();
  const { profile } = useLoyalty();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  const navItems = [
    { label: 'Tổng quan tài khoản', to: '/account', icon: User, end: true },
    { label: 'Hạng Patron & Điểm thưởng', to: '/account/loyalty', icon: Award },
    { label: 'Đơn hàng & Biên lai', to: '/orders', icon: Package },
    { label: 'Sổ địa chỉ giao hàng', to: '/account/addresses', icon: MapPin },
    { label: 'Ví phiếu ưu đãi', to: '/account/coupons', icon: Tag },
    { label: 'Cài đặt Patron', to: '/account/settings', icon: Settings },
  ];

  return (
    <div className="w-full bg-[var(--bg-page)] text-[var(--text-primary)] min-h-screen pt-10 sm:pt-14 pb-40 lg:pb-20 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto space-y-8">
        {/* Patron Greeting Bar */}
        <div className="p-5 sm:p-8 rounded-[2px] bg-[var(--bg-card)] border border-[var(--border)] flex flex-col sm:flex-row sm:items-center justify-between gap-4 sm:gap-6">
          <div className="flex items-center gap-4 min-w-0">
            <div className="w-14 h-14 sm:w-16 sm:h-16 aspect-square shrink-0 rounded-full bg-[var(--accent)]/10 border border-[var(--accent)] flex items-center justify-center font-serif text-xl sm:text-2xl text-[var(--accent)]">
              {user?.name ? user.name.charAt(0).toUpperCase() : 'P'}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-serif text-2xl sm:text-3xl text-[var(--text-primary)] font-normal truncate">
                  {user?.name || 'Khách Quý Patron'}
                </h1>
                <span className="px-2.5 py-0.5 rounded-[2px] bg-[var(--accent)]/10 text-[var(--accent)] text-[10px] font-mono uppercase tracking-[0.14em] inline-flex items-center gap-1 border border-[var(--accent)]/30 font-medium shrink-0">
                  <Sparkles className="w-3 h-3" /> {profile?.currentTier?.nameVi || (user?.vipTier && user.vipTier !== 'Bronze I' ? user.vipTier : 'Đồng I')}
                </span>
              </div>
              <p className="text-xs text-[var(--text-muted)] font-sans mt-1 truncate">
                {user?.email || 'patron@verite-atelier.com'} · Salon Place Vendôme
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            className="min-h-[40px] px-3 py-1.5 border border-[var(--border)] hover:border-[var(--status-error)] rounded-[2px] inline-flex items-center gap-2 text-[11px] font-mono uppercase tracking-[0.14em] text-[var(--text-muted)] hover:text-[var(--status-error)] transition-colors self-start sm:self-auto cursor-pointer shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>{vi.nav.logout}</span>
          </button>
        </div>

        {/* Main Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
          {/* Sidebar Nav (Wrap tabs cleanly on <=1023px, vertical rail on desktop) */}
          <aside className="lg:col-span-3 rounded-[2px] bg-[var(--bg-card)] border border-[var(--border)] p-2 lg:p-3 flex flex-wrap lg:flex-col gap-1.5 lg:gap-1 text-xs font-sans">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    `flex items-center gap-2.5 px-3.5 py-2.5 lg:px-4 lg:py-3 rounded-[2px] transition-colors font-mono text-[11px] uppercase tracking-[0.1em] whitespace-nowrap shrink-0 cursor-pointer ${
                      isActive
                        ? 'bg-[var(--inverse-bg)] text-[var(--inverse-text)] font-semibold'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-alt)]'
                    }`
                  }
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </aside>

          {/* Account Content Area */}
          <main className="lg:col-span-9 p-5 sm:p-8 rounded-[2px] bg-[var(--bg-card)] border border-[var(--border)] min-h-[420px]">
            {children}
          </main>
        </div>
      </div>
    </div>
  );
};
