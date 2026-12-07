import React from 'react';
import { Clock, RotateCcw } from 'lucide-react';
import { AtelierButton } from '@/shared/components/AtelierPrimitives';

export interface VerificationExpiredStateProps {
  onRestart: () => void;
  message?: string;
  isRestarting?: boolean;
}

export const VerificationExpiredState: React.FC<VerificationExpiredStateProps> = ({
  onRestart,
  message = 'Mã OTP hoặc phiên xác minh đã hết hiệu lực bảo mật (vượt quá thời hạn 5 phút quy định). Vui lòng yêu cầu mã xác minh mới để bảo vệ tài khoản của bạn.',
  isRestarting = false,
}) => {
  return (
    <div
      role="region"
      aria-label="Thông báo phiên xác minh hết hạn"
      className="p-6 rounded-2xl bg-[var(--status-warning)]/10 border border-[var(--status-warning)]/30 text-center space-y-4 font-sans"
    >
      <div className="w-12 h-12 mx-auto rounded-full bg-[var(--status-warning)]/15 border border-[var(--status-warning)]/35 flex items-center justify-center text-[var(--status-warning)]">
        <Clock className="w-6 h-6" />
      </div>

      <div className="space-y-1.5 max-w-md mx-auto">
        <h4 className="font-sans uppercase tracking-wider font-semibold text-sm text-[var(--text-heading)]">
          Phiên Xác Minh Đã Hết Hiệu Lực
        </h4>
        <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
          {message}
        </p>
      </div>

      <div className="pt-2 flex justify-center">
        <AtelierButton
          variant="primary"
          size="md"
          onClick={onRestart}
          loading={isRestarting}
          loadingText="Đang tạo lại..."
          leftIcon={<RotateCcw className="w-3.5 h-3.5" />}
        >
          Yêu Cầu Mã Xác Minh Mới
        </AtelierButton>
      </div>
    </div>
  );
};
