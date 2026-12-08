import mongoose from "mongoose";
import orderRepository from "../order.repository.js";
import { restoreOrderStock } from "./cancelOrder.command.js";
import { AppError } from "../../../common/exceptions/AppError.js";
import { emitOrderStatusChanged, emitPaymentUpdated } from "../../../sockets/events.js";
import { syncOrderSoldCountOnTransition } from "../../products/productStats.service.js";

export const updateOrder = async (id, orderBody) => {
  const order = await orderRepository.findById(id);
  if (!order) {
    throw new AppError("Đơn hàng không tồn tại", 404);
  }

  const oldStatus = order.status;
  if (orderBody.status !== undefined && orderBody.status !== "cancelled") throw new AppError("Khách hàng chỉ có thể yêu cầu hủy đơn hàng", 403);
  if (orderBody.status === "cancelled" && oldStatus !== "cancelled" && !["pending", "confirmed"].includes(oldStatus)) throw new AppError("Đơn hàng không thể hủy ở trạng thái hiện tại", 400);

  // BẢO MẬT: Chống Mass Assignment - Whitelist các trường thông tin được phép cập nhật
  const safeCustomerFields = ["shipping_address", "phone_number", "note", "recipient_name"];
  for (const field of safeCustomerFields) {
    if (orderBody[field] !== undefined) {
      order[field] = orderBody[field];
    }
  }

  // Cập nhật trạng thái nếu hợp lệ
  if (orderBody.status === "cancelled") {
    order.status = orderBody.status;
  }

  if (order.status === "cancelled" && oldStatus !== "cancelled") {
    await restoreOrderStock(order);
  }

  await order.save();

  await syncOrderSoldCountOnTransition({
    orderId: order._id,
    oldStatus,
    newStatus: order.status,
    oldPaymentStatus: order.payment_status,
    newPaymentStatus: order.payment_status,
  });

  if (order.status !== oldStatus) emitOrderStatusChanged(order);

  return order;
};

export const updateOrderStatus = async (id, status, paymentStatus = undefined) => {
  const order = await orderRepository.findById(id);
  if(!order) {
    throw new AppError("Đơn hàng không tồn tại", 404);
  }
  
  const oldStatus = order.status;
  const oldPaymentStatus = order.payment_status;
  if (status === "refunded") {
    order.payment_status = "refunded";
  } else {
    order.status = status === "shipped" ? "shipping" : status;
  }

  if (paymentStatus !== undefined) {
    order.payment_status = paymentStatus;
  }
  
  if (order.status === "cancelled" && oldStatus !== "cancelled") {
    await restoreOrderStock(order);
  }
  
  if (order.status === "delivered" && oldStatus !== "delivered") {
    if (order.payment_method === "cod") {
      order.payment_status = "paid";
      order.paid_at = new Date();
    }
    // Ghi nhận sự kiện purchase_completed khi đơn hàng đã giao thành công
    import("../../tracking/tracking.service.js")
      .then(({ default: trackingService }) => {
        trackingService.trackPurchaseCompleted(order);
      })
      .catch((err) => console.warn("[Tracking] Lỗi ghi nhận purchase_completed khi giao hàng:", err.message));
  }
  
  await order.save();

  if (order.payment_status === "paid") {
    import("../orderEmail.service.js")
      .then(({ sendOrderThankYouEmailForOrder }) => sendOrderThankYouEmailForOrder(order))
      .catch((err) =>
        console.warn("[OrderEmail] Lỗi gửi email cảm ơn (updateOrderStatus):", err.message)
      );
  }

  await syncOrderSoldCountOnTransition({
    orderId: order._id,
    oldStatus,
    newStatus: order.status,
    oldPaymentStatus,
    newPaymentStatus: order.payment_status,
  });

  if (order.status !== oldStatus) emitOrderStatusChanged(order);
  if (order.payment_status !== oldPaymentStatus) emitPaymentUpdated(order);
  return order;
};

export const paymentCallback = async (orderId, status, transactionId) => {
  const order = await orderRepository.findById(orderId);
  if (!order) {
    throw new AppError("Đơn hàng không tồn tại", 404);
  }

  const oldStatus = order.status;
  const oldPaymentStatus = order.payment_status;
  if (status === "success") {
    const isFirstTimePaid = order.payment_status !== "paid";
    order.payment_status = "paid";
    order.transaction_id = transactionId;
    order.paid_at = new Date();
    order.status = "confirmed";

    // Ghi nhận sự kiện purchase_completed khi thanh toán online được xác minh thành công (chống trùng webhook)
    if (isFirstTimePaid) {
      import("../../tracking/tracking.service.js")
        .then(({ default: trackingService }) => {
          trackingService.trackPurchaseCompleted(order);
        })
        .catch((err) => console.warn("[Tracking] Lỗi ghi nhận purchase_completed qua payment callback:", err.message));
      import("../orderEmail.service.js")
        .then(({ sendOrderThankYouEmailForOrder }) => sendOrderThankYouEmailForOrder(order))
        .catch((err) =>
          console.warn("[OrderEmail] Lỗi gửi email cảm ơn (paymentCallback):", err.message)
        );
    }
  } else {
    order.payment_status = "failed";
  }
  await order.save();
  if (order.status !== oldStatus) emitOrderStatusChanged(order);
  if (order.payment_status !== oldPaymentStatus) emitPaymentUpdated(order);

  return order;
};

// OrderItem methods
export const createOrderItem = async (itemData) => {
  if (itemData && itemData.product_id) {
    if (!mongoose.Types.ObjectId.isValid(itemData.product_id)) {
      throw new AppError("product_id không hợp lệ", 400);
    }
    itemData.product_id = new mongoose.Types.ObjectId(itemData.product_id);
  }
  return await orderRepository.createItem(itemData);
};

export const updateOrderItem = async (id, itemData) => {
  const updated = await orderRepository.findItemByIdAndUpdate(id, itemData, {
    new: true,
  });
  if (!updated) {
    throw new AppError("Không tìm thấy sản phẩm trong đơn hàng", 404);
  }
  return updated;
};

export const deleteOrderItem = async (id) => {
  const deleted = await orderRepository.findItemByIdAndDelete(id);
  if (!deleted) {
    throw new AppError("Không tìm thấy sản phẩm trong đơn hàng", 404);
  }
  return deleted;
};
