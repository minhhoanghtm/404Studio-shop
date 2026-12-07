import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Cpu,
  CheckCircle2,
  Loader2,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { aiIntelligenceApi, IntelligenceOverviewData } from '@/shared/api/aiIntelligenceApi';
import { useToastStore } from '@/shared/stores/useToastStore';
import {
  formatAiProviderError,
  translateAiModule,
  translateAiProviderStatus,
  translateSeverity,
} from '@/shared/utils/formatters';

export const AiOverviewTab: React.FC<{ onNavigateTab: (tab: string) => void }> = ({ onNavigateTab }) => {
  const [data, setData] = useState<IntelligenceOverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const isMountedRef = useRef(true);

  const load = useCallback(async (forceRefresh = false) => {
    setLoading(true);
    setError('');
    try {
      const res = await aiIntelligenceApi.getOverview({ forceRefresh });
      if (!isMountedRef.current) return;
      setData(res?.data ?? null);
    } catch (err: any) {
      if (!isMountedRef.current) return;
      setError(formatAiProviderError(err?.message));
    } finally {
      if (isMountedRef.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    isMountedRef.current = true;
    void load(false);
    return () => {
      isMountedRef.current = false;
    };
  }, [load]);

  if (loading && !data) {
    return (
      <div className="p-12 text-center text-xs text-[var(--text-muted)] flex flex-col items-center gap-2">
        <Loader2 className="w-6 h-6 animate-spin text-[var(--accent)]" />
        <span>Đang tải tổng quan Trung tâm Trí tuệ AI...</span>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div role="alert" className="p-6 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-700 dark:text-red-300 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 text-red-500" />
          <span>{error}</span>
        </div>
        <button
          type="button"
          onClick={() => void load(true)}
          className="px-3 py-1.5 rounded-lg border border-red-500/40 bg-[var(--surface)] text-[var(--text)] font-semibold inline-flex items-center gap-1.5 cursor-pointer hover:border-[var(--accent)]"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Thử lại
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: 'Nhà cung cấp sẵn sàng', value: data?.kpis?.activeProviders ?? 0 },
          { label: 'Lượt chạy AI tháng này', value: (data?.kpis?.monthlyRequests ?? 0).toLocaleString('vi-VN') },
          { label: 'Token tiêu thụ tháng', value: (data?.kpis?.monthlyTokens ?? 0).toLocaleString('vi-VN') },
          {
            label: 'Chi phí / Ngân sách',
            value: `$${data?.kpis?.monthlyCostUsd ?? 0} / $${data?.kpis?.monthlyBudgetUsd ?? 10}`,
          },
        ].map((k) => (
          <div key={k.label} className="p-4 rounded-xl bg-[var(--bg-card)] border border-[var(--border)]">
            <div className="text-[11px] font-mono text-[var(--text-muted)]">{k.label}</div>
            <div className="text-xl font-bold font-mono text-[var(--text)] mt-1">{k.value}</div>
          </div>
        ))}
      </div>

      {/* Live Alerts */}
      <div className="p-4 rounded-xl bg-[var(--bg-card)] border border-[var(--border)] space-y-3">
        <div className="flex items-center justify-between">
          <div className="text-xs font-bold text-[var(--text)] flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4 text-amber-500" />
            <span>Cảnh Báo Vận Hành Thời Gian Thực ({data?.alerts?.length || 0})</span>
          </div>
          <button type="button" onClick={() => void load(true)} className="text-xs text-[var(--accent)] inline-flex items-center gap-1 cursor-pointer">
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Làm mới
          </button>
        </div>
        {!data?.alerts?.length ? (
          <p className="text-xs text-emerald-600 dark:text-emerald-400">Hệ thống vận hành ổn định, chưa ghi nhận cảnh báo khẩn cấp.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {data.alerts.map((a, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => onNavigateTab(a.module)}
                className="text-left p-3.5 rounded-lg bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--accent)] transition-all cursor-pointer space-y-1"
              >
                <div className="flex items-center justify-between text-xs">
                  <strong className="text-[var(--text)]">{a.title}</strong>
                  <span className="px-2 py-0.5 rounded font-mono text-[10px] bg-red-500/15 text-red-600 dark:text-red-400">
                    {translateSeverity(a.severity)}
                  </span>
                </div>
                <p className="text-[11px] text-[var(--text-muted)]">{a.detail}</p>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Recent AI Activity */}
      <div className="p-4 rounded-xl bg-[var(--bg-card)] border border-[var(--border)] space-y-3">
        <div className="text-xs font-bold text-[var(--text)] flex items-center gap-1.5">
          <Activity className="w-4 h-4 text-[var(--accent)]" />
          <span>Nhật Ký Hoạt Động AI Gần Đây</span>
        </div>
        {!data?.recentActivity?.length ? (
          <p className="text-xs text-[var(--text-muted)]">Chưa có hoạt động AI nào được ghi nhận.</p>
        ) : (
          <div className="space-y-2">
            {data.recentActivity.slice(0, 12).map((act) => (
              <div key={act._id} className="p-2.5 rounded-lg bg-[var(--surface)] border border-[var(--border)] flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <span className="px-1.5 py-0.5 rounded bg-[var(--bg-card)] border border-[var(--border)] font-mono text-[10px] mr-2">
                    {translateAiModule(act.module)}
                  </span>
                  <span className="text-[var(--text)]">{act.summary}</span>
                </div>
                <div className="text-[10px] font-mono text-[var(--text-muted)] shrink-0">
                  {act.provider}/{act.model} · {new Date(act.createdAt).toLocaleString('vi-VN')}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export const AiSettingsTab: React.FC = () => {
  const { addToast } = useToastStore();
  const [settingsData, setSettingsData] = useState<any | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [pinging, setPinging] = useState<string | null>(null);

  const [defaultProvider, setDefaultProvider] = useState('auto');
  const [analyticsProvider, setAnalyticsProvider] = useState('auto');
  const [marketingProvider, setMarketingProvider] = useState('auto');
  const [fallbackEnabled, setFallbackEnabled] = useState(true);
  const [monthlyBudgetUsd, setMonthlyBudgetUsd] = useState(10);

  const load = async () => {
    setLoading(true);
    try {
      const res = await aiIntelligenceApi.getSettings();
      const d = res.data;
      setSettingsData(d);
      setDefaultProvider(d?.settings?.defaultProvider || 'auto');
      setAnalyticsProvider(d?.settings?.analyticsDefaultProvider || 'auto');
      setMarketingProvider(d?.settings?.marketingDefaultProvider || 'auto');
      setFallbackEnabled(d?.settings?.fallbackEnabled ?? true);
      setMonthlyBudgetUsd(d?.settings?.monthlyBudgetUsd ?? 10);
    } catch {
      addToast('Chỉ tài khoản Admin mới có thể truy cập Cấu hình AI', 'info');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      await aiIntelligenceApi.updateSettings({
        defaultProvider,
        analyticsDefaultProvider: analyticsProvider,
        marketingDefaultProvider: marketingProvider,
        fallbackEnabled,
        monthlyBudgetUsd: Number(monthlyBudgetUsd) || 10,
      });
      addToast('Đã lưu cấu hình AI Provider & giới hạn sử dụng', 'success');
      void load();
    } catch (err: any) {
      addToast(err?.message || 'Lỗi lưu cấu hình AI', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async (providerId: string) => {
    setPinging(providerId);
    try {
      const res = await aiIntelligenceApi.testConnection(providerId);
      addToast(
        `${providerId}: ${res.data?.message || translateAiProviderStatus(res.data?.status)}`,
        res.data?.success ? 'success' : 'error'
      );
    } catch (err: any) {
      addToast(`${providerId}: ${formatAiProviderError(err?.message)}`, 'error');
    } finally {
      setPinging(null);
    }
  };

  if (loading) {
    return <div className="p-10 text-center text-xs text-[var(--text-muted)]">Đang tải cấu hình AI...</div>;
  }

  return (
    <div className="space-y-5">
      <div className="p-5 rounded-xl bg-[var(--bg-card)] border border-[var(--border)] space-y-4 text-xs">
        <div className="flex items-center gap-2 font-bold text-[var(--text)]">
          <Cpu className="w-4 h-4 text-[var(--accent)]" />
          <span>Điều Phối Nhà Cung Cấp AI Theo Từng Tác Vụ (Khóa API Bảo Mật Tại Máy Chủ)</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="block text-[var(--text-muted)] mb-1">Nhà cung cấp mặc định</label>
            <select value={defaultProvider} onChange={(e) => setDefaultProvider(e.target.value)} className="w-full px-3 py-2 rounded bg-[var(--surface)] border border-[var(--border)]">
              <option value="auto">Tự động (OpenRouter → Gemini → OpenAI)</option>
              <option value="openrouter">OpenRouter</option>
              <option value="gemini">Google Gemini</option>
              <option value="openai">OpenAI GPT</option>
              <option value="claude">Anthropic Claude</option>
              <option value="deepseek">DeepSeek</option>
            </select>
          </div>
          <div>
            <label className="block text-[var(--text-muted)] mb-1">Nhà cung cấp Phân tích & Định giá</label>
            <select value={analyticsProvider} onChange={(e) => setAnalyticsProvider(e.target.value)} className="w-full px-3 py-2 rounded bg-[var(--surface)] border border-[var(--border)]">
              <option value="auto">Tự động</option>
              <option value="openrouter">OpenRouter</option>
              <option value="gemini">Google Gemini</option>
              <option value="openai">OpenAI GPT</option>
              <option value="deepseek">DeepSeek</option>
            </select>
          </div>
          <div>
            <label className="block text-[var(--text-muted)] mb-1">Nhà cung cấp Nội dung & CSKH</label>
            <select value={marketingProvider} onChange={(e) => setMarketingProvider(e.target.value)} className="w-full px-3 py-2 rounded bg-[var(--surface)] border border-[var(--border)]">
              <option value="auto">Tự động</option>
              <option value="openrouter">OpenRouter</option>
              <option value="gemini">Google Gemini</option>
              <option value="openai">OpenAI GPT</option>
              <option value="claude">Anthropic Claude</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={fallbackEnabled} onChange={(e) => setFallbackEnabled(e.target.checked)} />
            <span>Tự động chuyển sang nhà cung cấp dự phòng khi nguồn chính lỗi</span>
          </label>
          <div className="flex items-center gap-2">
            <label className="text-[var(--text-muted)]">Ngân sách tháng (USD):</label>
            <input
              type="number"
              min={1}
              value={monthlyBudgetUsd}
              onChange={(e) => setMonthlyBudgetUsd(Number(e.target.value) || 10)}
              className="w-20 px-2 py-1.5 rounded bg-[var(--surface)] border border-[var(--border)] font-mono text-center"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="px-4 py-2 rounded-lg bg-[var(--accent)] text-[var(--accent-contrast)] font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
            <span>Lưu Cấu Hình</span>
          </button>
        </div>
      </div>

      {/* Provider Health & Connection Test */}
      <div className="p-5 rounded-xl bg-[var(--bg-card)] border border-[var(--border)] space-y-3 text-xs">
        <div className="flex items-center gap-2 font-bold text-[var(--text)]">
          <ShieldCheck className="w-4 h-4 text-[var(--accent)]" />
          <span>Trạng Thái Kết Nối Nhà Cung Cấp AI (API Key bảo mật tại máy chủ)</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {(settingsData?.providers || [])
            .filter((p: any) => ['openrouter', 'gemini', 'openai', 'claude', 'deepseek'].includes(p.id))
            .map((p: any) => (
              <div key={p.id} className="p-3.5 rounded-lg bg-[var(--surface)] border border-[var(--border)] flex flex-col justify-between gap-2">
                <div className="flex items-center justify-between">
                  <strong className="uppercase">{p.id}</strong>
                  <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-[var(--bg-card)] border border-[var(--border)]">
                    {translateAiProviderStatus(p.status)}
                  </span>
                </div>
                <div className="text-[11px] font-mono text-[var(--text-muted)]">Model: {p.defaultModel || 'auto'}</div>
                <button
                  type="button"
                  disabled={pinging === p.id}
                  onClick={() => handleTest(p.id)}
                  className="px-3 py-1.5 rounded border border-[var(--border)] hover:border-[var(--accent)] text-[11px] cursor-pointer"
                >
                  {pinging === p.id ? 'Đang kiểm tra...' : 'Kiểm tra kết nối'}
                </button>
              </div>
            ))}
        </div>
      </div>
    </div>
  );
};
