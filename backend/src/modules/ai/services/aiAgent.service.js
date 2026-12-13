import { z } from "zod";
import mongoose from "mongoose";
import semanticSearchService, { parseNaturalLanguageQuery } from "./semanticSearch.service.js";
import ragService from "./rag.service.js";
import cartService from "../../carts/cart.service.js";
import Product, { ProductVariant } from "../../products/product.model.js";
import Category from "../../categories/category.model.js";
import { Order, OrderItem } from "../../orders/order.model.js";
import Voucher from "../../vouchers/voucher.model.js";
import Review from "../../reviews/review.model.js";
import favoriteService from "../../favorites/favorite.service.js";
import voucherService from "../../vouchers/voucher.service.js";
import User from "../../users/user.model.js";
import pricingService from "../../campaigns/pricing.service.js";
import inventoryReservationService from "../../inventory/inventoryReservation.service.js";
import { toNoAccent } from "../../../common/utils/removeAccents.js";
import logger from "../../../common/logger.js";
import crypto from "crypto";
import { requireSecret } from "../../../common/utils/requireSecret.js";
import {
  extractVariantSummary,
  getProductSummary,
  getProductReviewSummary,
  resolveActiveProduct,
  formatPriceVnd,
} from "./productInsights.service.js";
import { consultSize } from "./sizeConsultant.service.js";

const ACTION_SECRET = requireSecret("ACTION_SECRET");

/**
 * Generate a cryptographically signed action token bound to userId, items digest, and expiration.
 */
export function generateActionToken({ actionId, userId, items, expiresAt }) {
  const itemsDigest = (items || [])
    .map(
      (it) =>
        `${it.product_id || it.productId}:${it.variant_id || it.variantId || ""}:${it.quantity}`
    )
    .sort()
    .join(";");
  const payload = `${actionId}::${userId}::${itemsDigest}::${expiresAt}`;
  return crypto.createHmac("sha256", ACTION_SECRET).update(payload).digest("hex");
}

/**
 * Verify whether an actionToken matches the expected HMAC signature and has not expired.
 */
export function verifyActionToken({ actionId, userId, items, expiresAt, actionToken }) {
  if (!actionId || !userId || !expiresAt || !actionToken) return false;
  if (Date.now() > Number(expiresAt)) return false;
  const expected = generateActionToken({ actionId, userId, items, expiresAt });
  try {
    return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(actionToken));
  } catch {
    return false;
  }
}

const ORDER_STATUS_MAP = {
  pending: "Chờ xác nhận",
  confirmed: "Đã xác nhận",
  shipping: "Đang giao hàng",
  shipped: "Đã gửi hàng",
  delivered: "Đã giao hàng",
  cancelled: "Đã hủy",
  returned: "Đã hoàn hàng",
};

async function buildVerifiedCartSnapshot(userId) {
  const carts = await cartService.getCart(userId);
  const cart = Array.isArray(carts) ? carts[0] : carts;
  if (!cart || !cart.total_items) {
    return {
      total_items: 0,
      total_price: 0,
      total_price_formatted: "0đ",
      items: [],
    };
  }
  const items = await cartService.getCartItems(cart._id, userId);
  return {
    total_items: Number(cart.total_items || 0),
    total_price: Number(cart.total_price || 0),
    total_price_formatted: `${Number(cart.total_price || 0).toLocaleString("vi-VN")}đ`,
    items: (items || []).map((it) => ({
      id: String(it._id),
      product_id: it.product_id?._id ? String(it.product_id._id) : String(it.product_id || ""),
      variant_id: it.variant_id?._id ? String(it.variant_id._id) : (it.variant_id ? String(it.variant_id) : null),
      product_name: it.product_id?.name || "Sản phẩm",
      quantity: Number(it.quantity || 1),
      price: Number(it.current_price ?? it.price ?? 0),
      price_formatted: `${Number(it.current_price ?? it.price ?? 0).toLocaleString("vi-VN")}đ`,
      color: it.variant_id?.color || "",
      size: it.variant_id?.size || "",
      image: it.variant_id?.image_url || it.product_id?.displayProduct?.[0] || "",
    })),
  };
}

// ============================================================================
// ZOD VALIDATION SCHEMAS FOR AGENT TOOLS
// ============================================================================

const searchProductsArgsSchema = z.object({
  keyword: z.string().max(300).optional(),
  query: z.string().max(300).optional(),
  category_slug: z.string().max(100).optional(),
  category: z.string().max(100).optional(),
  gender: z.string().max(30).optional(),
  occasion: z.string().max(100).optional(),
  style: z.string().max(100).optional(),
  material: z.string().max(100).optional(),
  min_price: z.union([z.number(), z.string()]).optional(),
  max_price: z.union([z.number(), z.string()]).optional(),
  max_price_exclusive: z.boolean().optional(),
  color: z.string().max(50).optional(),
  size: z.string().max(20).optional(),
  in_stock: z.boolean().optional(),
  limit: z.number().int().min(1).max(10).optional().default(5),
});

const getProductDetailsArgsSchema = z
  .object({
    product_id: z.string().max(200).optional(),
    slug: z.string().max(200).optional(),
    keyword: z.string().max(200).optional(),
  })
  .refine((d) => Boolean(d.product_id || d.slug || d.keyword), {
    message: "Cần cung cấp ít nhất một trong: product_id, slug hoặc keyword",
  });

const addToCartItemSchema = z
  .object({
    product_id: z.string().optional(),
    productId: z.string().optional(),
    variant_id: z.string().nullable().optional(),
    variantId: z.string().nullable().optional(),
    color: z.string().max(50).optional(),
    size: z.string().max(20).optional(),
    quantity: z.number().int().min(1).max(10).optional().default(1),
  })
  .transform((d) => ({
    ...d,
    product_id: d.product_id || d.productId || "",
    variant_id: d.variant_id || d.variantId || null,
  }))
  .refine((d) => d.product_id.length > 0, {
    message: "product_id là bắt buộc",
  });


const startCheckoutArgsSchema = z
  .object({
    product_id: z.string().optional(),
    productId: z.string().optional(),
    name: z.string().optional(),
    keyword: z.string().optional(),
    variant_id: z.string().nullable().optional(),
    variantId: z.string().nullable().optional(),
    color: z.string().max(50).optional(),
    size: z.string().max(20).optional(),
    quantity: z.number().int().min(1).max(10).optional().default(1),
    items: z.array(addToCartItemSchema).max(5).optional(),
    confirmed: z.boolean().optional().default(false),
  })
  .transform((d) => ({
    ...d,
    product_id: d.product_id || d.productId || d.name || d.keyword,
    variant_id: d.variant_id || d.variantId,
  }));

const addToCartArgsSchema = z
  .object({
    product_id: z.string().optional(),
    productId: z.string().optional(),
    variant_id: z.string().nullable().optional(),
    variantId: z.string().nullable().optional(),
    color: z.string().max(50).optional(),
    size: z.string().max(20).optional(),
    quantity: z.number().int().min(1).max(10).optional().default(1),
    items: z.array(addToCartItemSchema).max(5, "Tối đa 5 sản phẩm mỗi lần thêm").optional(),
    confirmed: z.boolean().optional().default(false),
  })
  .transform((d) => ({
    ...d,
    product_id: d.product_id || d.productId,
    variant_id: d.variant_id || d.variantId,
  }));

const checkOrderStatusArgsSchema = z.object({
  order_id: z.string().min(1, "order_id là bắt buộc").max(100),
});

const getMyOrdersArgsSchema = z.object({
  limit: z.number().int().min(1).max(10).optional().default(3),
});

const searchKnowledgeBaseArgsSchema = z.object({
  query: z.string().min(1, "query là bắt buộc").max(500),
});

const getProductReviewsArgsSchema = z.object({
  product_id: z.string().min(1, "product_id là bắt buộc").max(200),
});

function parseFlexiblePrice(val) {
  if (val === undefined || val === null || val === "") return undefined;
  if (typeof val === "number") return Number.isFinite(val) ? val : undefined;
  if (typeof val === "string") {
    const parsedNL = parseNaturalLanguageQuery(`dưới ${val}`);
    if (parsedNL.extractedFilters.maxPrice !== null) {
      return parsedNL.extractedFilters.maxPrice;
    }
    const clean = val.replace(/[.\sđ₫,]|vnd/gi, "");
    const num = Number(clean);
    return Number.isFinite(num) ? num : undefined;
  }
  return undefined;
}

export class AiToolRegistry {
  constructor() {
    this.metrics = {
      totalToolCalls: 0,
      successfulCalls: 0,
      blockedAuthCalls: 0,
      validationFailures: 0,
      pendingConfirmations: 0,
      confirmedActionsExecuted: 0,
    };
  }

  /**
   * Return OpenAI/OpenRouter function calling tool definitions
   */
  getToolDefinitions() {
    return [
      {
        name: "search_products",
        description:
          "Tìm kiếm sản phẩm theo ngữ nghĩa (Semantic Search), tên, công dụng, phong cách, danh mục, khoảng giá và tồn kho. Dùng khi khách tìm sản phẩm như 'áo mặc đi biển dưới 500k', 'tìm 3 áo thun dưới 300k', 'quần công sở lịch sự'.",
        parameters: {
          type: "object",
          properties: {
            keyword: {
              type: "string",
              description: "Mô tả ngữ nghĩa hoặc từ khóa sản phẩm cần tìm",
            },
            category_slug: {
              type: "string",
              description: "Slug danh mục sản phẩm nếu có",
            },
            min_price: {
              type: "number",
              description: "Giá tối thiểu (VND), ví dụ: 100000",
            },
            max_price: {
              type: "number",
              description: "Giá tối đa (VND), ví dụ: 500000",
            },
            color: {
              type: "string",
              description: "Màu sắc mong muốn nếu có",
            },
            size: {
              type: "string",
              description: "Kích thước (S, M, L, XL...) nếu có",
            },
            in_stock: {
              type: "boolean",
              description: "Chỉ lấy sản phẩm còn hàng (mặc định true khi khách muốn mua)",
            },
            limit: {
              type: "number",
              description: "Số lượng sản phẩm tối đa cần tìm (1 đến 10)",
            },
          },
        },
      },
      {
        name: "get_product_details",
        description:
          "Lấy thông tin chi tiết của sản phẩm (giá, màu sắc, kích thước, tồn kho từng biến thể, chất liệu, phom dáng, mô tả) bằng ID, slug hoặc tên sản phẩm.",
        parameters: {
          type: "object",
          properties: {
            product_id: { type: "string", description: "ID hoặc Tên sản phẩm" },
            slug: { type: "string", description: "Slug của sản phẩm" },
            keyword: { type: "string", description: "Từ khóa tên sản phẩm" },
          },
        },
      },
      {
        name: "get_product_summary",
        description:
          "Tóm tắt đầy đủ và chính xác về một sản phẩm (điểm nổi bật, chất liệu, phom dáng, chi tiết chế tác, giá bán, màu sắc/size còn hàng, điểm đánh giá). Dùng khi khách hỏi 'tóm tắt sản phẩm', 'sản phẩm này có gì nổi bật', 'giới thiệu nhanh về sản phẩm...'.",
        parameters: {
          type: "object",
          properties: {
            product_id: { type: "string", description: "ID, slug hoặc tên sản phẩm" },
            slug: { type: "string", description: "Slug của sản phẩm" },
            keyword: { type: "string", description: "Từ khóa tên sản phẩm" },
          },
        },
      },
      {
        name: "get_product_review_summary",
        description:
          "Tổng hợp và tóm tắt đánh giá thực tế của khách hàng về một sản phẩm (điểm trung bình, tổng số đánh giá, phân bố 1-5 sao, tỷ lệ tích cực, các chủ đề được khen/góp ý như chất liệu, phom dáng, đường may, giao hàng). Dùng khi khách hỏi 'tóm tắt đánh giá', 'review sản phẩm này', 'khách hàng nhận xét thế nào', 'sản phẩm này có tốt không'.",
        parameters: {
          type: "object",
          properties: {
            product_id: { type: "string", description: "ID, slug hoặc tên sản phẩm" },
            slug: { type: "string", description: "Slug của sản phẩm" },
            keyword: { type: "string", description: "Từ khóa tên sản phẩm" },
          },
        },
      },
      {
        name: "start_checkout",
        description:
          "Bắt đầu quy trình thanh toán (Checkout / Mua ngay / Chốt đơn) cho sản phẩm. Giữ hàng (reserve inventory) trong 5 phút (300 giây) qua Redis và tạo phiên thanh toán trực tiếp. BẮT BUỘC dùng khi khách nói 'thanh toán giúp tôi', 'mua ngay', 'chốt đơn', 'tiến hành thanh toán', 'checkout'. TUYỆT ĐỐI KHÔNG dùng add_to_cart khi khách muốn thanh toán.",
        parameters: {
          type: "object",
          properties: {
            product_id: {
              type: "string",
              description: "ID sản phẩm (ObjectId) hoặc tên sản phẩm",
            },
            color: { type: "string", description: "Màu sắc sản phẩm" },
            size: { type: "string", description: "Kích thước (S, M, L, XL...)" },
            quantity: { type: "number", description: "Số lượng (mặc định 1)" },
            items: {
              type: "array",
              description: "Danh sách sản phẩm nếu mua nhiều món",
              items: {
                type: "object",
                properties: {
                  product_id: { type: "string" },
                  color: { type: "string" },
                  size: { type: "string" },
                  quantity: { type: "number" },
                },
                required: ["product_id"],
              },
            },
            confirmed: { type: "boolean", description: "Người dùng đã xác nhận hay chưa" },
          },
        },
      },
      {
        name: "cancel_checkout",
        description:
          "Hủy phiên thanh toán / hủy giữ hàng (release inventory reservation) khi khách hàng đổi ý hoặc nói 'hủy thanh toán', 'hủy đơn', 'không mua nữa'.",
        parameters: {
          type: "object",
          properties: {
            reservation_id: { type: "string", description: "Mã giữ hàng cần hủy (tùy chọn)" },
          },
        },
      },
      {
        name: "add_to_cart",
        description:
          "Thêm một hoặc nhiều sản phẩm vào giỏ hàng của người dùng. Hệ thống sẽ tự động kiểm tra tồn kho, giá thực tế và yêu cầu người dùng xác nhận nếu chưa có xác nhận.",
        parameters: {
          type: "object",
          properties: {
            product_id: {
              type: "string",
              description: "ID sản phẩm (24 ký tự hex ObjectId) nếu thêm 1 sản phẩm",
            },
            color: { type: "string", description: "Màu sắc sản phẩm (tùy chọn)" },
            size: { type: "string", description: "Kích thước sản phẩm (tùy chọn)" },
            quantity: { type: "number", description: "Số lượng (mặc định 1, tối đa 10)" },
            items: {
              type: "array",
              description: "Danh sách nhiều sản phẩm cần thêm vào giỏ hàng",
              items: {
                type: "object",
                properties: {
                  product_id: { type: "string", description: "ID sản phẩm (ObjectId)" },
                  color: { type: "string" },
                  size: { type: "string" },
                  quantity: { type: "number" },
                },
                required: ["product_id"],
              },
            },
          },
        },
      },
      {
        name: "get_my_cart",
        description: "Xem danh sách sản phẩm hiện có trong giỏ hàng của người dùng đang đăng nhập.",
        parameters: {
          type: "object",
          properties: {},
        },
      },
      {
        name: "check_order_status",
        description: "Kiểm tra trạng thái và chi tiết đơn hàng của người dùng theo order_id.",
        parameters: {
          type: "object",
          properties: {
            order_id: { type: "string", description: "Mã ID của đơn hàng" },
          },
          required: ["order_id"],
        },
      },
      {
        name: "get_my_orders",
        description: "Lấy danh sách các đơn hàng gần đây của người dùng đang đăng nhập.",
        parameters: {
          type: "object",
          properties: {
            limit: { type: "number", description: "Số đơn hàng muốn xem (mặc định 3)" },
          },
        },
      },
      {
        name: "get_vouchers",
        description: "Lấy danh sách mã giảm giá (voucher) đang hoạt động của cửa hàng.",
        parameters: {
          type: "object",
          properties: {},
        },
      },
      {
        name: "get_categories",
        description: "Lấy danh sách các danh mục sản phẩm hiện có tại cửa hàng.",
        parameters: {
          type: "object",
          properties: {},
        },
      },
      {
        name: "get_product_reviews",
        description: "Xem đánh giá (reviews) của khách hàng về một sản phẩm.",
        parameters: {
          type: "object",
          properties: {
            product_id: { type: "string", description: "ID hoặc tên sản phẩm" },
          },
          required: ["product_id"],
        },
      },
      {
        name: "search_knowledge_base",
        description:
          "Tra cứu chính sách đổi trả, bảo hành, giao hàng, câu hỏi thường gặp (FAQ), hướng dẫn chọn size, thông tin liên hệ cửa hàng bằng RAG Vector Search.",
        parameters: {
          type: "object",
          properties: {
            query: {
              type: "string",
              description: "Câu hỏi hoặc chủ đề cần tra cứu (ví dụ: chính sách đổi trả, hotline, giờ mở cửa)",
            },
          },
          required: ["query"],
        },
      },
      {
        name: "get_product_price",
        description:
          "Lấy giá bán hiện tại thực tế (đã tính khuyến mãi/campaign đang áp dụng), giá gốc và phần trăm giảm giá của một sản phẩm.",
        parameters: {
          type: "object",
          properties: {
            product_id: { type: "string", description: "ID, slug hoặc tên sản phẩm" },
          },
        },
      },
      {
        name: "get_shipping_info",
        description:
          "Tra cứu thông tin giao hàng, phí vận chuyển mặc định, thời gian giao hàng và điều kiện freeship của cửa hàng.",
        parameters: {
          type: "object",
          properties: {
            query: { type: "string", description: "Câu hỏi chi tiết về giao hàng (tùy chọn)" },
          },
        },
      },
      {
        name: "get_return_policy",
        description:
          "Tra cứu chính sách đổi trả & hoàn tiền chính thức của cửa hàng (và chính sách riêng của sản phẩm nếu có).",
        parameters: {
          type: "object",
          properties: {
            product_id: { type: "string", description: "ID/slug/tên sản phẩm nếu hỏi cho sản phẩm cụ thể" },
          },
        },
      },
      {
        name: "consult_size",
        description:
          "Tư vấn chọn size chính xác dựa trên bảng size thực tế trong cơ sở dữ liệu kết hợp chiều cao, cân nặng, số đo vòng ngực/eo/hông, giới tính (nếu khách cung cấp) và sở thích phom dáng. Luôn giải thích mức độ chắc chắn và hỏi thêm số đo khi cần.",
        parameters: {
          type: "object",
          properties: {
            height: { type: "string", description: "Chiều cao (ví dụ: '1m70', '170cm', '165')" },
            weight: { type: "string", description: "Cân nặng (ví dụ: '65kg', '52')" },
            bust: { type: "number", description: "Vòng ngực (cm)" },
            waist: { type: "number", description: "Vòng eo (cm)" },
            hips: { type: "number", description: "Vòng hông (cm)" },
            gender: { type: "string", description: "Giới tính nếu khách tự chọn (nam, nu, unisex)" },
            fit_preference: { type: "string", description: "Sở thích phom dáng (ôm, vừa vặn, rộng/oversize)" },
            product_id: { type: "string", description: "ID/slug/tên sản phẩm cụ thể nếu có" },
          },
        },
      },
    ];
  }

  /**
   * Execute a registered tool with strict schema validation, authz, and confirmation gate
   */
  async executeTool(toolName, rawArgs = {}, authContext = {}) {
    this.metrics.totalToolCalls++;
    const userId = authContext?.userId || null;
    const userRole = authContext?.role || "user";

    try {
      switch (toolName) {
        case "searchProducts":
        case "search_products": {
          const parsed = searchProductsArgsSchema.safeParse(rawArgs || {});
          if (!parsed.success) {
            this.metrics.validationFailures++;
            return {
              success: false,
              code: "INVALID_TOOL_ARGS",
              message: `Tham số tìm kiếm không hợp lệ: ${parsed.error.issues.map((i) => i.message).join(", ")}`,
            };
          }

          const args = parsed.data;
          let minPrice = parseFlexiblePrice(args.min_price ?? rawArgs.minPrice);
          let maxPrice = parseFlexiblePrice(args.max_price ?? rawArgs.maxPrice);
          let maxPriceExclusive = args.max_price_exclusive ?? rawArgs.maxPriceExclusive;
          const queryText = (args.keyword || args.query || "thời trang").trim();

          if (maxPrice === undefined || minPrice === undefined || maxPriceExclusive === undefined) {
            const parsedNL = parseNaturalLanguageQuery(queryText);
            if (maxPrice === undefined && parsedNL.extractedFilters?.maxPrice !== null) {
              maxPrice = parsedNL.extractedFilters.maxPrice;
            }
            if (minPrice === undefined && parsedNL.extractedFilters?.minPrice !== null) {
              minPrice = parsedNL.extractedFilters.minPrice;
            }
            if (maxPriceExclusive === undefined && parsedNL.extractedFilters?.maxPriceExclusive) {
              maxPriceExclusive = true;
            }
          }

          const searchRes = await semanticSearchService.search(
            {
              query: queryText,
              sourceType: "product",
              categorySlug: args.category_slug,
              category: args.category,
              gender: args.gender,
              occasion: args.occasion,
              style: args.style,
              material: args.material,
              minPrice,
              maxPrice,
              maxPriceExclusive: Boolean(maxPriceExclusive),
              color: args.color,
              size: args.size,
              inStock: args.in_stock ?? true,
              topK: args.limit || 5,
            },
            { userId, role: userRole }
          );

          // Deduplicate and strictly enforce price limits
          const uniqueResults = [];
          const seenIds = new Set();
          for (const r of searchRes?.results || []) {
            const idStr = String(r.sourceId || r.metadata?._id);
            if (!seenIds.has(idStr)) {
              seenIds.add(idStr);
              const pNum = Number(r.metadata?.price || 0);
              if (maxPrice !== undefined && maxPrice !== null) {
                if (maxPriceExclusive ? pNum >= maxPrice : pNum > maxPrice) {
                  continue;
                }
              }
              if (minPrice !== undefined && minPrice !== null && pNum < minPrice) {
                continue;
              }
              uniqueResults.push(r);
            }
          }

          if (uniqueResults.length === 0) {
            return "Không tìm thấy sản phẩm phù hợp với mức giá và yêu cầu của bạn.";
          }

          this.metrics.successfulCalls++;
          return uniqueResults.map((r) => ({
            id: r.sourceId,
            name: r.title || r.metadata?.name,
            slug: r.metadata?.slug,
            category_name: r.metadata?.categoryName || "Thời trang",
            description: r.metadata?.description || "",
            price_number: r.metadata?.price,
            new_price: `${Number(r.metadata?.price || 0).toLocaleString("vi-VN")}đ`,
            old_price: `${Number(r.metadata?.oldPrice || r.metadata?.price || 0).toLocaleString("vi-VN")}đ`,
            stock: r.metadata?.stock ?? 0,
            in_stock: Boolean(r.metadata?.inStock),
            available_colors: r.metadata?.colors || [],
            available_sizes: r.metadata?.sizes || [],
            variants: r.metadata?.variants || [],
            rating: r.metadata?.rating || 0,
            sold: r.metadata?.sold || 0,
            image: r.metadata?.image || null,
            similarity_score: r.score,
          }));
        }

        case "getProductDetails":
        case "get_product_detail":
        case "get_product_details": {
          const normalizedInput = {
            product_id: rawArgs?.product_id || rawArgs?.name,
            slug: rawArgs?.slug,
            keyword: rawArgs?.keyword,
          };
          const parsed = getProductDetailsArgsSchema.safeParse(normalizedInput);
          if (!parsed.success) {
            this.metrics.validationFailures++;
            return {
              success: false,
              code: "INVALID_TOOL_ARGS",
              message: parsed.error.issues.map((i) => i.message).join(", "),
            };
          }

          const identifier =
            parsed.data.product_id || parsed.data.slug || parsed.data.keyword;
          let product = null;

          if (/^[a-f\d]{24}$/i.test(identifier)) {
            product = await Product.findOne({ _id: identifier, is_active: true }).lean();
          }
          if (!product) {
            const cleanTerm = toNoAccent(String(identifier).trim());
            const escaped = cleanTerm.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
            product = await Product.findOne({
              is_active: true,
              $or: [
                { slug: identifier },
                { slug: { $regex: escaped, $options: "i" } },
                { name_no_accents: { $regex: escaped, $options: "i" } },
                { name: { $regex: escaped, $options: "i" } },
              ],
            }).lean();
          }

          // Fallback to semantic search if regex didn't find exact name
          if (!product) {
            const semRes = await semanticSearchService.search(
              { query: identifier, sourceType: "product", topK: 1 },
              { userId, role: userRole }
            );
            const bestId = semRes.results?.[0]?.sourceId;
            if (bestId && /^[a-f\d]{24}$/i.test(bestId)) {
              product = await Product.findOne({ _id: bestId, is_active: true }).lean();
            }
          }

          if (!product) return "Không tìm thấy sản phẩm.";

          const [variants, resolvedPrice] = await Promise.all([
            ProductVariant.find({ product_id: product._id, is_active: { $ne: false } })
              .select("_id color colorName size sizes stock image_url is_active")
              .lean(),
            pricingService.resolvePrice(product).catch(() => null),
          ]);

          const variantSummary = extractVariantSummary(product, variants);
          const finalPrice = Number(resolvedPrice?.finalPrice ?? product.new_price ?? 0);

          this.metrics.successfulCalls++;
          return {
            id: String(product._id),
            name: product.name,
            slug: product.slug,
            short_description: product.shortDescription || "",
            description: product.description,
            material: product.material || "",
            composition: product.composition || "",
            fit_description: product.fitDescription || "",
            craft_details: Array.isArray(product.craftDetails) ? product.craftDetails : [],
            care_instructions: product.careInstructions || "",
            size_guide_tip: product.sizeGuideTip || "",
            price_number: finalPrice,
            new_price: `${finalPrice.toLocaleString("vi-VN")}đ`,
            old_price: `${Number(product.old_price || finalPrice).toLocaleString("vi-VN")}đ`,
            rating: Number(product.avgRating ?? product.rating ?? 0),
            review_count: Number(product.reviewCount ?? 0),
            sold: Number(product.soldCount ?? product.sold ?? 0),
            available_colors: variantSummary.available_colors,
            available_sizes: variantSummary.available_sizes,
            total_stock: variantSummary.total_stock,
            image: variantSummary.image,
            variants: variantSummary.variants,
          };
        }

        case "getProductSummary":
        case "get_product_summary":
        case "summarize_product": {
          const identifier =
            rawArgs?.product_id ||
            rawArgs?.productId ||
            rawArgs?.slug ||
            rawArgs?.keyword ||
            rawArgs?.name ||
            authContext?.currentProductId;
          if (!identifier) {
            this.metrics.validationFailures++;
            return {
              success: false,
              code: "MISSING_PRODUCT_ID",
              message: "Vui lòng cung cấp ID, slug hoặc tên sản phẩm để tóm tắt.",
            };
          }
          const summary = await getProductSummary(identifier, { userId, role: userRole });
          if (summary?.success) {
            this.metrics.successfulCalls++;
          }
          return summary;
        }

        case "getProductReviewSummary":
        case "get_product_review_summary":
        case "summarize_product_reviews": {
          const identifier =
            rawArgs?.product_id ||
            rawArgs?.productId ||
            rawArgs?.slug ||
            rawArgs?.keyword ||
            rawArgs?.name ||
            authContext?.currentProductId;
          if (!identifier) {
            this.metrics.validationFailures++;
            return {
              success: false,
              code: "MISSING_PRODUCT_ID",
              message: "Vui lòng cung cấp ID, slug hoặc tên sản phẩm để tóm tắt đánh giá.",
            };
          }
          const reviewSummary = await getProductReviewSummary(identifier, { userId, role: userRole });
          if (reviewSummary?.success) {
            this.metrics.successfulCalls++;
          }
          return reviewSummary;
        }

        
        case "prepareCheckout":
        case "prepare_checkout":
        case "start_checkout":
        case "buy_now": {
          const parsed = startCheckoutArgsSchema.safeParse(rawArgs || {});
          if (!parsed.success) {
            this.metrics.validationFailures++;
            return {
              success: false,
              code: "INVALID_TOOL_ARGS",
              message: `Tham số thanh toán không hợp lệ: ${parsed.error.issues.map((i) => i.message).join(", ")}`,
            };
          }

          if (!userId) {
            this.metrics.blockedAuthCalls++;
            return {
              success: false,
              code: "AUTH_REQUIRED",
              message: "Bạn cần đăng nhập tài khoản khách hàng để tiến hành thanh toán và giữ hàng.",
              targetData: parsed.data,
            };
          }

          if (userRole === "admin") {
            this.metrics.blockedAuthCalls++;
            return {
              success: false,
              code: "FORBIDDEN_ROLE",
              message: "Quản trị viên không được phép thực hiện thanh toán mua sắm khách hàng.",
            };
          }

          // Normalize requested items
          const rawItems =
            Array.isArray(parsed.data.items) && parsed.data.items.length > 0
              ? parsed.data.items
              : parsed.data.product_id
              ? [
                  {
                    product_id: parsed.data.product_id,
                    variant_id: parsed.data.variant_id,
                    color: parsed.data.color,
                    size: parsed.data.size,
                    quantity: parsed.data.quantity || 1,
                  },
                ]
              : [];

          if (rawItems.length === 0) {
            this.metrics.validationFailures++;
            return {
              success: false,
              code: "EMPTY_ITEMS",
              message: "Vui lòng chọn sản phẩm hợp lệ để thanh toán.",
            };
          }

          let existingReservation = null;
          if (rawArgs.reservation_id) {
            existingReservation = await inventoryReservationService.getReservation(rawArgs.reservation_id);
            if (!existingReservation || existingReservation.status !== "ACTIVE" || String(existingReservation.userId) !== String(userId)) return { success: false, code: "INVALID_RESERVATION", message: "Phiên giữ hàng không hợp lệ hoặc không thuộc tài khoản này." };
          }

          const verifiedItems = [];
          const unavailableItems = [];

          for (const reqItem of rawItems) {
            let product = null;
            const requestedProductId = mongoose.Types.ObjectId.isValid(reqItem.product_id);
            if (requestedProductId) {
              product = await Product.findOne({ _id: reqItem.product_id, is_active: true }).lean();
            }
            if (!product && reqItem.product_id && !requestedProductId) {
              const kw = String(reqItem.product_id).trim();
              const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
              const noAccentKw = toNoAccent(kw).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
              product = await Product.findOne({
                is_active: true,
                $or: [
                  { name: new RegExp(escaped, "i") },
                  { slug: new RegExp(escaped, "i") },
                  { name_no_accents: new RegExp(noAccentKw, "i") },
                ],
              }).lean();
            }
            if (!product && reqItem.product_id && !requestedProductId) {
              try {
                const semRes = await semanticSearchService.search(
                  { query: String(reqItem.product_id).trim(), sourceType: "product", topK: 1 },
                  { userId, role: userRole }
                );
                const bestId = semRes.results?.[0]?.sourceId;
                if (bestId && /^[a-f\d]{24}$/i.test(bestId)) {
                  product = await Product.findOne({ _id: bestId, is_active: true }).lean();
                }
              } catch (_) {}
            }
            if (!product) {
              unavailableItems.push({
                product_id: reqItem.product_id,
                reason: "Sản phẩm không tồn tại hoặc đã ngừng kinh doanh",
              });
              continue;
            }

            const dbVariants = (await ProductVariant.find({ product_id: product._id }).lean()) || [];
            const allVariants = dbVariants.length > 0 ? dbVariants : (Array.isArray(product.variants) ? product.variants : []);
            let chosenVariant = null;
            let availableStock = Number(product.stock || 0);

            if (reqItem.variant_id && allVariants.length === 0) {
              unavailableItems.push({ product_id: String(product._id), name: product.name, reason: "Phiên bản sản phẩm đã chọn không khả dụng" });
              continue;
            }

            if (allVariants.length > 0) {
              const inStockVariants = allVariants.filter((v) => Number(v.stock || 0) > 0);
              if (reqItem.variant_id && mongoose.Types.ObjectId.isValid(reqItem.variant_id)) {
                chosenVariant = inStockVariants.find((v) => String(v._id) === String(reqItem.variant_id));
              }
              if (reqItem.variant_id && !chosenVariant) {
                unavailableItems.push({ product_id: String(product._id), name: product.name, reason: "Phiên bản sản phẩm đã chọn không khả dụng" });
                continue;
              }
              if (!chosenVariant && (reqItem.color || reqItem.size)) {
                chosenVariant = inStockVariants.find((v) => {
                  const matchColor =
                    !reqItem.color ||
                    toNoAccent(String(v.color || "")).toLowerCase().includes(toNoAccent(String(reqItem.color)).toLowerCase()) ||
                    toNoAccent(String(reqItem.color)).toLowerCase().includes(toNoAccent(String(v.color || "")).toLowerCase());
                  const matchSize =
                    !reqItem.size ||
                    String(v.size || "").toUpperCase() === String(reqItem.size).toUpperCase();
                  return matchColor && matchSize;
                });
              }
              if (!chosenVariant && (reqItem.color || reqItem.size)) {
                const availColors = [...new Set(inStockVariants.map((v) => v.color).filter(Boolean))];
                const availSizes = [...new Set(inStockVariants.map((v) => v.size).filter(Boolean))];
                unavailableItems.push({
                  product_id: String(product._id),
                  name: product.name,
                  reason: `Màu hoặc kích cỡ đã chọn không khả dụng (hiện có màu: ${availColors.join(", ") || "N/A"}; size: ${availSizes.join(", ") || "N/A"})`,
                  available_colors: availColors,
                  available_sizes: availSizes,
                });
                continue;
              }
              if (!chosenVariant && inStockVariants.length > 0) {
                chosenVariant = inStockVariants[0];
              }
              if (!chosenVariant) {
                unavailableItems.push({ product_id: String(product._id), name: product.name, reason: "Không còn phiên bản khả dụng" });
                continue;
              }
              availableStock = chosenVariant ? Number(chosenVariant.stock || 0) : 0;
            }

            const qty = Math.min(Math.max(Number(reqItem.quantity || 1), 1), 10);
            const sku = inventoryReservationService.getSku(product._id, chosenVariant?._id || chosenVariant?.sku);
            const activeReserved = await inventoryReservationService.getReservedStock(sku);
            const ownHeld = (existingReservation?.items || []).filter((item) => item.sku === sku).reduce((sum, item) => sum + Number(item.quantity || 0), 0);
            const realAvailable = Math.max(0, availableStock - Math.max(0, activeReserved - ownHeld));

            if (realAvailable < qty) {
              unavailableItems.push({
                product_id: String(product._id),
                name: product.name,
                reason:
                  realAvailable <= 0
                    ? "Sản phẩm hiện đã hết hàng hoặc đang được giữ bởi khách hàng khác"
                    : `Chỉ còn ${realAvailable} sản phẩm khả dụng trong kho (yêu cầu ${qty})`,
              });
              continue;
            }

            const priceInfo = await pricingService
              .resolvePrice(product, chosenVariant?._id || null, new Date(), userId)
              .catch(() => ({ finalPrice: Number(product.new_price || 0) }));

            const varIdValid = chosenVariant?._id && mongoose.isValidObjectId(chosenVariant._id) ? String(chosenVariant._id) : null;
            verifiedItems.push({
              productId: String(product._id),
              product_id: String(product._id),
              variantId: varIdValid,
              product_variant_id: varIdValid,
              sku,
              name: product.name,
              slug: product.slug,
              color: chosenVariant?.color || reqItem.color || "Mặc định",
              size: chosenVariant?.size || reqItem.size || "Freesize",
              quantity: qty,
              unitPrice: Number(priceInfo.finalPrice || product.new_price || 0),
              image:
                chosenVariant?.image_url ||
                chosenVariant?.image ||
                product.image ||
                product.displayProduct?.[0] ||
                "",
            });
          }

          if (verifiedItems.length === 0 || unavailableItems.length > 0) {
            return {
              success: false,
              code: "OUT_OF_STOCK_OR_INVALID",
              message: "Không thể tiến hành thanh toán do sản phẩm không hợp lệ hoặc đã hết hàng.",
              unavailableItems,
            };
          }

          // Create or retrieve 300s Redis reservation
          let reservation = existingReservation;
          if (rawArgs.reservation_id) {
            const comparable = (items) => items.map((item) => `${item.productId || item.product_id}:${item.variantId || item.product_variant_id || ""}:${Number(item.quantity)}`).sort().join("|");
            if (comparable(reservation.items || []) !== comparable(verifiedItems)) {
              return { success: false, code: "INVALID_RESERVATION", message: "Phiên giữ hàng không hợp lệ hoặc không thuộc tài khoản này." };
            }
          }
          if (!reservation || reservation.status !== "ACTIVE") {
            reservation = await inventoryReservationService.createReservation({
              userId,
              items: verifiedItems,
              durationSeconds: 300,
            });
          }

          const isConfirmed = Boolean(
            authContext?.isConfirmedByGate === true ||
            authContext?.confirmed === true
          );

          if (!isConfirmed) {
            this.metrics.pendingConfirmations++;
            const actionId = crypto.randomUUID();
            const expiresAt = reservation.expiresAt ? new Date(reservation.expiresAt).getTime() : Date.now() + 300 * 1000;
            const actionToken = generateActionToken({
              actionId,
              userId: String(userId),
              items: verifiedItems.map(it => ({ product_id: it.productId, variant_id: it.variantId, quantity: it.quantity })),
              expiresAt,
            });

            return {
              success: true,
              status: "PENDING_CONFIRMATION",
              requiresConfirmation: true,
              actionId,
              actionType: "start_checkout",
              actionToken,
              reservationId: reservation.reservationId,
              expiresAt,
              remainingSeconds: reservation.remainingSeconds,
              holdDurationFormatted: reservation.holdDurationFormatted,
              message: `Mình đã giữ sản phẩm **${verifiedItems[0].name}** (Màu: ${verifiedItems[0].color}, Size: ${verifiedItems[0].size}) trong **${reservation.holdDurationFormatted}** phút cho bạn. Vui lòng bấm **"Tiếp tục thanh toán"** để chuyển sang trang Checkout hoàn tất đơn hàng nhé!`,
              items: verifiedItems,
              totalEstimatedPrice: reservation.totalAmount,
              totalEstimatedPriceFormatted: reservation.totalAmountFormatted,
              checkoutUrl: `/checkout?reservationId=${reservation.reservationId}`,
            };
          }

          this.metrics.confirmedActionsExecuted++;
          this.metrics.successfulCalls++;

          return {
            success: true,
            status: "EXECUTED",
            actionType: "start_checkout",
            reservationId: reservation.reservationId,
            message: `Đang chuyển hướng sang trang thanh toán. Sản phẩm của bạn được giữ trong ${reservation.holdDurationFormatted} phút.`,
            items: verifiedItems,
            totalEstimatedPrice: reservation.totalAmount,
            totalEstimatedPriceFormatted: reservation.totalAmountFormatted,
            checkoutUrl: `/checkout?reservationId=${reservation.reservationId}`,
          };
        }

        case "cancel_checkout": {
          if (!userId || userRole === "admin") return { success: false, code: "AUTH_REQUIRED", message: "Bạn cần đăng nhập tài khoản khách hàng để hủy giữ hàng." };
          const resId = rawArgs.reservation_id;
          if (resId) {
            const reservation = await inventoryReservationService.getReservation(resId);
            if (!reservation || String(reservation.userId) !== String(userId) || reservation.status !== "ACTIVE") return { success: false, code: "INVALID_RESERVATION", message: "Phiên giữ hàng không hợp lệ hoặc không thuộc tài khoản này." };
            await inventoryReservationService.releaseReservation(resId, "USER_CANCELLED");
          } else if (userId) {
            const activeRes = await (await import("../../inventory/inventoryReservation.model.js")).default.findOne({ userId, status: "ACTIVE" }).lean();
            if (activeRes) {
              await inventoryReservationService.releaseReservation(activeRes.reservationId, "USER_CANCELLED");
            }
          }
          this.metrics.successfulCalls++;
          return {
            success: true,
            status: "CANCELLED",
            actionType: "cancel_checkout",
            message: "Đã hủy phiên thanh toán và giải phóng sản phẩm đang giữ trong kho thành công.",
          };
        }

        case "addToCart":
        case "add_to_cart": {
          // 1. Validate schema
          const parsed = addToCartArgsSchema.safeParse(rawArgs || {});
          if (!parsed.success) {
            this.metrics.validationFailures++;
            return {
              success: false,
              code: "INVALID_TOOL_ARGS",
              message: `Tham số thêm vào giỏ hàng không hợp lệ: ${parsed.error.issues
                .map((i) => i.message)
                .join(", ")}`,
            };
          }

          // 2. Enforce authentication & role authorization (same as /api/cart_items)
          if (!userId) {
            this.metrics.blockedAuthCalls++;
            return {
              success: false,
              code: "AUTH_REQUIRED",
              message:
                "Bạn cần đăng nhập tài khoản khách hàng trước khi thêm sản phẩm vào giỏ hàng.",
            };
          }
          if (userRole === "admin") {
            this.metrics.blockedAuthCalls++;
            return {
              success: false,
              code: "FORBIDDEN_ROLE",
              message: "Quản trị viên không được phép thực hiện thao tác giỏ hàng khách hàng.",
            };
          }

          // Normalize requested items list
          const rawItems =
            Array.isArray(parsed.data.items) && parsed.data.items.length > 0
              ? parsed.data.items
              : parsed.data.product_id
              ? [
                  {
                    product_id: parsed.data.product_id,
                    variant_id: parsed.data.variant_id,
                    color: parsed.data.color,
                    size: parsed.data.size,
                    quantity: parsed.data.quantity || 1,
                  },
                ]
              : [];

          if (rawItems.length === 0) {
            this.metrics.validationFailures++;
            return {
              success: false,
              code: "EMPTY_ITEMS",
              message: "Vui lòng chọn ít nhất một sản phẩm hợp lệ để thêm vào giỏ hàng.",
            };
          }

          // 3. Verify each product, real-time price, and stock in DB
          const verifiedItems = [];
          const unavailableItems = [];

          for (const reqItem of rawItems) {
            let product = null;
            if (mongoose.Types.ObjectId.isValid(reqItem.product_id)) {
              product = await Product.findOne({
                _id: reqItem.product_id,
                is_active: true,
              }).lean();
            }
            if (!product) {
              unavailableItems.push({
                product_id: reqItem.product_id,
                reason: "Sản phẩm không tồn tại hoặc đã ngừng kinh doanh",
              });
              continue;
            }

            const variants = await ProductVariant.find({ product_id: product._id }).lean();
            let chosenVariant = null;
            let availableStock = Number(product.stock || 0);

            if (reqItem.variant_id && variants.length === 0) {
              unavailableItems.push({ product_id: String(product._id), name: product.name, reason: "Phiên bản sản phẩm đã chọn không khả dụng" });
              continue;
            }

            if (variants.length > 0) {
              const inStockVariants = variants.filter((v) => v.is_active !== false && Number(v.stock || 0) > 0);
              if (reqItem.variant_id && mongoose.Types.ObjectId.isValid(reqItem.variant_id)) {
                chosenVariant = inStockVariants.find(
                  (v) => String(v._id) === String(reqItem.variant_id)
                );
              }
              if (reqItem.variant_id && !chosenVariant) {
                unavailableItems.push({ product_id: String(product._id), name: product.name, reason: "Phiên bản sản phẩm đã chọn không khả dụng" });
                continue;
              }
              if (!chosenVariant && (reqItem.color || reqItem.size)) {
                chosenVariant = inStockVariants.find((v) => {
                  const matchColor =
                    !reqItem.color ||
                    toNoAccent(String(v.color || "")).toLowerCase() ===
                      toNoAccent(String(reqItem.color)).toLowerCase();
                  const matchSize =
                    !reqItem.size ||
                    String(v.size || "").toUpperCase() === String(reqItem.size).toUpperCase();
                  return matchColor && matchSize;
                });
              }
              if (!chosenVariant && (reqItem.color || reqItem.size)) {
                const availColors = [...new Set(inStockVariants.map((v) => v.color).filter(Boolean))];
                const availSizes = [...new Set(inStockVariants.map((v) => v.size).filter(Boolean))];
                unavailableItems.push({
                  product_id: String(product._id),
                  name: product.name,
                  reason: `Màu hoặc kích cỡ đã chọn không khả dụng (hiện có màu: ${availColors.join(", ") || "N/A"}; size: ${availSizes.join(", ") || "N/A"})`,
                  available_colors: availColors,
                  available_sizes: availSizes,
                });
                continue;
              }
              if (!chosenVariant && inStockVariants.length > 0) {
                chosenVariant = inStockVariants[0];
              }
              availableStock = chosenVariant ? Number(chosenVariant.stock || 0) : 0;
            }

            if (variants.length > 0 && !chosenVariant) {
              unavailableItems.push({ product_id: String(product._id), name: product.name, reason: "Không còn phiên bản khả dụng" });
              continue;
            }
            availableStock = await inventoryReservationService.getAvailableStock(product._id, chosenVariant?._id || null);

            const qty = Math.min(Math.max(Number(reqItem.quantity || 1), 1), 10);
            if (availableStock < qty) {
              unavailableItems.push({
                product_id: String(product._id),
                name: product.name,
                reason:
                  availableStock <= 0
                    ? "Sản phẩm hiện đã hết hàng"
                    : `Chỉ còn ${availableStock} sản phẩm trong kho (yêu cầu ${qty})`,
              });
              continue;
            }

            const priceInfo = await pricingService
              .resolvePrice(product, chosenVariant?._id || null, new Date(), userId)
              .catch(() => ({ finalPrice: Number(product.new_price || 0) }));

            verifiedItems.push({
              product_id: String(product._id),
              variant_id: chosenVariant ? String(chosenVariant._id) : null,
              name: product.name,
              slug: product.slug,
              color: chosenVariant?.color || reqItem.color || "Mặc định",
              size: chosenVariant?.size || reqItem.size || "Freesize",
              quantity: qty,
              unit_price: Number(priceInfo.finalPrice || product.new_price || 0),
              available_stock: availableStock,
              image:
                chosenVariant?.image_url ||
                product.displayProduct?.[0] ||
                "",
            });
          }

          if (verifiedItems.length === 0 || unavailableItems.length > 0) {
            return {
              success: false,
              code: "OUT_OF_STOCK_OR_INVALID",
              message: "Không thể thêm vào giỏ hàng do sản phẩm không hợp lệ hoặc đã hết hàng.",
              unavailableItems,
            };
          }

          // 4. Require explicit user confirmation before mutating cart state.
          // State mutation is strictly gated by `authContext.isConfirmedByGate === true`
          // or explicit confirmation flag from authContext / parameters.
          const isConfirmed = Boolean(
            authContext?.isConfirmedByGate === true ||
            authContext?.confirmed === true
          );

          if (!isConfirmed) {
            this.metrics.pendingConfirmations++;
            const totalEstimatedPrice = verifiedItems.reduce(
              (sum, it) => sum + it.unit_price * it.quantity,
              0
            );

            const actionId = crypto.randomUUID();
            const expiresAt = Date.now() + 10 * 60 * 1000; // 10 minutes TTL
            const actionToken = generateActionToken({
              actionId,
              userId: String(userId),
              items: verifiedItems,
              expiresAt,
            });

            return {
              success: true,
              status: "PENDING_CONFIRMATION",
              requiresConfirmation: true,
              actionId,
              actionType: "add_to_cart",
              actionToken,
              expiresAt,
              message:
                "Đã tìm thấy sản phẩm hợp lệ và còn hàng. Vui lòng xác nhận để thêm vào giỏ hàng của bạn.",
              items: verifiedItems,
              unavailableItems,
              totalEstimatedPrice,
              totalEstimatedPriceFormatted: `${totalEstimatedPrice.toLocaleString("vi-VN")}đ`,
            };
          }

          // 5. Execute actual CartService calls using user's identity
          let latestCartResult = null;
          for (const item of verifiedItems) {
            latestCartResult = await cartService.addCartItem(userId, {
              product_id: item.product_id,
              variant_id: item.variant_id,
              quantity: item.quantity,
            });
          }

          this.metrics.confirmedActionsExecuted++;
          this.metrics.successfulCalls++;

          let verifiedCart = null;
          try {
            verifiedCart = await buildVerifiedCartSnapshot(userId);
          } catch {
            verifiedCart = {
              total_items: latestCartResult?.cart?.total_items || 0,
              total_price: latestCartResult?.cart?.total_price || 0,
              total_price_formatted: `${Number(
                latestCartResult?.cart?.total_price || 0
              ).toLocaleString("vi-VN")}đ`,
              items: [],
            };
          }

          return {
            success: true,
            status: "EXECUTED",
            actionType: "add_to_cart",
            message: `Đã thêm thành công ${verifiedItems.length} sản phẩm vào giỏ hàng!`,
            addedItems: verifiedItems,
            unavailableItems,
            verifiedCart,
            cartSummary: {
              total_items: verifiedCart.total_items,
              total_price: verifiedCart.total_price,
              total_price_formatted: verifiedCart.total_price_formatted,
            },
          };
        }

        case "get_cart":
        case "get_my_cart": {
          if (!userId) {
            this.metrics.blockedAuthCalls++;
            return {
              success: false,
              code: "AUTH_REQUIRED",
              message: "Bạn cần đăng nhập để xem giỏ hàng.",
            };
          }
          if (userRole === "admin") {
            this.metrics.blockedAuthCalls++;
            return {
              success: false,
              code: "FORBIDDEN_ROLE",
              message: "Quản trị viên không có giỏ hàng mua sắm.",
            };
          }
          const carts = await cartService.getCart(userId);
          const cart = Array.isArray(carts) ? carts[0] : carts;
          if (!cart || !cart.total_items) {
            return "Giỏ hàng của bạn hiện đang trống.";
          }
          const items = await cartService.getCartItems(cart._id, userId);
          this.metrics.successfulCalls++;
          return {
            total_items: cart.total_items,
            total_price: `${Number(cart.total_price || 0).toLocaleString("vi-VN")}đ`,
            items: (items || []).map((it) => ({
              id: String(it._id),
              product_id: it.product_id?._id ? String(it.product_id._id) : String(it.product_id || ""),
              variant_id: it.variant_id?._id ? String(it.variant_id._id) : (it.variant_id ? String(it.variant_id) : null),
              product_name: it.product_id?.name || "Sản phẩm",
              quantity: it.quantity,
              price: Number(it.current_price ?? it.price ?? 0),
              price_formatted: `${Number(it.current_price ?? it.price ?? 0).toLocaleString("vi-VN")}đ`,
              color: it.variant_id?.color || "",
              size: it.variant_id?.size || "",
              image: it.variant_id?.image_url || it.product_id?.displayProduct?.[0] || "",
            })),
          };
        }

        case "get_order_status":
        case "check_order_status": {
          if (rawArgs && rawArgs.user_id && String(rawArgs.user_id) !== String(userId || "")) {
            this.metrics.blockedAuthCalls++;
            return {
              success: false,
              code: "FORBIDDEN_CROSS_USER_ACCESS",
              message: "Không có quyền truy cập đơn hàng của tài khoản khác.",
            };
          }
          const parsed = checkOrderStatusArgsSchema.safeParse(rawArgs || {});
          if (!parsed.success) {
            this.metrics.validationFailures++;
            return {
              success: false,
              code: "INVALID_TOOL_ARGS",
              message: "Vui lòng cung cấp mã đơn hàng (order_id) hợp lệ.",
            };
          }
          if (!userId) {
            this.metrics.blockedAuthCalls++;
            return "Bạn cần đăng nhập để kiểm tra trạng thái đơn hàng.";
          }
          if (!mongoose.Types.ObjectId.isValid(parsed.data.order_id)) {
            this.metrics.validationFailures++;
            return "Mã đơn hàng không đúng định dạng.";
          }

          // Strict ownership filter: user_id MUST match authenticated userId
          const order = await Order.findOne({
            _id: parsed.data.order_id,
            user_id: userId,
          }).lean();

          if (!order) {
            return "Không tìm thấy đơn hàng hoặc đơn hàng không thuộc quyền truy cập của bạn.";
          }

          const items = await OrderItem.find({
            order_id: order._id.toString(),
          })
            .select("product_name quantity price product_image")
            .lean();

          this.metrics.successfulCalls++;
          return {
            order_id: String(order._id),
            status: ORDER_STATUS_MAP[order.status] || order.status,
            payment_method:
              order.payment_method === "cod"
                ? "Thanh toán khi nhận hàng"
                : order.payment_method,
            payment_status:
              order.payment_status === "pending" ? "Chưa thanh toán" : "Đã thanh toán",
            total_price: `${Number(order.total_price || 0).toLocaleString("vi-VN")}đ`,
            total_price_number: Number(order.total_price || 0),
            total_price_formatted: `${Number(order.total_price || 0).toLocaleString("vi-VN")}đ`,
            shipping_address: order.shipping_address,
            created_at: new Date(order.createdAt).toLocaleDateString("vi-VN"),
            items: items.map((i) => ({
              name: i.product_name,
              quantity: i.quantity,
              price: `${Number(i.price || 0).toLocaleString("vi-VN")}đ`,
            })),
          };
        }

        case "getMyOrders":
        case "get_my_orders": {
          if (rawArgs && rawArgs.user_id && String(rawArgs.user_id) !== String(userId || "")) {
            this.metrics.blockedAuthCalls++;
            return {
              success: false,
              code: "FORBIDDEN_CROSS_USER_ACCESS",
              message: "Không có quyền truy cập đơn hàng của tài khoản khác.",
            };
          }
          const parsed = getMyOrdersArgsSchema.safeParse(rawArgs || {});
          if (!parsed.success) {
            this.metrics.validationFailures++;
            return {
              success: false,
              code: "INVALID_TOOL_ARGS",
              message: "Tham số truy vấn đơn hàng không hợp lệ.",
            };
          }
          if (!userId) {
            this.metrics.blockedAuthCalls++;
            return "Bạn cần đăng nhập để xem lịch sử đơn hàng của mình.";
          }

          const orders = await Order.find({ user_id: userId })
            .sort({ createdAt: -1 })
            .limit(parsed.data.limit)
            .select("_id status total_price createdAt payment_method")
            .lean();

          if (!orders.length) return "Bạn chưa có đơn hàng nào.";

          this.metrics.successfulCalls++;
          return orders.map((o) => ({
            order_id: String(o._id),
            status: ORDER_STATUS_MAP[o.status] || o.status,
            total_price: `${Number(o.total_price || 0).toLocaleString("vi-VN")}đ`,
            total_price_number: Number(o.total_price || 0),
            total_price_formatted: `${Number(o.total_price || 0).toLocaleString("vi-VN")}đ`,
            created_at: new Date(o.createdAt).toLocaleDateString("vi-VN"),
          }));
        }

        case "get_vouchers":
        case "get_my_vouchers": {
          const now = new Date();
          const vouchers = await Voucher.find({
            status: "ACTIVE",
            isDeleted: false,
            startDate: { $lte: now },
            endDate: { $gte: now },
          })
            .select("code discountType discountValue minOrderValue description endDate")
            .lean();

          if (!vouchers.length) return "Hiện không có mã giảm giá nào đang hoạt động.";

          this.metrics.successfulCalls++;
          return vouchers.map((v) => ({
            code: v.code,
            discount:
              v.discountType === "percentage"
                ? `Giảm ${v.discountValue}%`
                : `Giảm ${Number(v.discountValue || 0).toLocaleString("vi-VN")}đ`,
            min_order: v.minOrderValue
              ? `Đơn tối thiểu ${Number(v.minOrderValue).toLocaleString("vi-VN")}đ`
              : "Không giới hạn",
            description: v.description || "",
            end_date: v.endDate ? new Date(v.endDate).toLocaleDateString("vi-VN") : "",
          }));
        }

        case "get_categories": {
          const cats = await Category.find().select("name slug").lean();
          this.metrics.successfulCalls++;
          return cats.map((c) => ({ name: c.name, slug: c.slug }));
        }

        case "getProductReviews":
        case "get_product_reviews": {
          const identifier =
            rawArgs?.product_id ||
            rawArgs?.productId ||
            rawArgs?.slug ||
            rawArgs?.keyword ||
            rawArgs?.name ||
            authContext?.currentProductId;
          const parsed = getProductReviewsArgsSchema.safeParse({ product_id: identifier });
          if (!parsed.success) {
            this.metrics.validationFailures++;
            return "Vui lòng cung cấp ID hoặc tên sản phẩm để xem đánh giá.";
          }

          const reviewSummary = await getProductReviewSummary(parsed.data.product_id, {
            userId,
            role: userRole,
          });
          if (!reviewSummary?.success) {
            return reviewSummary?.message || "Không tìm thấy sản phẩm để xem đánh giá.";
          }
          if (!reviewSummary.has_reviews) {
            return "Sản phẩm chưa có đánh giá nào.";
          }

          this.metrics.successfulCalls++;
          return {
            product_id: reviewSummary.product_id,
            product_name: reviewSummary.product_name,
            average_rating: String(reviewSummary.average_rating),
            total_reviews: reviewSummary.total_reviews,
            positive_rate: reviewSummary.positive_rate,
            rating_distribution: reviewSummary.rating_distribution,
            aspect_insights: reviewSummary.aspect_insights,
            reviews: reviewSummary.recent_reviews.map((r) => ({
              rating: r.rating_label,
              comment: r.comment,
              author: r.author,
              has_images: r.has_images,
              date: r.date,
            })),
          };
        }

        case "searchPublishedPolicies":
        case "search_published_policies":
        case "search_knowledge_base": {
          const parsed = searchKnowledgeBaseArgsSchema.safeParse(rawArgs || {});
          if (!parsed.success) {
            this.metrics.validationFailures++;
            return "Vui lòng nhập nội dung câu hỏi cần tra cứu.";
          }
          const retrieval = await ragService.retrieveContext(
            parsed.data.query,
            {
              sourceTypes: ["page", "settings", "voucher"],
              topK: 4,
            },
            { userId, role: userRole }
          );

          if (!retrieval.chunks.length) {
            return "Chưa tìm thấy thông tin chính sách hoặc hướng dẫn tương ứng trong hệ thống.";
          }

          this.metrics.successfulCalls++;
          return {
            chunks: retrieval.chunks.map((c) => ({
              title: c.title,
              sourceType: c.sourceType,
              content: c.content,
              url: c.url,
              score: c.score,
            })),
            sources: retrieval.sources,
          };
        }

        case "getProductVariants":
        case "get_product_variants": {
          const prodId = rawArgs.product_id || rawArgs.productId || rawArgs.slug;
          if (!prodId) {
            return { success: false, code: "MISSING_PRODUCT_ID", message: "Vui lòng cung cấp ID sản phẩm" };
          }
          let product = null;
          if (mongoose.Types.ObjectId.isValid(prodId)) {
            product = await Product.findById(prodId).lean();
          }
          if (!product) {
            product = await Product.findOne({ slug: String(prodId) }).lean();
          }
          if (!product) {
            return { success: false, code: "NOT_FOUND", message: "Không tìm thấy sản phẩm tương ứng" };
          }
          const variants = await ProductVariant.find({ product_id: product._id }).lean();
          this.metrics.successfulCalls++;
          return variants.map((v) => ({
            variant_id: String(v._id),
            sku: v.sku,
            color: v.color,
            size: v.size,
            stock: Number(v.stock || 0),
            price: Number(v.price || product.new_price || 0),
            image_url: v.image_url || product.displayProduct?.[0] || null,
          }));
        }

        case "checkStock":
        case "check_stock": {
          const prodId = rawArgs.product_id || rawArgs.productId || rawArgs.slug || authContext?.currentProductId;
          const variantId = rawArgs.variant_id || rawArgs.variantId;
          const requestedColor = rawArgs.color ? toNoAccent(String(rawArgs.color).trim()).toLowerCase() : null;
          const requestedSize = rawArgs.size ? String(rawArgs.size).trim().toUpperCase() : null;
          const requestedQty = Math.max(1, Number(rawArgs.quantity || 1));
          if (!prodId) {
            return { success: false, code: "MISSING_PRODUCT_ID", message: "Vui lòng cung cấp ID sản phẩm cần kiểm tra tồn kho." };
          }
          const product = await resolveActiveProduct(prodId, { userId, role: userRole });
          if (!product) {
            return { success: false, code: "NOT_FOUND", message: "Không tìm thấy sản phẩm trong hệ thống." };
          }
          const variants = await ProductVariant.find({ product_id: product._id, is_active: { $ne: false } }).lean();
          const vSum = extractVariantSummary(product, variants);
          let availableStock = vSum.total_stock;

          if (variantId || requestedColor || requestedSize) {
            const matched = vSum.variants.filter((v) => {
              const idOk = !variantId || String(v.variant_id) === String(variantId);
              const colorOk =
                !requestedColor ||
                toNoAccent(String(v.color || "")).toLowerCase().includes(requestedColor);
              const sizeOk =
                !requestedSize || String(v.size || "").toUpperCase() === requestedSize;
              return idOk && colorOk && sizeOk;
            });
            availableStock = matched.reduce((sum, v) => sum + Number(v.stock || 0), 0);
          }
          this.metrics.successfulCalls++;
          return {
            success: true,
            available: availableStock >= requestedQty,
            stock: availableStock,
            requested: requestedQty,
            productId: String(product._id),
            productName: product.name,
            available_colors: vSum.available_colors,
            available_sizes: vSum.available_sizes,
          };
        }

        case "getProductPrice":
        case "get_product_price": {
          const identifier =
            rawArgs?.product_id ||
            rawArgs?.productId ||
            rawArgs?.slug ||
            rawArgs?.keyword ||
            authContext?.currentProductId;
          if (!identifier) {
            return { success: false, code: "MISSING_PRODUCT_ID", message: "Vui lòng cung cấp ID hoặc tên sản phẩm để kiểm tra giá." };
          }
          const product = await resolveActiveProduct(identifier, { userId, role: userRole });
          if (!product) {
            return { success: false, code: "NOT_FOUND", message: "Không tìm thấy sản phẩm để tra cứu giá." };
          }
          const resolvedPrice = await pricingService.resolvePrice(product).catch(() => null);
          const finalPrice = Number(resolvedPrice?.finalPrice ?? product.new_price ?? 0);
          const oldPrice = Number(resolvedPrice?.originalPrice ?? product.old_price ?? finalPrice);
          const isSale = oldPrice > finalPrice && finalPrice > 0;
          const discountPercent = isSale ? Math.round(((oldPrice - finalPrice) / oldPrice) * 100) : 0;
          this.metrics.successfulCalls++;
          return {
            success: true,
            product_id: String(product._id),
            product_name: product.name,
            price_number: finalPrice,
            price_formatted: formatPriceVnd(finalPrice),
            old_price_number: oldPrice,
            old_price_formatted: formatPriceVnd(oldPrice),
            is_sale: isSale,
            discount_percent: discountPercent,
            currency: "VND",
          };
        }

        case "getShippingInfo":
        case "get_shipping_info": {
          const query = String(rawArgs?.query || "chính sách giao hàng phí vận chuyển thời gian giao hàng");
          const defaultFee = Number(process.env.DEFAULT_SHIPPING_FEE || 30000);
          const retrieval = await ragService
            .retrieveContext(query, { sourceTypes: ["page", "settings"], topK: 3, minScore: 0.2 }, { userId, role: userRole })
            .catch(() => ({ chunks: [] }));
          this.metrics.successfulCalls++;
          return {
            success: true,
            default_shipping_fee: defaultFee,
            default_shipping_fee_formatted: formatPriceVnd(defaultFee),
            carrier: "Giao Hàng Nhanh (GHN) & giao nội thành Atelier Vérité",
            estimated_delivery: "1–3 ngày làm việc tại nội thành, 3–5 ngày toàn quốc",
            policy_excerpts: (retrieval.chunks || []).map((c) => ({
              title: c.title,
              content: String(c.content || "").slice(0, 400),
            })),
          };
        }

        case "getReturnPolicy":
        case "get_return_policy": {
          const prodId = rawArgs?.product_id || rawArgs?.slug || authContext?.currentProductId;
          let productReturnPolicy = "";
          if (prodId) {
            const product = await resolveActiveProduct(prodId, { userId, role: userRole }).catch(() => null);
            productReturnPolicy = product?.returnPolicy || "";
          }
          const retrieval = await ragService
            .retrieveContext("chính sách đổi trả hoàn tiền bảo hành", { sourceTypes: ["page", "settings"], topK: 3, minScore: 0.2 }, { userId, role: userRole })
            .catch(() => ({ chunks: [] }));
          this.metrics.successfulCalls++;
          return {
            success: true,
            product_specific_policy: productReturnPolicy || null,
            standard_policy:
              "Atelier Vérité hỗ trợ đổi trả trong vòng 7 ngày kể từ ngày nhận hàng với điều kiện sản phẩm còn nguyên tem mác, chưa qua sử dụng hoặc giặt ủi.",
            policy_excerpts: (retrieval.chunks || []).map((c) => ({
              title: c.title,
              content: String(c.content || "").slice(0, 450),
            })),
          };
        }

        case "consultSize":
        case "consult_size": {
          const consultation = await consultSize({
            height: rawArgs?.height ?? rawArgs?.height_cm,
            weight: rawArgs?.weight ?? rawArgs?.weight_kg,
            bust: rawArgs?.bust ?? rawArgs?.bust_cm,
            waist: rawArgs?.waist ?? rawArgs?.waist_cm,
            hips: rawArgs?.hips ?? rawArgs?.hips_cm,
            gender: rawArgs?.gender,
            fit_preference: rawArgs?.fit_preference ?? rawArgs?.fitPreference,
            product_id: rawArgs?.product_id ?? rawArgs?.productId,
            slug: rawArgs?.slug,
            keyword: rawArgs?.keyword,
            authContext: { userId, role: userRole, currentProductId: authContext?.currentProductId },
          });
          this.metrics.successfulCalls++;
          return consultation;
        }

        case "updateCart":
        case "update_cart": {
          if (!userId) {
            return { success: false, code: "AUTH_REQUIRED", message: "Quý khách cần đăng nhập để cập nhật giỏ hàng." };
          }
          if (userRole === "admin") {
            return { success: false, code: "FORBIDDEN_ROLE", message: "Quản trị viên không được phép sửa giỏ hàng khách hàng." };
          }
          const itemId = rawArgs.item_id || rawArgs.itemId;
          const quantity = Number(rawArgs.quantity);
          if (!itemId || isNaN(quantity)) {
            return { success: false, code: "INVALID_ARGS", message: "Vui lòng cung cấp mã món hàng (itemId) và số lượng hợp lệ." };
          }
          const updated = await cartService.updateCartItem(itemId, { quantity }, userId);
          let verifiedCart = null;
          try {
            verifiedCart = await buildVerifiedCartSnapshot(userId);
          } catch {}
          this.metrics.successfulCalls++;
          return {
            success: true,
            status: "EXECUTED",
            actionType: "update_cart",
            message: "Đã cập nhật số lượng món hàng thành công!",
            cart: updated,
            verifiedCart,
          };
        }

        case "updateCartVariant":
        case "update_cart_variant": {
          if (!userId) {
            this.metrics.blockedAuthCalls++;
            return { success: false, code: "AUTH_REQUIRED", message: "Quý khách cần đăng nhập để đổi biến thể sản phẩm trong giỏ hàng." };
          }
          if (userRole === "admin") {
            this.metrics.blockedAuthCalls++;
            return { success: false, code: "FORBIDDEN_ROLE", message: "Quản trị viên không được phép sửa giỏ hàng khách hàng." };
          }

          const currentSnapshot = await buildVerifiedCartSnapshot(userId);
          const cartItems = currentSnapshot.items || [];
          if (cartItems.length === 0) {
            return { success: false, code: "EMPTY_CART", message: "Giỏ hàng của quý khách hiện đang trống." };
          }

          const itemId = rawArgs.item_id || rawArgs.itemId;
          let targetCartItem = itemId ? cartItems.find((it) => it.id === String(itemId)) : null;
          if (!targetCartItem && rawArgs.product_id) {
            targetCartItem = cartItems.find((it) => it.product_id === String(rawArgs.product_id)) || null;
          }
          if (!targetCartItem) {
            return {
              success: false,
              code: "ITEM_NOT_FOUND",
              message: "Không tìm thấy sản phẩm cần đổi size/màu trong giỏ hàng hiện tại.",
            };
          }

          const product = await Product.findOne({ _id: targetCartItem.product_id, is_active: true }).lean();
          if (!product) {
            return { success: false, code: "NOT_FOUND", message: "Sản phẩm không còn tồn tại trong hệ thống." };
          }

          const variants = await ProductVariant.find({ product_id: product._id }).lean();
          if (variants.length === 0) {
            return {
              success: false,
              code: "NO_VARIANTS",
              message: `Sản phẩm ${product.name} không có biến thể màu/size để thay đổi.`,
            };
          }

          const inStockVariants = variants.filter((v) => v.is_active !== false && Number(v.stock || 0) > 0);
          const desiredColor = rawArgs.color ? String(rawArgs.color).trim() : targetCartItem.color;
          const desiredSize = rawArgs.size ? String(rawArgs.size).trim() : targetCartItem.size;
          const desiredQty = Math.max(1, Number(rawArgs.quantity || targetCartItem.quantity || 1));

          let chosenVariant = null;
          if (rawArgs.variant_id && mongoose.Types.ObjectId.isValid(rawArgs.variant_id)) {
            chosenVariant = inStockVariants.find((v) => String(v._id) === String(rawArgs.variant_id)) || null;
          }
          if (!chosenVariant) {
            chosenVariant = inStockVariants.find((v) => {
              const colorMatch =
                !desiredColor ||
                toNoAccent(String(v.color || "")).toLowerCase() === toNoAccent(String(desiredColor)).toLowerCase();
              const sizeMatch =
                !desiredSize ||
                String(v.size || "").toUpperCase() === String(desiredSize).toUpperCase();
              return colorMatch && sizeMatch;
            }) || null;
          }
          // If original item's color doesn't exist for newly requested size, allow match solely on requested color/size if unambiguous
          if (!chosenVariant && (rawArgs.color || rawArgs.size)) {
            const explicitMatches = inStockVariants.filter((v) => {
              const colorMatch =
                !rawArgs.color ||
                toNoAccent(String(v.color || "")).toLowerCase() === toNoAccent(String(rawArgs.color)).toLowerCase();
              const sizeMatch =
                !rawArgs.size ||
                String(v.size || "").toUpperCase() === String(rawArgs.size).toUpperCase();
              return colorMatch && sizeMatch;
            });
            if (explicitMatches.length === 1) {
              chosenVariant = explicitMatches[0];
            }
          }

          const availColors = [...new Set(inStockVariants.map((v) => v.color).filter(Boolean))];
          const availSizes = [...new Set(inStockVariants.map((v) => v.size).filter(Boolean))];

          if (!chosenVariant || Number(chosenVariant.stock || 0) < desiredQty) {
            return {
              success: false,
              code: "OUT_OF_STOCK_OR_INVALID",
              message: `Biến thể yêu cầu cho ${product.name} hiện không còn đủ hàng (hiện có màu: ${availColors.join(", ") || "N/A"}; size: ${availSizes.join(", ") || "N/A"}).`,
              available_colors: availColors,
              available_sizes: availSizes,
            };
          }

          const resolvedUnitPrice = Number(chosenVariant.price || product.new_price || product.price || 0);
          const pendingItem = {
            item_id: targetCartItem.id,
            product_id: String(product._id),
            variant_id: String(chosenVariant._id),
            name: product.name,
            color: chosenVariant.color || desiredColor || "Tiêu chuẩn",
            size: chosenVariant.size || desiredSize || "Freesize",
            previous_color: targetCartItem.color,
            previous_size: targetCartItem.size,
            quantity: desiredQty,
            unit_price: resolvedUnitPrice,
            image: chosenVariant.image_url || product.displayProduct?.[0] || "",
          };

          const isConfirmed = Boolean(
            authContext?.isConfirmedByGate === true || authContext?.confirmed === true
          );

          if (!isConfirmed) {
            this.metrics.pendingConfirmations++;
            const totalEstimatedPrice = resolvedUnitPrice * desiredQty;
            const actionId = crypto.randomUUID();
            const expiresAt = Date.now() + 10 * 60 * 1000;
            const actionToken = generateActionToken({
              actionId,
              userId: String(userId),
              items: [pendingItem],
              expiresAt,
            });

            return {
              success: true,
              status: "PENDING_CONFIRMATION",
              requiresConfirmation: true,
              actionId,
              actionType: "update_cart_variant",
              actionToken,
              expiresAt,
              message: `Sẵn sàng đổi ${product.name} sang ${pendingItem.color} / Size ${pendingItem.size} (SL ${desiredQty}). Vui lòng xác nhận để cập nhật giỏ hàng.`,
              items: [pendingItem],
              totalEstimatedPrice,
              totalEstimatedPriceFormatted: `${totalEstimatedPrice.toLocaleString("vi-VN")}đ`,
            };
          }

          // Execute atomic-like swap (if target variant differs, remove old & add new; restore old if add fails)
          if (String(chosenVariant._id) === String(targetCartItem.variant_id || "")) {
            if (desiredQty !== targetCartItem.quantity) {
              await cartService.updateCartItem(targetCartItem.id, { quantity: desiredQty }, userId);
            }
          } else {
            await cartService.deleteCartItem(targetCartItem.id, userId);
            try {
              await cartService.addCartItem(userId, {
                product_id: String(product._id),
                variant_id: String(chosenVariant._id),
                quantity: desiredQty,
              });
            } catch (swapErr) {
              // Best-effort rollback of previous cart item
              if (targetCartItem.product_id) {
                try {
                  await cartService.addCartItem(userId, {
                    product_id: targetCartItem.product_id,
                    variant_id: targetCartItem.variant_id || undefined,
                    quantity: targetCartItem.quantity,
                  });
                } catch {}
              }
              throw swapErr;
            }
          }

          const verifiedCart = await buildVerifiedCartSnapshot(userId);
          this.metrics.confirmedActionsExecuted++;
          this.metrics.successfulCalls++;
          return {
            success: true,
            status: "EXECUTED",
            actionType: "update_cart_variant",
            message: `Đã đổi ${product.name} sang màu ${pendingItem.color}, size ${pendingItem.size} trong giỏ hàng!`,
            updatedItem: pendingItem,
            verifiedCart,
            cartSummary: {
              total_items: verifiedCart.total_items,
              total_price: verifiedCart.total_price,
              total_price_formatted: verifiedCart.total_price_formatted,
            },
          };
        }

        case "removeFromCart":
        case "remove_from_cart": {
          if (!userId) {
            return { success: false, code: "AUTH_REQUIRED", message: "Quý khách cần đăng nhập để xóa sản phẩm khỏi giỏ hàng." };
          }
          if (userRole === "admin") {
            return { success: false, code: "FORBIDDEN_ROLE", message: "Quản trị viên không được phép sửa giỏ hàng khách hàng." };
          }
          const itemId = rawArgs.item_id || rawArgs.itemId;
          if (!itemId) {
            return { success: false, code: "INVALID_ARGS", message: "Vui lòng cung cấp mã món hàng (itemId) cần xóa." };
          }
          const removed = await cartService.deleteCartItem(itemId, userId);
          let verifiedCart = null;
          try {
            verifiedCart = await buildVerifiedCartSnapshot(userId);
          } catch {}
          this.metrics.successfulCalls++;
          return {
            success: true,
            status: "EXECUTED",
            actionType: "remove_from_cart",
            message: "Đã xóa sản phẩm khỏi giỏ hàng thành công!",
            cart: removed,
            verifiedCart,
          };
        }

        case "getWishlist":
        case "get_wishlist": {
          if (!userId) {
            return { success: false, code: "AUTH_REQUIRED", message: "Quý khách cần đăng nhập để xem danh sách yêu thích." };
          }
          const favs = await favoriteService.getFavorites(userId);
          this.metrics.successfulCalls++;
          return {
            success: true,
            favorites: favs,
          };
        }

        case "addToWishlist":
        case "add_to_wishlist": {
          if (!userId) {
            return { success: false, code: "AUTH_REQUIRED", message: "Quý khách cần đăng nhập để thêm vào danh sách yêu thích." };
          }
          const prodId = rawArgs.product_id || rawArgs.productId;
          if (!prodId) {
            return { success: false, code: "INVALID_ARGS", message: "Vui lòng cung cấp mã sản phẩm cần thêm." };
          }
          const resFav = await favoriteService.addFavorite(userId, prodId);
          this.metrics.successfulCalls++;
          return {
            success: true,
            message: "Đã thêm sản phẩm vào danh sách yêu thích thành công!",
            data: resFav,
          };
        }

        case "validateVoucher":
        case "validate_voucher": {
          const code = String(rawArgs.code || "").trim().toUpperCase();
          if (!code) {
            return { success: false, code: "INVALID_ARGS", message: "Vui lòng cung cấp mã giảm giá cần kiểm tra." };
          }
          let subtotal = Number(rawArgs.subtotal || 0);
          if (subtotal <= 0 && userId) {
            try {
              const currentCart = await cartService.getCart(userId);
              subtotal = Number(currentCart?.total_amount || 0);
            } catch {}
          }
          const valRes = await voucherService.validateVoucher(userId, code, subtotal, []);
          this.metrics.successfulCalls++;
          return {
            success: Boolean(valRes.isValid),
            valid: Boolean(valRes.isValid),
            code,
            discountAmount: valRes.discountAmount || 0,
            message: valRes.message || (valRes.isValid ? "Mã giảm giá hợp lệ!" : "Mã giảm giá không áp dụng được."),
          };
        }

        case "applyVoucher":
        case "apply_voucher": {
          if (!userId) {
            return { success: false, code: "AUTH_REQUIRED", message: "Quý khách cần đăng nhập để áp dụng mã giảm giá." };
          }
          const code = String(rawArgs.code || "").trim().toUpperCase();
          if (!code) {
            return { success: false, code: "INVALID_ARGS", message: "Vui lòng cung cấp mã voucher cần áp dụng." };
          }
          const applyRes = await voucherService.applyVoucherNoUsage(userId, code);
          this.metrics.successfulCalls++;
          return {
            success: true,
            message: `Đã áp dụng mã giảm giá ${code} thành công!`,
            data: applyRes,
          };
        }

        case "confirmOrder":
        case "confirm_order": {
          if (!userId) {
            return { success: false, code: "AUTH_REQUIRED", message: "Quý khách cần đăng nhập để xác nhận đặt hàng." };
          }
          if (userRole === "admin") {
            return { success: false, code: "FORBIDDEN_ROLE", message: "Quản trị viên không được phép tạo đơn hàng mua sắm." };
          }
          const isConfirmed = Boolean(authContext?.isConfirmedByGate === true || authContext?.confirmed === true);
          if (!isConfirmed) {
            return {
              success: false,
              requiresConfirmation: true,
              code: "CONFIRMATION_REQUIRED",
              message: "Quý khách vui lòng xác nhận để hoàn tất đặt hàng.",
            };
          }
          const orderData = {
            payment_method: rawArgs.payment_method || "cod",
            shipping_address: rawArgs.shipping_address,
            voucher_code: rawArgs.voucher_code,
          };
          const { createOrder } = await import("../../orders/commands/createOrder.command.js");
          const order = await createOrder(userId, orderData);
          this.metrics.confirmedActionsExecuted++;
          this.metrics.successfulCalls++;
          return {
            success: true,
            status: "CONFIRMED",
            orderId: String(order._id),
            orderCode: order.order_code || String(order._id),
            totalAmount: order.total_price || order.total_amount,
            message: "Đơn hàng của quý khách đã được tạo thành công!",
          };
        }

        case "getLoyaltyStatus":
        case "get_loyalty_status": {
          if (!userId) {
            return { success: false, code: "AUTH_REQUIRED", message: "Quý khách cần đăng nhập để xem thông tin tích điểm thành viên." };
          }
          const completedOrders = await Order.find({
            userId,
            status: "delivered",
            payment_status: "paid",
          }).lean();

          const totalSpend = completedOrders.reduce((sum, o) => sum + Number(o.total_price || 0), 0);
          const qualifyingPoints = Math.floor(totalSpend / 10000);

          const tiers = [
            { min: 0, name: "Đồng I", tier: "BRONZE_I" },
            { min: 100, name: "Đồng II", tier: "BRONZE_II" },
            { min: 250, name: "Đồng III", tier: "BRONZE_III" },
            { min: 500, name: "Bạc I", tier: "SILVER_I" },
            { min: 900, name: "Bạc II", tier: "SILVER_II" },
            { min: 1400, name: "Bạc III", tier: "SILVER_III" },
            { min: 2000, name: "Vàng I", tier: "GOLD_I" },
            { min: 3000, name: "Vàng II", tier: "GOLD_II" },
            { min: 4500, name: "Vàng III", tier: "GOLD_III" },
            { min: 6500, name: "Kim Cương I", tier: "DIAMOND_I" },
            { min: 9000, name: "Kim Cương II", tier: "DIAMOND_II" },
            { min: 12000, name: "Kim Cương III", tier: "DIAMOND_III" },
          ];

          let currentTier = tiers[0];
          let nextTier = tiers[1];
          for (let i = 0; i < tiers.length; i++) {
            if (qualifyingPoints >= tiers[i].min) {
              currentTier = tiers[i];
              nextTier = tiers[i + 1] || null;
            }
          }

          const pointsNeeded = nextTier ? Math.max(0, nextTier.min - qualifyingPoints) : 0;
          this.metrics.successfulCalls++;
          return {
            success: true,
            qualifyingPoints,
            tier: currentTier.tier,
            tierName: currentTier.name,
            nextTier: nextTier ? nextTier.name : "Hạng tối đa",
            pointsNeeded,
            benefits: [
              "Tích lũy 1 điểm cho mỗi 10.000đ mua sắm",
              "Ưu đãi sinh nhật đặc quyền",
              "Tham gia trước các bộ sưu tập giới hạn Atelier",
            ],
          };
        }

        case "getMyProfile":
        case "get_customer_profile":
        case "get_my_profile": {
          if (!userId) {
            return { success: false, code: "AUTH_REQUIRED", message: "Quý khách cần đăng nhập để xem thông tin hồ sơ." };
          }
          const user = await User.findById(userId).select("-passWord").lean();
          if (!user) {
            return { success: false, code: "USER_NOT_FOUND", message: "Không tìm thấy hồ sơ người dùng." };
          }
          this.metrics.successfulCalls++;
          return {
            success: true,
            fullName: user.fullName,
            email: user.email,
            phone: user.phone,
            role: user.role,
            addresses: user.addresses || [],
          };
        }

        case "updateAllowedProfileFields":
        case "update_allowed_profile_fields": {
          if (!userId) {
            return { success: false, code: "AUTH_REQUIRED", message: "Quý khách cần đăng nhập để cập nhật hồ sơ." };
          }
          const allowedUpdates = {};
          if (rawArgs.fullName && typeof rawArgs.fullName === "string") {
            allowedUpdates.fullName = rawArgs.fullName.trim();
          }
          if (rawArgs.phone && typeof rawArgs.phone === "string") {
            allowedUpdates.phone = rawArgs.phone.trim();
          }
          if (rawArgs.avatar_url && typeof rawArgs.avatar_url === "string") {
            allowedUpdates.avatar_url = rawArgs.avatar_url.trim();
          }
          if (Array.isArray(rawArgs.addresses)) {
            allowedUpdates.addresses = rawArgs.addresses;
          }

          if (Object.keys(allowedUpdates).length === 0) {
            return { success: false, code: "NO_VALID_FIELDS", message: "Không có trường thông tin hợp lệ nào được phép cập nhật." };
          }

          const updatedUser = await User.findByIdAndUpdate(userId, { $set: allowedUpdates }, { new: true })
            .select("-passWord")
            .lean();

          this.metrics.successfulCalls++;
          return {
            success: true,
            message: "Cập nhật thông tin hồ sơ thành công!",
            user: {
              fullName: updatedUser.fullName,
              email: updatedUser.email,
              phone: updatedUser.phone,
            },
          };
        }

        default: {
          this.metrics.validationFailures++;
          return {
            success: false,
            code: "UNKNOWN_TOOL",
            message: `Tool "${toolName}" không được phép hoặc không tồn tại trong hệ thống.`,
          };
        }
      }
    } catch (error) {
      logger.error(`AiToolRegistry error executing ${toolName}:`, error);
      return {
        success: false,
        code: "TOOL_EXECUTION_ERROR",
        message: `Không thể thực hiện thao tác: ${error.message}`,
      };
    }
  }

  /**
   * High-level natural language intent handler for compound agentic requests
   * e.g., "Tìm cho tôi 3 áo thun dưới 300k và thêm vào giỏ hàng"
   */
  detectCheckoutIntent(content = "") {
    if (this.detectCancelCheckoutIntent(content)) return false;
    const lower = String(content || "").toLowerCase().normalize("NFC");
    return (
      /(?:thanh\s+to[áa]n|ch[ốo]t\s+đ[ơo]n|mua\s+ngay|mua\s+lu[ôo]n|ti[ếe]n\s+h[àa]nh\s+thanh\s+to[áa]n|checkout|buy\s+now)/i.test(lower) ||
      /(?:đ[ặa]t\s+h[àa]ng|dat\s+hang|đ[ặa]t\s+mua|dat\s+mua)/i.test(lower) ||
      /(?:order\s+(?:gi[úu]p|h[ộo]|ngay|cho|lu[ôo]n)|mua\s+(?:gi[úu]p|h[ộo]|cho\s+t[ôo]i)|mua\s+s[ảa]n\s+ph[ẩa]m)/i.test(lower) ||
      /(?:thanh\s+toan|chot\s+don|dat\s+mua\s+ngay)/i.test(lower)
    );
  }

  detectCancelCheckoutIntent(content = "") {
    const lower = String(content || "").toLowerCase().normalize("NFC");
    return /(?:h[uủ]y\s+(?:thanh\s+to[áa]n|gi[ữư]\s+h[àa]ng|checkout|order|đ[ơo]n))/i.test(lower);
  }

  detectCartActionIntent(content = "") {
    const lower = String(content || "").toLowerCase().normalize("NFC");
    if (this.detectCheckoutIntent(content) || this.detectCancelCheckoutIntent(content)) {
      return false;
    }
    const hasCartVerb =
      /(?:th[êe]m|them|b[ỏo]|bo|cho)\s+(?:v[àa]o|vao|v[ôo]|vo)\s+gi[ỏo](?:\s+h[àa]ng)?/i.test(lower) ||
      /add\s+to\s+cart/i.test(lower);
    return hasCartVerb;
  }

  detectConfirmationReply(content = "") {
    const clean = String(content || "").trim().toLowerCase().normalize("NFC");
    const confirmPatterns = [
      /^(?:xác nhận|xac nhan|đồng ý|dong y|ok thêm|oke thêm|thêm đi|them di|thêm vào giỏ|them vao gio|yes|confirm)$/i,
      /^xác nhận thêm vào giỏ hàng$/i,
    ];
    return confirmPatterns.some((p) => p.test(clean));
  }

  detectCancelReply(content = "") {
    const clean = String(content || "").trim().toLowerCase().normalize("NFC");
    return /^(?:hủy|huy|không thêm|khong them|thôi|thoi|cancel)$/i.test(clean);
  }

  generateActionToken(args) {
    return generateActionToken(args);
  }

  verifyActionToken(args) {
    return verifyActionToken(args);
  }

  getMetrics() {
    return { ...this.metrics };
  }
}

const aiToolRegistry = new AiToolRegistry();
export default aiToolRegistry;
