import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams, useParams, Link } from 'react-router-dom';
import { CheckCircle2, XCircle, Clock, ArrowRight, ShieldCheck, ShoppingBag, RotateCw } from 'lucide-react';
import { formatCurrency } from '@/shared/utils/formatters';
import { ordersApi } from '@/shared/api';

type VerifiedPaymentStatus = 'verifying' | 'paid' | 'failed' | 'pending';

export const PaymentResultPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const { id: routeOrderId } = useParams<{ id?: string }>();

  const resultCode = searchParams.get('resultCode') || searchParams.get('vnp_ResponseCode');
  const rawOrderRef =
    routeOrderId || searchParams.get('orderId') || searchParams.get('vnp_TxnRef') || '';
  const orderId = rawOrderRef.includes('_') ? rawOrderRef.split('_')[0] : rawOrderRef;
  const amountStr = searchParams.get('amount') || searchParams.get('vnp_Amount');
  const queryTransId = searchParams.get('transId') || searchParams.get('vnp_TransactionNo');
  const message = searchParams.get('message') || '';

  const queryAmount = amountStr
    ? parseInt(amountStr, 10) / (searchParams.has('vnp_Amount') ? 100 : 1)
    : null;

  const [verifiedStatus, setVerifiedStatus] = useState<VerifiedPaymentStatus>(
    orderId ? 'verifying' : resultCode && resultCode !== '0' && resultCode !== '00' ? 'failed' : 'pending'
  );
  const [backendOrder, setBackendOrder] = useState<any>(null);
  const [verifyError, setVerifyError] = useState('');

  const verifyWithBackend = useCallback(async () => {
    if (!orderId) return;
    setVerifiedStatus('verifying');
    setVerifyError('');
    try {
      const res = await ordersApi.getPaymentDetails(orderId);
      const data = res?.data || (res as any);
      setBackendOrder(data);

      const payStatus = String(data?.payment_status || data?.paymentStatus || '').toLowerCase();
      const ordStatus = String(data?.status || '').toLowerCase();
      if (payStatus === 'paid') {
        setVerifiedStatus('paid');
      } else if (ordStatus === 'cancelled' || payStatus === 'failed' || (resultCode && resultCode !== '0' && resultCode !== '00')) {
        setVerifiedStatus('failed');
      } else {
        setVerifiedStatus('pending');
      }
    } catch {
      // Never assume payment succeeded if backend could not confirm it
      setVerifyError('Không thể xác minh trực tiếp với máy chủ lúc này. Trạng thái sẽ cập nhật khi IPN hoàn tất.');
      if (resultCode && resultCode !== '0' && resultCode !== '00') {
        setVerifiedStatus('failed');
      } else {
        setVerifiedStatus('pending');
      }
    }
  }, [orderId, resultCode]);

  useEffect(() => {
    void verifyWithBackend();
  }, [verifyWithBackend]);

  const displayAmount =
    backendOrder?.amount ?? backendOrder?.total_price ?? backendOrder?.totalAmount ?? queryAmount;
  const displayTransId = backendOrder?.transaction_id || queryTransId;

  return (
    <div className="min-h-screen pt-24 pb-20 px-4 sm:px-6 lg:px-8 bg-[var(--bg-page)] text-[var(--text-primary)] flex items-center justify-center">
      <div className="w-full max-w-xl bg-[var(--bg-card)] border border-[var(--border)] p-8 sm:p-10 text-center">
        {verifiedStatus === 'verifying' && (
          <div role="status">
            <div className="w-16 h-16 mx-auto mb-5 rounded-full border border-[var(--accent)]/40 border-t-[var(--accent)] animate-spin" />
            <span className="font-mono text-xs uppercase tracking-[0.22em] text-[var(--accent)] block mb-2">
              Đang Đối Soát Máy Chủ
            </span>
            <h1 className="font-serif text-3xl text-[var(--text-primary)] mb-3">
              Đang Xác Thực Trạng Thái Thanh Toán
            </h1>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] max-w-md mx-auto leading-relaxed mb-8">
              Hệ thống đang kiểm tra xác nhận giao dịch trực tiếp từ máy chủ Atelier Vérité.
            </p>
          </div>
        )}

        {verifiedStatus === 'paid' && (
          <div>
            <div className="w-16 h-16 mx-auto mb-5 rounded-full bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-[var(--status-success)]">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <span className="font-mono text-xs uppercase tracking-[0.22em] text-[var(--accent)] block mb-1 font-semibold">
              Máy Chủ Đã Xác Nhận Thanh Toán
            </span>
            <h1 className="font-serif text-3xl sm:text-4xl text-[var(--text-primary)] mb-3">
              Giao Dịch Đã Được Xác Nhận
            </h1>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] max-w-md mx-auto leading-relaxed mb-8">
              Khoản thanh toán cho đơn hàng của quý khách đã được máy chủ đối soát thành công qua IPN độc lập.
            </p>
          </div>
        )}

        {verifiedStatus === 'failed' && (
          <div>
            <div className="w-16 h-16 mx-auto mb-5 rounded-full bg-red-500/10 border border-red-500/30 flex items-center justify-center text-[var(--status-error)]">
              <XCircle className="w-8 h-8" />
            </div>
            <span className="font-mono text-xs uppercase tracking-[0.22em] text-[var(--status-error)] block mb-1 font-semibold">
              Giao Dịch Chưa Hoàn Tất
            </span>
            <h1 className="font-serif text-3xl text-[var(--text-primary)] mb-3">
              Thanh Toán Bị Gián Đoạn
            </h1>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] max-w-md mx-auto leading-relaxed mb-8">
              {message ||
                'Giao dịch chưa thể hoàn tất hoặc đã bị hủy bỏ. Quý khách vui lòng kiểm tra lại đơn hàng hoặc thử thanh toán lại.'}
            </p>
          </div>
        )}

        {verifiedStatus === 'pending' && (
          <div>
            <div className="w-16 h-16 mx-auto mb-5 rounded-full bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-[var(--status-warning)]">
              <Clock className="w-8 h-8" />
            </div>
            <span className="font-mono text-xs uppercase tracking-[0.22em] text-[var(--accent)] block mb-1 font-semibold">
              Chờ Tín Hiệu Xác Nhận Độc Lập (IPN)
            </span>
            <h1 className="font-serif text-3xl text-[var(--text-primary)] mb-3">
              Hệ Thống Đang Chờ Đối Soát
            </h1>
            <p className="text-xs sm:text-sm text-[var(--text-secondary)] max-w-md mx-auto leading-relaxed mb-4">
              {verifyError ||
                'Đơn hàng đang ở trạng thái chờ đối soát IPN từ cổng thanh toán. Trạng thái sẽ tự động cập nhật sau khi cổng hoàn tất ký số.'}
            </p>
            {orderId && (
              <button
                type="button"
                onClick={verifyWithBackend}
                className="mb-6 min-h-[40px] px-5 border border-[var(--border)] bg-[var(--bg-alt)] hover:border-[var(--accent)] font-mono text-[11px] uppercase tracking-[0.14em] inline-flex items-center gap-2"
              >
                <RotateCw className="w-3.5 h-3.5" />
                <span>Kiểm Tra Lại Với Máy Chủ</span>
              </button>
            )}
          </div>
        )}

        {/* Transaction Summary Card */}
        <div className="bg-[var(--bg-alt)] border border-[var(--border)] p-5 text-left space-y-3 mb-8 text-xs">
          <div className="flex justify-between py-1 border-b border-[var(--border)]">
            <span className="text-[var(--text-muted)]">Mã Đơn Hàng</span>
            <span className="font-mono font-medium text-[var(--text-primary)]">
              {backendOrder?.orderNumber || orderId || 'Chưa có mã đơn hàng'}
            </span>
          </div>
          <div className="flex justify-between py-1 border-b border-[var(--border)]">
            <span className="text-[var(--text-muted)]">Mã Giao Dịch Đối Soát</span>
            <span className="font-mono font-medium text-[var(--accent)]">
              {displayTransId || 'Chờ cấp mã từ cổng'}
            </span>
          </div>
          <div className="flex justify-between py-1 border-b border-[var(--border)]">
            <span className="text-[var(--text-muted)]">Số Tiền Thanh Toán</span>
            <span className="font-mono av-num-tabular font-bold text-[var(--accent)]">
              {displayAmount === null || displayAmount === undefined
                ? 'Đang chờ đối soát'
                : formatCurrency(Number(displayAmount))}
            </span>
          </div>
          <div className="flex justify-between py-1">
            <span className="text-[var(--text-muted)]">Trạng Thái Máy Chủ</span>
            <span className="font-mono uppercase text-[var(--text-primary)]">
              {backendOrder?.payment_status || verifiedStatus}
            </span>
          </div>
        </div>

        {/* CTA Buttons */}
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
          <Link
            to={orderId ? `/orders/${orderId}` : '/orders'}
            className="w-full sm:w-auto min-h-[46px] px-6 py-3 bg-[var(--accent)] hover:opacity-90 text-[var(--accent-contrast)] font-mono uppercase text-xs tracking-[0.18em] font-semibold transition-all flex items-center justify-center gap-2"
          >
            <span>Xem Đơn Hàng</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
          <Link
            to="/products"
            className="w-full sm:w-auto min-h-[46px] px-6 py-3 border border-[var(--border)] bg-[var(--bg-page)] text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)] font-mono uppercase text-xs tracking-[0.18em] font-medium transition-all flex items-center justify-center gap-2"
          >
            <ShoppingBag className="w-4 h-4" />
            <span>Tiếp Tục Thưởng Lãm</span>
          </Link>
        </div>

        <div className="mt-8 pt-6 border-t border-[var(--border)] flex items-center justify-center gap-2 text-[11px] font-mono text-[var(--text-muted)]">
          <ShieldCheck className="w-3.5 h-3.5 text-[var(--accent)]" />
          <span>Xác thực thanh toán được bảo vệ bằng chữ ký IPN độc lập phía máy chủ.</span>
        </div>
      </div>
    </div>
  );
};
