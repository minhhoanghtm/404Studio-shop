import { StrictMode } from 'react';
import { render, waitFor } from '@testing-library/react';
import { describe, expect, it, vi, beforeEach } from 'vitest';

const mockApiGet = vi.fn();

vi.mock('../shared/api/client', () => ({
  api: {
    get: (...args: any[]) => mockApiGet(...args),
    post: vi.fn(),
  },
}));

vi.mock('../shared/api/adminAiApi', () => ({
  adminAiApi: {
    uploadImageReference: vi.fn(),
    getSettings: vi.fn(),
    updateSettings: vi.fn(),
    testConnection: vi.fn(),
  },
}));

describe('aiIntelligenceApi.getOverview single-flight deduplication', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('sends only 1 HTTP GET request across React StrictMode double-mount', async () => {
    let resolveReq!: (v: any) => void;
    mockApiGet.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveReq = resolve;
        })
    );

    const { AiOverviewTab } = await import('../pages/AdminAiIntelligence/tabs/OverviewAndSettingsTabs');

    render(
      <StrictMode>
        <AiOverviewTab onNavigateTab={vi.fn()} />
      </StrictMode>
    );

    await waitFor(() => {
      expect(mockApiGet).toHaveBeenCalledTimes(1);
    });

    resolveReq({
      data: {
        generatedAt: new Date().toISOString(),
        alerts: [],
        kpis: { activeProviders: 1, monthlyRequests: 0, monthlyTokens: 0, monthlyCostUsd: 0, monthlyBudgetUsd: 10 },
        moduleUsage: [],
        providers: [],
        recentActivity: [],
      },
    });

    await waitFor(() => {
      expect(mockApiGet).toHaveBeenCalledTimes(1);
    });
  });
});
