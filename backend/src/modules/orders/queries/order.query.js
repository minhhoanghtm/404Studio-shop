import orderRepository from "../order.repository.js";
import mongoose from "mongoose";
import { AppError } from "../../../common/exceptions/AppError.js";

export const getOrderDetail = async (orderId) => {
  return await orderRepository.findItemsWithDetails({ order_id: orderId });
};

export const getMyOrders = async (userIdString) => {
  const userId = new mongoose.Types.ObjectId(userIdString);
  return await orderRepository.aggregate([
    {
      $match: { user_id: userId },
    },
    {
      $sort: { createdAt: -1 },
    },
    {
      $project: {
        user_id: 1,
        total_price: 1,
        status: 1,
        payment_method: 1,
        payment_status: 1,
        payment_expires_at: 1,
        shipping_address: 1,
        phone_number: 1,
        createdAt: 1,
        updatedAt: 1,
      },
    },
    {
      $lookup: {
        from: "order_items",
        let: { orderId: "$_id" },
        pipeline: [
          {
            $match: {
              $expr: {
                $eq: ["$order_id", "$$orderId"],
              },
            },
          },
          {
            $lookup: {
              from: "product_variants",
              localField: "variant_id",
              foreignField: "_id",
              as: "variant",
            },
          },
          {
            $lookup: {
              from: "products",
              localField: "product_id",
              foreignField: "_id",
              as: "product",
            },
          },
          {
            $unwind: {
              path: "$variant",
              preserveNullAndEmptyArrays: true,
            },
          },
          {
            $unwind: {
              path: "$product",
              preserveNullAndEmptyArrays: true,
            },
          },
          {
            $addFields: {
              product_slug: { $ifNull: ["$product_slug", "$product.slug"] },
              product_sku: { $ifNull: ["$variant.sku", "$product.sku"] },
            },
          },
          {
            $project: {
              product_id: 1,
              product_name: 1,
              product_image: 1,
              product_slug: 1,
              product_sku: 1,
              quantity: 1,
              price: 1,
              "variant.color": 1,
              "variant.size": 1,
              "variant.sku": 1,
              "variant.stock": 1,
              "variant.image_url": 1,
            },
          },
        ],
        as: "items",
      },
    },
  ]);
};

export const getAllOrders = async ({ page = 1, limit = 10, status, search, startDate, endDate }) => {
  const query = {};
  if (status) {
    query.status = status;
  }

  if (startDate || endDate) {
    query.createdAt = {};
    if (startDate) {
      const start = new Date(startDate);
      if (!isNaN(start.getTime())) {
        start.setHours(0, 0, 0, 0);
        query.createdAt.$gte = start;
      }
    }
    if (endDate) {
      const end = new Date(endDate);
      if (!isNaN(end.getTime())) {
        end.setHours(23, 59, 59, 999);
        query.createdAt.$lte = end;
      }
    }
  }

  if (search) {
    const trimmedSearch = String(search).trim().slice(0, 120);
    const escapedSearch = trimmedSearch.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const orConditions = [
      { "shipping_address.full_name": { $regex: escapedSearch, $options: "i" } },
      { "shipping_address.phone": { $regex: escapedSearch, $options: "i" } },
    ];

    if (mongoose.Types.ObjectId.isValid(trimmedSearch)) {
      orConditions.push({ _id: new mongoose.Types.ObjectId(trimmedSearch) });
    } else {
      orConditions.push({
        $expr: {
          $regexMatch: {
            input: { $toString: "$_id" },
            regex: escapedSearch,
            options: "i",
          },
        },
      });
    }
    query.$or = orConditions;
  }

  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.min(Math.max(1, Number(limit) || 10), 100);
  const skip = (safePage - 1) * safeLimit;
  const [orders, total] = await Promise.all([
    orderRepository.find(query, { createdAt: -1 }, skip, safeLimit),
    orderRepository.countDocuments(query),
  ]);

  return {
    items: orders,
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      totalPages: Math.ceil(total / safeLimit),
    }
  };
};

export const getKPIs = async () => {
  const deliveredFilter = {
    status: "delivered",
    payment_status: { $ne: "refunded" },
    $or: [
      { payment_method: "cod" },
      { payment_status: "paid" }
    ]
  };

  // Combine totalRevenue + totalOrders in 1 pass, use indexed $group for distinct customers,
  // and filter Order FIRST before joining order_items by order_id index.
  const [revenueAndOrdersStats, customerAgg, totalSoldProductsData] = await Promise.all([
    orderRepository.aggregate([
      { $match: deliveredFilter },
      {
        $group: {
          _id: null,
          totalRevenue: { $sum: "$total_price" },
          totalOrders: { $sum: 1 },
        },
      },
    ]),
    orderRepository.aggregate([
      { $match: { user_id: { $ne: null } } },
      { $group: { _id: "$user_id" } },
      { $count: "count" },
    ]),
    orderRepository.aggregate([
      { $match: deliveredFilter },
      { $project: { _id: 1 } },
      {
        $lookup: {
          from: "order_items",
          localField: "_id",
          foreignField: "order_id",
          as: "items",
        },
      },
      { $unwind: "$items" },
      {
        $group: {
          _id: null,
          totalSoldProducts: { $sum: "$items.quantity" },
        },
      },
    ]),
  ]);

  const totalRevenue = revenueAndOrdersStats?.[0]?.totalRevenue || 0;
  const totalOrders = revenueAndOrdersStats?.[0]?.totalOrders || 0;
  const totalCustomersCount = customerAgg?.[0]?.count || 0;
  const totalSoldProducts = totalSoldProductsData?.[0]?.totalSoldProducts || 0;
  const avgOrderValue = totalOrders > 0 ? totalRevenue / totalOrders : 0;

  return {
    totalRevenue,
    totalOrders,
    totalCustomers: totalCustomersCount,
    totalSoldProducts,
    avgOrderValue,
  };
};

export const getRevenueOverview = async (type = "month", options = {}) => {
  const normalizedType = type === "90d" ? "quarter" : type;
  if (!["week", "month", "quarter", "year", "custom"].includes(normalizedType)) {
    throw new AppError("type phải là week | month | quarter | 90d | year | custom", 400);
  }

  let now = new Date();
  const startDate = new Date();

  if (normalizedType === "week") {
    startDate.setDate(now.getDate() - 6);
  } else if (normalizedType === "month") {
    startDate.setDate(now.getDate() - 29);
  } else if (normalizedType === "quarter") {
    startDate.setDate(now.getDate() - 89);
  } else if (normalizedType === "year") {
    startDate.setMonth(now.getMonth() - 11);
  } else if (normalizedType === "custom") {
    const rawStart = options?.startDate ? new Date(options.startDate) : null;
    const rawEnd = options?.endDate ? new Date(options.endDate) : null;
    if (!rawStart || Number.isNaN(rawStart.getTime()) || !rawEnd || Number.isNaN(rawEnd.getTime())) {
      throw new AppError("Kỳ tùy chọn yêu cầu startDate và endDate hợp lệ", 400);
    }
    if (rawStart > rawEnd) {
      throw new AppError("startDate không được lớn hơn endDate", 400);
    }
    const maxSpanMs = 735 * 24 * 60 * 60 * 1000;
    if (rawEnd.getTime() - rawStart.getTime() > maxSpanMs) {
      throw new AppError("Khoảng thời gian tùy chọn tối đa 735 ngày", 400);
    }
    rawEnd.setHours(23, 59, 59, 999);
    startDate.setTime(rawStart.getTime());
    startDate.setHours(0, 0, 0, 0);
    now = rawEnd;
  }

  const spanDays = Math.ceil((now.getTime() - startDate.getTime()) / (24 * 60 * 60 * 1000));
  const groupFormat = normalizedType === "year" || spanDays > 120 ? "%Y-%m" : "%Y-%m-%d";

  const revenueData = await orderRepository.aggregate([
    {
      $match: {
        status: "delivered",
        payment_status: { $ne: "refunded" },
        $or: [{ payment_method: "cod" }, { payment_status: "paid" }],
        createdAt: {
          $gte: startDate,
          $lte: now,
        },
      },
    },
    {
      $addFields: {
        createdAtDate: { $toDate: "$createdAt" },
      },
    },
    {
      $group: {
        _id: {
          $dateToString: {
            format: groupFormat,
            date: "$createdAtDate",
          },
        },
        totalRevenue: { $sum: "$total_price" },
        ordersCount: { $sum: 1 },
      },
    },
    {
      $sort: { _id: 1 },
    },
  ]);

  return revenueData.map((item) => ({
    date: item._id,
    revenue: item.totalRevenue,
    orders: item.ordersCount || 0,
  }));
};

export const getOrderStats = async (userId) => {
  const matchStage = {};
  if (userId) {
    matchStage.user_id = new mongoose.Types.ObjectId(userId);
  }

  const stats = await orderRepository.aggregate([
    {
      $match: matchStage,
    },
    {
      $group: {
        _id: null,
        totalOrders: { $sum: 1 },
        deliveredOrders: {
          $sum: { $cond: [{ $eq: ["$status", "delivered"] }, 1, 0] },
        },
        pendingOrders: {
          $sum: { $cond: [{ $eq: ["$status", "pending"] }, 1, 0] },
        },
        cancelledOrders: {
          $sum: { $cond: [{ $eq: ["$status", "cancelled"] }, 1, 0] },
        },
        confirmedOrders: {
          $sum: { $cond: [{ $eq: ["$status", "confirmed"] }, 1, 0] },
        },
        shippingOrders: {
          $sum: { $cond: [{ $eq: ["$status", "shipping"] }, 1, 0] },
        },
      },
    },
    {
      $project: {
        _id: 0,
        totalOrders: 1,
        deliveredOrders: 1,
        pendingOrders: 1,
        cancelledOrders: 1,
        confirmedOrders: 1,
        shippingOrders: 1,
      },
    },
  ]);

  return (
    stats[0] || {
      totalOrders: 0,
      deliveredOrders: 0,
      pendingOrders: 0,
      cancelledOrders: 0,
      confirmedOrders: 0,
      shippingOrders: 0,
    }
  );
};

export const getPurchasePerformance = async () => {
  const stats = await orderRepository.aggregate([
    {
      $facet: {
        orderStats: [
          {
            $group: {
              _id: null,
              totalOrders: { $sum: 1 },
              placedOrders: {
                $sum: { $cond: [{ $ne: ["$status", "cancelled"] }, 1, 0] },
              },
              deliveredOrders: {
                $sum: { $cond: [{ $eq: ["$status", "delivered"] }, 1, 0] },
              },
              cancelledOrders: {
                $sum: { $cond: [{ $eq: ["$status", "cancelled"] }, 1, 0] },
              },
              totalPaid: {
                $sum: {
                  $cond: [
                    { $eq: ["$status", "delivered"] },
                    "$total_price",
                    0,
                  ],
                },
              },
            },
          },
        ],
        productStats: [
          { $match: { status: "delivered" } },
          {
            $lookup: {
              from: "order_items",
              localField: "_id",
              foreignField: "order_id",
              as: "items",
            },
          },
          { $unwind: { path: "$items", preserveNullAndEmptyArrays: true } },
          {
            $group: {
              _id: null,
              totalProductsPurchased: {
                $sum: { $ifNull: ["$items.quantity", 0] },
              },
            },
          },
        ],
      },
    },
  ]);

  const data = {
    totalOrders: 0,
    placedOrders: 0,
    deliveredOrders: 0,
    cancelledOrders: 0,
    totalPaid: 0,
    totalProductsPurchased: 0,
  };

  const orderStats = stats?.[0]?.orderStats?.[0] || {};
  const productStats = stats?.[0]?.productStats?.[0] || {};

  const mergedData = {
    ...data,
    ...orderStats,
    totalProductsPurchased: productStats.totalProductsPurchased || 0,
  };

  const cancelRate =
    mergedData.totalOrders > 0
      ? ((mergedData.cancelledOrders / mergedData.totalOrders) * 100).toFixed(
          2,
        )
      : 0;

  return {
    totalOrders: mergedData.totalOrders,
    placedOrders: mergedData.placedOrders,
    deliveredOrders: mergedData.deliveredOrders,
    cancelledOrders: mergedData.cancelledOrders,
    totalPaid: mergedData.totalPaid,
    totalProductsPurchased: mergedData.totalProductsPurchased || 0,
    cancelRate: `${cancelRate}%`,
  };
};
