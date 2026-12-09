import { Order, OrderItem } from "./order.model.js";
import User from "../users/user.model.js";
import { addOrderThankYouEmailJob } from "../../queues/index.js";
import { sendOrderThankYouEmail } from "../../providers/email.provider.js";

const formatShippingAddress = (addr) => {
  if (!addr) return "";
  return [addr.address_detail, addr.ward, addr.district, addr.city].filter(Boolean).join(", ");
};

export const sendOrderThankYouEmailForOrder = async (order, { items = null } = {}) => {
  if (!order?._id) return { sent: false, reason: "missing_order" };
  if (Order?.db && Order.db.readyState !== 1) {
    return { sent: false, reason: "db_not_connected" };
  }

  try {
    const claimed = await Order.findOneAndUpdate(
      { _id: order._id, thank_you_email_sent_at: null },
      { $set: { thank_you_email_sent_at: new Date() } },
      { new: true }
    ).lean();

    if (!claimed) {
      return { sent: false, reason: "already_sent_or_missing" };
    }

    let recipientEmail = claimed.guest_email || order.guest_email || null;
    let customerName = claimed.shipping_address?.full_name || order.shipping_address?.full_name || "Quý khách";

    if (!recipientEmail && claimed.user_id) {
      const user = await User.findById(claimed.user_id).select("email fullName").lean();
      if (user?.email) {
        recipientEmail = user.email;
      }
      if (user?.fullName && (!customerName || customerName === "Quý khách")) {
        customerName = user.fullName;
      }
    }

    if (!recipientEmail) {
      return { sent: false, reason: "no_email" };
    }

    const orderItems = Array.isArray(items) && items.length > 0
      ? items
      : await OrderItem.find({ order_id: order._id }).lean();

    const orderDetails = {
      orderId: String(claimed._id),
      orderCode: String(claimed._id).slice(-8).toUpperCase(),
      customerName,
      totalPrice: claimed.total_price ?? order.total_price ?? 0,
      paymentMethod: claimed.payment_method || order.payment_method || "cod",
      shippingAddress: formatShippingAddress(claimed.shipping_address || order.shipping_address),
      items: orderItems.map((item) => ({
        product_name: item.product_name || item.name || "Sản phẩm",
        quantity: item.quantity || 1,
        price: item.price || 0,
      })),
    };

    try {
      await addOrderThankYouEmailJob(recipientEmail, orderDetails);
    } catch (queueErr) {
      console.warn("[OrderEmail] Queue unavailable, sending thank-you email directly:", queueErr?.message);
      await sendOrderThankYouEmail(recipientEmail, orderDetails);
    }

    return { sent: true, email: recipientEmail };
  } catch (err) {
    console.warn("[OrderEmail] Failed to send order thank-you email:", err?.message);
    return { sent: false, reason: "error", error: err?.message };
  }
};
