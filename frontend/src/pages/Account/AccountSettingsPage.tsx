import React, { useEffect, useState } from 'react';
import { api } from '../../shared/api/client';
import { AccountLayout } from './AccountLayout';
import { useAuthStore } from '../../shared/stores/useAuthStore';
import { useToastStore } from '../../shared/stores/useToastStore';
import { ShieldCheck, UserCheck, Bell, Lock, Phone, Mail, KeyRound, Trash2 } from 'lucide-react';
import { SecurityVerificationModal, SensitiveActionType } from '../../shared/components/security/SecurityVerificationModal';
import { trackingApi } from '../../shared/api';
import { getOrCreateAnonymousId } from '../../shared/consent/ConsentStorage';
import { clearLocalBehaviorSignals } from '../../shared/tracking/useBehaviorTracking';

export const AccountSettingsPage: React.FC = () => {
  const { user, updateProfile } = useAuthStore();
  const { addToast } = useToastStore();

  const [name, setName] = useState(user?.name || '');
  const [newsletterSubscribed, setNewsletterSubscribed] = useState(true);
  const [saleReminders, setSaleReminders] = useState<Array<{ _id: string; name: string; startAt: string }>>([]);
  useEffect(() => {
    let active = true;
    api.get<{ data: Array<{ _id: string; name: string; startAt: string }> }>('/sales/reminders')
      .then(({ data }) => { if (active) setSaleReminders(data); }).catch(() => {});
    return () => { active = false; };
  }, []);
  const [clearingRecData, setClearingRecData] = useState(false);

  const handleClearRecommendationData = async () => {
    setClearingRecData(true);
    try {
      const { anonymousId, anonymousToken } = getOrCreateAnonymousId();
      await Promise.allSettled([
        trackingApi.clearMyData(anonymousId, anonymousToken),
      ]);
      clearLocalBehaviorSignals();
      addToast({
        type: 'success',
        title: 'Đã xóa dữ liệu gợi ý',
        message: 'Hồ sơ sở thích và lịch sử gợi ý cá nhân hóa của bạn đã được đặt lại.',
      });
    } catch {
      clearLocalBehaviorSignals();
      addToast({
        type: 'info',
        title: 'Đã đặt lại dữ liệu cục bộ',
        message: 'Lịch sử gợi ý trên trình duyệt đã được xóa.',
      });
    } finally {
      setClearingRecData(false);
    }
  };

  // Security Modal state
  const [securityModalOpen, setSecurityModalOpen] = useState(false);
  const [activeActionType, setActiveActionType] = useState<SensitiveActionType>('PASSWORD_CHANGE');

  const handleOpenSecurityModal = (actionType: SensitiveActionType) => {
    setActiveActionType(actionType);
    setSecurityModalOpen(true);
  };

  const handleProfileSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    updateProfile({ name });
    addToast({
      type: 'success',
      title: 'Đã cập nhật hồ sơ',
      message: 'Thông tin cá nhân của quý khách đã được lưu thành công.',
    });
  };

  return (
    <AccountLayout>
      <div className="space-y-12">
        {saleReminders.length > 0 && <section aria-labelledby="account-sale-reminders" className="rounded-xl border border-[var(--border)] p-4">
          <h2 id="account-sale-reminders" className="font-serif text-2xl">Lịch nhắc sale</h2>
          <ul className="mt-2 space-y-2 text-sm">{saleReminders.map((entry) => <li key={entry._id}>
            <strong>{entry.name}</strong> · <time dateTime={entry.startAt}>{new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh' }).format(Date.parse(entry.startAt))}</time>
          </li>)}</ul>
        </section>}
        <div>
          <span className="text-[10px] font-mono uppercase tracking-ultra text-[var(--accent)]">
            CÀI ĐẶT BẢO MẬT & HỒ SƠ
          </span>
          <h1 className="font-display text-2xl sm:text-3xl text-[var(--text)] tracking-wide">
            Cài Đặt Tài Khoản Patron
          </h1>
          <p className="text-xs text-[var(--text-muted)] font-sans mt-0.5">
            Cập nhật thông tin định danh thành viên, phương thức bảo mật hai lớp OTP và kênh nhận thư mời Runway riêng.
          </p>
        </div>

        {/* Profile Details Form */}
        <div className="p-8 rounded-2xl bg-[var(--surface)] border border-[var(--border)] shadow-sm space-y-6">
          <div className="flex items-center gap-2 border-b border-[var(--border)] pb-4">
            <UserCheck className="w-4 h-4 text-[var(--accent)]" />
            <h3 className="font-display text-lg text-[var(--text)]">Thông Tin Định Danh</h3>
          </div>

          <form onSubmit={handleProfileSubmit} className="space-y-4 text-xs font-sans max-w-xl">
            <div>
              <label className="block text-[var(--text-muted)] mb-1.5">Họ và tên quý khách</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-4 py-3 bg-[var(--bg-alt)] border border-[var(--border)] rounded-lg text-[var(--text)] focus:border-[var(--accent)] outline-none"
              />
            </div>

            <div className="pt-2">
              <button
                type="submit"
                className="px-6 py-3 bg-[var(--accent)] hover:bg-[var(--color-accent-hover)] text-[var(--accent-contrast)] font-semibold uppercase tracking-wider rounded-lg transition-colors text-xs"
              >
                Lưu thay đổi họ tên
              </button>
            </div>
          </form>
        </div>

        {/* Sensitive Information Security Management (OTP Protected) */}
        <div className="p-8 rounded-2xl bg-[var(--surface)] border border-[var(--border)] shadow-sm space-y-6">
          <div className="flex items-center gap-2 border-b border-[var(--border)] pb-4">
            <ShieldCheck className="w-4 h-4 text-[var(--accent)]" />
            <h3 className="font-display text-lg text-[var(--text)]">Thông Tin Liên Hệ & Xác Thực Nhạy Cảm</h3>
          </div>
          <p className="text-xs text-[var(--text-muted)] font-sans">
            Theo tiêu chuẩn an ninh thông tin, việc thay đổi email, số điện thoại hoặc mật khẩu bắt buộc phải xác minh quyền sở hữu qua mã OTP gửi tới kênh tin cậy của bạn.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-w-2xl text-xs font-sans">
            {/* Email Card */}
            <div className="p-5 rounded-xl bg-[var(--bg-alt)] border border-[var(--border)] space-y-3">
              <div className="flex items-center gap-2 text-[var(--text)]">
                <Mail className="w-4 h-4 text-[var(--accent)]" />
                <span className="font-medium">Email Tài Khoản</span>
              </div>
              <div className="font-mono text-[var(--text)] text-xs truncate">
                {user?.email || 'Chưa thiết lập'}
              </div>
              <button
                type="button"
                onClick={() => handleOpenSecurityModal('EMAIL_CHANGE')}
                className="w-full py-2.5 px-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--accent)] text-[var(--text)] hover:text-[var(--accent)] transition-colors font-medium uppercase tracking-wider text-[11px]"
              >
                Yêu cầu đổi email
              </button>
            </div>

            {/* Phone Card */}
            <div className="p-5 rounded-xl bg-[var(--bg-alt)] border border-[var(--border)] space-y-3">
              <div className="flex items-center gap-2 text-[var(--text)]">
                <Phone className="w-4 h-4 text-[var(--accent)]" />
                <span className="font-medium">Số Điện Thoại Xác Thực</span>
              </div>
              <div className="font-mono text-[var(--text)] text-xs">
                {user?.phone || 'Chưa thiết lập'}
              </div>
              <button
                type="button"
                onClick={() => handleOpenSecurityModal('PHONE_CHANGE')}
                className="w-full py-2.5 px-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--accent)] text-[var(--text)] hover:text-[var(--accent)] transition-colors font-medium uppercase tracking-wider text-[11px]"
              >
                Cập nhật số điện thoại (OTP)
              </button>
            </div>
          </div>
        </div>

        {/* Password Security Management (OTP Protected) */}
        <div className="p-8 rounded-2xl bg-[var(--surface)] border border-[var(--border)] shadow-sm space-y-6">
          <div className="flex items-center gap-2 border-b border-[var(--border)] pb-4">
            <Lock className="w-4 h-4 text-[var(--accent)]" />
            <h3 className="font-display text-lg text-[var(--text)]">Bảo Mật Mật Khẩu</h3>
          </div>
          <p className="text-xs text-[var(--text-muted)] font-sans max-w-xl">
            Để bảo vệ tài khoản khỏi truy cập trái phép, thao tác đổi mật khẩu yêu cầu xác minh hai lớp bằng mã OTP trước khi thiết lập mật khẩu mới.
          </p>

          <div>
            <button
              type="button"
              onClick={() => handleOpenSecurityModal('PASSWORD_CHANGE')}
              className="inline-flex items-center gap-2 px-6 py-3.5 bg-[var(--accent)] hover:bg-[var(--color-accent-hover)] text-[var(--accent-contrast)] font-semibold uppercase tracking-wider rounded-lg transition-colors text-xs shadow-md"
            >
              <KeyRound className="w-4 h-4" />
              <span>Xác Minh OTP Để Đổi Mật Khẩu</span>
            </button>
          </div>
        </div>

        {/* Notifications & Gazette */}
        <div className="p-8 rounded-2xl bg-[var(--surface)] border border-[var(--border)] shadow-sm space-y-6">
          <div className="flex items-center gap-2 border-b border-[var(--border)] pb-4">
            <Bell className="w-4 h-4 text-[var(--accent)]" />
            <h3 className="font-display text-lg text-[var(--text)]">Quyền Riêng Tư & Thư Mời Salon</h3>
          </div>

          <label className="flex items-center gap-3 cursor-pointer select-none text-xs font-sans text-[var(--text-muted)]">
            <input
              type="checkbox"
              checked={newsletterSubscribed}
              onChange={(e) => setNewsletterSubscribed(e.target.checked)}
              className="w-4 h-4 rounded text-[var(--accent)] accent-[var(--accent)]"
            />
            <span className="text-[var(--text)]">
              Tiếp nhận thư mời riêng tham dự các buổi diễn Runway Paris & Tokyo, bản tin khảo luận nội bộ và thông báo bộ sưu tập giới hạn.
            </span>
          </label>

          <div className="pt-4 border-t border-[var(--border)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-medium text-[var(--text)]">Dữ liệu gợi ý sản phẩm</p>
              <p className="text-xs text-[var(--text-muted)]">
                Xóa toàn bộ lịch sử xem, tìm kiếm và hồ sơ sở thích dùng để cá nhân hóa gợi ý sản phẩm.
              </p>
            </div>
            <button
              type="button"
              onClick={handleClearRecommendationData}
              disabled={clearingRecData}
              data-testid="clear-recommendation-data-btn"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-rose-500/40 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 transition-colors text-xs font-medium uppercase tracking-wider shrink-0 disabled:opacity-50"
            >
              <Trash2 className="w-4 h-4" />
              <span>{clearingRecData ? 'Đang xóa...' : 'Xóa dữ liệu gợi ý'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Security Verification Modal */}
      <SecurityVerificationModal
        isOpen={securityModalOpen}
        onClose={() => setSecurityModalOpen(false)}
        actionType={activeActionType}
        initialIdentifier={user?.email || user?.phone || undefined}
      />
    </AccountLayout>
  );
};
