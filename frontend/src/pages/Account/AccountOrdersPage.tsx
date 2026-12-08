import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { AccountLayout } from './AccountLayout';
import { useAuthStore } from '../../shared/stores/useAuthStore';
import { ordersApi } from '../../shared/api';
import { formatCurrency } from '../../shared/utils/formatters';
import { ArrowRight, Calendar, Clock, Package, Search, Star, X } from 'lucide-react';
import { ReviewModal } from '../../shared/components/ReviewModal';

type OrderTabKey =
  | 'all'
  | 'awaiting_payment'
  | 'pending_confirm'
  | 'shipping'
  | 'delivered'
  | 'cancelled';

const ORDER_TABS: { key: OrderTabKey; label: string }[] = [
  { key: 'all', label: 'Tất cả' },
  { key: 'awaiting_payment', label: 'Chờ thanh toán' },
  { key: 'pending_confirm', label: 'Chờ xác nhận' },
  { key: 'shipping', label: 'Đang giao' },
  { key: 'delivered', label: 'Giao hàng thành công' },
  { key: 'cancelled', label: 'Đã hủy' },
];

const ONLINE_METHODS = new Set(['vnpay', 'momo', 'bank_transfer']);

const resolveOrderCategory = (order: any): Exclude<OrderTabKey, 'all'> => {
  const status = String(order?.status || '').trim();
  const paymentMethod = String(order?.payment_method || order?.paymentMethod || '').toLowerCase();
  const paymentStatus = String(order?.payment_status || order?.paymentStatus || '').toLowerCase();

  if (status === 'cancelled' || status === 'Đã hủy') return 'cancelled';
  if (status === 'delivered' || status === 'Đã giao hàng' || status === 'Đã giao thành công') {
    return 'delivered';
  }
  if (status === 'shipping' || status === 'shipped' || status === 'Đang giao') {
    return 'shipping';
  }
  if (
    status === 'pending' &&
    ONLINE_METHODS.has(paymentMethod) &&
    paymentStatus !== 'paid'
  ) {
    return 'awaiting_payment';
  }
  return 'pending_confirm';
};

const toLocalDateKey = (rawDate: any): string => {
  if (!rawDate) return '';
  const d = new Date(rawDate);
  if (Number.isNaN(d.getTime())) return '';
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
};

export const AccountOrdersPage: React.FC = () => {
  const { orders: storeOrders } = useAuthStore();
  const [serverOrders, setServerOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<OrderTabKey>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDate, setSelectedDate] = useState('');

  // Review Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [activeReviewProduct, setActiveReviewProduct] = useState<{
    productId: string;
    productName: string;
    orderId: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    ordersApi
      .getMyOrders()
      .then((res: any) => {
        if (!active) return;
        const data = res?.data || res;
        const list = data?.orders || (Array.isArray(data) ? data : []);
        if (Array.isArray(list) && list.length > 0) {
          setServerOrders(list);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const getStatusLabel = (order: any) => {
    const category = resolveOrderCategory(order);
    switch (category) {
      case 'awaiting_payment':
        return 'Chờ thanh toán';
      case 'pending_confirm':
        return 'Chờ xác nhận';
      case 'shipping':
        return 'Đang giao';
      case 'delivered':
        return 'Giao hàng thành công';
      case 'cancelled':
        return 'Đã hủy';
      default:
        return String(order?.status || '');
    }
  };

  // Combine or prioritize server orders over mock store orders
  const displayOrders = serverOrders.length > 0 ? serverOrders : storeOrders;

  const tabCounts = useMemo(() => {
    const counts: Record<OrderTabKey, number> = {
      all: displayOrders.length,
      awaiting_payment: 0,
      pending_confirm: 0,
      shipping: 0,
      delivered: 0,
      cancelled: 0,
    };
    for (const order of displayOrders) {
      const cat = resolveOrderCategory(order);
      counts[cat] += 1;
    }
    return counts;
  }, [displayOrders]);

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return displayOrders.filter((order: any) => {
      if (activeTab !== 'all' && resolveOrderCategory(order) !== activeTab) {
        return false;
      }

      const orderDateIso = toLocalDateKey(order.createdAt || order.date);
      if (selectedDate && orderDateIso !== selectedDate) {
        return false;
      }

      if (!q) return true;

      const orderId = String(order._id || order.id || '').toLowerCase();
      const orderNumber = String(
        order.orderNumber || (order._id ? String(order._id).slice(-8) : '') || `AV-${orderId.slice(-6)}`
      ).toLowerCase();
      const formattedDate = order.createdAt
        ? new Date(order.createdAt).toLocaleDateString('vi-VN').toLowerCase()
        : String(order.date || '').toLowerCase();

      if (
        orderId.includes(q) ||
        orderNumber.includes(q) ||
        formattedDate.includes(q) ||
        orderDateIso.includes(q)
      ) {
        return true;
      }

      const items = Array.isArray(order.items) ? order.items : [];
      return items.some((item: any) => {
        const name = String(item.product_name || item.name || '').toLowerCase();
        const sku = String(
          item.product_sku || item.variant?.sku || item.sku || item.product_id || item.productId || ''
        ).toLowerCase();
        return name.includes(q) || sku.includes(q);
      });
    });
  }, [displayOrders, activeTab, searchQuery, selectedDate]);

  const handleOpenReview = (productId: string, productName: string, orderId: string) => {
    setActiveReviewProduct({ productId, productName, orderId });
    setModalOpen(true);
  };

  return (
    <AccountLayout>
      <div className="space-y-8">
        <div>
          <span className="text-[10px] font-mono uppercase tracking-ultra text-[var(--accent)]">
            SỔ GIAO THỨC SỞ HỮU
          </span>
          <h2 className="font-display text-2xl sm:text-3xl text-[var(--text)] tracking-wide">
            Lịch Sử Đơn Hàng &amp; Biên Lai Lưu Trữ
          </h2>
          <p className="text-xs text-[var(--text-muted)] font-sans mt-1">
            Toàn bộ các sản phẩm y phục đã được ủy thác và tiến trình chuyển phát găng tay trắng.
          </p>
        </div>

        {/* Status Tabs & Search/Date Filter */}
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2 border-b border-[var(--border)] pb-3">
            {ORDER_TABS.map((tab) => {
              const isActive = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveTab(tab.key)}
                  className={`px-3.5 py-2 rounded-lg text-xs font-sans font-medium transition-colors flex items-center gap-1.5 border ${
                    isActive
                      ? 'bg-[var(--accent)] text-[var(--accent-contrast)] border-[var(--accent)] shadow-sm'
                      : 'bg-[var(--surface)] text-[var(--text-muted)] border-[var(--border)] hover:text-[var(--text)] hover:border-[var(--accent)]/40'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`text-[10px] font-mono px-1.5 py-0.5 rounded-full ${
                      isActive
                        ? 'bg-white/20 text-[var(--accent-contrast)]'
                        : 'bg-[var(--bg-alt)] text-[var(--text-muted)]'
                    }`}
                  >
                    {tabCounts[tab.key]}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-8 relative">
              <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm theo mã đơn hàng, tên sản phẩm, mã sản phẩm (SKU) hoặc ngày..."
                aria-label="Tìm kiếm đơn hàng"
                className="w-full pl-10 pr-9 py-2.5 bg-[var(--surface)] border border-[var(--border)] rounded-lg text-xs text-[var(--text)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--accent)]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Xóa từ khóa tìm kiếm"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text)]"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="sm:col-span-4 relative flex items-center gap-2">
              <div className="relative flex-1">
                <Calendar className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  aria-label="Lọc theo ngày đặt hàng"
                  className="w-full pl-10 pr-3 py-2.5 bg-[var(--surface)] border border-[var(--border)] rounded-lg text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
                />
              </div>
              {selectedDate && (
                <button
                  type="button"
                  onClick={() => setSelectedDate('')}
                  aria-label="Xóa lọc ngày"
                  className="p-2.5 rounded-lg bg-[var(--surface)] border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--text)]"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>

        {loading && displayOrders.length === 0 ? (
          <div className="space-y-4">
            {[1, 2].map((i) => (
              <div key={i} className="p-6 rounded-xl bg-[var(--surface)] border border-[var(--border)] animate-pulse space-y-4">
                <div className="h-4 bg-neutral-200 dark:bg-neutral-800 w-1/3 rounded" />
                <div className="h-16 bg-neutral-200 dark:bg-neutral-800 rounded" />
              </div>
            ))}
          </div>
        ) : filteredOrders.length === 0 ? (
          <div className="p-16 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-center space-y-4 shadow-sm">
            <Package className="w-10 h-10 text-[var(--accent)] mx-auto" />
            <h4 className="font-display text-xl text-[var(--text)]">
              {displayOrders.length === 0 ? 'Chưa Có Đơn Hàng' : 'Không Tìm Thấy Đơn Hàng Phù Hợp'}
            </h4>
            <p className="text-xs text-[var(--text-muted)] max-w-sm mx-auto">
              {displayOrders.length === 0
                ? 'Quý khách hiện chưa có đơn hàng nào được ghi nhận trong sổ lưu trữ của Maison.'
                : 'Không có đơn hàng nào khớp với trạng thái hoặc từ khóa tìm kiếm hiện tại.'}
            </p>
            {displayOrders.length === 0 ? (
              <Link
                to="/products"
                className="inline-block px-6 py-3 bg-[var(--accent)] hover:bg-[var(--color-accent-hover)] text-[var(--accent-contrast)] text-xs font-semibold uppercase tracking-widest rounded-lg transition-colors shadow-md"
              >
                Khám phá sản phẩm
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setActiveTab('all');
                  setSearchQuery('');
                  setSelectedDate('');
                }}
                className="inline-block px-6 py-3 bg-[var(--surface)] hover:bg-[var(--bg-alt)] text-[var(--text)] border border-[var(--border)] text-xs font-semibold uppercase tracking-widest rounded-lg transition-colors"
              >
                Đặt lại bộ lọc
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-6">
            {filteredOrders.map((order: any) => {
              const orderId = order._id || order.id;
              const orderNumber = order.orderNumber || order._id?.slice(-8)?.toUpperCase() || `AV-${orderId?.slice(-6)}`;
              const orderDate = order.date || (order.createdAt ? new Date(order.createdAt).toLocaleDateString('vi-VN') : 'Gần đây');
              const orderTotal = order.total || order.total_price || 0;
              const category = resolveOrderCategory(order);
              const isDelivered = category === 'delivered';
              const isCancelled = category === 'cancelled';
              const isAwaitingPayment = category === 'awaiting_payment';
              const paymentMethod = String(order.payment_method || order.paymentMethod || '').toLowerCase();
              const paymentStatus = String(order.payment_status || order.paymentStatus || '').toLowerCase();
              const providerLabel = paymentMethod === 'vnpay' ? 'VNPay' : paymentMethod === 'momo' ? 'MoMo' : 'chuyển khoản';
              const holdUntil = order.payment_expires_at
                ? new Date(order.payment_expires_at).toLocaleString('vi-VN', {
                    hour: '2-digit',
                    minute: '2-digit',
                    day: '2-digit',
                    month: '2-digit',
                  })
                : null;
              const items = Array.isArray(order.items) ? order.items : [];

              return (
                <div
                  key={orderId}
                  className="p-6 rounded-xl bg-[var(--surface)] border border-[var(--border)] space-y-4 hover:border-[var(--accent)]/40 transition-colors shadow-sm"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-[var(--border)] pb-4 text-xs font-sans gap-2">
                    <div className="flex items-center gap-3">
                      <span className="font-mono text-[var(--accent)] font-bold text-sm">
                        {orderNumber}
                      </span>
                      <span className="text-[var(--text-muted)]">•</span>
                      <span className="text-[var(--text-muted)]">{orderDate}</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span
                        className={`px-2.5 py-1 rounded-full font-mono text-[10px] uppercase border ${
                          isDelivered
                            ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                            : isCancelled
                            ? 'bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/20'
                            : isAwaitingPayment
                            ? 'bg-orange-500/10 text-orange-600 dark:text-orange-400 border-orange-500/20'
                            : 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20'
                        }`}
                      >
                        {getStatusLabel(order)}
                      </span>
                      <span className="font-mono text-[var(--text)] font-semibold text-sm">
                        {formatCurrency(orderTotal)}
                      </span>
                    </div>
                  </div>

                  {isAwaitingPayment && (
                    <div className="px-3.5 py-2.5 rounded-lg bg-amber-500/10 border border-amber-500/25 text-[11px] text-amber-800 dark:text-amber-300 flex items-center gap-2">
                      <Clock className="w-4 h-4 shrink-0" />
                      <span>
                        {paymentStatus === 'failed'
                          ? `Thanh toán ${providerLabel} chưa thành công — Hệ thống đang giữ hàng trong 24 tiếng${holdUntil ? ` (đến ${holdUntil})` : ''}.`
                          : `Đơn hàng đang chờ thanh toán qua ${providerLabel}${holdUntil ? ` (giữ hàng đến ${holdUntil})` : ' (giữ hàng trong 24 tiếng)'}.`}
                      </span>
                    </div>
                  )}

                  {/* Items */}
                  <div className="divide-y divide-[var(--border)]">
                    {items.map((item: any) => {
                      const itemId = item._id || item.id || `${orderId}-${Math.random()}`;
                      const productId = item.product_id || item.productId || item.product?._id || item.product || '';
                      const productName = item.product_name || item.name || 'Sản phẩm Haute Couture';
                      const productImage = item.product_image || item.image || item.variant?.image_url || '/placeholder.png';
                      const itemPrice = item.price || 0;
                      const itemQuantity = item.quantity || 1;
                      const itemColor = item.color || item.variant?.color || '';
                      const itemSize = item.size || item.variant?.size || '';

                      return (
                        <div
                          key={itemId}
                          className="py-3.5 first:pt-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <img
                              src={productImage}
                              alt=""
                              className="w-12 h-14 object-cover rounded bg-[var(--bg-alt)] border border-[var(--border)] flex-shrink-0"
                            />
                            <div className="min-w-0">
                              <p className="font-serif text-[var(--text)] font-medium truncate">
                                {productName}
                              </p>
                              <p className="text-[11px] text-[var(--text-muted)]">
                                Số lượng: {itemQuantity}
                                {itemColor && ` • ${itemColor}`}
                                {itemSize && ` • Cỡ ${itemSize}`}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                            <span className="font-mono text-[var(--text-muted)]">
                              {formatCurrency(itemPrice * itemQuantity)}
                            </span>

                            {/* "Viết đánh giá" button: ONLY visible if the order is delivered */}
                            {isDelivered && (
                              <button
                                type="button"
                                onClick={() => handleOpenReview(String(productId), productName, String(orderId))}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--accent)]/10 hover:bg-[var(--accent)]/25 text-[var(--accent)] hover:text-[var(--color-accent-hover)] text-[11px] font-medium tracking-wide border border-[var(--accent)]/30 transition-all cursor-pointer shadow-sm"
                              >
                                <Star className="w-3.5 h-3.5 fill-current" />
                                <span>Viết đánh giá</span>
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="pt-2 flex justify-end">
                    <Link
                      to={`/orders/${orderId}`}
                      className="inline-flex items-center gap-1.5 text-xs uppercase tracking-wider text-[var(--accent)] hover:underline font-medium"
                    >
                      <span>Xem chi tiết &amp; Biên lai</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Review Modal */}
      {activeReviewProduct && (
        <ReviewModal
          isOpen={modalOpen}
          onClose={() => {
            setModalOpen(false);
            setActiveReviewProduct(null);
          }}
          productId={activeReviewProduct.productId}
          productName={activeReviewProduct.productName}
          orderId={activeReviewProduct.orderId}
        />
      )}
    </AccountLayout>
  );
};
