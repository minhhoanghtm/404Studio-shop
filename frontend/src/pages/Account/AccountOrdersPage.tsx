import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { AccountLayout } from './AccountLayout';
import { useAuthStore } from '../../shared/stores/useAuthStore';
import { ordersApi } from '../../shared/api';
import { formatCurrency } from '../../shared/utils/formatters';
import { ArrowRight, Package, Star } from 'lucide-react';
import { ReviewModal } from '../../shared/components/ReviewModal';

export const AccountOrdersPage: React.FC = () => {
  const { orders: storeOrders } = useAuthStore();
  const [serverOrders, setServerOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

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

  const getStatusLabel = (status: string) => {
    switch (status) {
      case 'delivered':
      case 'Đã giao hàng':
      case 'Đã giao thành công':
        return 'Đã giao thành công';
      case 'shipped':
        return 'Đang chuyển phát ngoại giao';
      case 'processing':
        return 'Đang chuẩn bị & kiểm định';
      case 'cancelled':
        return 'Đã hủy';
      default:
        return status;
    }
  };

  // Combine or prioritize server orders over mock store orders
  const displayOrders = serverOrders.length > 0 ? serverOrders : storeOrders;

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

        {loading && displayOrders.length === 0 ? (
          <div className="space-y-4">
            {[1, 2].map((i) => (
              <div key={i} className="p-6 rounded-xl bg-[var(--surface)] border border-[var(--border)] animate-pulse space-y-4">
                <div className="h-4 bg-neutral-200 dark:bg-neutral-800 w-1/3 rounded" />
                <div className="h-16 bg-neutral-200 dark:bg-neutral-800 rounded" />
              </div>
            ))}
          </div>
        ) : displayOrders.length === 0 ? (
          <div className="p-16 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-center space-y-4 shadow-sm">
            <Package className="w-10 h-10 text-[var(--accent)] mx-auto" />
            <h4 className="font-display text-xl text-[var(--text)]">Chưa Có Đơn Hàng</h4>
            <p className="text-xs text-[var(--text-muted)] max-w-sm mx-auto">
              Quý khách hiện chưa có đơn hàng nào được ghi nhận trong sổ lưu trữ của Maison.
            </p>
            <Link
              to="/products"
              className="inline-block px-6 py-3 bg-[var(--accent)] hover:bg-[var(--color-accent-hover)] text-[var(--accent-contrast)] text-xs font-semibold uppercase tracking-widest rounded-lg transition-colors shadow-md"
            >
              Khám phá sản phẩm
            </Link>
          </div>
        ) : (
          <div className="space-y-6">
            {displayOrders.map((order: any) => {
              const orderId = order._id || order.id;
              const orderNumber = order.orderNumber || order._id?.slice(-8)?.toUpperCase() || `AV-${orderId?.slice(-6)}`;
              const orderDate = order.date || (order.createdAt ? new Date(order.createdAt).toLocaleDateString('vi-VN') : 'Gần đây');
              const orderTotal = order.total || order.total_price || 0;
              const orderStatus = order.status;
              const isDelivered =
                orderStatus === 'delivered' ||
                orderStatus === 'Đã giao hàng' ||
                orderStatus === 'Đã giao thành công';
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
                            : 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20'
                        }`}
                      >
                        {getStatusLabel(orderStatus)}
                      </span>
                      <span className="font-mono text-[var(--text)] font-semibold text-sm">
                        {formatCurrency(orderTotal)}
                      </span>
                    </div>
                  </div>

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
