import voucherService, { normalizeVoucherDto } from "./voucher.service.js";
import { AppError } from "../../common/exceptions/AppError.js";
import Category from "../categories/category.model.js";

const defaultShippingFeeForSubtotal = (subtotal) =>
  subtotal >= 1000000 || subtotal === 0 ? 0 : 30000;

// USER / PUBLIC CONTROLLERS

export const getPublicVouchers = async (req, res, next) => {
  try {
    const now = Date.now();
    let vouchers = (await voucherService.getPublicVouchers()).filter((v) => Date.parse(v.endAt) > now);
    const { type, scope, sort, page, limit } = req.query;
    if (scope === "mine") {
      if (!req.user?.userId) throw new AppError("Vui lòng đăng nhập để xem ví ưu đãi", 401);
      const wallet = await voucherService.getUserWallet(req.user.userId, "CLAIMED");
      vouchers = wallet.map((row) => normalizeVoucherDto(row.voucherId))
        .filter((v) => v?.active && Date.parse(v.endAt) > now);
    }
    if (["percent", "fixed", "freeship"].includes(type)) vouchers = vouchers.filter((v) => v.type === type);
    if (sort === "ending") vouchers.sort((a, b) => Date.parse(a.endAt) - Date.parse(b.endAt));
    const pageSize = Math.min(50, Math.max(1, Number.parseInt(limit, 10) || 12));
    const current = Math.max(1, Number.parseInt(page, 10) || 1);
    const paginated = page !== undefined || limit !== undefined;
    let data = paginated ? vouchers.slice((current - 1) * pageSize, current * pageSize) : vouchers;
    if (paginated) {
      const ids = [...new Set(data.flatMap((v) => (v.applicableCategories || []).map(String)))];
      if (ids.length) {
        const categories = await Category.find({ _id: { $in: ids } }).select("name").lean();
        const names = new Map(categories.map((category) => [String(category._id), category.name]));
        data = data.map((v) => ({
          ...v,
          categoryNames: (v.applicableCategories || []).map((id) => names.get(String(id))).filter(Boolean),
        }));
      }
    }
    return res.status(200).json({
      success: true,
      data,
      ...(paginated && { pagination: { page: current, limit: pageSize, total: vouchers.length } }),
    });
  } catch (error) {
    next(error);
  }
};

export const getHomepagePublicVouchers = async (req, res, next) => {
  try {
    const vouchers = await voucherService.getHomepagePublicVouchers();
    return res.status(200).json({
      success: true,
      data: vouchers,
    });
  } catch (error) {
    next(error);
  }
};

export const claimVoucher = async (req, res, next) => {
  try {
    const userId = req.user.userId;
    const voucherId = req.params.id || req.body?.voucherId;

    if (!voucherId) {
      return res.status(400).json({
        success: false,
        message: "Mã định danh voucher (voucherId) là bắt buộc",
      });
    }

    const claimed = await voucherService.claimVoucher(userId, voucherId);
    return res.status(200).json({
      success: true,
      message: "Nhận mã giảm giá thành công",
      data: claimed,
    });
  } catch (error) {
    next(error);
  }
};

export const getUserWallet = async (req, res, next) => {
  try {
    const userId = req.user.userId;
    const { status } = req.query; // Optional filter: CLAIMED, USED, EXPIRED
    const rows = (await voucherService.getUserWallet(userId)).flatMap((row) => {
      const voucher = normalizeVoucherDto(row.voucherId);
      if (!voucher) return [];
      const displayStatus = row.status === "CLAIMED" && Date.parse(voucher.endAt) <= Date.now() ? "EXPIRED" : row.status;
      return !status || status === displayStatus ? [{ ...row.toObject(), voucherId: voucher, status: displayStatus }] : [];
    });
    const categoryIds = [...new Set(rows.flatMap((r) => (r.voucherId?.applicableCategories || []).map(String)))];
    if (categoryIds.length > 0) {
      const categories = await Category.find({ _id: { $in: categoryIds } }).select("name").lean();
      const names = new Map(categories.map((c) => [String(c._id), c.name]));
      rows.forEach((r) => {
        if (r.voucherId) {
          r.voucherId.categoryNames = (r.voucherId.applicableCategories || [])
            .map((id) => names.get(String(id)))
            .filter(Boolean);
        }
      });
    }
    return res.status(200).json({
      success: true,
      data: rows,
    });
  } catch (error) {
    next(error);
  }
};

export const checkVoucherByCode = async (req, res, next) => {
  try {
    const userId = req.user?.userId || null;
    const code = typeof req.query?.code === "string" ? req.query.code : "";
    const result = await voucherService.checkVoucherByCode(userId, code);
    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};

export const unsaveVoucher = async (req, res, next) => {
  try {
    await voucherService.unsaveVoucher(req.user.userId, req.params.id);
    return res.sendStatus(204);
  } catch (error) { next(error); }
};

export const getBestForCart = async (req, res, next) => {
  try {
    const raw = req.query.items;
    if (raw !== undefined && (typeof raw !== "string" || raw.length > 12000)) throw new AppError("Giỏ hàng không hợp lệ", 400);
    let items;
    try { items = raw ? JSON.parse(raw) : []; }
    catch { throw new AppError("Giỏ hàng không hợp lệ", 400); }
    if (!Array.isArray(items)) throw new AppError("Giỏ hàng không hợp lệ", 400);
    const data = await voucherService.getBestForCart(req.user?.userId || null, items);
    return res.json({ success: true, data });
  } catch (error) { next(error); }
};

export const getEligibleProducts = async (req, res, next) => {
  try {
    const data = await voucherService.getEligibleProducts(req.params.id);
    return res.status(200).json({ success: true, data });
  } catch (error) {
    next(error);
  }
};

export const validateVoucher = async (req, res, next) => {
  try {
    const userId = req.user?.userId || null;
    const { code, subtotal, orderTotal, items, shippingFee } = req.body || {};

    if (!code || typeof code !== "string" || !code.trim()) {
      return res.status(400).json({
        success: false,
        message: "Mã giảm giá là bắt buộc",
      });
    }

    const rawAmount = subtotal !== undefined ? subtotal : orderTotal;
    const resolvedSubtotal = Number(rawAmount);
    if (rawAmount === undefined || rawAmount === null || Number.isNaN(resolvedSubtotal) || resolvedSubtotal < 0) {
      return res.status(400).json({
        success: false,
        message: "Tổng tiền đơn hàng không hợp lệ",
      });
    }

    const resolvedShipping =
      shippingFee !== undefined && shippingFee !== null
        ? Math.max(0, Number(shippingFee) || 0)
        : defaultShippingFeeForSubtotal(resolvedSubtotal);

    const validationResult = await voucherService.validateVoucher(
      userId,
      code,
      resolvedSubtotal,
      Array.isArray(items) ? items : [],
      resolvedShipping
    );
    return res.status(200).json({
      success: true,
      message: "Áp dụng mã giảm giá thành công",
      data: validationResult,
    });
  } catch (error) {
    next(error);
  }
};

// ADMIN CONTROLLERS

export const getAdminVouchers = async (req, res, next) => {
  try {
    const result = await voucherService.getAdminVouchers(req.query);
    return res.status(200).json({
      success: true,
      data: result.vouchers,
      pagination: result.pagination,
    });
  } catch (error) {
    next(error);
  }
};

export const createVoucher = async (req, res, next) => {
  try {
    const adminId = req.user.userId;
    const voucher = await voucherService.createVoucher(adminId, req.body);
    return res.status(201).json({
      success: true,
      message: "Tạo voucher mới thành công",
      data: voucher,
    });
  } catch (error) {
    next(error);
  }
};

export const updateVoucher = async (req, res, next) => {
  try {
    const adminId = req.user.userId;
    const { id } = req.params;
    const voucher = await voucherService.updateVoucher(adminId, id, req.body);
    return res.status(200).json({
      success: true,
      message: "Cập nhật voucher thành công",
      data: voucher,
    });
  } catch (error) {
    next(error);
  }
};

export const deleteVoucher = async (req, res, next) => {
  try {
    const adminId = req.user.userId;
    const { id } = req.params;
    await voucherService.deleteVoucher(adminId, id);
    return res.status(200).json({
      success: true,
      message: "Xóa voucher thành công",
    });
  } catch (error) {
    next(error);
  }
};

export const toggleVoucherStatus = async (req, res, next) => {
  try {
    const adminId = req.user.userId;
    const { id } = req.params;
    const voucher = await voucherService.toggleVoucherStatus(adminId, id);
    return res.status(200).json({
      success: true,
      message: "Đổi trạng thái hoạt động của voucher thành công",
      data: voucher,
    });
  } catch (error) {
    next(error);
  }
};

export const getDashboardStats = async (req, res, next) => {
  try {
    const stats = await voucherService.getAdminDashboardStats();
    return res.status(200).json({
      success: true,
      data: stats,
    });
  } catch (error) {
    next(error);
  }
};
