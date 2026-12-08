import React, { useEffect, useState } from 'react';
import { useNavigate, Link, useSearchParams } from 'react-router-dom';
import { useCartStore } from '@/shared/stores/useCartStore';
import { useAuthStore } from '@/shared/stores/useAuthStore';
import { useToastStore } from '@/shared/stores/useToastStore';
import {
  checkoutReservationsApi,
  ordersApi,
  paymentsApi,
  shippingApi,
  vouchersApi,
} from '@/shared/api';
import { CartItem, ShippingAddress } from '@/shared/types';
import { ShippingAddressForm } from './components/ShippingAddressForm';
import { DeliveryMethodSelector } from './components/DeliveryMethodSelector';
import { PaymentMethodSelector } from './components/PaymentMethodSelector';
import type { PaymentMethod } from './components/PaymentMethodSelector';
import { CheckoutSummary } from './components/CheckoutSummary';
import { ErrorState, LoadingState } from '@/shared/components/StatePanel';
import { vi } from '@/shared/locales/vi/common';
import { ArrowLeft, AlertTriangle, Trash2, Lock, MapPin, CheckCircle2 } from 'lucide-react';
import {
  clearPreferredVoucherCode,
  getPreferredVoucherCode,
  PREFERRED_VOUCHER_EVENT,
  rememberPreferredVoucherCode,
} from '@/shared/utils/voucherStorage';

const CHECKOUT_STEPS = [
  { num: '01', label: 'Thông tin giao hàng', anchor: '#sec-co-customer' },
  { num: '02', label: 'Vận chuyển', anchor: '#sec-co-delivery' },
  { num: '03', label: 'Thanh toán', anchor: '#sec-co-payment' },
  { num: '04', label: 'Xác nhận', anchor: '#sec-co-summary' },
];

export const CheckoutPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const reservationId = searchParams.get('reservationId');
  const { items, appliedCoupon, clearCart, removeInvalidItems, removeCoupon } = useCartStore();

  const { user, setDefaultAddress, addAddress } = useAuthStore();
  const { addToast } = useToastStore();
  const [reservedItems, setReservedItems] = useState<CartItem[]>([]);
  const [reservationLoading, setReservationLoading] = useState(Boolean(reservationId));
  const [reservationError, setReservationError] = useState('');

  const [voucherCodeOverride, setVoucherCodeOverride] = useState<string | null>(null);
  const [suggestedVoucherCode, setSuggestedVoucherCode] = useState<string>(() =>
    getPreferredVoucherCode()
  );
  const [voucherStatusText, setVoucherStatusText] = useState('');
  const [voucherErrorText, setVoucherErrorText] = useState('');
  const [voucherValidating, setVoucherValidating] = useState(false);

  useEffect(() => {
    const syncSuggested = () => {
      setSuggestedVoucherCode(getPreferredVoucherCode());
    };
    window.addEventListener(PREFERRED_VOUCHER_EVENT, syncSuggested);
    return () => window.removeEventListener(PREFERRED_VOUCHER_EVENT, syncSuggested);
  }, []);

  useEffect(() => {
    if (suggestedVoucherCode || !user || user.role === 'admin') return;
    let active = true;
    void vouchersApi
      .getMyVouchers('CLAIMED')
      .then((res) => {
        if (!active) return;
        const list = Array.isArray(res?.data) ? res.data : [];
        const validSaved = list.find((entry: any) => {
          const v = entry?.voucherId;
          if (!v?.code) return false;
          const endTs = v.endDate ? new Date(v.endDate).getTime() : Infinity;
          return endTs > Date.now() && v.status !== 'INACTIVE';
        });
        if (validSaved?.voucherId?.code) {
          setSuggestedVoucherCode((prev) => prev || String(validSaved.voucherId.code).toUpperCase());
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [suggestedVoucherCode, user]);

  const [ghnEstimateFee, setGhnEstimateFee] = useState<number | null>(null);
  const [ghnLoading, setGhnLoading] = useState(false);

  useEffect(() => {
    let active = true;
    if (!reservationId) {
      setReservedItems([]);
      setReservationLoading(false);
      setReservationError('');
      return () => {
        active = false;
      };
    }
    setReservationLoading(true);
    setReservationError('');
    void checkoutReservationsApi
      .get(reservationId)
      .then((response) => {
        if (!active) return;
        const reservation = response.data;
        if (
          !reservation ||
          reservation.status !== 'ACTIVE' ||
          !Array.isArray(reservation.items) ||
          reservation.items.length === 0
        ) {
          throw new Error('Phiên giữ hàng đã hết hạn hoặc không hợp lệ.');
        }
        setReservedItems(
          reservation.items.map((item: any) => ({
            productId: String(item.productId || item.product_id || ''),
            variantId: item.variantId || item.product_variant_id || undefined,
            productSlug: String(item.slug || ''),
            name: String(item.name || 'Sản phẩm'),
            price: Number(item.unitPrice ?? item.price ?? 0),
            quantity: Number(item.quantity),
            selectedColor: String(item.color || 'Mặc định'),
            selectedColorHex: '#1E1E24',
            selectedSize: String(item.size || 'Freesize'),
            image: String(item.image || ''),
          }))
        );
      })
      .catch((error) => {
        if (active) {
          setReservedItems([]);
          setReservationError(
            error instanceof Error ? error.message : 'Không thể tải phiên giữ hàng.'
          );
        }
      })
      .finally(() => {
        if (active) setReservationLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reservationId]);

  const effectiveVoucherCode =
    voucherCodeOverride === null ? appliedCoupon?.code || '' : voucherCodeOverride;

  const checkoutItems = reservationId ? reservedItems : items;
  const quoteKey = JSON.stringify({
    items: checkoutItems.map((item) => ({
      product_id: item.productId,
      ...(item.variantId && /^[a-f\d]{24}$/i.test(item.variantId)
        ? { variant_id: item.variantId }
        : {}),
      quantity: item.quantity,
    })),
    ...(effectiveVoucherCode ? { voucher_code: effectiveVoucherCode } : {}),
    ...(reservationId ? { reservation_id: reservationId } : {}),
  });

  const [quote, setQuote] = useState<
    NonNullable<Awaited<ReturnType<typeof ordersApi.quote>>['data']> | null
  >(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteError, setQuoteError] = useState('');

  useEffect(() => {
    let active = true;
    const input = JSON.parse(quoteKey);
    if (reservationLoading || reservationError || !input.items.length) {
      setQuote(null);
      setQuoteLoading(false);
      setQuoteError('');
      return () => {
        active = false;
      };
    }
    setQuote(null);
    setQuoteLoading(true);
    setQuoteError('');
    void ordersApi
      .quote(input)
      .then((response) => {
        if (!active) return;
        if (response?.data && Array.isArray(response.data.items)) {
          setQuote(response.data);
        } else {
          setQuoteError('Không thể xác thực báo giá từ máy chủ.');
        }
      })
      .catch((error) => {
        if (!active) return;
        if (input.voucher_code) {
          setVoucherErrorText(
            error instanceof Error
              ? error.message
              : 'Mã ưu đãi không còn hợp lệ cho đơn hàng này.'
          );
          setVoucherStatusText('');
          setVoucherCodeOverride('');
          removeCoupon();
          return;
        }
        setQuoteError(error instanceof Error ? error.message : 'Không thể tính đơn hàng.');
      })
      .finally(() => {
        if (active) setQuoteLoading(false);
      });
    return () => {
      active = false;
    };
  }, [quoteKey, reservationLoading, reservationError]);

  const objectId = /^[a-f\d]{24}$/i;
  const invalidItems = checkoutItems.filter((item) => !objectId.test(item.productId));

  const savedAddresses = Array.isArray(user?.addresses) ? user.addresses : [];
  const defaultAddressIndex = Math.max(
    0,
    savedAddresses.findIndex((a) => a.isDefault)
  );
  const defaultAddress = savedAddresses[defaultAddressIndex];

  const [selectedAddressIdx, setSelectedAddressIdx] = useState<number>(defaultAddressIndex);
  const [showAddressPicker, setShowAddressPicker] = useState(false);
  const [saveAsDefaultAddress, setSaveAsDefaultAddress] = useState(false);

  const buildFormFromAddress = (addr?: ShippingAddress): ShippingAddress => ({
    firstName: addr?.firstName || user?.name?.split(' ')?.[0] || '',
    lastName: addr?.lastName || user?.name?.split(' ')?.slice(1)?.join(' ') || '',
    email: addr?.email || user?.email || '',
    phone: addr?.phone || user?.phone || '',
    addressLine1: addr?.addressLine1 || '',
    addressLine2: addr?.addressLine2 || '',
    city: addr?.city || '',
    state: addr?.state || '',
    postalCode: addr?.postalCode || '',
    country: addr?.country || 'Việt Nam',
  });

  const [formData, setFormData] = useState<ShippingAddress>(() =>
    buildFormFromAddress(defaultAddress)
  );

  useEffect(() => {
    if (savedAddresses.length === 0) return;
    const idx = Math.max(
      0,
      savedAddresses.findIndex((a) => a.isDefault)
    );
    setSelectedAddressIdx(idx);
    if (!formData.addressLine1 && savedAddresses[idx]) {
      setFormData(buildFormFromAddress(savedAddresses[idx]));
    }
  }, [savedAddresses.length]);

  const handleSelectSavedAddress = (idx: number) => {
    const chosen = savedAddresses[idx];
    if (!chosen) return;
    setSelectedAddressIdx(idx);
    setFormData(buildFormFromAddress(chosen));
    setShowAddressPicker(false);
  };

  const handleMakeDefaultOnCheckout = async (idx: number) => {
    const ok = await setDefaultAddress(idx);
    if (ok) {
      setSelectedAddressIdx(idx);
      const chosen = savedAddresses[idx];
      if (chosen) {
        setFormData(buildFormFromAddress(chosen));
      }
      addToast({
        type: 'success',
        title: 'Đã cập nhật địa chỉ mặc định',
        message: 'Địa chỉ này đã được đặt làm địa chỉ nhận hàng mặc định.',
      });
    } else {
      addToast({
        type: 'error',
        title: 'Không thể đặt mặc định',
        message: 'Vui lòng thử lại sau.',
      });
    }
  };

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cod');
  const [isProcessing, setIsProcessing] = useState(false);
  const [pendingOrderId, setPendingOrderId] = useState<string | null>(null);

  const subtotal = quote?.subtotal ?? 0;
  const discount = quote?.discount ?? 0;
  const shipping = quote?.shipping ?? 0;
  const tax = quote?.tax ?? 0;
  const total = quote?.total ?? 0;
  const safeQuoteItems = Array.isArray(quote?.items) ? quote.items : [];
  const quotedItems = checkoutItems.map((item) => ({
    ...item,
    price:
      safeQuoteItems.find(
        (line) =>
          line.product_id === item.productId &&
          String(line.variant_id || '') ===
            String(item.variantId && objectId.test(item.variantId) ? item.variantId : '')
      )?.unitPrice ?? item.price,
  }));

  const handleGhnLocationChange = async (loc: { districtId?: number; wardCode?: string }) => {
    if (!loc.districtId || !loc.wardCode) {
      setGhnEstimateFee(null);
      return;
    }
    setGhnLoading(true);
    try {
      const res = await shippingApi.calculateFee({
        districtId: loc.districtId,
        wardCode: loc.wardCode,
        weight: Math.max(500, checkoutItems.length * 450),
      });
      const fee = Number(res?.data?.total ?? res?.data?.service_fee ?? 0);
      setGhnEstimateFee(fee > 0 ? fee : null);
    } catch {
      setGhnEstimateFee(null);
    } finally {
      setGhnLoading(false);
    }
  };

  const handleApplyVoucher = async (code: string) => {
    const cleanCode = code.trim().toUpperCase();
    if (!cleanCode) return;
    setVoucherValidating(true);
    setVoucherErrorText('');
    setVoucherStatusText('');
    try {
      const itemsPayload = checkoutItems.map((it) => ({
        product_id: it.productId,
        variant_id: it.variantId || null,
        quantity: it.quantity,
        price: it.price,
      }));
      const res = await vouchersApi.applyVoucher(cleanCode, subtotal, shipping, itemsPayload);
      const ok = res?.success !== false;
      if (!ok) {
        throw new Error(res?.message || 'Mã ưu đãi không hợp lệ.');
      }
      rememberPreferredVoucherCode(cleanCode, 'copied');
      setVoucherCodeOverride(cleanCode);
      setVoucherStatusText(`Đã áp dụng mã ${cleanCode}. Số tiền giảm đã được tính từ máy chủ.`);
    } catch (err: any) {
      setVoucherErrorText(
        err?.message || 'Mã ưu đãi không hợp lệ, đã hết hạn hoặc chưa đủ điều kiện áp dụng.'
      );
    } finally {
      setVoucherValidating(false);
    }
  };

  const handleRemoveVoucher = () => {
    setVoucherCodeOverride('');
    setVoucherStatusText('');
    setVoucherErrorText('');
    clearPreferredVoucherCode();
    removeCoupon();
  };

  if (reservationLoading) {
    return (
      <div className="max-w-4xl mx-auto py-16 px-4">
        <LoadingState label="Đang tải phiên giữ hàng từ máy chủ..." />
      </div>
    );
  }
  if (reservationError) {
    return (
      <div className="max-w-4xl mx-auto py-16 px-4">
        <ErrorState message={reservationError} />
      </div>
    );
  }
  if (checkoutItems.length === 0) {
    return (
      <div className="w-full bg-[var(--bg-page)] text-[var(--text-primary)] min-h-[70vh] flex items-center justify-center p-8">
        <div className="text-center space-y-4 max-w-md border border-[var(--border)] bg-[var(--bg-card)] p-10">
          <h2 className="font-serif text-3xl text-[var(--text-primary)]">Túi mua sắm trống</h2>
          <p className="text-xs text-[var(--text-muted)]">
            Vui lòng chọn sản phẩm trước khi tiến hành thanh toán.
          </p>
          <Link
            to="/products"
            className="inline-flex min-h-[44px] items-center justify-center px-6 py-3 bg-[var(--accent)] hover:bg-[var(--color-accent-hover)] text-[var(--accent-contrast)] font-mono font-semibold text-xs uppercase tracking-widest transition-colors"
          >
            Quay lại kho lưu trữ
          </Link>
        </div>
      </div>
    );
  }

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quote || quoteLoading || quoteError) return;

    if (
      !formData.firstName ||
      !formData.lastName ||
      !formData.addressLine1 ||
      !formData.city ||
      !formData.postalCode
    ) {
      addToast({
        type: 'error',
        title: 'Địa chỉ chưa đầy đủ',
        message: 'Quý khách vui lòng cung cấp đầy đủ thông tin giao hàng bắt buộc.',
      });
      return;
    }

    if (invalidItems.length > 0) {
      const invalidNames = invalidItems.map((item) => `"${item.name}"`).join(', ');
      addToast({
        type: 'error',
        title: 'Sản phẩm không hợp lệ trong giỏ',
        message: `Phát hiện ${invalidItems.length} sản phẩm dữ liệu mẫu chưa có mã Backend: ${invalidNames}. Vui lòng bấm nút "Xóa sản phẩm lỗi" bên dưới để tiếp tục thanh toán.`,
      });
      return;
    }

    setIsProcessing(true);
    try {
      let orderId = pendingOrderId;
      let order: any;
      if (!orderId) {
        const response = await ordersApi.createOrder({
          items: quotedItems.map((item) => ({
            product_id: item.productId,
            ...(item.variantId && objectId.test(item.variantId)
              ? { variant_id: item.variantId }
              : {}),
            ...(item.selectedSize ? { size: item.selectedSize } : {}),
            ...(item.selectedColor ? { color: item.selectedColor } : {}),
            quantity: item.quantity,
            price: item.price,
          })),
          shipping_address: {
            full_name: `${formData.firstName} ${formData.lastName}`.trim(),
            phone: formData.phone,
            city: formData.city,
            district: formData.state,
            ward: formData.postalCode,
            address_detail: formData.addressLine1,
          },
          payment_method: paymentMethod,
          ...(reservationId ? { reservation_id: reservationId } : {}),
          ...(effectiveVoucherCode ? { voucher_code: effectiveVoucherCode } : {}),
        });
        order = response.order || response.data?.order || response.data;
        orderId = order?._id || order?.id;
        if (!orderId) throw new Error('Máy chủ không trả về mã đơn hàng hợp lệ.');
        setPendingOrderId(orderId);
      }

      if (user && saveAsDefaultAddress && formData.city && formData.addressLine1) {
        void addAddress({
          ...formData,
          name: 'Địa chỉ giao hàng',
          isDefault: true,
        });
      }

      if (paymentMethod === 'cod') {
        clearCart();
        setPendingOrderId(null);
        navigate(`/order-success?orderId=${encodeURIComponent(orderId)}`, { state: { order } });
        return;
      }

      const paymentResponse =
        paymentMethod === 'momo'
          ? await paymentsApi.createMomoPayment(orderId)
          : await paymentsApi.createVnpayPayment(orderId);
      const paymentUrl = paymentResponse.paymentUrl || paymentResponse.data?.paymentUrl;
      if (!paymentUrl || !/^https?:\/\//i.test(paymentUrl)) {
        throw new Error('Máy chủ chưa cung cấp đường dẫn thanh toán hợp lệ.');
      }
      window.location.assign(paymentUrl);
    } catch (error: any) {
      const isGuestError =
        error?.code === 'GUEST_CHECKOUT_DISABLED' ||
        error?.status === 403 ||
        error?.message?.includes('không cần đăng nhập');
      if (isGuestError && !user) {
        addToast({
          type: 'error',
          title: 'Yêu cầu đăng nhập',
          message:
            'Chức năng đặt hàng hiện yêu cầu đăng nhập tài khoản. Đang chuyển hướng đến trang đăng nhập...',
        });
        setTimeout(() => navigate('/login?redirect=/checkout'), 1600);
        return;
      }
      addToast({
        type: 'error',
        title: 'Chưa thể hoàn tất',
        message: error?.message || 'Đơn hàng chưa được xác nhận. Vui lòng thử lại.',
      });
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="w-full bg-[var(--bg-page)] text-[var(--text-primary)] min-h-screen pt-10 sm:pt-14 pb-40 lg:pb-20 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto space-y-8">
        {/* Top Editorial Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[var(--border)] pb-6">
          <div className="space-y-2">
            <Link
              to="/cart"
              className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em] text-[var(--accent)] hover:underline"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Trở lại túi mua sắm
            </Link>
            <h1 className="font-serif text-3xl sm:text-5xl font-normal text-[var(--text-primary)] leading-tight">
              {vi.checkout.title}
            </h1>
          </div>
          <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.12em] text-[var(--status-success)] border border-[var(--border)] bg-[var(--bg-card)] px-3.5 py-2 self-start sm:self-end">
            <Lock className="w-3.5 h-3.5" />
            <span>Quiet Luxury Checkout · 256-Bit</span>
          </div>
        </div>

        {/* 4-Step Editorial Progress Bar */}
        <nav
          aria-label="Tiến trình hoàn tất đơn hàng"
          className="bg-[var(--bg-alt)] border border-[var(--border)] p-2.5 sm:p-4"
        >
          <div className="grid grid-cols-4 gap-1.5 sm:gap-3">
            {CHECKOUT_STEPS.map((st, idx) => (
              <a
                key={st.num}
                href={st.anchor}
                className="flex flex-col gap-1 text-left p-2 sm:p-2.5 bg-[var(--bg-card)] border border-[var(--border)] hover:border-[var(--accent)] transition-colors min-w-0"
              >
                <span className="font-mono av-num-tabular text-[9.5px] sm:text-[10px] tracking-[0.12em] text-[var(--accent)] font-semibold">
                  <span className="hidden sm:inline">BƯỚC </span>{st.num}
                </span>
                <span className="text-[10.5px] sm:text-xs font-medium text-[var(--text-primary)] leading-tight">
                  {st.num === '01' ? (
                    <>
                      <span className="sm:hidden">Giao hàng</span>
                      <span className="hidden sm:inline">{st.label}</span>
                    </>
                  ) : (
                    st.label
                  )}
                </span>
                <span
                  className={`h-0.5 w-full ${
                    idx === 0 ? 'bg-[var(--accent)]' : 'bg-[var(--border)]'
                  }`}
                />
              </a>
            ))}
          </div>
        </nav>

        {/* Invalid Sample Product Warning */}
        {invalidItems.length > 0 && (
          <div className="bg-red-950/15 border border-[var(--status-error)]/40 p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-[var(--status-error)] font-medium text-sm">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>Phát hiện {invalidItems.length} sản phẩm dữ liệu mẫu chưa có mã Backend</span>
              </div>
              <p className="text-xs text-[var(--text-secondary)]">
                Sản phẩm lỗi:{' '}
                <strong className="text-[var(--text-primary)]">
                  {invalidItems.map((it) => it.name).join(', ')}
                </strong>
                . Vui lòng xóa các mục này để tiếp tục thanh toán an toàn.
              </p>
            </div>
            <button
              type="button"
              onClick={() => removeInvalidItems()}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 border border-[var(--status-error)] text-[var(--status-error)] hover:bg-[var(--status-error)] hover:text-white text-xs font-mono font-medium transition-colors shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" /> Xóa sản phẩm lỗi ({invalidItems.length})
            </button>
          </div>
        )}

        {/* Responsive 60/40 Split Workspace */}
        <form
          onSubmit={handlePlaceOrder}
          className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start"
        >
          <div className="lg:col-span-7 space-y-6">
            {user && (
              <div className="p-5 bg-[var(--bg-card)] border border-[var(--border)] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-[var(--accent)]" />
                    <span className="font-sans text-xs font-semibold uppercase tracking-[0.08em] text-[var(--text-heading)]">
                      Địa chỉ nhận hàng đã lưu ({savedAddresses.length})
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    {savedAddresses.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setShowAddressPicker((prev) => !prev)}
                        className="text-xs font-medium text-[var(--accent)] hover:underline cursor-pointer"
                      >
                        {showAddressPicker ? 'Đóng danh sách' : 'Thay đổi địa chỉ'}
                      </button>
                    )}
                    <Link
                      to="/account/addresses"
                      className="text-xs font-medium text-[var(--text-muted)] hover:text-[var(--accent)] underline"
                    >
                      Quản lý sổ địa chỉ
                    </Link>
                  </div>
                </div>

                {savedAddresses.length > 0 && savedAddresses[selectedAddressIdx] && !showAddressPicker && (
                  <div className="p-3.5 bg-[var(--bg-alt)] border border-[var(--border)] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-[var(--text-primary)]">
                          {savedAddresses[selectedAddressIdx].name || 'Địa chỉ'} •{' '}
                          {savedAddresses[selectedAddressIdx].firstName}{' '}
                          {savedAddresses[selectedAddressIdx].lastName}
                        </span>
                        {savedAddresses[selectedAddressIdx].isDefault && (
                          <span className="px-2 py-0.5 rounded-full bg-[var(--accent)]/15 text-[var(--accent)] text-[10px] font-mono uppercase">
                            Mặc định
                          </span>
                        )}
                      </div>
                      <p className="text-[var(--text-muted)]">
                        {savedAddresses[selectedAddressIdx].addressLine1},{' '}
                        {savedAddresses[selectedAddressIdx].postalCode},{' '}
                        {savedAddresses[selectedAddressIdx].state},{' '}
                        {savedAddresses[selectedAddressIdx].city} •{' '}
                        {savedAddresses[selectedAddressIdx].phone}
                      </p>
                    </div>
                    {!savedAddresses[selectedAddressIdx].isDefault && (
                      <button
                        type="button"
                        onClick={() => handleMakeDefaultOnCheckout(selectedAddressIdx)}
                        className="text-[11px] font-medium text-[var(--accent)] hover:underline shrink-0"
                      >
                        Đặt làm mặc định
                      </button>
                    )}
                  </div>
                )}

                {showAddressPicker && savedAddresses.length > 0 && (
                  <div className="space-y-2 pt-1">
                    {savedAddresses.map((addr, idx) => {
                      const isSelected = idx === selectedAddressIdx;
                      return (
                        <div
                          key={addr.id || idx}
                          className={`p-3.5 border transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${
                            isSelected
                              ? 'bg-[var(--accent)]/5 border-[var(--accent)]'
                              : 'bg-[var(--bg-alt)] border-[var(--border)] hover:border-[var(--accent)]/50'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => handleSelectSavedAddress(idx)}
                            className="text-left flex-1 space-y-0.5 cursor-pointer"
                          >
                            <div className="flex items-center gap-2">
                              <span className="font-semibold text-[var(--text-primary)]">
                                {addr.name || `Địa chỉ #${idx + 1}`} — {addr.firstName} {addr.lastName}
                              </span>
                              {addr.isDefault && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--accent)]/15 text-[var(--accent)] text-[10px] font-mono uppercase">
                                  <CheckCircle2 className="w-3 h-3" /> Mặc định
                                </span>
                              )}
                            </div>
                            <p className="text-[var(--text-muted)]">
                              {addr.addressLine1}, {addr.postalCode}, {addr.state}, {addr.city} • {addr.phone}
                            </p>
                          </button>

                          <div className="flex items-center gap-2 shrink-0">
                            {!addr.isDefault && (
                              <button
                                type="button"
                                onClick={() => handleMakeDefaultOnCheckout(idx)}
                                className="px-2.5 py-1.5 border border-[var(--border)] hover:border-[var(--accent)] text-[11px] text-[var(--text-secondary)] hover:text-[var(--accent)] transition-colors"
                              >
                                Đặt mặc định
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleSelectSavedAddress(idx)}
                              className="px-3 py-1.5 bg-[var(--accent)] text-[var(--accent-contrast)] text-[11px] font-medium"
                            >
                              {isSelected ? 'Đang chọn' : 'Chọn địa chỉ'}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {savedAddresses.length === 0 && (
                  <p className="text-xs text-[var(--text-muted)]">
                    Tài khoản chưa có địa chỉ đã lưu. Bạn có thể nhập địa chỉ bên dưới và lưu làm mặc định cho các lần mua sau.
                  </p>
                )}

                <label className="inline-flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={saveAsDefaultAddress}
                    onChange={(e) => setSaveAsDefaultAddress(e.target.checked)}
                    className="accent-[var(--accent)]"
                  />
                  <span>Lưu địa chỉ đang nhập vào sổ địa chỉ &amp; đặt làm mặc định mới</span>
                </label>
              </div>
            )}

            <ShippingAddressForm
              formData={formData}
              onChange={handleChange}
              onGhnLocationChange={handleGhnLocationChange}
            />
            {quote && (
              <DeliveryMethodSelector
                baseShipping={shipping}
                ghnEstimateFee={ghnEstimateFee}
                ghnLoading={ghnLoading}
              />
            )}
            <PaymentMethodSelector
              method={paymentMethod}
              onSelectMethod={(method) => {
                if (pendingOrderId && method !== paymentMethod) {
                  addToast({
                    type: 'info',
                    title: 'Đơn hàng đang chờ thanh toán',
                    message:
                      'Để tránh tạo hoặc thanh toán trùng, hãy hoàn tất hoặc liên hệ hỗ trợ cho đơn hàng hiện tại.',
                  });
                  return;
                }
                setPaymentMethod(method);
              }}
            />
          </div>

          <div id="sec-co-summary" className="lg:col-span-5">
            {quoteLoading ? (
              <LoadingState label="Đang xác thực báo giá từ máy chủ..." />
            ) : quoteError ? (
              <ErrorState title="Không thể tính báo giá đơn hàng" message={quoteError} />
            ) : quote ? (
              <CheckoutSummary
                items={quotedItems}
                subtotal={subtotal}
                discount={discount}
                shipping={shipping}
                tax={tax}
                total={total}
                isProcessing={isProcessing}
                onSubmit={handlePlaceOrder}
                activeVoucherCode={effectiveVoucherCode || undefined}
                suggestedVoucherCode={suggestedVoucherCode || undefined}
                voucherStatusText={voucherStatusText}
                voucherErrorText={voucherErrorText}
                voucherValidating={voucherValidating}
                onApplyVoucher={handleApplyVoucher}
                onRemoveVoucher={handleRemoveVoucher}
              />
            ) : null}
          </div>
        </form>
      </div>
    </div>
  );
};
