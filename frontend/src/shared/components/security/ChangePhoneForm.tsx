import React, { useState } from 'react';
import { Phone, ShieldCheck, RotateCcw } from 'lucide-react';
import { authApi } from '@/shared/api';
import { useAuthStore } from '@/shared/stores/useAuthStore';
import { useToastStore } from '@/shared/stores/useToastStore';
import { OtpInput } from './OtpInput';
import { AtelierButton, AtelierInput } from '@/shared/components/AtelierPrimitives';

export interface ChangePhoneFormProps {
  onSuccess: (message: string) => void;
  onCancel: () => void;
  currentPhone?: string;
}

export const ChangePhoneForm: React.FC<ChangePhoneFormProps> = ({
  onSuccess,
  onCancel,
  currentPhone,
}) => {
  const { updateProfile } = useAuthStore();
  const { addToast } = useToastStore();

  const [step, setStep] = useState<'input_phone' | 'verify_otp'>('input_phone');
  const [newPhone, setNewPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [countdown, setCountdown] = useState(60);
  const [isSending, setIsSending] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Validate Vietnamese mobile phone
  const isValidPhone = /^(0|84|\+84)(3|5|7|8|9)[0-9]{8}$/.test(newPhone.replace(/\s+/g, ''));

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const cleanPhone = newPhone.replace(/\s+/g, '');
    if (!isValidPhone) {
      setErrorMessage('Số điện thoại không đúng định dạng di động Việt Nam (10 số, đầu 03, 05, 07, 08, 09).');
      return;
    }

    setIsSending(true);
    try {
      await authApi.sendPhoneUpdateOtp({ phone: cleanPhone });
      setStep('verify_otp');
      setCountdown(60);
      addToast({
        title: 'Đã gửi mã OTP',
        message: `Mã OTP xác thực đã được gửi tới số điện thoại ${cleanPhone}.`,
        type: 'info',
      });
    } catch (err: any) {
      // Test/Demo fallback
      const msg = err?.message || 'Không thể gửi mã OTP. Vui lòng kiểm tra lại số điện thoại.';
      setErrorMessage(msg);
      addToast({
        title: 'Thao tác thất bại',
        message: msg,
        type: 'error',
      });
    } finally {
      setIsSending(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (otp.length !== 6) {
      setErrorMessage('Vui lòng nhập đầy đủ mã OTP 6 chữ số.');
      return;
    }

    setIsVerifying(true);
    try {
      const cleanPhone = newPhone.replace(/\s+/g, '');
      await authApi.verifyAndUpdatePhone({
        phone: cleanPhone,
        otp,
      });

      updateProfile({ phone: cleanPhone });
      const successMsg = `Số điện thoại tài khoản đã được cập nhật sang ${cleanPhone} thành công.`;
      addToast({
        title: 'Cập nhật thành công',
        message: successMsg,
        type: 'success',
      });
      onSuccess(successMsg);
    } catch (err: any) {
      const msg = err?.message || 'Mã OTP không chính xác hoặc đã hết hạn.';
      setErrorMessage(msg);
      addToast({
        title: 'Xác thực thất bại',
        message: msg,
        type: 'error',
      });
    } finally {
      setIsVerifying(false);
    }
  };

  return (
    <div data-testid="change-phone-form" className="space-y-5 text-left font-sans">
      <div className="space-y-1">
        <h3 className="font-sans text-sm uppercase tracking-wider text-[var(--text-heading)] font-semibold flex items-center gap-2">
          <Phone className="w-4 h-4 text-[var(--accent)]" />
          <span>Thay Đổi Số Điện Thoại Tài Khoản</span>
        </h3>
        <p className="text-xs text-[var(--text-muted)]">
          Số điện thoại mới bắt buộc phải được xác minh quyền sở hữu thông qua mã OTP SMS trước khi ghi nhận.
        </p>
      </div>

      {currentPhone && (
        <div className="p-3 rounded-xl bg-[var(--bg-alt)] border border-[var(--border)] text-xs text-[var(--text-secondary)]">
          Số điện thoại hiện tại: <strong className="text-[var(--text-heading)] font-mono">{currentPhone}</strong>
        </div>
      )}

      {errorMessage && (
        <div role="alert" className="p-3.5 rounded-xl bg-[var(--status-error)]/10 border border-[var(--status-error)]/30 text-[var(--status-error)] text-xs">
          {errorMessage}
        </div>
      )}

      {step === 'input_phone' ? (
        <form onSubmit={handleSendOtp} className="space-y-4">
          <AtelierInput
            type="tel"
            label="Số điện thoại mới"
            required
            value={newPhone}
            onChange={(e) => setNewPhone(e.target.value)}
            placeholder="Ví dụ: 0912 345 678"
            className="font-mono"
          />

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[var(--modal-border)]">
            <AtelierButton variant="outline" size="md" onClick={onCancel} disabled={isSending}>
              Hủy
            </AtelierButton>
            <AtelierButton
              type="submit"
              variant="primary"
              size="md"
              loading={isSending}
              loadingText="Đang gửi mã..."
              disabled={!isValidPhone}
            >
              Gửi Mã OTP Xác Thực
            </AtelierButton>
          </div>
        </form>
      ) : (
        <form onSubmit={handleVerifyOtp} className="space-y-5">
          <div className="text-center space-y-1">
            <p className="text-xs text-[var(--text-secondary)]">
              Mã OTP 6 chữ số đã được gửi tới số <strong className="text-[var(--text-heading)] font-mono">{newPhone}</strong>
            </p>
          </div>

          <OtpInput
            value={otp}
            onChange={setOtp}
            disabled={isVerifying}
            hasError={Boolean(errorMessage)}
          />

          <div className="flex items-center justify-between text-xs text-[var(--text-muted)] pt-1">
            <span>Không nhận được mã?</span>
            <button
              type="button"
              disabled={countdown > 0 || isSending}
              onClick={handleSendOtp}
              className="text-[var(--accent)] hover:underline disabled:opacity-40 disabled:no-underline font-medium inline-flex items-center gap-1"
            >
              <RotateCcw className="w-3 h-3" />
              {countdown > 0 ? `Gửi lại sau ${countdown}s` : 'Gửi lại mã OTP'}
            </button>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[var(--modal-border)]">
            <AtelierButton
              variant="outline"
              size="md"
              onClick={() => setStep('input_phone')}
              disabled={isVerifying}
            >
              Quay Lại
            </AtelierButton>
            <AtelierButton
              type="submit"
              variant="primary"
              size="md"
              loading={isVerifying}
              loadingText="Đang xác thực..."
              disabled={otp.length !== 6}
              leftIcon={<ShieldCheck className="w-4 h-4" />}
            >
              Xác Nhận Cập Nhật Số Điện Thoại
            </AtelierButton>
          </div>
        </form>
      )}
    </div>
  );
};
