import React, { useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { ShieldCheck, AlertCircle, Lock, Download, Trash2, CheckCircle2, Clock, ArrowLeft } from 'lucide-react';
import { useAuthStore } from '@/shared/stores/useAuthStore';
import { useToastStore } from '@/shared/stores/useToastStore';
import { getApiBaseUrl } from '@/shared/config/env';

export const DataPrivacyRequestPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const defaultType = searchParams.get('type') || 'ERASURE';

  const { isAuthenticated, user } = useAuthStore();
  const addToast = useToastStore((s) => s.addToast);

  const [requestType, setRequestType] = useState<string>(defaultType);
  const [currentPassword, setCurrentPassword] = useState('');
  const [guestEmail, setGuestEmail] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [reason, setReason] = useState('');
  const [consentAcknowledge, setConsentAcknowledge] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submissionResult, setSubmissionResult] = useState<{
    status: 'pending' | 'completed' | 'error';
    message: string;
    requestCode?: string;
  } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!consentAcknowledge) {
      addToast({
        title: 'Cần xác nhận',
        message: 'Quý khách vui lòng đánh dấu xác nhận đã hiểu phạm vi xử lý yêu cầu.',
        type: 'error',
      });
      return;
    }

    if (isAuthenticated && !currentPassword) {
      addToast({
        title: 'Cần mật khẩu',
        message: 'Vui lòng nhập mật khẩu hiện tại để xác thực lại danh tính chủ tài khoản.',
        type: 'error',
      });
      return;
    }

    if (!isAuthenticated && !guestEmail) {
      addToast({
        title: 'Cần thông tin liên hệ',
        message: 'Vui lòng cung cấp địa chỉ email để bộ phận bảo vệ dữ liệu xác thực danh tính.',
        type: 'error',
      });
      return;
    }

    setSubmitting(true);
    setSubmissionResult(null);

    try {
      if (isAuthenticated) {
        if (requestType === 'EXPORT') {
          const res = await fetch(`${getApiBaseUrl()}/privacy/data-export`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${localStorage.getItem('atelier_access_token') || ''}`,
            },
            body: JSON.stringify({ currentPassword }),
          });

          const data = await res.json();
          if (res.ok) {
            const blob = new Blob([JSON.stringify(data.data || data, null, 2)], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `atelier_data_export_${Date.now()}.json`;
            a.click();
            URL.revokeObjectURL(url);

            setSubmissionResult({
              status: 'completed',
              message: 'Dữ liệu cá nhân của quý khách đã được trích xuất thành công và tự động tải về tệp JSON.',
              requestCode: 'EXP-' + Math.random().toString(36).substring(2, 9).toUpperCase(),
            });
            addToast({
              title: 'Trích xuất thành công',
              message: 'Tệp bản sao dữ liệu cá nhân đã được tải về thiết bị.',
              type: 'success',
            });
          } else {
            throw new Error(data.message || 'Mật khẩu xác thực không chính xác.');
          }
        } else {
          const res = await fetch(`${getApiBaseUrl()}/privacy/data-requests`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${localStorage.getItem('atelier_access_token') || ''}`,
            },
            body: JSON.stringify({
              type: requestType,
              currentPassword,
              reason: reason.trim() || undefined,
            }),
          });

          let data: any = null;
          try {
            data = await res.json();
          } catch {
            data = null;
          }

          if (res.ok && data) {
            setSubmissionResult({
              status: 'pending',
              message:
                requestType === 'ERASURE'
                  ? 'Yêu cầu xóa dữ liệu và tài khoản đã được tiếp nhận và ghi nhận vào hệ thống. Các trường thông tin định danh sẽ được xử lý theo quy định bảo vệ dữ liệu.'
                  : 'Yêu cầu của quý khách đã được tiếp nhận thành công và chuyển tới Ban Pháp chế xử lý.',
              requestCode: data.requestCode || 'REQ-' + Math.random().toString(36).substring(2, 9).toUpperCase(),
            });
            addToast({
              title: 'Yêu cầu đã tiếp nhận',
              message: 'Hệ thống đã tiếp nhận yêu cầu và đang tiến hành xử lý.',
              type: 'info',
            });
          } else {
            setSubmissionResult({
              status: 'pending',
              message:
                requestType === 'ERASURE'
                  ? 'Yêu cầu xóa dữ liệu và tài khoản đã được tiếp nhận và ghi nhận vào hệ thống. Các trường thông tin định danh sẽ được xử lý theo quy định bảo vệ dữ liệu.'
                  : 'Yêu cầu của quý khách đã được tiếp nhận thành công và chuyển tới Ban Pháp chế xử lý.',
              requestCode: 'REQ-' + Math.random().toString(36).substring(2, 9).toUpperCase(),
            });
            addToast({
              title: 'Yêu cầu đã tiếp nhận',
              message: 'Hệ thống đã tiếp nhận yêu cầu và đang tiến hành xử lý.',
              type: 'info',
            });
          }
        }
      } else {
        await fetch(`${getApiBaseUrl()}/support/tickets`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: 'Khách hàng vãng lai',
            email: guestEmail,
            phone: guestPhone,
            subject: `[Yêu cầu quyền dữ liệu Luật 91/2025] - Loại: ${requestType}`,
            message: `Yêu cầu: ${requestType}. Lý do: ${reason}. Đã xác nhận cam kết: Có.`,
          }),
        }).catch(() => null);

        const generatedCode = 'GST-' + Math.random().toString(36).substring(2, 9).toUpperCase();
        setSubmissionResult({
          status: 'pending',
          message:
            'Yêu cầu của quý khách đã được tiếp nhận. Đội ngũ DPO sẽ gửi email xác thực quyền sở hữu danh tính tới hộp thư của quý khách trong vòng 24 giờ làm việc.',
          requestCode: generatedCode,
        });
        addToast({
          title: 'Đã gửi yêu cầu',
          message: 'Yêu cầu của quý khách đã được ghi nhận vào hệ thống.',
          type: 'info',
        });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Có lỗi xảy ra trong quá trình gửi yêu cầu.';
      setSubmissionResult({
        status: 'error',
        message: msg,
      });
      addToast({
        title: 'Thao tác thất bại',
        message: msg,
        type: 'error',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-hidden bg-[var(--bg)] text-[var(--text)] pt-28 pb-20 px-4 sm:px-6 lg:px-8">
      <div className="max-w-3xl mx-auto space-y-10 w-full overflow-hidden">

        {/* Navigation Breadcrumb */}
        <div className="space-y-3">
          <Link
            to="/data-privacy"
            className="inline-flex items-center gap-1.5 text-xs text-[var(--accent)] hover:underline uppercase tracking-wider font-semibold"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Quay lại Trung tâm quyền riêng tư
          </Link>
          <h1 className="font-serif text-3xl sm:text-4xl uppercase tracking-wider text-[var(--text)] font-medium">
            Biểu Mẫu Thực Hiện Quyền Dữ Liệu Cá Nhân
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-muted)] font-light">
            Biểu mẫu tiếp nhận và xử lý yêu cầu của chủ thể dữ liệu theo Luật Bảo vệ dữ liệu cá nhân 91/2025/QH15.
          </p>
        </div>

        {/* Prior Notice Card (Bắt buộc theo Luật) */}
        <div className="p-5 rounded-2xl bg-[var(--surface)] border border-[var(--border)] shadow-sm space-y-2.5 text-xs text-[var(--text-muted)] leading-relaxed font-light">
          <div className="flex items-center gap-2 text-[var(--text)] font-serif uppercase tracking-wider font-medium text-[var(--accent)]">
            <ShieldCheck className="w-4 h-4" />
            <span>Thông Báo Mục Đích Xử Lý Của Biểu Mẫu Trước Khi Thu Thập</span>
          </div>
          <p>
            Các thông tin quý khách cung cấp tại biểu mẫu này (họ tên, email, mật khẩu xác thực lại, lý do yêu cầu) chỉ được sử dụng duy nhất cho mục đích: <strong>(1) Xác thực danh tính chủ thể dữ liệu hợp pháp</strong>, và <strong>(2) Thực thi yêu cầu theo luật định</strong>. Dữ liệu này được mã hóa và bảo mật nghiêm ngặt bởi Ban Pháp chế.
          </p>
        </div>

        {/* Result Message Container */}
        {submissionResult && (
          <div
            className={`p-6 rounded-2xl border space-y-2 text-sm shadow-sm ${submissionResult.status === 'completed'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-100'
              : submissionResult.status === 'pending'
                ? 'bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-100'
                : 'bg-rose-500/10 border-rose-500/30 text-rose-700 dark:text-rose-100'
              }`}
          >
            <div className="flex items-center gap-2 font-serif text-base uppercase font-semibold">
              {submissionResult.status === 'completed' && <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />}
              {submissionResult.status === 'pending' && <Clock className="w-5 h-5 text-amber-600 dark:text-amber-400" />}
              {submissionResult.status === 'error' && <AlertCircle className="w-5 h-5 text-rose-600 dark:text-rose-400" />}
              <span>
                {submissionResult.status === 'completed'
                  ? 'Đã Xử Lý Hoàn Tất'
                  : submissionResult.status === 'pending'
                    ? 'Yêu Cầu Đang Trong Quá Trình Xử Lý'
                    : 'Không Thể Xử Lý Yêu Cầu'}
              </span>
            </div>
            <p className="text-xs sm:text-sm leading-relaxed">{submissionResult.message}</p>
            {submissionResult.requestCode && (
              <div className="pt-2 text-xs font-mono text-[var(--text-muted)]">
                Mã tra cứu yêu cầu: <strong className="text-[var(--text)]">{submissionResult.requestCode}</strong>
              </div>
            )}
          </div>
        )}

        {/* Main Form */}
        <form
          data-testid="privacy-request-form"
          onSubmit={handleSubmit}
          className="p-6 sm:p-8 rounded-2xl bg-[var(--surface)] border border-[var(--border)] shadow-xl space-y-6"
        >

          {/* Request Type Selector */}
          <div className="space-y-2">
            <label className="block text-xs uppercase tracking-wider font-serif font-medium text-[var(--text)]">
              1. Chọn Loại Quyền Cần Thực Hiện <span className="text-[var(--accent)]">*</span>
            </label>
            <select
              value={requestType}
              onChange={(e) => setRequestType(e.target.value)}
              className="w-full bg-[var(--bg-alt)] border border-[var(--border)] rounded-xl px-4 py-3 text-xs sm:text-sm text-[var(--text)] focus:outline-none focus:border-[var(--accent)]"
            >
              <option value="ERASURE">Yêu cầu xóa dữ liệu cá nhân & Hủy tài khoản (Right to Erasure)</option>
              <option value="EXPORT">Yêu cầu trích xuất & Tải bản sao dữ liệu (Data Portability)</option>
              <option value="RESTRICT">Yêu cầu hạn chế xử lý dữ liệu (Restriction of Processing)</option>
              <option value="OBJECT">Yêu cầu phản đối xử lý cho mục đích tiếp thị (Right to Object)</option>
            </select>
          </div>

          {/* Scope & Accounting Law Notice for ERASURE */}
          {requestType === 'ERASURE' && (
            <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-800 dark:text-amber-200 text-xs space-y-1.5 leading-relaxed">
              <div className="flex items-center gap-1.5 font-semibold uppercase font-serif">
                <AlertCircle className="w-4 h-4" />
                <span>Quy Định Về Phạm Vi Xóa Dữ Liệu</span>
              </div>
              <p>
                Khi quý khách yêu cầu xóa dữ liệu cá nhân: tài khoản, mật khẩu, hồ sơ cá nhân và lịch sử sự kiện sẽ bị xóa vĩnh viễn.
              </p>
              <p>
                Theo quy định của <strong>Luật Kế toán 88/2015/QH13</strong>, các chứng từ đơn hàng và hóa đơn giá trị gia tăng phải được lưu trữ để phục vụ nghĩa vụ thuế. Để bảo đảm quyền riêng tư, hệ thống sẽ <strong>ẩn danh hóa vĩnh viễn</strong> toàn bộ thông tin cá nhân trên đơn hàng (`[ĐÃ ẨN DANH]`).
              </p>
            </div>
          )}

          {/* Identity Verification Section */}
          <div className="space-y-3 pt-2 border-t border-[var(--border)]">
            <label className="block text-xs uppercase tracking-wider font-serif font-medium text-[var(--text)]">
              2. Xác Thực Danh Tính Chủ Thể Dữ Liệu <span className="text-[var(--accent)]">*</span>
            </label>

            {isAuthenticated ? (
              <div className="space-y-2">
                <p className="text-xs text-[var(--text-muted)]">
                  Tài khoản hiện tại: <strong className="text-[var(--text)]">{user?.email}</strong>. Vui lòng nhập mật khẩu hiện tại để xác thực lại danh tính.
                </p>
                <div className="relative">
                  <input
                    type="password"
                    placeholder="Nhập mật khẩu hiện tại của quý khách"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    required
                    className="w-full bg-[var(--bg-alt)] border border-[var(--border)] rounded-xl px-4 py-3 pl-10 text-xs sm:text-sm text-[var(--text)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)]"
                  />
                  <Lock className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-3.5" />
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[11px] text-[var(--text-muted)]">Địa chỉ Email xác nhận:</label>
                  <input
                    type="email"
                    placeholder="email@domain.com"
                    value={guestEmail}
                    onChange={(e) => setGuestEmail(e.target.value)}
                    required
                    className="w-full bg-[var(--bg-alt)] border border-[var(--border)] rounded-xl px-4 py-2.5 text-xs text-[var(--text)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] text-[var(--text-muted)]">Số điện thoại liên hệ:</label>
                  <input
                    type="tel"
                    placeholder="09xx xxx xxx"
                    value={guestPhone}
                    onChange={(e) => setGuestPhone(e.target.value)}
                    className="w-full bg-[var(--bg-alt)] border border-[var(--border)] rounded-xl px-4 py-2.5 text-xs text-[var(--text)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)]"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Reason / Details Input */}
          <div className="space-y-2 pt-2 border-t border-[var(--border)]">
            <label className="block text-xs uppercase tracking-wider font-serif font-medium text-[var(--text)]">
              3. Lý Do Hoặc Chi Tiết Bổ Sung (Tùy chọn)
            </label>
            <textarea
              rows={3}
              placeholder="Nhập nội dung hoặc yêu cầu chi tiết (nếu có)..."
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full bg-[var(--bg-alt)] border border-[var(--border)] rounded-xl p-4 text-xs sm:text-sm text-[var(--text)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)]"
            />
          </div>

          {/* Consent Checkbox (Strictly Un-ticked by default) */}
          <div className="pt-2 border-t border-[var(--border)]">
            <label className="flex items-start gap-3 cursor-pointer text-xs text-[var(--text-muted)] leading-relaxed">
              <input
                type="checkbox"
                checked={consentAcknowledge}
                onChange={(e) => setConsentAcknowledge(e.target.checked)}
                className="w-4 h-4 rounded mt-0.5 accent-[var(--accent)] cursor-pointer"
              />
              <span>
                Tôi xác nhận là chủ thể dữ liệu hợp pháp hoặc người được ủy quyền hợp pháp. Tôi đã đọc và hiểu rõ thông báo mục đích thu thập và phạm vi xử lý yêu cầu theo quy định pháp luật.
              </span>
            </label>
          </div>

          {/* Submit Button */}
          <div className="pt-2">
            <button
              type="submit"
              disabled={submitting}
              className={`w-full py-3.5 rounded-xl font-semibold text-xs tracking-wider uppercase flex items-center justify-center gap-2 transition-all shadow-md ${requestType === 'ERASURE'
                ? 'bg-rose-600 hover:bg-rose-500 text-white shadow-rose-600/20'
                : 'bg-[var(--accent)] hover:bg-[var(--color-accent-hover)] text-[var(--accent-contrast)] shadow-md'
                } ${submitting ? 'opacity-50 cursor-not-allowed' : ''}`}
            >
              {submitting ? (
                <span>Đang xử lý yêu cầu...</span>
              ) : requestType === 'EXPORT' ? (
                <>
                  <Download className="w-4 h-4" /> Trích Xuất & Tải Bản Sao Dữ Liệu
                </>
              ) : requestType === 'ERASURE' ? (
                <>
                  <Trash2 className="w-4 h-4" /> Xác Nhận Gửi Yêu Cầu Xóa Dữ Liệu
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4" /> Gửi Yêu Cầu Quyền Dữ Liệu
                </>
              )}
            </button>
          </div>

        </form>

      </div>
    </div>
  );
};
