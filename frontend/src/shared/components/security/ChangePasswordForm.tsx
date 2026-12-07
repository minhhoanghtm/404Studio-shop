import React, { useState, useEffect } from 'react';
import { Lock, CheckCircle2, ShieldAlert } from 'lucide-react';
import { authApi } from '@/shared/api';
import { useToastStore } from '@/shared/stores/useToastStore';
import { AtelierButton, AtelierPasswordInput } from '@/shared/components/AtelierPrimitives';

export interface ChangePasswordFormProps {
  onSuccess: (message: string) => void;
  onCancel: () => void;
  verifiedOtp?: string;
  userEmailOrPhone?: string;
}

export const ChangePasswordForm: React.FC<ChangePasswordFormProps> = ({
  onSuccess,
  onCancel,
  verifiedOtp,
  userEmailOrPhone,
}) => {
  const { addToast } = useToastStore();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Clear memory on unmount
  useEffect(() => {
    return () => {
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    };
  }, []);

  // Password validation rules
  const hasMinLength = newPassword.length >= 8;
  const hasUpper = /[A-Z]/.test(newPassword);
  const hasLower = /[a-z]/.test(newPassword);
  const hasNumber = /[0-9]/.test(newPassword);
  const hasSpecial = /[^A-Za-z0-9]/.test(newPassword);
  const isMatch = newPassword.length > 0 && newPassword === confirmPassword;

  const isStrong = hasMinLength && hasUpper && hasLower && hasNumber && hasSpecial;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!isStrong) {
      setErrorMessage('Mật khẩu mới chưa đáp ứng đầy đủ tiêu chuẩn bảo mật mạnh.');
      return;
    }

    if (!isMatch) {
      setErrorMessage('Mật khẩu xác nhận không khớp với mật khẩu mới.');
      return;
    }

    setIsSubmitting(true);
    try {
      if (verifiedOtp && userEmailOrPhone) {
        // Reset/update password via OTP-verified endpoint
        await authApi.resetPassword({
          email: userEmailOrPhone.includes('@') ? userEmailOrPhone : undefined,
          phone: !userEmailOrPhone.includes('@') ? userEmailOrPhone : undefined,
          otp: verifiedOtp,
          newPassword,
        });
      } else {
        // Authenticated direct update endpoint
        await authApi.updatePassword({
          currentPassword,
          newPassword,
        });
      }

      const successMsg = 'Mật khẩu đã được cập nhật thành công. Toàn bộ phiên đăng nhập cũ trên các thiết bị khác đã được đăng xuất để bảo đảm an toàn.';
      addToast({
        title: 'Đổi mật khẩu thành công',
        message: successMsg,
        type: 'success',
      });
      onSuccess(successMsg);
    } catch (err: any) {
      const msg = err?.message || 'Không thể đổi mật khẩu. Vui lòng kiểm tra lại mật khẩu hiện tại hoặc thử lại sau.';
      setErrorMessage(msg);
      addToast({
        title: 'Thao tác thất bại',
        message: msg,
        type: 'error',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form
      data-testid="change-password-form"
      onSubmit={handleSubmit}
      className="space-y-5 text-left font-sans"
    >
      <div className="space-y-1">
        <h3 className="font-sans text-sm uppercase tracking-wider text-[var(--text-heading)] font-semibold flex items-center gap-2">
          <Lock className="w-4 h-4 text-[var(--accent)]" />
          <span>Thiết Lập Mật Khẩu Mới</span>
        </h3>
        <p className="text-xs text-[var(--text-muted)]">
          Mật khẩu mới được mã hóa bảo vệ bằng thuật toán bcrypt một chiều và không bao giờ được tiết lộ cho AI.
        </p>
      </div>

      {errorMessage && (
        <div role="alert" className="p-3.5 rounded-xl bg-[var(--status-error)]/10 border border-[var(--status-error)]/30 text-[var(--status-error)] text-xs flex items-start gap-2.5">
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Current password (only when OTP is not already serving as the verification proof) */}
      {!verifiedOtp && (
        <AtelierPasswordInput
          label="Mật khẩu hiện tại"
          required
          value={currentPassword}
          onChange={(e) => setCurrentPassword(e.target.value)}
          placeholder="Nhập mật khẩu hiện tại"
        />
      )}

      {/* New password */}
      <AtelierPasswordInput
        label="Mật khẩu mới"
        required
        value={newPassword}
        onChange={(e) => setNewPassword(e.target.value)}
        placeholder="Tối thiểu 8 ký tự, có chữ hoa, thường, số và ký tự đặc biệt"
      />

      {/* Confirm password */}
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
          Tiêu chuẩn an toàn mật khẩu:
        </div>
        <div className="grid grid-cols-2 gap-2 text-[var(--text-muted)]">
          <div className={`flex items-center gap-1.5 ${hasMinLength ? 'text-[var(--status-success)] font-medium' : ''}`}>
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Tối thiểu 8 ký tự</span>
          </div>
          <div className={`flex items-center gap-1.5 ${hasUpper ? 'text-[var(--status-success)] font-medium' : ''}`}>
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Chứa chữ hoa (A-Z)</span>
          </div>
          <div className={`flex items-center gap-1.5 ${hasLower ? 'text-[var(--status-success)] font-medium' : ''}`}>
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Chứa chữ thường (a-z)</span>
          </div>
          <div className={`flex items-center gap-1.5 ${hasNumber ? 'text-[var(--status-success)] font-medium' : ''}`}>
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Chứa chữ số (0-9)</span>
          </div>
          <div className={`flex items-center gap-1.5 ${hasSpecial ? 'text-[var(--status-success)] font-medium' : ''}`}>
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Ký tự đặc biệt (!@#$)</span>
          </div>
          <div className={`flex items-center gap-1.5 ${isMatch ? 'text-[var(--status-success)] font-medium' : ''}`}>
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Mật khẩu trùng khớp</span>
          </div>
        </div>
      </div>

      {/* Action buttons */}
      <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[var(--modal-border)]">
        <AtelierButton
          variant="outline"
          size="md"
          onClick={onCancel}
          disabled={isSubmitting}
        >
          Hủy
        </AtelierButton>
        <AtelierButton
          type="submit"
          variant="primary"
          size="md"
          loading={isSubmitting}
          loadingText="Đang cập nhật..."
          disabled={!isStrong || !isMatch}
        >
          Xác Nhận Đổi Mật Khẩu
        </AtelierButton>
      </div>
    </form>
  );
};
