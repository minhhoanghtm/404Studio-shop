import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { api, getAccessToken, setAccessToken, refreshAccessToken } from '../shared/api/client';
import { formatCurrency, formatDate } from '../shared/utils/formatters';

describe('API Client & Formatter Utilities Suite', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('should correctly store and retrieve access token in localStorage auth state', () => {
    expect(getAccessToken()).toBeNull();

    const mockToken = 'mock_jwt_access_token_12345';
    setAccessToken(mockToken);
    expect(getAccessToken()).toBe(mockToken);
  });

  it('should format VND currency accurately according to Vietnamese banking standards', () => {
    const formatted = formatCurrency(58500000);
    expect(formatted).toMatch(/58\.500\.000/);
    expect(formatted).toContain('₫');

    const zeroFormatted = formatCurrency(0);
    expect(zeroFormatted).toMatch(/0/);
    expect(zeroFormatted).toContain('₫');
  });

  it('should format Vietnamese date in dd/MM/yyyy format', () => {
    const testDate = '2026-11-16T10:00:00Z';
    const formatted = formatDate(testDate);
    expect(formatted).toBe('16/11/2026');
  });

  it('retries idempotent GET requests when encountering transient 502 Bad Gateway', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ success: false, message: 'Bad Gateway' }), {
          status: 502,
          headers: { 'Content-Type': 'application/json' },
        })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ success: true, data: { ok: true } }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      );

    const result = await api.get('/health');
    expect(result).toEqual({ success: true, data: { ok: true } });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('preserves stored auth tokens if /auth/refresh temporarily receives 502 Bad Gateway', async () => {
    localStorage.setItem(
      'atelier_patron_auth',
      JSON.stringify({ state: { token: 'old_token', refreshToken: 'valid_refresh', isAuthenticated: true } })
    );
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ success: false, code: 'BACKEND_UNAVAILABLE' }), {
        status: 502,
        headers: { 'Content-Type': 'application/json' },
      })
    );

    await expect(refreshAccessToken()).rejects.toMatchObject({ status: 502 });
    expect(getAccessToken()).toBe('old_token');
  });
});
