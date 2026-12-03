import mongoose from "mongoose";
import { SALE_PAGE_CACHE } from "./salePage.service.js";
import Campaign from "../campaigns/campaign.model.js";
import CampaignProduct from "../campaigns/campaignProduct.model.js";
import pricingService from "../campaigns/pricing.service.js";
import { Product, ProductVariant } from "../products/product.model.js";
import getRedisConnection from "../../configs/redis.js";
import { AppError } from "../../common/exceptions/AppError.js";
import {
  SALES_ACTIVE_CACHE_KEY,
  SALES_ACTIVE_EMPTY_TTL,
  MAX_ACTIVE_SALE_PRODUCTS,
} from "./sale.constants.js";

const toSlugBase = (name = "") =>
  String(name)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "limited-sale";

const formatCampaignMeta = (campaign, now = new Date()) => {
  const startIso = new Date(campaign.startAt).toISOString();
  const endIso = new Date(campaign.endAt).toISOString();
  const remainingSeconds = Math.max(
    0,
    Math.floor((new Date(campaign.endAt).getTime() - now.getTime()) / 1000)
  );

  return {
    _id: String(campaign._id),
    id: String(campaign._id),
    name: campaign.name,
    slug: campaign.slug,
    description: campaign.description || "",
    type: campaign.type,
    status: campaign.status,
    saleStartAt: startIso,
    saleEndAt: endIso,
    startAt: startIso,
    endAt: endIso,
    priority: campaign.priority || 0,
    isDemoSale: Boolean(campaign.isDemoSale),
    remainingSeconds,
  };
};

class SaleService {
  /**
   * Xóa cache GET /sales/active và cache pricing chiến dịch khi admin tạo/sửa/tắt sale hoặc tồn sale thay đổi.
   */
  async invalidateActiveSaleCache() {
    try {
      const redis = getRedisConnection();
      if (redis) {
        await redis.del(SALES_ACTIVE_CACHE_KEY);
        await redis.del(SALE_PAGE_CACHE);
      }
    } catch (err) {
      console.warn("[SaleService] Lỗi khi xóa Redis cache GET /sales/active:", err.message);
    }

    await pricingService.invalidateActiveCampaignsCache();
  }

  /**
   * Public: Lấy chương trình sale có hạn đang chạy (ưu tiên saleEndAt gần nhất),
   * kèm tối đa 8 sản phẩm và serverTime hiện tại (ISO).
   */
  async getActiveSale(now = new Date(), { catalog = false } = {}) {
    const currentNow = now instanceof Date ? now : new Date(now);
    const nowMs = currentNow.getTime();
    let redis = null;

    try {
      redis = getRedisConnection();
    } catch (_) {
      redis = null;
    }

    if (redis && !catalog) {
      try {
        const cachedRaw = await redis.get(SALES_ACTIVE_CACHE_KEY);
        if (cachedRaw) {
          const parsed = JSON.parse(cachedRaw);
          if (!parsed?.campaign) {
            const nextStartMs = parsed?.nextStartAt
              ? new Date(parsed.nextStartAt).getTime()
              : NaN;
            if (!Number.isFinite(nextStartMs) || nextStartMs > nowMs) {
              return {
                campaign: null,
                products: [],
                endsAt: null,
                serverTime: currentNow.toISOString(),
              };
            }
          } else {
            const cachedEndMs = new Date(parsed.campaign.saleEndAt).getTime();
            if (Number.isFinite(cachedEndMs) && cachedEndMs > nowMs) {
              return {
                campaign: {
                  ...parsed.campaign,
                  remainingSeconds: Math.max(0, Math.floor((cachedEndMs - nowMs) / 1000)),
                },
                products: Array.isArray(parsed.products)
                  ? parsed.products.slice(0, MAX_ACTIVE_SALE_PRODUCTS)
                  : [],
                endsAt: parsed.endsAt || parsed.campaign.saleEndAt,
                serverTime: currentNow.toISOString(),
              };
            }
          }
        }
      } catch (err) {
        console.warn("[SaleService] Lỗi đọc Redis cache /sales/active:", err.message);
      }
    }

    const activeCampaigns = await Campaign.find({
      isDeleted: false,
      status: { $in: ["active", "scheduled"] },
      startAt: { $lte: currentNow },
      endAt: { $gt: currentNow },
    })
      .sort({ endAt: 1, priority: -1, createdAt: 1 })
      .lean();

    let bestCampaignCandidate = null;
    const campaignCatalog = [];

    if (Array.isArray(activeCampaigns) && activeCampaigns.length > 0) {
      const validCampaigns = activeCampaigns.filter((c) => {
        if (!c?.startAt || !c?.endAt) return false;
        const startMs = new Date(c.startAt).getTime();
        const endMs = new Date(c.endAt).getTime();
        return Number.isFinite(startMs) && Number.isFinite(endMs) && endMs > startMs;
      });

      if (validCampaigns.length > 0) {
        const campaignIds = validCampaigns.map((c) => c._id);
        const cpDocs = await CampaignProduct.find({
          campaign_id: { $in: campaignIds },
        }).lean();

        const productIds = [...new Set(cpDocs.map((cp) => String(cp.product_id)))];
        const dbProducts = productIds.length
          ? await Product.find({
            _id: { $in: productIds },
            is_active: { $ne: false },
          })
            .select("name slug image displayProduct new_price price stock")
            .lean()
          : [];

        const productMap = new Map(dbProducts.map((p) => [String(p._id), p]));

        for (const camp of validCampaigns) {
          const startIso = new Date(camp.startAt).toISOString();
          const endIso = new Date(camp.endAt).toISOString();
          const matchingCps = cpDocs.filter(
            (cp) => String(cp.campaign_id) === String(camp._id)
          );

          const validItems = [];
          for (const cp of matchingCps) {
            const prod = productMap.get(String(cp.product_id));
            if (!prod) continue;
            if (catalog && Number(prod.stock) <= 0) continue;
            if (prod.stock !== undefined && prod.stock !== null && Number(prod.stock) <= 0) {
              continue;
            }

            const regularPrice = Number(prod.new_price ?? prod.price ?? 0);
            const salePrice = Number(cp.sale_price);
            if (
              !Number.isFinite(regularPrice) ||
              regularPrice <= 0 ||
              !Number.isFinite(salePrice) ||
              salePrice <= 0 ||
              salePrice >= regularPrice
            ) {
              continue;
            }

            const hasQuotaLimit = cp.quota !== null && cp.quota !== undefined;
            const saleStock = hasQuotaLimit
              ? Math.max(0, Number(cp.quota) - Number(cp.sold || 0))
              : null;

            if (hasQuotaLimit && saleStock <= 0) {
              continue;
            }

            validItems.push({
              productId: String(prod._id),
              _id: String(prod._id),
              variantId: cp.variant_id ? String(cp.variant_id) : null,
              name: prod.name,
              slug: prod.slug,
              image:
                prod.image ||
                (Array.isArray(prod.displayProduct) ? prod.displayProduct[0] : null) ||
                null,
              price: regularPrice,
              salePrice,
              discountPercent: Math.round(((regularPrice - salePrice) / regularPrice) * 100),
              saleStock,
              saleStartAt: startIso,
              saleEndAt: endIso,
            });
          }

          if (validItems.length > 0) {
            if (catalog) {
              campaignCatalog.push(...validItems);
              continue;
            }
            bestCampaignCandidate = {
              campaign: formatCampaignMeta(camp, currentNow),
              products: validItems.slice(0, MAX_ACTIVE_SALE_PRODUCTS),
            };
            break;
          }
        }
      }
    }

    // Kiểm tra thêm sale trực tiếp trên trường sản phẩm (nếu có)
    const productLevelSales = await Product.find({
      is_active: { $ne: false },
      salePrice: { $gt: 0 },
      saleStartAt: { $lte: currentNow },
      saleEndAt: { $gt: currentNow },
      $or: [{ saleStock: null }, { saleStock: { $gt: 0 } }],
    })
      .sort({ saleEndAt: 1 })
      .limit(catalog ? 0 : 32)
      .select("name slug image displayProduct new_price price stock salePrice saleStartAt saleEndAt saleStock")
      .lean();

    const validProductLevelItems = [];
    for (const prod of productLevelSales || []) {
      if (prod.stock !== undefined && prod.stock !== null && Number(prod.stock) <= 0) {
        continue;
      }
      const regularPrice = Number(prod.new_price ?? prod.price ?? 0);
      const salePrice = Number(prod.salePrice);
      const startMs = prod.saleStartAt ? new Date(prod.saleStartAt).getTime() : NaN;
      const endMs = prod.saleEndAt ? new Date(prod.saleEndAt).getTime() : NaN;
      const hasStockLimit = prod.saleStock !== null && prod.saleStock !== undefined;
      const saleStock = hasStockLimit ? Math.max(0, Number(prod.saleStock)) : null;

      if (
        !Number.isFinite(regularPrice) ||
        regularPrice <= 0 ||
        !Number.isFinite(salePrice) ||
        salePrice <= 0 ||
        salePrice >= regularPrice ||
        !Number.isFinite(startMs) ||
        !Number.isFinite(endMs) ||
        endMs <= startMs ||
        (hasStockLimit && saleStock <= 0)
      ) {
        continue;
      }

      validProductLevelItems.push({
        productId: String(prod._id),
        _id: String(prod._id),
        variantId: null,
        name: prod.name,
        slug: prod.slug,
        image:
          prod.image ||
          (Array.isArray(prod.displayProduct) ? prod.displayProduct[0] : null) ||
          null,
        price: regularPrice,
        salePrice,
        discountPercent: Math.round(((regularPrice - salePrice) / regularPrice) * 100),
        saleStock,
        saleStartAt: new Date(startMs).toISOString(),
        saleEndAt: new Date(endMs).toISOString(),
        _endMs: endMs,
        _startMs: startMs,
      });
    }

    if (catalog) {
      const items = [...campaignCatalog, ...validProductLevelItems]
        .sort((a, b) => a.salePrice - b.salePrice || Date.parse(a.saleEndAt) - Date.parse(b.saleEndAt));
      const unique = new Map();
      for (const { _endMs, _startMs, ...item } of items) {
        if (!unique.has(item.productId)) unique.set(item.productId, item);
      }
      return { products: [...unique.values()], serverTime: currentNow.toISOString() };
    }

    let selected = bestCampaignCandidate;
    if (validProductLevelItems.length > 0) {
      validProductLevelItems.sort((a, b) => a._endMs - b._endMs);
      const earliestProductEndMs = validProductLevelItems[0]._endMs;
      const campaignEndMs = bestCampaignCandidate
        ? new Date(bestCampaignCandidate.campaign.saleEndAt).getTime()
        : Infinity;

      if (earliestProductEndMs < campaignEndMs) {
        // Nhóm các sản phẩm có cùng saleEndAt gần nhất để TTL Redis hết hạn chính xác tuyệt đối
        const nearestProducts = validProductLevelItems
          .filter((item) => item._endMs === earliestProductEndMs)
          .slice(0, MAX_ACTIVE_SALE_PRODUCTS)
          .map(({ _endMs, _startMs, ...rest }) => rest);

        const earliestStartMs = Math.min(
          ...validProductLevelItems
            .filter((item) => item._endMs === earliestProductEndMs)
            .map((item) => item._startMs)
        );
        const startIso = new Date(earliestStartMs).toISOString();
        const endIso = new Date(earliestProductEndMs).toISOString();

        selected = {
          campaign: {
            _id: null,
            id: null,
            name: "Sale có hạn",
            slug: "limited-sale",
            description: "",
            type: "flash_sale",
            status: "active",
            saleStartAt: startIso,
            saleEndAt: endIso,
            startAt: startIso,
            endAt: endIso,
            priority: 0,
            remainingSeconds: Math.max(0, Math.floor((earliestProductEndMs - nowMs) / 1000)),
          },
          products: nearestProducts,
        };
      }
    }

    let enrichedProducts = selected
      ? selected.products.slice(0, MAX_ACTIVE_SALE_PRODUCTS)
      : [];

    if (enrichedProducts.length > 0 && mongoose.connection.readyState === 1) {
      try {
        const prodIds = [...new Set(enrichedProducts.map((p) => String(p.productId)))];
        const variants = await ProductVariant.find({
          product_id: { $in: prodIds },
          is_active: { $ne: false },
          stock: { $gt: 0 },
        })
          .sort({ position: 1, createdAt: 1 })
          .select("_id product_id color color_code size stock")
          .lean();

        const firstByProduct = new Map();
        const byVariantId = new Map();
        for (const v of variants) {
          byVariantId.set(String(v._id), v);
          const pid = String(v.product_id);
          if (!firstByProduct.has(pid)) {
            firstByProduct.set(pid, v);
          }
        }

        enrichedProducts = enrichedProducts.map((item) => {
          const picked =
            (item.variantId ? byVariantId.get(String(item.variantId)) : null) ||
            firstByProduct.get(String(item.productId)) ||
            null;
          return {
            ...item,
            defaultVariantId: picked ? String(picked._id) : item.defaultVariantId || null,
            defaultColor: picked?.color || item.defaultColor || null,
            defaultColorHex: picked?.color_code || item.defaultColorHex || null,
            defaultSize: picked?.size || item.defaultSize || null,
          };
        });
      } catch (err) {
        console.warn("[SaleService] Không thể nạp default variant cho /sales/active:", err.message);
      }
    }

    const resultPayload = selected
      ? {
        campaign: selected.campaign,
        products: enrichedProducts,
        endsAt: selected.campaign.saleEndAt,
      }
      : {
        campaign: null,
        products: [],
        endsAt: null,
      };

    if (redis) {
      try {
        if (resultPayload.campaign) {
          const endMs = new Date(resultPayload.campaign.saleEndAt).getTime();
          const ttlSeconds = Math.max(1, Math.ceil((endMs - nowMs) / 1000));
          await redis.set(
            SALES_ACTIVE_CACHE_KEY,
            JSON.stringify(resultPayload),
            "EX",
            ttlSeconds
          );
        } else {
          const upcoming = await Campaign.findOne({
            isDeleted: false,
            status: { $in: ["active", "scheduled"] },
            startAt: { $gt: currentNow },
            endAt: { $gt: currentNow },
          })
            .sort({ startAt: 1 })
            .select("startAt")
            .lean();

          let emptyTtl = SALES_ACTIVE_EMPTY_TTL;
          const emptyCachePayload = { ...resultPayload };
          if (upcoming?.startAt) {
            emptyCachePayload.nextStartAt = new Date(upcoming.startAt).toISOString();
            const deltaSec = Math.ceil((new Date(upcoming.startAt).getTime() - nowMs) / 1000);
            if (deltaSec > 0) {
              emptyTtl = Math.max(1, Math.min(SALES_ACTIVE_EMPTY_TTL, deltaSec));
            }
          }
          await redis.set(
            SALES_ACTIVE_CACHE_KEY,
            JSON.stringify(emptyCachePayload),
            "EX",
            emptyTtl
          );
        }
      } catch (err) {
        console.warn("[SaleService] Lỗi ghi Redis cache /sales/active:", err.message);
      }
    }

    return {
      ...resultPayload,
      serverTime: currentNow.toISOString(),
    };
  }

  /**
   * Admin/Staff: Danh sách chương trình sale có hạn
   */
  async listAdminSales(query = {}) {
    const { page = 1, limit = 10, search = "", status = "" } = query;
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.max(1, Math.min(50, parseInt(limit, 10) || 10));
    const skip = (pageNum - 1) * limitNum;

    const filter = { isDeleted: false, type: "flash_sale" };
    if (search) {
      filter.$or = [
        { name: { $regex: search, $options: "i" } },
        { slug: { $regex: search, $options: "i" } },
      ];
    }
    if (status) {
      filter.status = status;
    }

    const [campaigns, total] = await Promise.all([
      Campaign.find(filter)
        .sort({ endAt: 1, createdAt: -1 })
        .skip(skip)
        .limit(limitNum)
        .lean(),
      Campaign.countDocuments(filter),
    ]);

    const campaignIds = campaigns.map((c) => c._id);
    const cpDocs = campaignIds.length
      ? await CampaignProduct.find({ campaign_id: { $in: campaignIds } }).lean()
      : [];

    const now = new Date();
    const sales = campaigns.map((camp) => {
      const items = cpDocs.filter((cp) => String(cp.campaign_id) === String(camp._id));
      return {
        ...formatCampaignMeta(camp, now),
        productCount: items.length,
      };
    });

    return {
      sales,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        totalPages: Math.max(1, Math.ceil(total / limitNum)),
      },
    };
  }

  /**
   * Admin/Staff: Chi tiết một chương trình sale có hạn
   */
  async getAdminSaleById(id) {
    if (!mongoose.isValidObjectId(id)) {
      throw new AppError("Chương trình sale không tồn tại", 404);
    }

    const campaign = await Campaign.findOne({ _id: id, isDeleted: false }).lean();
    if (!campaign) {
      throw new AppError("Chương trình sale không tồn tại", 404);
    }

    const cpList = await CampaignProduct.find({ campaign_id: id })
      .populate("product_id", "name slug image displayProduct new_price price stock")
      .lean();

    const now = new Date();
    const products = cpList.map((cp) => {
      const prod = cp.product_id;
      const regularPrice = prod ? Number(prod.new_price ?? prod.price ?? 0) : 0;
      const salePrice = Number(cp.sale_price);
      const hasQuota = cp.quota !== null && cp.quota !== undefined;
      const saleStock = hasQuota ? Math.max(0, Number(cp.quota) - Number(cp.sold || 0)) : null;

      return {
        productId: prod ? String(prod._id) : String(cp.product_id),
        variantId: cp.variant_id ? String(cp.variant_id) : null,
        name: prod?.name || "",
        slug: prod?.slug || "",
        image:
          prod?.image ||
          (Array.isArray(prod?.displayProduct) ? prod.displayProduct[0] : null) ||
          null,
        price: regularPrice,
        salePrice,
        discountPercent:
          regularPrice > salePrice && regularPrice > 0
            ? Math.round(((regularPrice - salePrice) / regularPrice) * 100)
            : 0,
        saleStock,
        quota: hasQuota ? Number(cp.quota) : null,
        sold: Number(cp.sold || 0),
        perUserLimit: cp.per_user_limit ?? null,
      };
    });

    return {
      ...formatCampaignMeta(campaign, now),
      products,
    };
  }

  /**
   * Chuẩn hóa và kiểm tra danh sách sản phẩm sale với DB thật
   */
  async _validateAndNormalizeProducts(rawProducts) {
    const normalized = rawProducts.map((item) => {
      const productId = String(item.productId || item.product_id);
      const variantId = item.variantId || item.variant_id ? String(item.variantId || item.variant_id) : null;
      const salePrice = Number(item.salePrice ?? item.sale_price);
      const rawStock = item.saleStock !== undefined ? item.saleStock : item.quota;
      const saleStock = rawStock === undefined || rawStock === null ? null : Number(rawStock);
      const rawPerUser = item.perUserLimit !== undefined ? item.perUserLimit : item.per_user_limit;
      const perUserLimit = rawPerUser === undefined || rawPerUser === null ? null : Number(rawPerUser);

      if (saleStock !== null && (!Number.isInteger(saleStock) || saleStock < 0)) {
        throw new AppError("Số lượng sale (saleStock) phải là số nguyên không âm", 400);
      }

      return {
        productId,
        variantId,
        salePrice,
        saleStock,
        perUserLimit,
      };
    });

    const uniqueProductIds = [...new Set(normalized.map((item) => item.productId))];
    const dbProducts = await Product.find({ _id: { $in: uniqueProductIds } })
      .select("name slug image displayProduct new_price price stock is_active")
      .lean();

    const productMap = new Map(dbProducts.map((p) => [String(p._id), p]));

    const variantIds = normalized.map((item) => item.variantId).filter(Boolean);
    let variantMap = new Map();
    if (variantIds.length > 0) {
      const dbVariants = await ProductVariant.find({ _id: { $in: variantIds } })
        .select("_id product_id")
        .lean();
      variantMap = new Map(dbVariants.map((v) => [String(v._id), v]));
    }

    for (const item of normalized) {
      const prod = productMap.get(item.productId);
      if (!prod) {
        throw new AppError(`Sản phẩm ${item.productId} không tồn tại`, 404);
      }

      const regularPrice = Number(prod.new_price ?? prod.price ?? 0);
      if (!Number.isFinite(regularPrice) || regularPrice <= 0) {
        throw new AppError(`Sản phẩm "${prod.name}" chưa có giá gốc hợp lệ`, 400);
      }

      if (!Number.isFinite(item.salePrice) || item.salePrice <= 0 || item.salePrice >= regularPrice) {
        throw new AppError(
          `Giá sale (${item.salePrice.toLocaleString("vi-VN")}đ) của sản phẩm "${prod.name}" phải lớn hơn 0 và nhỏ hơn giá gốc (${regularPrice.toLocaleString("vi-VN")}đ)`,
          400
        );
      }

      if (item.variantId) {
        const variant = variantMap.get(item.variantId);
        if (!variant || String(variant.product_id) !== item.productId) {
          throw new AppError(
            `Biến thể ${item.variantId} không thuộc sản phẩm "${prod.name}"`,
            400
          );
        }
      }
    }

    return { normalized, productMap };
  }

  /**
   * Admin/Staff: Tạo chương trình sale có hạn mới
   */
  async createSale(userId, payload) {
    const startDate = new Date(payload.saleStartAt ?? payload.startAt);
    const endDate = new Date(payload.saleEndAt ?? payload.endAt);

    if (!Number.isFinite(startDate.getTime()) || !Number.isFinite(endDate.getTime()) || endDate <= startDate) {
      throw new AppError("Thời gian kết thúc (saleEndAt) phải lớn hơn thời gian bắt đầu (saleStartAt)", 400);
    }

    const { normalized, productMap } = await this._validateAndNormalizeProducts(payload.products || []);

    let slug = payload.slug;
    if (slug) {
      const existingSlug = await Campaign.findOne({ slug, isDeleted: false }).lean();
      if (existingSlug) {
        throw new AppError("Slug chương trình sale đã tồn tại, vui lòng chọn slug khác", 400);
      }
    } else {
      const baseSlug = toSlugBase(payload.name);
      slug = `${baseSlug}-${Date.now().toString(36)}`;
    }

    const now = new Date();
    const initialStatus =
      payload.status ||
      (startDate <= now && endDate > now
        ? "active"
        : startDate > now
          ? "scheduled"
          : "ended");

    const campaign = await Campaign.create({
      name: payload.name,
      slug,
      description: payload.description || "",
      type: "flash_sale",
      status: initialStatus,
      startAt: startDate,
      endAt: endDate,
      priority: payload.priority ?? 0,
      createdBy: userId || null,
      updatedBy: userId || null,
    });

    const cpDocsToCreate = normalized.map((item) => ({
      campaign_id: campaign._id,
      product_id: item.productId,
      variant_id: item.variantId || null,
      sale_price: item.salePrice,
      quota: item.saleStock,
      sold: 0,
      per_user_limit: item.perUserLimit,
    }));

    const createdProducts = await CampaignProduct.insertMany(cpDocsToCreate);
    await this.invalidateActiveSaleCache();

    const products = createdProducts.map((cp, index) => {
      const norm = normalized[index];
      const prod = productMap.get(norm.productId);
      const regularPrice = Number(prod.new_price ?? prod.price ?? 0);
      return {
        productId: norm.productId,
        variantId: norm.variantId,
        name: prod.name,
        slug: prod.slug,
        image:
          prod.image ||
          (Array.isArray(prod.displayProduct) ? prod.displayProduct[0] : null) ||
          null,
        price: regularPrice,
        salePrice: cp.sale_price,
        discountPercent: Math.round(((regularPrice - cp.sale_price) / regularPrice) * 100),
        saleStock: cp.quota === null || cp.quota === undefined ? null : Math.max(0, cp.quota - (cp.sold || 0)),
        quota: cp.quota ?? null,
        sold: cp.sold || 0,
        perUserLimit: cp.per_user_limit ?? null,
      };
    });

    return {
      ...formatCampaignMeta(campaign, now),
      products,
    };
  }

  /**
   * Admin/Staff: Cập nhật chương trình sale có hạn (và xóa cache Redis)
   */
  async updateSale(userId, id, payload) {
    if (!mongoose.isValidObjectId(id)) {
      throw new AppError("Chương trình sale không tồn tại", 404);
    }

    const campaign = await Campaign.findOne({ _id: id, isDeleted: false });
    if (!campaign) {
      throw new AppError("Chương trình sale không tồn tại", 404);
    }

    const nextStart = new Date(payload.saleStartAt ?? payload.startAt ?? campaign.startAt);
    const nextEnd = new Date(payload.saleEndAt ?? payload.endAt ?? campaign.endAt);

    if (!Number.isFinite(nextStart.getTime()) || !Number.isFinite(nextEnd.getTime()) || nextEnd <= nextStart) {
      throw new AppError("Thời gian kết thúc (saleEndAt) phải lớn hơn thời gian bắt đầu (saleStartAt)", 400);
    }

    let formattedProducts = null;

    if (payload.products !== undefined) {
      const { normalized, productMap } = await this._validateAndNormalizeProducts(payload.products);
      const existingCps = await CampaignProduct.find({ campaign_id: campaign._id });
      const existingByKey = new Map(
        existingCps.map((cp) => [`${String(cp.product_id)}:${cp.variant_id ? String(cp.variant_id) : ""}`, cp])
      );

      const keptKeys = new Set();
      const updatedProducts = [];

      for (const item of normalized) {
        const key = `${item.productId}:${item.variantId || ""}`;
        keptKeys.add(key);
        const existing = existingByKey.get(key);

        if (existing) {
          existing.sale_price = item.salePrice;
          existing.per_user_limit = item.perUserLimit;
          existing.quota = item.saleStock === null ? null : (existing.sold || 0) + item.saleStock;
          await existing.save();

          const prod = productMap.get(item.productId);
          const regularPrice = Number(prod.new_price ?? prod.price ?? 0);
          updatedProducts.push({
            productId: item.productId,
            variantId: item.variantId,
            name: prod.name,
            slug: prod.slug,
            image:
              prod.image ||
              (Array.isArray(prod.displayProduct) ? prod.displayProduct[0] : null) ||
              null,
            price: regularPrice,
            salePrice: existing.sale_price,
            discountPercent: Math.round(((regularPrice - existing.sale_price) / regularPrice) * 100),
            saleStock:
              existing.quota === null || existing.quota === undefined
                ? null
                : Math.max(0, existing.quota - (existing.sold || 0)),
            quota: existing.quota ?? null,
            sold: existing.sold || 0,
            perUserLimit: existing.per_user_limit ?? null,
          });
        } else {
          const created = await CampaignProduct.create({
            campaign_id: campaign._id,
            product_id: item.productId,
            variant_id: item.variantId || null,
            sale_price: item.salePrice,
            quota: item.saleStock,
            sold: 0,
            per_user_limit: item.perUserLimit,
          });

          const prod = productMap.get(item.productId);
          const regularPrice = Number(prod.new_price ?? prod.price ?? 0);
          updatedProducts.push({
            productId: item.productId,
            variantId: item.variantId,
            name: prod.name,
            slug: prod.slug,
            image:
              prod.image ||
              (Array.isArray(prod.displayProduct) ? prod.displayProduct[0] : null) ||
              null,
            price: regularPrice,
            salePrice: created.sale_price,
            discountPercent: Math.round(((regularPrice - created.sale_price) / regularPrice) * 100),
            saleStock: created.quota ?? null,
            quota: created.quota ?? null,
            sold: 0,
            perUserLimit: created.per_user_limit ?? null,
          });
        }
      }

      for (const existing of existingCps) {
        const key = `${String(existing.product_id)}:${existing.variant_id ? String(existing.variant_id) : ""}`;
        if (!keptKeys.has(key)) {
          if ((existing.sold || 0) === 0) {
            await CampaignProduct.deleteOne({ _id: existing._id });
          } else {
            existing.quota = existing.sold;
            await existing.save();
          }
        }
      }

      formattedProducts = updatedProducts;
    }

    if (payload.name !== undefined) campaign.name = payload.name;
    if (payload.description !== undefined) campaign.description = payload.description;
    if (payload.priority !== undefined) campaign.priority = payload.priority;
    if (payload.status !== undefined) campaign.status = payload.status;
    campaign.startAt = nextStart;
    campaign.endAt = nextEnd;
    campaign.updatedBy = userId || null;

    await campaign.save();
    await this.invalidateActiveSaleCache();

    const now = new Date();
    if (formattedProducts !== null) {
      return {
        ...formatCampaignMeta(campaign, now),
        products: formattedProducts,
      };
    }

    return formatCampaignMeta(campaign, now);
  }

  /**
   * Admin/Staff: Tắt (tạm dừng) chương trình sale đang chạy và xóa cache Redis
   */
  async disableSale(userId, id) {
    if (!mongoose.isValidObjectId(id)) {
      throw new AppError("Chương trình sale không tồn tại", 404);
    }

    const campaign = await Campaign.findOne({ _id: id, isDeleted: false });
    if (!campaign) {
      throw new AppError("Chương trình sale không tồn tại", 404);
    }

    campaign.status = "paused";
    campaign.updatedBy = userId || null;
    await campaign.save();

    await this.invalidateActiveSaleCache();
    return formatCampaignMeta(campaign, new Date());
  }

  /**
   * Admin/Staff: Xóa mềm chương trình sale và xóa cache Redis
   */
  async deleteSale(userId, id) {
    if (!mongoose.isValidObjectId(id)) {
      throw new AppError("Chương trình sale không tồn tại", 404);
    }

    const campaign = await Campaign.findOne({ _id: id, isDeleted: false });
    if (!campaign) {
      throw new AppError("Chương trình sale không tồn tại", 404);
    }

    campaign.isDeleted = true;
    campaign.status = "ended";
    campaign.updatedBy = userId || null;
    await campaign.save();

    await this.invalidateActiveSaleCache();
    return {
      success: true,
      message: "Đã tắt và xóa chương trình sale thành công",
    };
  }
}

export { SaleService };
export default new SaleService();
