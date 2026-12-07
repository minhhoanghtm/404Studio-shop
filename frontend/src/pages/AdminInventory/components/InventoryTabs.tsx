import React from 'react';
import { NavLink } from 'react-router-dom';
import { ClipboardList, Building2, History } from 'lucide-react';

export const InventoryTabs: React.FC = () => {
  const tabs = [
    { to: '/admin/inventory', end: true, label: 'Phiếu nhập kho', icon: ClipboardList },
    { to: '/admin/inventory/suppliers', end: false, label: 'Nhà cung cấp', icon: Building2 },
    { to: '/admin/inventory/movements', end: false, label: 'Sổ biến động kho', icon: History },
  ];

  return (
    <nav
      aria-label="Phân hệ kho hàng"
      className="flex flex-wrap items-center gap-2 border-b border-[var(--border)] pb-3"
    >
      {tabs.map((tab) => {
        const Icon = tab.icon;
        return (
          <NavLink
            key={tab.to}
            to={tab.to}
            end={tab.end}
            className={({ isActive }) =>
              `px-3.5 py-2 text-xs font-mono uppercase tracking-wider rounded-sm border inline-flex items-center gap-2 transition-colors ${
                isActive
                  ? 'bg-[var(--accent)] text-[var(--accent-contrast)] border-[var(--accent)] font-bold'
                  : 'bg-[var(--bg-card)] text-[var(--text-secondary)] border-[var(--border)] hover:border-[var(--accent)] hover:text-[var(--text-primary)]'
              }`
            }
          >
            <Icon className="w-3.5 h-3.5" />
            <span>{tab.label}</span>
          </NavLink>
        );
      })}
    </nav>
  );
};
