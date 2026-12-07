import React, { useState } from 'react';
import {
  LayoutDashboard,
  Sparkles,
  BarChart3,
  PackageSearch,
  Headphones,
  ShieldAlert,
  MessageSquareWarning,
  Tag,
  Settings,
} from 'lucide-react';
import { AdminLayout } from '../Admin/AdminLayout';
import { useAuthStore } from '@/shared/stores/useAuthStore';
import { AiOverviewTab, AiSettingsTab } from './tabs/OverviewAndSettingsTabs';
import { ProductAiTab } from './tabs/ProductAiTab';
import { BusinessAnalystTab } from './tabs/BusinessAnalystTab';
import { InventoryForecastTab } from './tabs/InventoryForecastTab';
import { SupportAssistantTab } from './tabs/SupportAssistantTab';
import { FraudDetectionTab } from './tabs/FraudDetectionTab';
import { ReviewModerationTab } from './tabs/ReviewModerationTab';
import { SmartPricingTab } from './tabs/SmartPricingTab';

type TabId =
  | 'overview'
  | 'product'
  | 'analyst'
  | 'inventory'
  | 'support'
  | 'fraud'
  | 'moderation'
  | 'pricing'
  | 'settings';

const TABS: Array<{ id: TabId; label: string; icon: React.ComponentType<any>; adminOnly?: boolean }> = [
  { id: 'overview', label: 'Tổng quan AI', icon: LayoutDashboard },
  { id: 'product', label: 'AI Sản phẩm', icon: Sparkles },
  { id: 'analyst', label: 'Phân tích kinh doanh', icon: BarChart3 },
  { id: 'inventory', label: 'Dự báo tồn kho', icon: PackageSearch },
  { id: 'support', label: 'Hỗ trợ CSKH AI', icon: Headphones },
  { id: 'fraud', label: 'Phát hiện gian lận', icon: ShieldAlert },
  { id: 'moderation', label: 'Kiểm duyệt đánh giá', icon: MessageSquareWarning },
  { id: 'pricing', label: 'Định giá thông minh', icon: Tag },
  { id: 'settings', label: 'Cấu hình AI', icon: Settings, adminOnly: true },
];

export const AdminAiIntelligencePage: React.FC = () => {
  const { user } = useAuthStore();
  const isAdmin = user?.role === 'admin' || user?.vipTier === 'admin';
  const [activeTab, setActiveTab] = useState<TabId>('overview');

  const visibleTabs = TABS.filter((t) => !t.adminOnly || isAdmin);

  return (
    <AdminLayout
      title="TRUNG TÂM TRÍ TUỆ AI"
      subtitle="Hệ thống AI hỗ trợ ra quyết định & tự động hóa nghiệp vụ trên dữ liệu MongoDB thực tế"
    >
      <div className="space-y-5">
        {/* Responsive 9-Module Navigation Bar */}
        <div className="flex flex-wrap items-center gap-1.5 pb-3 border-b border-[var(--border)]">
          {visibleTabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3 py-2 rounded-lg text-[11px] font-mono uppercase tracking-wider inline-flex items-center gap-1.5 transition-all cursor-pointer border ${
                  active
                    ? 'bg-[var(--accent)] text-[var(--accent-contrast)] border-[var(--accent)] font-bold shadow-xs'
                    : 'bg-[var(--bg-card)] text-[var(--text-muted)] border-[var(--border)] hover:text-[var(--text)] hover:border-[var(--accent)]/60'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Active Module Content */}
        {activeTab === 'overview' && (
          <AiOverviewTab onNavigateTab={(t) => setActiveTab(t as TabId)} />
        )}
        {activeTab === 'product' && <ProductAiTab />}
        {activeTab === 'analyst' && <BusinessAnalystTab />}
        {activeTab === 'inventory' && <InventoryForecastTab />}
        {activeTab === 'support' && <SupportAssistantTab />}
        {activeTab === 'fraud' && <FraudDetectionTab />}
        {activeTab === 'moderation' && <ReviewModerationTab />}
        {activeTab === 'pricing' && <SmartPricingTab />}
        {activeTab === 'settings' && isAdmin && <AiSettingsTab />}
      </div>
    </AdminLayout>
  );
};

export default AdminAiIntelligencePage;
