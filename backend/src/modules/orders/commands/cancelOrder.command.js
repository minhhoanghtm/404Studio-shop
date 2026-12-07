import orderRepository from "../order.repository.js";
import productFacade from "../../products/product.facade.js";
import { Order, OrderItem } from "../order.model.js";
import { AppError } from "../../../common/exceptions/AppError.js";
import CampaignProduct from "../../campaigns/campaignProduct.model.js";
import CampaignPurchase from "../../campaigns/campaignPurchase.model.js";
import pricingService from "../../campaigns/pricing.service.js";
import { Product } from "../../products/product.model.js";
import {
  isCountedAsDeliveredSold,
  adjustProductSoldCountForOrder,
} from "../../products/productStats.service.js";

export const restoreOrderStock = async (order, session = null) => {
  // Atomic guard to prevent double restore
  const updatedOrder = await Order.findOneAndUpdate(
    { _id: order._id, stock_deducted: true },
    { $set: { stock_deducted: false } },
    { returnDocument: 'after', session }
  );

  if (!updatedOrder) {
    return; // Already restored or never deducted
  }

  const orderItems = await OrderItem.find({ order_id: order._id }).session(session);
  if (orderItems && orderItems.length > 0) {
    await productFacade.restoreStock(orderItems, session, { orderId: order._id });

    // Hoàn lại suất Flash Sale và giải phóng hạn mức mua
    for (const item of orderItems) {
      if (item.campaign_id) {
        const filter = {
          campaign_id: item.campaign_id,
          product_id: item.product_id,
        };
        if (item.variant_id) {
          filter.$or = [{ variant_id: item.variant_id }, { variant_id: null }];
        }
        await CampaignProduct.updateOne(
          filter,
          { $inc: { sold: -Math.abs(item.quantity) } },
          { session }
        );
      } else if (item.original_price && Number(item.price) < Number(item.original_price)) {
        await Product.updateOne(
          { _id: item.product_id, saleStock: { $ne: null } },
          { $inc: { saleStock: Math.abs(item.quantity) } },
          { session }
        );
      }
    }
    await CampaignPurchase.deleteMany({ order_id: order._id }).session(session);
    await pricingService.invalidateActiveCampaignsCache().catch(() => {});
  }
};

export const cancelExpiredOrder = async (orderId) => {
  const existingOrder = await orderRepository.findById(orderId, { lean: true });
  if (!existingOrder) {
    throw new AppError("Đơn hàng không tồn tại", 404);
  }

  if (existingOrder.status !== "pending" || existingOrder.payment_status === "paid") {
    return existingOrder; // Already processed or paid
  }

  // Atomic claim so a concurrent VNPay/MoMo IPN payment cannot be overwritten back to cancelled/failed
  const updatedOrder = await Order.findOneAndUpdate(
    {
      _id: orderId,
      status: "pending",
      payment_status: { $ne: "paid" },
    },
    {
      $set: {
        status: "cancelled",
        payment_status: "failed",
      },
    },
    { returnDocument: "after" }
  );

  if (!updatedOrder) {
    return await orderRepository.findById(orderId);
  }

  console.log(`⏰ [Expired Check] Auto cancelling expired order ${orderId}...`);
  await restoreOrderStock(updatedOrder);

  // Ghi nhận sự kiện order_cancelled vào tracking
  import("../../tracking/tracking.service.js")
    .then(({ default: trackingService }) => {
      trackingService.trackOrderCancelled(updatedOrder);
    })
    .catch(() => {});

  // Trigger socket notification
  import("../../../sockets/events.js")
    .then(({ emitOrderStatusChanged, emitPaymentUpdated }) => {
      emitOrderStatusChanged(updatedOrder);
      emitPaymentUpdated(updatedOrder);
    })
    .catch((err) =>
      console.error("Failed to emit order socket notification:", err.message),
    );

  return updatedOrder;
};

export const deleteOrder = async (id) => {
  const order = await orderRepository.findById(id);
  if (!order) {
    throw new AppError("Đơn hàng không tồn tại", 404);
  }

  if (isCountedAsDeliveredSold(order.status, order.payment_status)) {
    await adjustProductSoldCountForOrder(order._id, -1);
  }

  await restoreOrderStock(order);

  const deleted = await orderRepository.findByIdAndDelete(id);
  return deleted;
};
