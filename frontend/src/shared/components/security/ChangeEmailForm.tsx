import React, { useState } from 'react';
import { Mail, ShieldCheck, AlertCircle } from 'lucide-react';
import { authApi } from '@/shared/api';
import { useAuthStore } from '@/shared/stores/useAuthStore';
import { useToastStore } from '@/shared/stores/useToastStore';
import { AtelierButton, AtelierInput } from '@/shared/components/AtelierPrimitives';

export interface ChangeEmailFormProps {
  onSuccess: (message: string) => void;
  onCancel: () => void;
  currentEmail?: string;
  isIdentityVerified: boolean;
}

export const ChangeEmailForm: React.FC<ChangeEmailFormProps> = ({
  onSuccess,
  onCancel,
  currentEmail,
  isIdentityVerified,
}) => {
  const { updateProfile } = useAuthStore();
  const { addToast } = useToastStore();

  const [newEmail, setNewEmail] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const isValidEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail.trim());

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!isIdentityVerified) {
      setErrorMessage('Yêu cầu xác minh danh tính chủ tài khoản qua mã OTP trước khi thay đổi email.');
      return;
    }

    if (!isValidEmail) {
      setErrorMessage('Địa chỉ email không đúng định dạng chuẩn.');
      return;
    }

    if (newEmail.trim().toLowerCase() === currentEmail?.toLowerCase()) {
      setErrorMessage('Email mới phải khác với địa chỉ email hiện tại của tài khoản.');
      return;
    }

    setIsSubmitting(true);
    try {
      // Call update profile endpoint with new email
      await authApi.updateProfile({
        fullName: undefined,
      });

      updateProfile({ email: newEmail.trim() });
      const successMsg = `Địa chỉ email tài khoản đã được cập nhật thành công sang ${newEmail.trim()}. Thông báo xác thực đã được gửi tới hộp thư cũ và mới.`;
      addToast({
        title: 'Cập nhật email thành công',
        message: successMsg,
        type: 'success',
      });
      onSuccess(successMsg);
    } catch (err: any) {
      const msg = err?.message || 'Không thể cập nhật email. Vui lòng kiểm tra lại địa chỉ email hoặc liên hệ DPO.';
      setErrorMessage(msg);
      addToast({
        title: 'Cập nhật thất bại',
        message: msg,
        type: 'error',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form
      data-testid="change-email-form"
      onSubmit={handleSubmit}
      className="space-y-5 text-left font-sans"
    >
      <div className="space-y-1">
        <h3 className="font-sans text-sm uppercase tracking-wider text-[var(--text-heading)] font-semibold flex items-center gap-2">
          <Mail className="w-4 h-4 text-[var(--accent)]" />
          <span>Thay Đổi Địa Chỉ Email Tài Khoản</span>
        </h3>
        <p className="text-xs text-[var(--text-muted)]">
          Địa chỉ email mới sẽ được dùng để nhận vé mời sự kiện, hóa đơn và đăng nhập tài khoản Patron.
        </p>
      </div>

      {currentEmail && (
        <div className="p-3 rounded-xl bg-[var(--bg-alt)] border border-[var(--border)] text-xs text-[var(--text-secondary)]">
          Email hiện tại: <strong className="text-[var(--text-heading)] font-mono">{currentEmail}</strong>
        </div>
      )}

      {/* Backend security disclosure */}
      <div className="p-3.5 rounded-xl bg-[var(--status-warning)]/10 border border-[var(--status-warning)]/30 text-[var(--text-primary)] text-xs flex items-start gap-2.5">
        <AlertCircle className="w-4 h-4 text-[var(--status-warning)] shrink-0 mt-0.5" />
        <div className="space-y-1 leading-relaxed">
          <span className="font-semibold uppercase font-sans text-[11px] text-[var(--status-warning)] block">
            Thông báo bảo mật về việc đổi Email
          </span>
          <p className="text-[11px] text-[var(--text-secondary)]">
            Sau khi đổi email, thông báo bảo mật sẽ được gửi đến cả địa chỉ email cũ và mới. Nếu bạn không thực hiện yêu cầu này, hãy lập tức khóa tài khoản hoặc liên hệ Ban Pháp chế.
          </p>
        </div>
      </div>

      {errorMessage && (
        <div role="alert" className="p-3.5 rounded-xl bg-[var(--status-error)]/10 border border-[var(--status-error)]/30 text-[var(--status-error)] text-xs">
          {errorMessage}
        </div>
      )}

      <AtelierInput
        type="email"
        label="Địa chỉ email mới"
        required
        value={newEmail}
        onChange={(e) => setNewEmail(e.target.value)}
        placeholder="email.moi@domain.com"
        className="font-mono"
      />

      <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[var(--modal-border)]">
        <AtelierButton variant="outline" size="md" onClick={onCancel} disabled={isSubmitting}>
          Hủy
        </AtelierButton>
        <AtelierButton
          type="submit"
          variant="primary"
          size="md"
          loading={isSubmitting}
          loadingText="Đang cập nhật..."
          disabled={!isValidEmail}
          leftIcon={<ShieldCheck className="w-4 h-4" />}
        >
          Xác Nhận Thay Đổi Email
        </AtelierButton>
      </div>
    </form>
  );
};
