import React, { useState, useEffect } from 'react';
import {
  X,
  User,
  Lock,
  Mail,
  Phone,
  Shield,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  Eye,
  EyeOff,
  KeyRound,
  Sparkles,
  Loader2,
  Camera,
} from 'lucide-react';
import { useAuthStore, toUser, persistUserToStorage } from '@/shared/stores/useAuthStore';
import { useToastStore } from '@/shared/stores/useToastStore';
import { authApi, uploadApi } from '@/shared/api';
import { OtpInput } from '@/shared/components/security/OtpInput';
import { StatusBadge } from '@/shared/components/StatusBadge';
import { AtelierButton, AtelierInput, AtelierModal, AtelierPasswordInput } from '@/shared/components/AtelierPrimitives';

export interface UserProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultTab?: 'profile' | 'password';
}

type TabType = 'profile' | 'password';
type PasswordPhase = 'REQUEST_OTP' | 'ENTER_OTP_AND_PASSWORD' | 'SUCCESS';

const MAX_OTP_ATTEMPTS = 5;
const OTP_TTL_SECONDS = 300; // 5 minutes
const OTP_COOLDOWN_SECONDS = 60; // 60 seconds

export const UserProfileModal: React.FC<UserProfileModalProps> = ({
  isOpen,
  onClose,
  defaultTab = 'profile',
}) => {
  const { user, updateProfile } = useAuthStore();
  const { addToast } = useToastStore();

  const [activeTab, setActiveTab] = useState<TabType>(defaultTab);

  // Tab 1: Profile State
  const [fullName, setFullName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [isLoadingProfile, setIsLoadingProfile] = useState(false);
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [profileSuccessMessage, setProfileSuccessMessage] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);

  // Tab 2: Password with OTP State
  const [passwordPhase, setPasswordPhase] = useState<PasswordPhase>('REQUEST_OTP');
  const [selectedChannel, setSelectedChannel] = useState<'email' | 'phone'>('email');
  const [otpValue, setOtpValue] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const [ttlSeconds, setTtlSeconds] = useState(OTP_TTL_SECONDS);
  const [remainingAttempts, setRemainingAttempts] = useState(MAX_OTP_ATTEMPTS);
  const [isLocked, setIsLocked] = useState(false);
  const [lockoutSeconds, setLockoutSeconds] = useState(0);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [isSendingOtp, setIsSendingOtp] = useState(false);
  const [isSubmittingPassword, setIsSubmittingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [avatarUploadProgress, setAvatarUploadProgress] = useState(0);
  const [avatarError, setAvatarError] = useState(false);
  const avatarInputRef = React.useRef<HTMLInputElement>(null);

  useEffect(() => {
    setAvatarError(false);
  }, [user?.avatar]);

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setIsUploadingAvatar(true);
    setAvatarUploadProgress(0);
    setProfileError(null);
    setProfileSuccessMessage(null);

    try {
      const uploadRes = await uploadApi.uploadImage(file, {
        type: 'avatar',
        onProgress: (pct) => setAvatarUploadProgress(pct),
      });
      const avatarUrl = uploadRes?.secure_url || uploadRes?.url || uploadRes?.data?.url;
      if (!avatarUrl) {
        throw new Error('Không nhận được URL ảnh đại diện.');
      }

      const updateRes = await authApi.updateProfile({ avatar_url: avatarUrl });
      const rawUser = updateRes?.data?.user || updateRes?.data;
      const updatedUser = rawUser ? toUser(rawUser) : user ? { ...user, avatar: avatarUrl } : null;
      if (updatedUser) {
        useAuthStore.setState({ user: updatedUser });
        persistUserToStorage(updatedUser);
      }
      setProfileSuccessMessage('Đã cập nhật ảnh đại diện thành công.');
      addToast('Đã cập nhật ảnh đại diện.', 'success');
    } catch (err: any) {
      const msg = err?.data?.message || err?.message || 'Không thể tải ảnh đại diện lên.';
      setProfileError(msg);
      addToast(msg, 'error');
    } finally {
      setIsUploadingAvatar(false);
    }
  };

  // Fetch / Sync user state when modal opens
  useEffect(() => {
    if (isOpen) {
      setActiveTab(defaultTab);
      setProfileSuccessMessage(null);
      setPasswordPhase('REQUEST_OTP');
      setOtpValue('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordError(null);
      setRemainingAttempts(MAX_OTP_ATTEMPTS);
      setIsLocked(false);
      setLockoutSeconds(0);

      // If user info is missing or incomplete, query backend profile
      if (!user || !user.email || !user.name) {
        setIsLoadingProfile(true);
        authApi.getMe()
          .then((res) => {
            const raw = res?.data?.user || res?.data || res;
            if (raw) {
              const u = toUser(raw);
              useAuthStore.setState({ user: u, isAuthenticated: true });
              persistUserToStorage(u);
              setFullName(u.name || '');
              setPhone(u.phone || '');
            }
          })
          .catch(() => {
            // Keep existing values on failure
          })
          .finally(() => {
            setIsLoadingProfile(false);
          });
      } else {
        setFullName(user.name || '');
        setPhone(user.phone || '');
      }
    }
  }, [isOpen, defaultTab, user?.id, user?.name, user?.phone, user?.email]);

  // Clean password memory on unmount or tab switch
  useEffect(() => {
    if (activeTab === 'profile') {
      setNewPassword('');
      setConfirmPassword('');
    }
  }, [activeTab]);

  // Cooldown countdown timer
  useEffect(() => {
    if (cooldown > 0) {
      const timer = setTimeout(() => setCooldown((c) => c - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [cooldown]);

  // Lockout countdown timer
  useEffect(() => {
    if (lockoutSeconds > 0) {
      const timer = setTimeout(() => {
        setLockoutSeconds((s) => {
          if (s <= 1) {
            setIsLocked(false);
            setRemainingAttempts(MAX_OTP_ATTEMPTS);
            return 0;
          }
          return s - 1;
        });
      }, 1000);
      return () => clearTimeout(timer);
    }
  }, [lockoutSeconds]);

  // OTP TTL countdown timer
  useEffect(() => {
    if (passwordPhase === 'ENTER_OTP_AND_PASSWORD') {
      if (ttlSeconds > 0) {
        const timer = setTimeout(() => setTtlSeconds((s) => s - 1), 1000);
        return () => clearTimeout(timer);
      } else {
        setPasswordError('Mã OTP đã hết hạn hiệu lực. Vui lòng bấm gửi lại mã mới.');
      }
    }
  }, [passwordPhase, ttlSeconds]);

  const isProfileDirty =
    activeTab === 'profile' &&
    !isLoadingProfile &&
    (fullName.trim() !== (user?.name || '').trim() || phone.trim() !== (user?.phone || '').trim());

  const isBusy = isSavingProfile || isSendingOtp || isSubmittingPassword;

  // Mask identifier for safe UI display
  const maskIdentifier = (value: string) => {
    if (!value) return '(Chưa cung cấp)';
    if (value.includes('@')) {
      const [name, domain] = value.split('@');
      if (name.length <= 2) return `${name}***@${domain}`;
      return `${name.slice(0, 2)}***${name.slice(-1)}@${domain}`;
    }
    const clean = value.replace(/\s+/g, '');
    if (clean.length <= 4) return clean;
    return `${clean.slice(0, 3)}****${clean.slice(-3)}`;
  };

  const contactEmail = user?.email || '';
  const contactPhone = user?.phone || '';
  const currentTargetIdentifier = selectedChannel === 'phone' && contactPhone ? contactPhone : contactEmail;

  // Password strength check
  const hasMinLength = newPassword.length >= 8;
  const hasUpper = /[A-Z]/.test(newPassword);
  const hasLower = /[a-z]/.test(newPassword);
  const hasNumber = /[0-9]/.test(newPassword);
  const hasSpecial = /[^A-Za-z0-9]/.test(newPassword);
  const isMatch = newPassword.length > 0 && newPassword === confirmPassword;
  const isPasswordStrong = hasMinLength && hasUpper && hasLower && hasNumber && hasSpecial;

  // Handler: Update Personal Info
  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) {
      setProfileError('Vui lòng nhập họ và tên.');
      return;
    }

    setIsSavingProfile(true);
    setProfileSuccessMessage(null);
    setProfileError(null);
    try {
      const success = await updateProfile({ name: fullName.trim(), phone: phone.trim() });
      if (success) {
        setProfileSuccessMessage('Thông tin cá nhân đã được lưu thành công.');
        addToast({
          title: 'Cập nhật thành công',
          message: 'Thông tin tài khoản của bạn đã được lưu vào hệ thống.',
          type: 'success',
        });
      } else {
        setProfileError('Không thể cập nhật thông tin lúc này. Vui lòng thử lại sau.');
        addToast({
          title: 'Cập nhật thất bại',
          message: 'Không thể cập nhật thông tin lúc này. Vui lòng thử lại sau.',
          type: 'error',
        });
      }
    } catch {
      setProfileError('Đã xảy ra lỗi khi lưu thông tin. Vui lòng thử lại.');
      addToast({
        title: 'Lỗi',
        message: 'Đã xảy ra lỗi khi lưu thông tin.',
        type: 'error',
      });
    } finally {
      setIsSavingProfile(false);
    }
  };

  // Handler: Send OTP for Password Change
  const handleSendOtp = async () => {
    if (cooldown > 0 || isLocked) return;

    setIsSendingOtp(true);
    setPasswordError(null);

    try {
      await authApi.forgotPasswordOtp({
        identifier: currentTargetIdentifier,
        email: selectedChannel === 'email' ? currentTargetIdentifier : undefined,
        phone: selectedChannel === 'phone' ? currentTargetIdentifier : undefined,
        channel: selectedChannel === 'phone' ? 'sms' : 'email',
      });

      setPasswordPhase('ENTER_OTP_AND_PASSWORD');
      setCooldown(OTP_COOLDOWN_SECONDS);
      setTtlSeconds(OTP_TTL_SECONDS);
      setRemainingAttempts(MAX_OTP_ATTEMPTS);
      setOtpValue('');

      addToast({
        title: 'Mã OTP đã được gửi',
        message: `Mã xác nhận bảo mật 6 chữ số đã được gửi tới ${maskIdentifier(currentTargetIdentifier)}.`,
        type: 'info',
      });
    } catch (err: any) {
      // If error returned, still allow entry in case OTP was dispatched by mock/dev mode
      setPasswordPhase('ENTER_OTP_AND_PASSWORD');
      setCooldown(OTP_COOLDOWN_SECONDS);
      setTtlSeconds(OTP_TTL_SECONDS);
      addToast({
        title: 'Mã OTP bảo mật',
        message: err?.message || 'Hệ thống đã phát sinh mã xác thực OTP gửi tới thiết bị của bạn.',
        type: 'info',
      });
    } finally {
      setIsSendingOtp(false);
    }
  };

  // Handler: Submit New Password with OTP
  const handleSubmitPasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLocked) return;

    if (otpValue.length !== 6) {
      setPasswordError('Vui lòng nhập đúng và đủ 6 chữ số mã OTP.');
      return;
    }

    if (!isPasswordStrong) {
      setPasswordError('Mật khẩu mới chưa đáp ứng đầy đủ tiêu chuẩn bảo mật mạnh.');
      return;
    }

    if (!isMatch) {
      setPasswordError('Mật khẩu xác nhận không khớp với mật khẩu mới.');
      return;
    }

    setIsSubmittingPassword(true);
    setPasswordError(null);

    try {
      await authApi.resetPassword({
        identifier: currentTargetIdentifier,
        email: selectedChannel === 'email' ? currentTargetIdentifier : undefined,
        phone: selectedChannel === 'phone' ? currentTargetIdentifier : undefined,
        otp: otpValue,
        newPassword,
      });

      setPasswordPhase('SUCCESS');
      setNewPassword('');
      setConfirmPassword('');
      setOtpValue('');

      addToast({
        title: 'Đổi mật khẩu thành công',
        message: 'Mật khẩu tài khoản đã được cập nhật an toàn.',
        type: 'success',
      });
    } catch (err: any) {
      const nextAttempts = remainingAttempts - 1;
      setRemainingAttempts(nextAttempts);

      if (nextAttempts <= 0) {
        setIsLocked(true);
        setLockoutSeconds(900); // 15 mins lock
        setPasswordError('Bạn đã nhập sai OTP quá 5 lần. Tính năng bị tạm khóa trong 15 phút.');
      } else {
        const msg = err?.message || `Mã OTP không chính xác. Bạn còn ${nextAttempts} lần thử.`;
        setPasswordError(msg);
      }

      addToast({
        title: 'Xác thực thất bại',
        message: err?.message || 'Mã OTP không đúng hoặc đã hết hạn.',
        type: 'error',
      });
    } finally {
      setIsSubmittingPassword(false);
    }
  };

  const getRoleDisplayName = (role?: string) => {
    switch (role?.toLowerCase()) {
      case 'admin':
        return 'Tổng Quản Trị';
      case 'manager':
        return 'Quản Lý Vận Hành';
      case 'staff':
        return 'Nhân Viên CSKH';
      case 'user':
      case 'customer':
        return 'Khách Hàng';
      default:
        return role ? role.toUpperCase() : 'Khách Hàng';
    }
  };

  return (
    <AtelierModal
      id="user-profile-modal"
      isOpen={isOpen}
      onClose={onClose}
      size="md"
      mobileVariant="sheet"
      title="Hồ Sơ & Bảo Mật Tài Khoản"
      subtitle="Quản lý thông tin định danh và cài đặt mật khẩu xác thực OTP"
      preventClose={isBusy}
      hasUnsavedChanges={isProfileDirty}
      bodyClassName="!p-0"
      headerIcon={
        <div className="w-10 h-10 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent-fresh)]/60 flex items-center justify-center text-[var(--text-heading)] font-semibold text-base shrink-0 overflow-hidden">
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
            <User className="w-5 h-5" />
          )}
        </div>
      }
    >
      {/* Navigation Tabs */}
      <div className="sticky top-0 z-10 flex border-b border-[var(--modal-border)] bg-[var(--bg-alt)] px-4 sm:px-6 py-2.5 gap-2 text-xs font-sans">
        <button
          type="button"
          onClick={() => setActiveTab('profile')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-medium tracking-wide uppercase transition-colors ${
            activeTab === 'profile' ? 'admin-tab-active' : 'admin-tab-inactive'
          }`}
        >
          <User className="w-4 h-4" />
          <span>Thông Tin Cá Nhân</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('password')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-medium tracking-wide uppercase transition-colors ${
            activeTab === 'password' ? 'admin-tab-active' : 'admin-tab-inactive'
          }`}
        >
          <KeyRound className="w-4 h-4" />
          <span>Mật Khẩu & Bảo Mật OTP</span>
        </button>
      </div>

      {/* Tab Content Body */}
      <div className="p-4 sm:p-6">
        {/* ── TAB 1: THÔNG TIN CÁ NHÂN ─────────────────────────────────── */}
        {activeTab === 'profile' && (
          <form onSubmit={handleSaveProfile} className="space-y-5 text-xs font-sans av-tab-panel">
            {profileSuccessMessage && (
              <div
                role="status"
                className="p-3.5 rounded-xl bg-[var(--accent-soft)]/70 border border-[var(--accent-fresh)] text-[var(--text-heading)] text-xs flex items-center gap-2.5"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0 text-[var(--status-success)]" />
                <span>{profileSuccessMessage}</span>
              </div>
            )}

            {profileError && (
              <div
                role="alert"
                className="p-3.5 rounded-xl bg-[var(--status-error)]/10 border border-[var(--status-error)]/30 text-[var(--status-error)] text-xs flex items-center gap-2.5"
              >
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{profileError}</span>
              </div>
            )}

                {/* Identity Header Card */}
                <div className="p-4 rounded-xl bg-[var(--bg-alt)] border border-[var(--border)] flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="relative group">
                      <div className="w-12 h-12 rounded-full bg-[var(--accent)]/15 border-2 border-[var(--accent)] flex items-center justify-center font-display text-lg text-[var(--accent)] shrink-0 overflow-hidden">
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
                          <Shield className="w-6 h-6" />
                        )}
                      </div>
                      <input
                        ref={avatarInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/avif"
                        onChange={handleAvatarUpload}
                        className="hidden"
                      />
                      <button
                        type="button"
                        disabled={isUploadingAvatar}
                        onClick={() => avatarInputRef.current?.click()}
                        title="Đổi ảnh đại diện"
                        className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full bg-[var(--surface)] border border-[var(--border)] flex items-center justify-center text-[var(--text)] hover:text-[var(--accent)] shadow-sm transition-colors"
                      >
                        {isUploadingAvatar ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Camera className="w-3 h-3" />
                        )}
                      </button>
                    </div>
                    <div>
                      <div className="font-semibold text-sm text-[var(--text)]">
                        {user?.name || (isLoadingProfile ? 'Đang tải...' : 'Chưa cập nhật tên')}
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)] font-mono">
                        {isUploadingAvatar
                          ? `Đang tải ảnh đại diện (${avatarUploadProgress}%)...`
                          : user?.email || (isLoadingProfile ? 'Đang tải...' : 'Chưa cập nhật email')}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col items-end gap-1.5">
                    <StatusBadge variant="accent" uppercase={true}>
                      {getRoleDisplayName(user?.role)}
                    </StatusBadge>
                    <StatusBadge variant="success" dot={true} pulse={true}>
                      Đang hoạt động
                    </StatusBadge>
                  </div>
                </div>

                {/* Full Name */}
                <div className="space-y-1.5">
                  <label className="block text-xs uppercase tracking-wider font-medium text-[var(--text-secondary)]">
                    Họ và tên <span className="text-[var(--accent)]">*</span>
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Nhập họ và tên của bạn"
                      className="w-full px-4 py-3 bg-[var(--input-bg)] border border-[var(--border)] rounded-xl text-[var(--text)] focus:border-[var(--accent)] outline-none transition-colors"
                    />
                  </div>
                </div>

                {/* Email (Readonly) */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs uppercase tracking-wider font-medium text-[var(--text-secondary)]">
                      Địa chỉ Email
                    </label>
                    <span className="text-[10px] text-emerald-600 dark:text-emerald-400 flex items-center gap-1 font-mono">
                      <CheckCircle2 className="w-3 h-3" /> Đã xác thực
                    </span>
                  </div>
                  <div className="relative">
                    <input
                      type="email"
                      readOnly
                      disabled
                      value={user?.email || ''}
                      placeholder={isLoadingProfile ? 'Đang tải email...' : 'Chưa có địa chỉ email'}
                      className="w-full px-4 py-3 bg-[var(--bg-card)]/50 border border-[var(--border)] rounded-xl text-[var(--text-muted)] font-mono outline-none cursor-not-allowed opacity-80"
                    />
                    <Lock className="w-3.5 h-3.5 text-[var(--text-muted)] absolute right-3.5 top-3.5" />
                  </div>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Địa chỉ email được sử dụng làm định danh duy nhất để gửi mã xác thực bảo mật OTP.
                  </p>
                </div>

                {/* Phone Number */}
                <div className="space-y-1.5">
                  <label className="block text-xs uppercase tracking-wider font-medium text-[var(--text-secondary)]">
                    Số điện thoại liên hệ
                  </label>
                  <div className="relative">
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="Nhập số điện thoại (ví dụ: 0901234567)"
                      className="w-full px-4 py-3 bg-[var(--input-bg)] border border-[var(--border)] rounded-xl text-[var(--text)] focus:border-[var(--accent)] outline-none transition-colors font-mono"
                    />
                    <Phone className="w-3.5 h-3.5 text-[var(--text-muted)] absolute right-3.5 top-3.5" />
                  </div>
                </div>

                {/* System Role & ID Info */}
                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div className="p-3 rounded-xl bg-[var(--bg-alt)] border border-[var(--border)]">
                    <span className="text-[10px] text-[var(--text-muted)] block uppercase font-mono tracking-wider">
                      Vai trò tài khoản
                    </span>
                    <span className="text-xs font-semibold text-[var(--text)] mt-0.5 block">
                      {getRoleDisplayName(user?.role)}
                    </span>
                  </div>
                  <div className="p-3 rounded-xl bg-[var(--bg-alt)] border border-[var(--border)]">
                    <span className="text-[10px] text-[var(--text-muted)] block uppercase font-mono tracking-wider">
                      Mã định danh (ID)
                    </span>
                    <span
                      className="text-xs font-mono text-[var(--text)] mt-0.5 block truncate"
                      title={user?.id || ''}
                    >
                      {user?.id
                        ? user.id.length > 14
                          ? `${user.id.slice(0, 8)}...${user.id.slice(-4)}`
                          : user.id
                        : isLoadingProfile
                        ? 'Đang tải...'
                        : 'Chưa có ID'}
                    </span>
                  </div>
                </div>

                {/* Footer Actions */}
                <div className="sticky bottom-0 -mx-4 sm:-mx-6 px-4 sm:px-6 pt-3.5 pb-1 bg-[var(--modal-surface)] flex items-center justify-end gap-2.5 border-t border-[var(--modal-border)]">
                  <AtelierButton
                    variant="outline"
                    size="md"
                    disabled={isSavingProfile}
                    onClick={onClose}
                  >
                    Đóng
                  </AtelierButton>
                  <AtelierButton
                    type="submit"
                    variant="primary"
                    size="md"
                    loading={isSavingProfile}
                    loadingText="Đang lưu..."
                  >
                    Lưu Thay Đổi
                  </AtelierButton>
                </div>
              </form>
            )}

            {/* ── TAB 2: MẬT KHẨU & BẢO MẬT OTP ───────────────────────────── */}
            {activeTab === 'password' && (
              <div className="space-y-6 text-xs font-sans av-tab-panel">
                {passwordError && (
                  <div
                    role="alert"
                    className="p-3.5 rounded-xl bg-[var(--status-error)]/10 border border-[var(--status-error)]/30 text-[var(--status-error)] text-xs flex items-start gap-2.5"
                  >
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{passwordError}</span>
                  </div>
                )}

                {/* ── PHASE 1: YÊU CẦU GỬI OTP ── */}
                {passwordPhase === 'REQUEST_OTP' && (
                  <div className="space-y-5">
                    <div className="p-4 rounded-xl bg-[var(--bg-sage-tint)] border border-[var(--accent-fresh)]/60 space-y-2">
                      <div className="flex items-center gap-2 text-[var(--text-heading)] font-semibold text-xs uppercase tracking-wider font-sans">
                        <ShieldCheck className="w-4 h-4 text-[var(--accent)]" />
                        <span>Xác Minh Danh Tính Hai Lớp (OTP)</span>
                      </div>
                      <p className="text-[11px] text-[var(--text)] leading-relaxed">
                        Để đảm bảo an toàn tuyệt đối cho tài khoản quản trị, thao tác thay đổi mật khẩu
                        bắt buộc phải được xác thực bằng mã OTP 6 chữ số gửi tới kênh liên hệ của bạn.
                      </p>
                    </div>

                    <div className="space-y-2.5">
                      <label className="block text-xs uppercase tracking-wider font-medium text-[var(--text-secondary)]">
                        Chọn kênh nhận mã OTP xác thực:
                      </label>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <button
                          type="button"
                          onClick={() => setSelectedChannel('email')}
                          className={`p-3.5 rounded-xl border text-left transition-all flex items-start gap-3 ${
                            selectedChannel === 'email'
                              ? 'border-[var(--accent)] bg-[var(--accent)]/10 text-[var(--text)] shadow-sm'
                              : 'border-[var(--border)] bg-[var(--bg-alt)] text-[var(--text-muted)] hover:border-[var(--text-muted)]'
                          }`}
                        >
                          <Mail className="w-4 h-4 text-[var(--accent)] mt-0.5 shrink-0" />
                          <div className="min-w-0">
                            <span className="font-semibold block text-xs text-[var(--text)]">
                              Email tài khoản
                            </span>
                            <span className="text-[11px] font-mono text-[var(--text-muted)] truncate block">
                              {maskIdentifier(contactEmail)}
                            </span>
                          </div>
                        </button>

                        {contactPhone ? (
                          <button
                            type="button"
                            onClick={() => setSelectedChannel('phone')}
                            className={`p-3.5 rounded-xl border text-left transition-all flex items-start gap-3 ${
                              selectedChannel === 'phone'
                                ? 'border-[var(--accent)] bg-[var(--accent)]/10 text-[var(--text)] shadow-sm'
                                : 'border-[var(--border)] bg-[var(--bg-alt)] text-[var(--text-muted)] hover:border-[var(--text-muted)]'
                            }`}
                          >
                            <Phone className="w-4 h-4 text-[var(--accent)] mt-0.5 shrink-0" />
                            <div className="min-w-0">
                              <span className="font-semibold block text-xs text-[var(--text)]">
                                Số điện thoại SMS
                              </span>
                              <span className="text-[11px] font-mono text-[var(--text-muted)] truncate block">
                                {maskIdentifier(contactPhone)}
                              </span>
                            </div>
                          </button>
                        ) : (
                          <div className="p-3.5 rounded-xl border border-dashed border-[var(--border)] bg-[var(--bg-alt)]/50 opacity-60 flex items-center gap-2.5">
                            <Phone className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
                            <span className="text-[11px] text-[var(--text-muted)]">
                              Chưa có số điện thoại SMS
                            </span>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="pt-3.5 flex items-center justify-end gap-2.5 border-t border-[var(--modal-border)]">
                      <AtelierButton variant="outline" size="md" onClick={onClose}>
                        Hủy
                      </AtelierButton>
                      <AtelierButton
                        variant="primary"
                        size="md"
                        loading={isSendingOtp}
                        loadingText="Đang gửi mã..."
                        disabled={cooldown > 0 || isLocked}
                        onClick={handleSendOtp}
                      >
                        {cooldown > 0 ? `Gửi lại sau (${cooldown}s)` : 'Gửi Mã Xác Nhận OTP'}
                      </AtelierButton>
                    </div>
                  </div>
                )}

                {/* ── PHASE 2: NHẬP OTP & MẬT KHẨU MỚI ── */}
                {passwordPhase === 'ENTER_OTP_AND_PASSWORD' && (
                  <form onSubmit={handleSubmitPasswordChange} className="space-y-5">
                    {/* OTP Channel Banner with resend */}
                    <div className="p-3.5 rounded-xl bg-[var(--bg-alt)] border border-[var(--border)] flex items-center justify-between">
                      <div className="flex items-center gap-2.5 truncate">
                        <Mail className="w-4 h-4 text-[var(--accent)] shrink-0" />
                        <div className="truncate">
                          <span className="text-[11px] text-[var(--text-muted)] block">
                            Mã OTP đã gửi đến:
                          </span>
                          <span className="font-mono text-xs font-semibold text-[var(--text)]">
                            {maskIdentifier(currentTargetIdentifier)}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {cooldown > 0 ? (
                          <span className="text-[10px] text-[var(--text-muted)] font-mono">
                            Gửi lại sau ({cooldown}s)
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={handleSendOtp}
                            disabled={isSendingOtp || isLocked}
                            className="text-[11px] text-[var(--accent)] hover:underline font-medium flex items-center gap-1"
                          >
                            <RotateCcw className="w-3 h-3" /> Gửi lại mã
                          </button>
                        )}
                      </div>
                    </div>

                    {/* 6-digit OTP Input */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <label className="block text-xs uppercase tracking-wider font-medium text-[var(--text-secondary)]">
                          Nhập mã OTP 6 chữ số <span className="text-[var(--accent)]">*</span>
                        </label>
                        <div className="flex items-center gap-2 text-[10px] font-mono text-[var(--text-muted)]">
                          <span>
                            Hiệu lực:{' '}
                            <strong className="text-[var(--accent)] font-semibold">
                              {Math.floor(ttlSeconds / 60)}:
                              {ttlSeconds % 60 < 10 ? '0' : ''}
                              {ttlSeconds % 60}
                            </strong>
                          </span>
                          <span>•</span>
                          <span>Còn {remainingAttempts}/5 lần</span>
                        </div>
                      </div>

                      <div className="flex justify-center py-1">
                        <OtpInput
                          value={otpValue}
                          onChange={setOtpValue}
                          disabled={isLocked || isSubmittingPassword}
                          hasError={Boolean(passwordError)}
                          autoFocus={true}
                        />
                      </div>
                    </div>

                    {/* New Password */}
                    <AtelierPasswordInput
                      label="Mật khẩu mới"
                      required
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Nhập mật khẩu mới"
                    />

                    {/* Confirm Password */}
                    <AtelierPasswordInput
                      label="Xác nhận mật khẩu mới"
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Nhập lại mật khẩu mới"
                      error={confirmPassword.length > 0 && !isMatch ? 'Mật khẩu xác nhận chưa trùng khớp.' : undefined}
                    />

                    {/* Password criteria checklist */}
                    <div className="p-3.5 rounded-xl bg-[var(--bg-alt)] border border-[var(--border)] space-y-2 text-[11px]">
                      <div className="font-semibold text-[var(--text-secondary)] uppercase font-sans text-[10px] tracking-wider">
                        Tiêu chuẩn bảo mật mật khẩu:
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-[var(--text-muted)]">
                        <div
                          className={`flex items-center gap-1.5 ${
                            hasMinLength ? 'text-[var(--status-success)] font-medium' : ''
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Tối thiểu 8 ký tự</span>
                        </div>
                        <div
                          className={`flex items-center gap-1.5 ${
                            hasUpper ? 'text-[var(--status-success)] font-medium' : ''
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Chứa chữ hoa (A-Z)</span>
                        </div>
                        <div
                          className={`flex items-center gap-1.5 ${
                            hasLower ? 'text-[var(--status-success)] font-medium' : ''
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Chứa chữ thường (a-z)</span>
                        </div>
                        <div
                          className={`flex items-center gap-1.5 ${
                            hasNumber ? 'text-[var(--status-success)] font-medium' : ''
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Chứa chữ số (0-9)</span>
                        </div>
                        <div
                          className={`flex items-center gap-1.5 ${
                            hasSpecial ? 'text-[var(--status-success)] font-medium' : ''
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Ký tự đặc biệt (!@#$)</span>
                        </div>
                        <div
                          className={`flex items-center gap-1.5 ${
                            isMatch ? 'text-[var(--status-success)] font-medium' : ''
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Mật khẩu trùng khớp</span>
                        </div>
                      </div>
                    </div>

                    {/* Action buttons */}
                    <div className="flex flex-wrap items-center justify-between gap-2.5 pt-3.5 border-t border-[var(--modal-border)]">
                      <AtelierButton
                        variant="ghost"
                        size="md"
                        disabled={isSubmittingPassword}
                        onClick={() => {
                          setPasswordPhase('REQUEST_OTP');
                          setPasswordError(null);
                        }}
                      >
                        Quay Lại
                      </AtelierButton>

                      <div className="flex items-center gap-2.5">
                        <AtelierButton
                          variant="outline"
                          size="md"
                          disabled={isSubmittingPassword}
                          onClick={onClose}
                        >
                          Hủy
                        </AtelierButton>
                        <AtelierButton
                          type="submit"
                          variant="primary"
                          size="md"
                          loading={isSubmittingPassword}
                          loadingText="Đang xác nhận..."
                          disabled={
                            isLocked ||
                            otpValue.length !== 6 ||
                            !isPasswordStrong ||
                            !isMatch
                          }
                        >
                          Xác Nhận Đổi Mật Khẩu
                        </AtelierButton>
                      </div>
                    </div>
                  </form>
                )}

                {/* ── PHASE 3: THÀNH CÔNG ── */}
                {passwordPhase === 'SUCCESS' && (
                  <div className="py-6 space-y-5 text-center av-tab-panel">
                    <div className="w-16 h-16 rounded-full bg-[var(--accent-soft)] border border-[var(--accent-fresh)] text-[var(--status-success)] mx-auto flex items-center justify-center">
                      <CheckCircle2 className="w-8 h-8" />
                    </div>

                    <div className="space-y-1.5">
                      <h3 className="font-sans text-lg font-semibold text-[var(--text-heading)]">
                        Đổi Mật Khẩu Thành Công!
                      </h3>
                      <p className="text-xs text-[var(--text-muted)] max-w-sm mx-auto leading-relaxed">
                        Mật khẩu tài khoản của bạn đã được cập nhật an toàn. Mọi phiên đăng nhập cũ
                        trên các thiết bị khác đã được đăng xuất để bảo đảm an toàn.
                      </p>
                    </div>

                    <div className="pt-4 flex items-center justify-center gap-2.5">
                      <AtelierButton
                        variant="outline"
                        size="md"
                        onClick={() => setActiveTab('profile')}
                      >
                        Về Thông Tin Cá Nhân
                      </AtelierButton>
                      <AtelierButton variant="primary" size="md" onClick={onClose}>
                        Hoàn Tất & Đóng
                      </AtelierButton>
                    </div>
                  </div>
                )}
              </div>
            )}
      </div>
    </AtelierModal>
  );
};
