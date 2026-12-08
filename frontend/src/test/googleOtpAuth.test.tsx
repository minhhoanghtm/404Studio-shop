import { describe, it, expect, vi, beforeEach } from 'vitest';
import { authApi } from '../shared/api';
import { useAuthStore } from '../shared/stores/useAuthStore';

describe('useAuthStore Google OAuth + OTP registration flow', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
    useAuthStore.setState({
      isAuthenticated: false,
      user: null,
      permissions: [],
      isPermissionsLoaded: false,
      orders: [],
    });
  });

  it('returns requiresOtp when Gmail account is not registered yet', async () => {
    vi.spyOn(authApi, 'loginWithGoogle').mockResolvedValue({
      success: true,
      message: 'Tài khoản Gmail chưa được đăng ký. Mã OTP đã được gửi đến email của bạn.',
      data: {
        requiresOtp: true,
        email: 'newpatron@gmail.com',
        fullName: 'New Patron',
        cooldown: 60,
        ttl: 300,
      },
    } as any);

    const result = await useAuthStore.getState().loginWithGoogle('google-credential');

    expect(result).toEqual({
      authenticated: false,
      requiresOtp: true,
      email: 'newpatron@gmail.com',
      fullName: 'New Patron',
      cooldown: 60,
      message: 'Tài khoản Gmail chưa được đăng ký. Mã OTP đã được gửi đến email của bạn.',
    });
    expect(useAuthStore.getState().isAuthenticated).toBe(false);
    expect(useAuthStore.getState().user).toBeNull();
  });

  it('authenticates immediately when Gmail account is already registered', async () => {
    vi.spyOn(authApi, 'loginWithGoogle').mockResolvedValue({
      success: true,
      message: 'OK',
      data: {
        accessToken: 'access-123',
        refreshToken: 'refresh-123',
        user: {
          id: 'u-1',
          email: 'patron@gmail.com',
          fullName: 'Patron',
          role: 'user',
        },
      },
    } as any);

    vi.spyOn(authApi, 'getPermissions').mockResolvedValue({
      success: true,
      data: { permissions: ['catalog:read'] },
    } as any);

    const result = await useAuthStore.getState().loginWithGoogle('google-credential');

    expect(result).toEqual({ authenticated: true });
    expect(useAuthStore.getState().isAuthenticated).toBe(true);
    expect(useAuthStore.getState().user?.email).toBe('patron@gmail.com');
  });

  it('completes registration and authenticates user on verifyGoogleOtp', async () => {
    vi.spyOn(authApi, 'verifyGoogleOtp').mockResolvedValue({
      success: true,
      message: 'Xác thực OTP và đăng ký bằng Google thành công!',
      data: {
        accessToken: 'otp-access-123',
        refreshToken: 'otp-refresh-123',
        user: {
          id: 'u-new',
          email: 'newpatron@gmail.com',
          fullName: 'New Patron',
          role: 'user',
        },
      },
    } as any);

    vi.spyOn(authApi, 'getPermissions').mockResolvedValue({
      success: true,
      data: { permissions: [] },
    } as any);

    const ok = await useAuthStore.getState().verifyGoogleOtp('newpatron@gmail.com', '123456');

    expect(ok).toBe(true);
    expect(useAuthStore.getState().isAuthenticated).toBe(true);
    expect(useAuthStore.getState().user?.id).toBe('u-new');
    expect(useAuthStore.getState().user?.email).toBe('newpatron@gmail.com');
  });
});
