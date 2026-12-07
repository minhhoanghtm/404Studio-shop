import { api, ApiResponse } from './client';
import { adminAiApi } from './adminAiApi';

export interface IntelligenceOverviewData {
  generatedAt: string;
  alerts: Array<{ module: string; severity: string; title: string; detail: string }>;
  kpis: {
    activeProviders: number;
    monthlyRequests: number;
    monthlyTokens: number;
    monthlyCostUsd: number;
    monthlyBudgetUsd: number;
    criticalInventory: number;
    highRiskOrders: number;
    priorityReviews: number;
    waitingSupportCount: number;
  };
  moduleUsage: Array<{ _id: string; count: number; lastRunAt: string }>;
  providers: Array<{ id: string; name?: string; status: string; defaultModel?: string }>;
  recentActivity: Array<{
    _id: string;
    module: string;
    summary: string;
    provider: string;
    model: string;
    riskLevel: string;
    status: string;
    createdAt: string;
  }>;
}

let overviewInFlight: Promise<ApiResponse<IntelligenceOverviewData>> | null = null;

export const aiIntelligenceApi = {
  // Single-flight deduplication prevents duplicate GETs under React StrictMode double-mount
  getOverview: ({ forceRefresh = false }: { forceRefresh?: boolean } = {}) => {
    if (!forceRefresh && overviewInFlight) {
      return overviewInFlight;
    }
    const req = api
      .get<ApiResponse<IntelligenceOverviewData>>('/admin/ai/intelligence/overview', {
        timeoutMs: 60_000,
      })
      .finally(() => {
        if (overviewInFlight === req) {
          overviewInFlight = null;
        }
      });
    overviewInFlight = req;
    return req;
  },

  // Module 1: Product Content Generator
  generateProductContent: (payload: Record<string, any>) =>
    api.post<ApiResponse<any>>('/admin/ai/intelligence/product-content/generate', payload, { timeoutMs: 60_000 }),

  uploadReferenceImage: (file: File) => adminAiApi.uploadImageReference(file),

  // Module 2: Business Data Analyst
  queryAnalyst: (question: string, provider = 'auto') =>
    api.post<ApiResponse<any>>('/admin/ai/intelligence/analyst/query', { question, provider }, { timeoutMs: 60_000 }),

  getAnalystHistory: (limit = 15) =>
    api.get<ApiResponse<any[]>>(`/admin/ai/intelligence/analyst/history?limit=${limit}`),

  // Module 3: Inventory Forecasting
  getInventoryForecast: (leadTimeDays = 7, refresh = false) =>
    api.get<ApiResponse<any>>(
      `/admin/ai/intelligence/inventory/forecast?leadTimeDays=${leadTimeDays}&refresh=${refresh}`,
      { timeoutMs: 60_000 }
    ),

  // Module 4: Customer Support Assistant
  getSupportConversations: (status = 'all') =>
    api.get<ApiResponse<any[]>>(`/admin/ai/intelligence/support/conversations?status=${encodeURIComponent(status)}`),

  analyzeSupportConversation: (id: string, regenerate = false) =>
    api.post<ApiResponse<any>>(
      `/admin/ai/intelligence/support/conversations/${encodeURIComponent(id)}/analyze`,
      { regenerate },
      { timeoutMs: 60_000 }
    ),

  sendSupportReply: (id: string, content: string) =>
    api.post<ApiResponse<any>>(
      `/admin/ai/intelligence/support/conversations/${encodeURIComponent(id)}/send-reply`,
      { content }
    ),

  // Module 5: Fraud Detection
  getFraudMonitor: (riskLevel = 'all', limit = 40) =>
    api.get<ApiResponse<any>>(
      `/admin/ai/intelligence/fraud/monitor?riskLevel=${encodeURIComponent(riskLevel)}&limit=${limit}`,
      { timeoutMs: 60_000 }
    ),

  reviewFraudOrder: (id: string, decision: 'review' | 'clear' | 'flag', note = '') =>
    api.post<ApiResponse<any>>(
      `/admin/ai/intelligence/fraud/orders/${encodeURIComponent(id)}/review`,
      { decision, note }
    ),

  // Module 6: Review & Comment Moderation
  getModerationReviews: (filter = 'all', limit = 40) =>
    api.get<ApiResponse<any>>(
      `/admin/ai/intelligence/moderation/reviews?filter=${encodeURIComponent(filter)}&limit=${limit}`
    ),

  analyzeReview: (id: string) =>
    api.post<ApiResponse<any>>(
      `/admin/ai/intelligence/moderation/reviews/${encodeURIComponent(id)}/analyze`,
      {},
      { timeoutMs: 60_000 }
    ),

  moderateReviewAction: (id: string, action: 'approve' | 'restore' | 'hide' | 'reject', reason = '') =>
    api.post<ApiResponse<any>>(
      `/admin/ai/intelligence/moderation/reviews/${encodeURIComponent(id)}/action`,
      { action, reason }
    ),

  // Module 7: Smart Pricing & Promotion
  getSmartPricing: (minMargin = 20, refresh = false) =>
    api.get<ApiResponse<any>>(
      `/admin/ai/intelligence/pricing/recommendations?minMargin=${minMargin}&refresh=${refresh}`,
      { timeoutMs: 60_000 }
    ),

  // Settings (reusing existing secure backend AI settings endpoints)
  getSettings: () => adminAiApi.getSettings(),
  updateSettings: (payload: any) => adminAiApi.updateSettings(payload),
  testConnection: (providerId: string) => adminAiApi.testConnection(providerId),
};
