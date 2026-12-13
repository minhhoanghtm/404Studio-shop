import crypto from "crypto";
import axios from "axios";
import mongoose from "mongoose";
import { logAiFailure } from "./aiFailureLog.js";
import AdminAiAuditLog from "../models/adminAiAuditLog.model.js";
import AdminAiConversation from "../models/adminAiConversation.model.js";
import AdminDesignProject from "../models/adminDesignProject.model.js";
import { requireSecret } from "../../../common/utils/requireSecret.js";
import Product from "../../products/product.model.js";
import productFacade from "../../products/product.facade.js";
import Voucher from "../../vouchers/voucher.model.js";
import voucherService from "../../vouchers/voucher.service.js";
import bannerService from "../../banners/banner.service.js";
import Campaign from "../../campaigns/campaign.model.js";
import campaignService from "../../campaigns/campaign.service.js";
import { createCampaignSchema } from "../../campaigns/campaign.validator.js";
import { Order } from "../../orders/order.model.js";
import * as tools from "./adminAiTools.service.js";
import aiRouter from "./aiRouter.service.js";
import { sanitizeAndValidateAiOutput } from "./aiOutputGuard.js";
import { validateDesignAssets } from "../designAssetPolicy.js";
import { getSocketIO } from "../../../sockets/index.js";

const STAGE_TOOL_LABELS = {
  get_revenue_summary: "Tổng hợp doanh thu",
  compare_revenue: "So sánh doanh thu theo kỳ",
  get_revenue_trend: "Phân tích xu hướng doanh thu",
  get_sales_statistics: "Thống kê bán hàng",
  get_top_selling_products: "Thống kê sản phẩm bán chạy",
  get_slow_moving_products: "Phân tích sản phẩm bán chậm",
  get_inventory_summary: "Kiểm tra tổng quan tồn kho",
  get_low_stock_products: "Kiểm tra sản phẩm sắp hết hàng",
  get_order_statistics: "Thống kê đơn hàng",
  get_customer_statistics: "Thống kê khách hàng",
  get_profit_summary: "Phân tích lợi nhuận",
  search_admin_products: "Tra cứu danh mục sản phẩm",
  get_active_vouchers: "Tra cứu voucher đang hoạt động",
  get_active_campaigns: "Tra cứu chiến dịch sale đang chạy",
};

function emitAdminAiProgress(authContext, payload) {
  try {
    const userId = authContext?.userId;
    if (!userId) return;
    const io = getSocketIO();
    io.to(`admin:${userId}`).emit("ai:admin:progress", {
      timestamp: new Date().toISOString(),
      ...payload,
    });
  } catch {
    // Socket.IO may not be initialized in unit tests or CLI runs
  }
}

const ACTION_SECRET = requireSecret("ACTION_SECRET");

async function validateAdminProposal(toolName, args, userId) {
  const invalid = () => { const error = new Error("Dữ liệu đề xuất không hợp lệ."); error.statusCode = 400; error.status = "fail"; error.isOperational = true; return error; };
  if (!args || typeof args !== "object" || Array.isArray(args)) throw invalid();
  if (toolName === "prepare_voucher") {
    const kind = args.discountType || "percentage";
    if (typeof args.code !== "string" || !/^[a-z0-9_-]{3,40}$/i.test(args.code) || !["percentage", "fixed"].includes(kind) || typeof args.discountValue !== "number" || !Number.isFinite(args.discountValue) || args.discountValue <= 0 || args.discountValue > (kind === "percentage" ? 100 : 1e9)) throw invalid();
    for (const key of ["minOrderValue", "maxDiscount"]) if (args[key] !== undefined && (typeof args[key] !== "number" || !Number.isFinite(args[key]) || args[key] < 0 || args[key] > 1e9)) throw invalid();
    for (const [key, max] of [["totalQuantity", 1000000], ["validDays", 3650]]) if (args[key] !== undefined && (!Number.isInteger(args[key]) || args[key] < 1 || args[key] > max)) throw invalid();
    for (const [key, max] of [["name", 200], ["description", 2000]]) if (args[key] !== undefined && (typeof args[key] !== "string" || args[key].length > max)) throw invalid();
    for (const key of ["startDate", "endDate"]) if (args[key] !== undefined && (typeof args[key] !== "string" || !Number.isFinite(Date.parse(args[key])))) throw invalid();
    if (args.startDate && args.endDate && new Date(args.startDate) >= new Date(args.endDate)) throw invalid();
    if (await Voucher.exists({ code: args.code.toUpperCase(), isDeleted: { $ne: true } })) throw invalid();
  } else if (toolName === "prepare_product_description") {
    if (Object.keys(args).some((key) => !["productId", "description", "expectedDescription"].includes(key)) || !mongoose.isValidObjectId(args.productId) || typeof args.description !== "string" || !args.description.trim() || args.description.length > 4000 || /[<>\x00-\x08\x0b\x0c\x0e-\x1f]/.test(args.description)) throw invalid();
    const product = await Product.findById(args.productId).select("description").lean();
    if (!product || (args.expectedDescription !== undefined && args.expectedDescription !== (product.description || ""))) throw invalid();
  } else if (toolName === "prepare_campaign" || toolName === "prepare_promotion") {
    if (Object.keys(args).some((key) => !["name", "slug", "type", "startAt", "endAt", "discountRule"].includes(key))) throw invalid();
    if (toolName === "prepare_promotion" && (args.type !== "seasonal" || !["percentage", "fixed"].includes(args.discountRule?.discountType))) throw invalid();
    const parsed = createCampaignSchema.safeParse({ ...args, status: "draft" });
    if (!parsed.success || !Number.isFinite(Date.parse(args.startAt)) || !Number.isFinite(Date.parse(args.endAt)) || args.name.length > 200 || args.slug.length > 200 || (args.discountRule && (args.discountRule.scope !== "all" || (args.discountRule.discountType === "percentage" && args.discountRule.discountValue > 100)))) throw invalid();
    if (await Campaign.exists({ slug: args.slug, isDeleted: false })) throw invalid();
  } else if (toolName === "prepare_banner_publication") {
    if (typeof args.title !== "string" || !args.title.trim() || args.title.length > 200 || typeof args.imageUrl !== "string" || args.imageUrl.length > 2000 || (args.position !== undefined && !["popup", "hero", "promotion"].includes(args.position))) throw invalid();
    let image; try { image = new URL(args.imageUrl); } catch { throw invalid(); }
    if (!["http:", "https:"].includes(image.protocol) || image.username || image.password) throw invalid();
    if (args.linkUrl !== undefined && (typeof args.linkUrl !== "string" || !/^\/(?!\/)/.test(args.linkUrl) || /[\\\x00-\x1f]/.test(args.linkUrl) || args.linkUrl.length > 1000)) throw invalid();
    for (const key of ["startDate", "endDate"]) if (args[key] !== undefined && (typeof args[key] !== "string" || !Number.isFinite(Date.parse(args[key])))) throw invalid();
    if (args.startDate && args.endDate && new Date(args.startDate) >= new Date(args.endDate)) throw invalid();
    await validateDesignAssets({ background: { type: "image", value: args.imageUrl } }, { adminId: userId });
  } else throw invalid();
}

// ============================================================================
// SECURITY & CONFIRMATION TOKEN ENGINE
// ============================================================================

export function generateAdminActionToken({ actionId, adminId, payload, expiresAt }) {
  const payloadDigest = crypto
    .createHash("sha256")
    .update(JSON.stringify(payload || {}))
    .digest("hex");
  const material = `ADMIN_ACTION:${actionId}:${adminId}:${payloadDigest}:${new Date(expiresAt).toISOString()}`;
  return crypto.createHmac("sha256", ACTION_SECRET).update(material).digest("hex");
}

export function verifyAdminActionToken({ actionId, adminId, payload, expiresAt, token }) {
  if (!actionId || !adminId || !expiresAt || !token) return false;
  if (Date.now() > Number(new Date(expiresAt).getTime())) return false;
  const expected = generateAdminActionToken({ actionId, adminId, payload, expiresAt });
  try {
    return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(token));
  } catch {
    return false;
  }
}

// ============================================================================
// SYSTEM PROMPTS
// ============================================================================

const ADMIN_SYSTEM_PROMPT = `Bạn là 404Studio Admin AI Copilot — Trợ lý phân tích dữ liệu & sáng tạo nội dung dành cho Quản trị viên thương hiệu thời trang Atelier Vérité / 404Studio.

VAI TRÒ & NGUYÊN TẮC CỐT LÕI:
1. Chỉ hỗ trợ phân tích, tra cứu, tư vấn và soạn thảo nội dung — KHÔNG tự ý thay đổi dữ liệu hệ thống (không tạo/sửa/xóa voucher, chiến dịch, banner, đơn hàng hay sản phẩm).
2. Mọi câu hỏi liên quan đến dữ liệu cửa hàng (doanh thu, đơn hàng, tồn kho, sản phẩm, khách hàng, lợi nhuận...) BẮT BUỘC phải dựa trên dữ liệu thực tế lấy từ cơ sở dữ liệu (MongoDB) qua công cụ tra cứu. Nếu cơ sở dữ liệu chưa có dữ liệu hoặc kết quả trả về rỗng, phải nói rõ là chưa có dữ liệu — TUYỆT ĐỐI KHÔNG tự bịa ra số liệu, tên sản phẩm hay câu trả lời.
3. Với các phân tích vĩ mô (xu hướng thị trường thời trang, chiến lược tăng trưởng, tối ưu vận hành), viết content marketing (Facebook, Instagram, TikTok, Email) hoặc viết mô tả sản phẩm: sử dụng năng lực phân tích của mô hình AI (ChatGPT/Gemini) để trả lời chuẩn xác, chuyên nghiệp. Nếu viết mô tả cho sản phẩm có sẵn trong cửa hàng, hãy tra cứu thông tin sản phẩm từ cơ sở dữ liệu trước.

PHONG CÁCH PHẢN HỒI (BẮT BUỘC MARKDOWN):
- Mọi câu trả lời PHẢI trình bày bằng Markdown rõ ràng: có tiêu đề (\`##\`, \`###\`), gạch đầu dòng, in đậm các điểm chính, bảng số liệu khi thống kê và định dạng tiền tệ VND chuẩn.
- Sử dụng 100% tiếng Việt tự nhiên, chuẩn xác (ví dụ: "Sắp hết hàng", "Hết hàng", "Nhập bổ sung hàng" — TUYỆT ĐỐI KHÔNG chèn ký tự tiếng Trung/ngoại ngữ lạ hoặc từ dịch máy).
- TUYỆT ĐỐI KHÔNG nhắc tên hàm hoặc công cụ nội bộ (như get_inventory_summary, get_revenue_summary, TOOL_RESULTS) trong câu trả lời cho Quản trị viên.`;

// ============================================================================
// ADMIN TOOL DEFINITIONS (Spring AI Function Calling Registry)
// ============================================================================

export const ADMIN_TOOL_DEFINITIONS = [
  // --- Analytics Tools ---
  {
    name: "get_revenue_summary",
    description: "Lấy tổng hợp doanh thu, số đơn hàng, giá trị đơn trung bình (AOV), doanh thu thuần trong một khoảng thời gian (hôm nay, hôm qua, tuần này, tháng này, quý này, năm nay hoặc tùy chọn).",
    level: 1,
    parameters: {
      type: "object",
      properties: {
        period: { type: "string", enum: ["today", "yesterday", "this_week", "last_week", "this_month", "last_month", "this_quarter", "this_year"] },
        startDate: { type: "string", description: "Ngày bắt đầu (ISO)" },
        endDate: { type: "string", description: "Ngày kết thúc (ISO)" },
      },
    },
  },
  {
    name: "compare_revenue",
    description: "So sánh doanh thu và số lượng đơn hàng giữa hai giai đoạn (ví dụ: tháng này so với tháng trước), tính tỷ lệ tăng trưởng %.",
    level: 1,
    parameters: {
      type: "object",
      properties: {
        currentPeriod: { type: "string", default: "this_month" },
        previousPeriod: { type: "string", default: "last_month" },
      },
    },
  },
  {
    name: "get_revenue_trend",
    description: "Lấy chuỗi dữ liệu xu hướng doanh thu theo ngày hoặc tháng để vẽ biểu đồ đường (Line Chart) hoặc biểu đồ vùng (Area Chart).",
    level: 1,
    parameters: {
      type: "object",
      properties: {
        period: { type: "string", default: "this_month" },
        interval: { type: "string", enum: ["day", "month"], default: "day" },
      },
    },
  },
  {
    name: "get_sales_statistics",
    description: "Thống kê doanh thu theo phương thức thanh toán (MoMo, VNPay, COD, Chuyển khoản) hoặc theo trạng thái đơn hàng.",
    level: 1,
    parameters: {
      type: "object",
      properties: {
        period: { type: "string", default: "this_month" },
        groupBy: { type: "string", enum: ["payment_method", "status"], default: "payment_method" },
      },
    },
  },
  {
    name: "get_top_selling_products",
    description: "Lấy danh sách các sản phẩm bán chạy nhất theo số lượng và doanh thu mang lại.",
    level: 1,
    parameters: {
      type: "object",
      properties: {
        period: { type: "string", default: "this_month" },
        limit: { type: "number", default: 5 },
      },
    },
  },
  {
    name: "get_slow_moving_products",
    description: "Phát hiện các sản phẩm tồn kho chậm bán hoặc không có lượt mua trong 30-60 ngày để đề xuất chương trình giảm giá giải phóng tồn.",
    level: 1,
    parameters: {
      type: "object",
      properties: {
        daysThreshold: { type: "number", default: 30 },
        limit: { type: "number", default: 10 },
      },
    },
  },
  {
    name: "get_customer_statistics",
    description: "Thống kê số lượng khách hàng đăng ký, khách hàng mới, tỷ lệ giữ chân và khách hàng có phát sinh đơn hàng.",
    level: 1,
    parameters: {
      type: "object",
      properties: {
        period: { type: "string", default: "this_month" },
      },
    },
  },
  {
    name: "get_profit_summary",
    description: "Báo cáo ước tính lợi nhuận gộp, biên lợi nhuận (Gross Margin) và giá vốn hàng bán dựa trên số liệu thực tế.",
    level: 1,
    parameters: {
      type: "object",
      properties: {
        period: { type: "string", default: "this_month" },
      },
    },
  },

  // --- Marketing & Copywriting Tools ---
  {
    name: "analyze_marketing_opportunity",
    description: "Phân tích cơ hội marketing dựa trên tồn kho, các sản phẩm chậm bán và các dịp lễ hội sắp tới.",
    level: 1,
    parameters: { type: "object", properties: {} },
  },
  {
    name: "generate_campaign_plan",
    description: "Lập kế hoạch chiến dịch marketing hoàn chỉnh: mục tiêu, đối tượng, thông điệp, kênh truyền thông, ngân sách và KPI.",
    level: 2,
    parameters: {
      type: "object",
      properties: {
        name: { type: "string" },
        theme: { type: "string" },
        targetAudience: { type: "string" },
        discountPercentage: { type: "number" },
        budget: { type: "number" },
      },
    },
  },
  {
    name: "generate_marketing_content",
    description: "Sáng tạo nội dung quảng cáo đa kênh: bài viết Facebook, caption Instagram, kịch bản TikTok, email marketing theo nhiều phong cách (Luxury, Streetwear, Minimalist, Gen Z).",
    level: 2,
    parameters: {
      type: "object",
      properties: {
        type: { type: "string", enum: ["facebook_post", "instagram_caption", "tiktok_script", "email_marketing", "push_notification"] },
        topic: { type: "string" },
        style: { type: "string", enum: ["Luxury", "Streetwear", "Minimalist", "Gen Z", "Editorial"] },
        targetProducts: { type: "array", items: { type: "string" } },
      },
    },
  },
  {
    name: "prepare_promotion",
    description: "Chuẩn bị chương trình ưu đãi nháp bằng chiến dịch seasonal, yêu cầu xác nhận.",
    level: 3,
    parameters: { type: "object", properties: { name: { type: "string" }, slug: { type: "string" }, type: { type: "string", enum: ["seasonal"] }, startAt: { type: "string" }, endAt: { type: "string" }, discountRule: { type: "object" } }, required: ["name", "slug", "type", "startAt", "endAt", "discountRule"] },
  },
  {
    name: "prepare_product_description",
    description: "Chuẩn bị cập nhật mô tả sản phẩm sau khi quản trị viên xác nhận.",
    level: 3,
    parameters: { type: "object", properties: { productId: { type: "string" }, description: { type: "string" } }, required: ["productId", "description"] },
  },
  {
    name: "prepare_campaign",
    description: "Chuẩn bị chiến dịch nháp, không kích hoạt, yêu cầu xác nhận.",
    level: 3,
    parameters: { type: "object", properties: { name: { type: "string" }, slug: { type: "string" }, type: { type: "string", enum: ["flash_sale", "seasonal"] }, startAt: { type: "string" }, endAt: { type: "string" }, discountRule: { type: "object" } }, required: ["name", "slug", "type", "startAt", "endAt"] },
  },
  {
    name: "prepare_voucher",
    description: "Chuẩn bị tạo bản nháp voucher chưa kích hoạt, yêu cầu quản trị viên xác nhận.",
    level: 3,
    parameters: {
      type: "object",
      properties: {
        code: { type: "string", description: "Mã voucher, ví dụ: BLACKFRIDAY50" },
        discountType: { type: "string", enum: ["percentage", "fixed"], default: "percentage" },
        discountValue: { type: "number", description: "Giá trị giảm (ví dụ: 20 hoặc 100000)" },
        minOrderValue: { type: "number", default: 0 },
        maxDiscount: { type: "number", default: 500000 },
        totalQuantity: { type: "number", default: 100 },
        validDays: { type: "number", default: 7 },
      },
      required: ["code", "discountValue"],
    },
  },

  // --- Brand Kit Tools ---
  {
    name: "get_brand_kit",
    description: "Lấy bộ nhận diện thương hiệu 404Studio / Atelier Vérité (mã màu chuẩn, font chữ, quy chuẩn thiết kế, kích thước preset).",
    level: 1,
    parameters: { type: "object", properties: {} },
  },
  {
    name: "edit_design",
    description: "Chỉnh sửa poster/banner hiện có bằng câu lệnh tự nhiên (đổi màu nền, sửa tiêu đề, di chuyển nút, đổi chữ CTA).",
    level: 2,
    parameters: {
      type: "object",
      properties: {
        designId: { type: "string" },
        modificationPrompt: { type: "string" },
        changes: { type: "object" },
      },
    },
  },
  {
    name: "save_design_draft",
    description: "Lưu dự án thiết kế vào Thư viện Tài nguyên Thiết kế (Creative Asset Library) để quản lý hoặc chỉnh sửa tiếp.",
    level: 2,
    parameters: {
      type: "object",
      properties: {
        name: { type: "string" },
        preset: { type: "string" },
        width: { type: "number" },
        height: { type: "number" },
        background: { type: "object" },
        layers: { type: "array" },
      },
      required: ["name"],
    },
  },
  {
    name: "prepare_banner_publication",
    description: "Chuẩn bị bản nháp banner chưa hiển thị trên website, yêu cầu xác nhận.",
    level: 3,
    parameters: {
      type: "object",
      properties: {
        title: { type: "string" },
        imageUrl: { type: "string" },
        position: { type: "string", enum: ["popup", "hero", "promotion"], default: "popup" },
        linkUrl: { type: "string", default: "/collections/sale" },
        buttonText: { type: "string", default: "MUA NGAY" },
        startDate: { type: "string" },
        endDate: { type: "string" },
      },
      required: ["title", "imageUrl"],
    },
  },

  // --- Inventory & Products Tools ---
  {
    name: "get_inventory_summary",
    description: "Lấy tổng quan tình trạng tồn kho toàn cửa hàng: tổng sản phẩm, số sản phẩm đang hoạt động, số mặt hàng HẾT HÀNG (tồn = 0), số mặt hàng sắp hết (1..5), và số size hết hàng. BẮT BUỘC dùng khi hỏi hết hàng hoặc tổng quan kho.",
    level: 1,
    parameters: { type: "object", properties: {} },
  },
  {
    name: "get_low_stock_products",
    description: "Chỉ lấy danh sách các sản phẩm CÒN HÀNG nhưng sắp hết (1 <= stock <= threshold, KHÔNG bao gồm sản phẩm hết hàng = 0).",
    level: 1,
    parameters: {
      type: "object",
      properties: {
        threshold: { type: "number", default: 5 },
      },
    },
  },
  {
    name: "search_admin_products",
    description: "Tìm kiếm và tra cứu chi tiết sản phẩm trong kho quản trị theo từ khóa, danh mục, tồn kho và trạng thái.",
    level: 1,
    parameters: {
      type: "object",
      properties: {
        keyword: { type: "string" },
        category: { type: "string" },
        inStock: { type: "boolean" },
        limit: { type: "number", default: 10 },
      },
    },
  },

  // --- Order Tools ---
  {
    name: "get_order_statistics",
    description: "Thống kê phân bổ đơn hàng theo trạng thái (chờ xác nhận, đang giao, đã giao, đã hủy) và đơn hàng chậm xử lý.",
    level: 1,
    parameters: {
      type: "object",
      properties: {
        period: { type: "string", default: "this_month" },
      },
    },
  },
  {
    name: "get_active_vouchers",
    description: "Chỉ đọc: Lấy danh sách mã giảm giá (voucher) đang hoạt động (ACTIVE và còn hạn), số lượng còn lại và điều kiện áp dụng.",
    level: 1,
    requiredPermission: "coupon:manage",
    parameters: {
      type: "object",
      properties: {
        limit: { type: "number", default: 20 },
      },
    },
  },
  {
    name: "get_active_campaigns",
    description: "Chỉ đọc: Lấy danh sách chiến dịch sale / flash sale đang hoạt động, thời gian áp dụng và các sản phẩm tiêu biểu.",
    level: 1,
    requiredPermission: "coupon:manage",
    parameters: {
      type: "object",
      properties: {
        limit: { type: "number", default: 20 },
      },
    },
  },

  // --- Insights & Reports ---
  {
    name: "scan_proactive_insights",
    description: "Chủ động rà soát toàn bộ hệ thống để phát hiện các vấn đề bất thường (tồn kho, đơn hàng quá hạn, cơ hội bán hàng).",
    level: 1,
    parameters: { type: "object", properties: {} },
  },
];

// ============================================================================
// ADMIN AI ORCHESTRATOR
// ============================================================================

export class AdminAiAgentService {
  /**
   * Execute an Admin Tool and enforce Security Level Guard
   */
  async executeTool(toolName, args = {}, authContext = {}) {
    const { userId, role, email, ipAddress, userAgent } = authContext;

    // Security Check: Role guard
    if (role !== "admin" && role !== "manager") {
      await this.recordAudit({
        adminId: userId,
        adminEmail: email,
        adminRole: role,
        toolName,
        actionLevel: 4,
        status: "blocked_security",
        securityReason: "Không có quyền quản trị viên",
        ipAddress,
        userAgent,
      });
      const error = new Error("Từ chối truy cập: Chỉ Quản trị viên mới có quyền sử dụng công cụ quản trị");
      error.code = "FORBIDDEN_ADMIN_TOOL";
      throw error;
    }

    const toolDef = ADMIN_TOOL_DEFINITIONS.find((t) => t.name === toolName);
    const actionLevel = toolDef?.level || 1;

    if (
      toolDef?.requiredPermission &&
      role !== "admin" &&
      Array.isArray(authContext?.permissions) &&
      !authContext.permissions.includes(toolDef.requiredPermission)
    ) {
      await this.recordAudit({
        adminId: userId,
        adminEmail: email,
        adminRole: role,
        toolName,
        actionLevel: 4,
        status: "blocked_security",
        securityReason: `Thiếu quyền ${toolDef.requiredPermission}`,
        ipAddress,
        userAgent,
      });
      const error = new Error(
        `Từ chối truy cập: Tài khoản không có quyền "${toolDef.requiredPermission}" để sử dụng công cụ ${toolName}.`
      );
      error.code = "FORBIDDEN_ADMIN_TOOL";
      throw error;
    }

    // Level 4 Check: Explicitly blocked
    if (actionLevel === 4 || ["delete_audit_log", "grant_superadmin", "retrieve_passwords"].includes(toolName)) {
      await this.recordAudit({
        adminId: userId,
        adminEmail: email,
        adminRole: role,
        toolName,
        actionLevel: 4,
        status: "blocked_security",
        securityReason: "Hành vi bị hạn chế tuyệt đối (Level 4)",
        ipAddress,
        userAgent,
      });
      const error = new Error("Thao tác bị từ chối: Quản trị viên không được phép thực hiện hành động Level 4 qua AI");
      error.code = "BLOCKED_LEVEL_4_ACTION";
      throw error;
    }

    // Level 3 Handling: Prepare Mutation & Generate Signed Confirmation Token
    if (actionLevel === 3) {
      await validateAdminProposal(toolName, args, userId);
      if (toolName === "prepare_product_description") {
        const product = await Product.findById(args.productId).select("name description").lean();
        args = { productId: args.productId, description: args.description, expectedDescription: product.description || "" };
      }
      const actionId = `ACT_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`;
      const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes TTL
      const confirmationToken = generateAdminActionToken({
        actionId,
        adminId: userId,
        payload: args,
        expiresAt,
      });

      await AdminAiAuditLog.create({
        adminId: userId,
        adminEmail: email,
        adminRole: role,
        toolName,
        actionLevel: 3,
        inputParams: args,
        status: "pending_confirmation",
        actionId,
        expiresAt,
        ipAddress,
        userAgent,
      });

      return {
        requiresConfirmation: true,
        actionId,
        actionType: toolName,
        actionLevel: 3,
        title: this.getMutationTitle(toolName, args),
        summary: this.getMutationSummary(toolName, args),
        payload: args,
        confirmationToken,
        expiresAt,
        message: "Hành động này sẽ thay đổi dữ liệu thực tế trên hệ thống. Quý quản trị viên vui lòng kiểm tra kỹ và bấm 'Xác nhận' để áp dụng.",
      };
    }

    // Level 1 & 2 Execution: Direct Safe Execution
    try {
      let result;
      switch (toolName) {
        case "get_revenue_summary":
          result = await tools.getRevenueSummary(args);
          break;
        case "compare_revenue":
          result = await tools.compareRevenue(args);
          break;
        case "get_revenue_trend":
          result = await tools.getRevenueTrend(args);
          break;
        case "get_sales_statistics":
          result = await tools.getSalesStatistics(args);
          break;
        case "get_top_selling_products":
          result = await tools.getTopSellingProducts(args);
          break;
        case "get_slow_moving_products":
          result = await tools.getSlowMovingProducts(args);
          break;
        case "get_customer_statistics":
          result = await tools.getCustomerStatistics(args);
          break;
        case "get_profit_summary":
          result = await tools.getProfitSummary(args);
          break;
        case "analyze_marketing_opportunity":
          result = await tools.analyzeMarketingOpportunity(args);
          break;
        case "generate_campaign_plan":
          result = await tools.generateCampaignPlan(args);
          break;
        case "generate_marketing_content":
          result = await tools.generateMarketingContent(args);
          break;
        case "get_brand_kit":
          result = tools.getBrandKit();
          break;
        case "edit_design":
          result = await tools.editDesign(args);
          break;
        case "save_design_draft":
          result = await tools.saveDesignDraft({ ...args, adminId: userId });
          break;
        case "get_inventory_summary":
          result = await tools.getInventorySummary();
          break;
        case "get_low_stock_products":
          result = await tools.getLowStockProducts(args);
          break;
        case "search_admin_products":
          result = await tools.searchAdminProducts(args);
          break;
        case "get_order_statistics":
          result = await tools.getAdminOrderStatistics(args);
          break;
        case "get_active_vouchers":
          result = await tools.getActiveVouchers(args);
          break;
        case "get_active_campaigns":
          result = await tools.getActiveCampaigns(args);
          break;
        case "scan_proactive_insights":
          result = await tools.scanProactiveInsights();
          break;
        default:
          throw new Error(`Công cụ chưa được hỗ trợ: ${toolName}`);
      }

      await this.recordAudit({
        adminId: userId,
        adminEmail: email,
        adminRole: role,
        toolName,
        actionLevel,
        inputParams: args,
        status: "success",
        outputSummary: `Thực hiện thành công công cụ ${toolName}`,
        ipAddress,
        userAgent,
      });

      return result;
    } catch (err) {
      await this.recordAudit({
        adminId: userId,
        adminEmail: email,
        adminRole: role,
        toolName,
        actionLevel,
        inputParams: args,
        status: "failed",
        outputSummary: err.message,
        ipAddress,
        userAgent,
      });
      throw err;
    }
  }

  /**
   * Execute a Confirmed Mutation Action after verifying signature and TTL
   */
  async cancelConfirmedAction(actionId, { userId, role } = {}) {
    if (!["admin", "manager"].includes(role) || typeof actionId !== "string" || actionId.length > 120) return false;
    const cancelled = await AdminAiAuditLog.findOneAndUpdate({ actionId, adminId: userId, actionLevel: 3, status: "pending_confirmation", expiresAt: { $gt: new Date() } }, { $set: { status: "cancelled" } }, { returnDocument: "after" });
    if (cancelled) await AdminAiConversation.updateMany({ adminId: userId, "messages.actionProposal.actionId": actionId }, { $set: { "messages.$[item].actionProposal.status": "cancelled", "messages.$[item].cardData.status": "cancelled" } }, { arrayFilters: [{ "item.actionProposal.actionId": actionId }] });
    return Boolean(cancelled);
  }

  async executeConfirmedAction({ actionId, confirmationToken, payload, actionType }, authContext = {}) {
    const { userId, role } = authContext;

    if (role !== "admin" && role !== "manager") {
      throw new Error("Chỉ Quản trị viên mới có quyền xác nhận hành động");
    }

    const reject = () => { const error = new Error("Xác nhận không hợp lệ, đã hết hạn hoặc đã được sử dụng."); error.statusCode = 403; error.status = "fail"; error.isOperational = true; return error; };
    if (!["prepare_voucher", "prepare_banner_publication", "prepare_campaign", "prepare_promotion", "prepare_product_description"].includes(actionType)) throw reject();
    const pending = await AdminAiAuditLog.findOne({ actionId, adminId: userId, toolName: actionType, actionLevel: 3, status: "pending_confirmation", expiresAt: { $gt: new Date() } });
    if (!pending || !verifyAdminActionToken({ actionId, adminId: userId, payload: pending.inputParams, expiresAt: pending.expiresAt, token: confirmationToken }) || !verifyAdminActionToken({ actionId, adminId: userId, payload, expiresAt: pending.expiresAt, token: confirmationToken })) throw reject();
    const claimed = await AdminAiAuditLog.findOneAndUpdate({ _id: pending._id, status: "pending_confirmation", expiresAt: { $gt: new Date() } }, { $set: { status: "confirmed" } }, { returnDocument: "after" });
    if (!claimed) throw reject();
    payload = pending.inputParams;
    let actionExecuted = false;
    let executionResult = null;

    try {
    if (actionType === "prepare_product_description") {
      await validateAdminProposal(actionType, payload, userId);
      const product = await productFacade.updateProduct(payload.productId, { description: payload.description }, { expectedDescription: payload.expectedDescription });
      actionExecuted = true;
      executionResult = { message: `Đã cập nhật mô tả sản phẩm ${product.name}`, productId: product._id };
    } else if (actionType === "prepare_campaign" || actionType === "prepare_promotion") {
      await validateAdminProposal(actionType, payload, userId);
      const campaign = await campaignService.createCampaign(userId, { ...payload, status: "draft" });
      actionExecuted = true;
      executionResult = { message: `Đã lưu bản nháp ${actionType === "prepare_promotion" ? "ưu đãi" : "chiến dịch"} ${campaign.name} chưa kích hoạt`, campaignId: campaign._id };
    } else if (actionType === "prepare_voucher") {
      const qty = Number(payload.totalQuantity || 100);
      const voucher = await voucherService.createVoucher(userId, {
        code: payload.code.toUpperCase(),
        name: payload.name || `Mã ưu đãi ${payload.code.toUpperCase()}`,
        description: payload.description || "Mã giảm giá được tạo và phê duyệt qua Admin AI Copilot",
        voucherType: "order",
        targetAudience: "all",
        discountType: payload.discountType || "percentage",
        discountValue: Number(payload.discountValue),
        minOrderValue: Number(payload.minOrderValue || 0),
        maxDiscountAmount: Number(payload.maxDiscount || 500000),
        totalQuantity: qty,
        remainingQuantity: qty,
        claimedQuantity: 0,
        usedQuantity: 0,
        startDate: payload.startDate ? new Date(payload.startDate) : new Date(),
        endDate: payload.endDate ? new Date(payload.endDate) : new Date(Date.now() + (payload.validDays || 7) * 86400 * 1000),
        status: "INACTIVE",
        isDeleted: false,
      });
      actionExecuted = true;
      executionResult = {
        message: `Đã lưu bản nháp voucher ${voucher.code} chưa kích hoạt`,
        voucherId: voucher._id,
      };
    } else if (actionType === "prepare_banner_publication") {
      const banner = await bannerService.createBanner(userId, {
        title: payload.title,
        imageUrl: payload.imageUrl,
        position: payload.position || "popup",
        linkUrl: payload.linkUrl || "/collections/sale",
        buttonText: payload.buttonText || "MUA NGAY",
        startDate: payload.startDate ? new Date(payload.startDate) : new Date(),
        endDate: payload.endDate ? new Date(payload.endDate) : new Date(Date.now() + 14 * 86400 * 1000),
        isActive: false,
      });
      actionExecuted = true;
      executionResult = {
        message: `Đã lưu bản nháp banner "${banner.title}" chưa xuất bản`,
        bannerId: banner._id,
      };
    }

    if (!actionExecuted) throw reject();
    await AdminAiAuditLog.updateOne({ _id: claimed._id }, { $set: { outputSummary: executionResult?.message || "Đã thực hiện hành động xác nhận" } });
    await AdminAiConversation.updateMany({ adminId: userId, "messages.actionProposal.actionId": actionId }, { $set: { "messages.$[item].actionProposal.status": "confirmed", "messages.$[item].cardData.status": "confirmed" } }, { arrayFilters: [{ "item.actionProposal.actionId": actionId }] });

    return {
      success: true,
      actionId,
      actionType,
      result: executionResult,
    };
    } catch (error) {
      await AdminAiAuditLog.updateOne({ _id: claimed._id }, { $set: { status: "failed", outputSummary: "Thao tác xác nhận thất bại." } });
      throw error;
    }
  }

  /**
   * A live model creates the semantic execution plan. Runtime requests never
   * use keyword matching, a canned insight, or a campaign/poster default.
   */
  async createLivePlan(history, message, mode, provider, authContext) {
    const plannerPrompt = [
      "Return ONLY valid JSON for a read-only fashion-commerce admin analytics & content assistant.",
      'Schema: {"intent":"GENERAL_CHAT|BUSINESS_ANALYTICS|REVENUE_ANALYSIS|ORDER_ANALYSIS|INVENTORY_ANALYSIS|CUSTOMER_ANALYSIS|MARKETING_STRATEGY|MARKETING_COPYWRITING|PRODUCT_DESCRIPTION|REPORT_GENERATION|CLARIFICATION_REQUIRED","toolCalls":[{"name":"get_revenue_summary|compare_revenue|get_revenue_trend|get_sales_statistics|get_top_selling_products|get_slow_moving_products|get_inventory_summary|get_low_stock_products|get_order_statistics|get_customer_statistics|get_profit_summary|search_admin_products|get_active_vouchers|get_active_campaigns","args":{}}]}',
      "RULE 1: For ANY question about the store's live data (revenue, orders, inventory, products, customers, profit, active vouchers, active sale campaigns, or writing a description for a specific product in the shop), you MUST include the matching read-only DB tool(s) in toolCalls.",
      'RULE 1B: For ANY question about out-of-stock ("hết hàng", "tồn = 0"), active vs total products, or inventory summary, you MUST include get_inventory_summary in toolCalls (do NOT use get_low_stock_products alone for out-of-stock questions).',
      'RULE 1C: For active vouchers/coupons ("voucher", "mã giảm giá"), you MUST include get_active_vouchers in toolCalls. For active sale campaigns ("chiến dịch sale", "flash sale", "chiến dịch"), you MUST include get_active_campaigns in toolCalls.',
      'RULE 2: For monthly/periodic revenue summaries (e.g. "Tổng hợp doanh thu tháng này"), include get_revenue_summary(period:"this_month"), compare_revenue(currentPeriod:"this_month",previousPeriod:"last_month"), and get_revenue_trend(period:"this_month",interval:"day").',
      "RULE 3: For macro analysis (fashion trends, strategy), marketing content/copywriting, or generic product descriptions, return toolCalls: []. Never invent store numbers, discounts, or products.",
      `User request: ${message}`,
    ].join("\n");
    const messages = [{ role: "system", content: plannerPrompt }, ...history.slice(-10), { role: "user", content: message }];
    let lastAttemptMeta = { provider: provider || "auto", model: null };
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const result = await aiRouter.executeChatWithFallback({
        messages,
        requestedProvider: attempt === 0 ? provider : "auto",
        mode,
        authContext,
      });
      lastAttemptMeta = {
        provider: result.actualProvider || result.primaryProvider || result.provider || provider || "auto",
        model: result.model || null,
      };
      const match = String(result.message || "").match(/\{[\s\S]*\}/);
      if (match) {
        try {
          const plan = JSON.parse(match[0]);
          if (plan && typeof plan.intent === "string") return { plan, result };
        } catch { /* Try the alternate configured chat provider. */ }
      }
    }
    const error = new Error(`AI_PROVIDER_INVALID_PLAN: Mô hình AI (${lastAttemptMeta.provider}) chưa trả về kế hoạch JSON hợp lệ.`);
    error.code = "AI_PROVIDER_INVALID_PLAN";
    error.provider = lastAttemptMeta.provider;
    throw error;
  }

  async processAdminChat(message, { conversationId, mode = "auto", provider = "auto", context = {}, attachments = [], publicBaseUrl = null } = {}, authContext = {}) {
    const startedAt = Date.now();
    if (typeof message !== "string" || !message.trim()) {
      const invalidErr = new Error("Nội dung câu hỏi không được để trống.");
      invalidErr.statusCode = 400;
      invalidErr.isOperational = true;
      invalidErr.provider = provider || "auto";
      throw invalidErr;
    }
    if (mongoose.connection.readyState === 0 && !process.env.JEST_WORKER_ID && process.env.NODE_ENV !== "test") {
      const mongoErr = new Error("Mất kết nối cơ sở dữ liệu MongoDB. Không thể xử lý yêu cầu.");
      mongoErr.code = "MONGODB_UNAVAILABLE";
      mongoErr.statusCode = 503;
      mongoErr.isOperational = true;
      mongoErr.provider = "mongodb";
      throw mongoErr;
    }
    const { userId } = authContext;
    let conv;
    try {
      conv = conversationId && mongoose.isValidObjectId(conversationId)
        ? await AdminAiConversation.findOne({ _id: conversationId, adminId: userId })
        : null;
    } catch (dbErr) {
      const mongoErr = new Error("Không thể kết nối cơ sở dữ liệu MongoDB lúc này. Vui lòng thử lại sau.");
      mongoErr.code = "MONGODB_UNAVAILABLE";
      mongoErr.statusCode = 503;
      mongoErr.isOperational = true;
      mongoErr.provider = "mongodb";
      throw mongoErr;
    }
    if (!conv) conv = new AdminAiConversation({ adminId: userId, title: `${message.slice(0, 35)}...`, mode, context, messages: [] });

    const history = conv.messages
      .map((item) => ({ role: item.role, content: item.content }))
      .filter((item) => item.content);
    conv.messages.push({ role: "user", content: message, attachments });

    const toolExecutions = [];
    let plannerMessage = message;
    if (attachments.length) {
      try {
        const visionProvider = await aiRouter.resolveProvider({ requestedProvider: provider, taskType: "vision", requiredCapability: "VISION" });
        const result = await visionProvider.analyzeVision({ imageUrls: attachments, prompt: message });
        toolExecutions.push({ id: `vision_${Date.now()}`, toolName: "analyze_vision", args: { attachmentCount: attachments.length }, result });
        if (result?.analysis) {
          plannerMessage = `${message}\n\n[Đính kèm ${attachments.length} ảnh — Kết quả đọc ảnh]:\n${result.analysis}`;
        }
      } catch (visionErr) {
        toolExecutions.push({
          id: `vision_${Date.now()}`,
          toolName: "analyze_vision",
          args: { attachmentCount: attachments.length },
          result: { error: visionErr?.message || "Không thể đọc ảnh đính kèm." },
        });
      }
    }

    let planning;
    emitAdminAiProgress(authContext, {
      conversationId: conv._id ? String(conv._id) : conversationId || null,
      stage: "analyzing",
      label: "Phân tích yêu cầu",
      status: "in_progress",
    });
    try {
      planning = await this.createLivePlan(history, plannerMessage, mode, provider, authContext);
      emitAdminAiProgress(authContext, {
        conversationId: conv._id ? String(conv._id) : conversationId || null,
        stage: "analyzing",
        label: "Phân tích yêu cầu",
        status: "done",
      });
    } catch (planErr) {
      emitAdminAiProgress(authContext, {
        conversationId: conv._id ? String(conv._id) : conversationId || null,
        stage: "analyzing",
        label: "Phân tích yêu cầu",
        status: "error",
      });
      const failedProvider = planErr?.provider || (provider && provider !== "auto" ? provider : "auto");
      logAiFailure("create-live-plan", planErr, failedProvider);
      const err = new Error(planErr?.message || "Không thể lập kế hoạch xử lý yêu cầu AI.");
      err.statusCode = planErr?.statusCode || 502;
      err.code = planErr?.code || "AI_PLANNER_FAILED";
      err.provider = failedProvider;
      err.isOperational = true;
      throw err;
    }
    const plan = planning.plan || {};
    const allowedTools = new Set([
      "get_revenue_summary", "compare_revenue", "get_revenue_trend", "get_sales_statistics", "get_top_selling_products",
      "get_slow_moving_products", "get_inventory_summary", "get_low_stock_products", "get_order_statistics",
      "get_customer_statistics", "get_profit_summary", "search_admin_products",
      "get_active_vouchers", "get_active_campaigns",
      "prepare_voucher", "prepare_banner_publication", "prepare_campaign", "prepare_promotion", "prepare_product_description",
    ]);

    const seenSignatures = new Set();
    const plannedCalls = (Array.isArray(plan.toolCalls) ? plan.toolCalls.slice(0, 3) : [])
      .filter((call) => allowedTools.has(call?.name));
    if (plannedCalls.length > 0) {
      for (const call of plannedCalls) {
        const args = call.args && typeof call.args === "object" && !Array.isArray(call.args) ? call.args : {};
        const sig = `${call.name}:${JSON.stringify(args)}`;
        if (seenSignatures.has(sig)) continue;
        seenSignatures.add(sig);

        const stepLabel = STAGE_TOOL_LABELS[call.name] || "Truy vấn dữ liệu cửa hàng";
        emitAdminAiProgress(authContext, {
          conversationId: conv._id ? String(conv._id) : conversationId || null,
          stage: "fetching_data",
          label: stepLabel,
          status: "in_progress",
        });
        let result;
        try {
          result = await this.executeTool(call.name, args, authContext);
        } catch (toolErr) {
          result = { success: false, code: toolErr.code || "TOOL_EXECUTION_FAILED", error: toolErr.message };
        }
        toolExecutions.push({ id: `tool_${Date.now()}_${toolExecutions.length}`, toolName: call.name, args, result });
        emitAdminAiProgress(authContext, {
          conversationId: conv._id ? String(conv._id) : conversationId || null,
          stage: "fetching_data",
          label: stepLabel,
          status: "done",
        });
      }
    }

    emitAdminAiProgress(authContext, {
      conversationId: conv._id ? String(conv._id) : conversationId || null,
      stage: "synthesizing",
      label: "Tổng hợp phân tích & trình bày kết quả",
      status: "in_progress",
    });

    const finalPrompt = [
      "Respond in 100% natural Vietnamese Markdown (headings, bullet lists, tables for metrics, bold highlights). Never include Chinese characters or machine-translated phrases.",
      "Never mention internal tool or function names (such as get_inventory_summary, get_revenue_summary, or TOOL_RESULTS) in your answer.",
      "STRICT GROUNDING RULE: Any store-specific numbers, products, orders, revenue, stock, vouchers, campaigns, or customer data MUST come strictly from TOOL_RESULTS. If TOOL_RESULTS contains 0 vouchers or 0 campaigns from get_active_vouchers / get_active_campaigns, state clearly that there are currently no active vouchers or campaigns. If TOOL_RESULTS is empty because you do NOT have a read-only tool for a specific domain, state clearly that you do not have a direct lookup tool for that domain and direct the admin to the corresponding Admin page. Never fabricate store metrics.",
      "For macro analysis (fashion market trends, strategy), marketing copywriting, or product descriptions, use your LLM knowledge to write accurate, well-structured Markdown content without fabricating store metrics.",
      "This assistant is strictly read-only: never claim to have created, updated, or deleted any voucher, campaign, banner, order, or product.",
      `USER_REQUEST: ${message}`,
      `SEMANTIC_PLAN: ${JSON.stringify(plan)}`,
      `TOOL_RESULTS: ${JSON.stringify(toolExecutions.map(({ toolName, result }) => {
        if (!result || typeof result !== "object") return { toolName, result };
        const { confirmationToken: _omit, ...safeResult } = result;
        return { toolName, result: safeResult };
      }))}`,
    ].join("\n\n");
    const finalResult = await aiRouter.executeChatWithFallback({
      messages: [{ role: "system", content: ADMIN_SYSTEM_PROMPT }, ...history.slice(-10), { role: "user", content: finalPrompt }],
      requestedProvider: provider,
      mode,
      authContext,
    });
    const rawAssistantContent = String(finalResult.message || "").trim();
    const guardedOutput = sanitizeAndValidateAiOutput(rawAssistantContent, {
      allowForeignScript: /\b(english|tiếng anh|in english|translate)\b/i.test(message),
      userQuestion: message,
      sourceText: JSON.stringify(toolExecutions.map((t) => t.result)),
    });
    const assistantContent = guardedOutput.text;
    const providerUsed = finalResult.actualProvider || finalResult.primaryProvider || finalResult.provider || provider || "auto";
    if (!assistantContent) {
      emitAdminAiProgress(authContext, {
        conversationId: conv._id ? String(conv._id) : conversationId || null,
        stage: "synthesizing",
        label: "Tổng hợp phân tích & trình bày kết quả",
        status: "error",
      });
      const emptyErr = new Error(`AI_PROVIDER_EMPTY_RESPONSE: Nhà cung cấp (${providerUsed}) không trả về nội dung.`);
      emptyErr.code = "AI_PROVIDER_EMPTY_RESPONSE";
      emptyErr.provider = providerUsed;
      emptyErr.statusCode = 502;
      emptyErr.isOperational = true;
      throw emptyErr;
    }

    emitAdminAiProgress(authContext, {
      conversationId: conv._id ? String(conv._id) : conversationId || null,
      stage: "synthesizing",
      label: "Tổng hợp phân tích & trình bày kết quả",
      status: "done",
    });

    const actionProposal = toolExecutions.find((entry) => entry.result?.requiresConfirmation)?.result || null;
    const trendTool = toolExecutions.find((entry) => entry.toolName === "get_revenue_trend");
    const kpiTool = toolExecutions.find((entry) => entry.toolName === "get_revenue_summary");
    const compareTool = toolExecutions.find((entry) => entry.toolName === "compare_revenue");
    const topProductsTool = toolExecutions.find((entry) => entry.toolName === "get_top_selling_products");
    const slowMovingTool = toolExecutions.find((entry) => entry.toolName === "get_slow_moving_products");
    const primaryTool = kpiTool || compareTool || trendTool || topProductsTool || slowMovingTool || toolExecutions[0];
    const cardType = actionProposal
      ? "confirmation_required"
      : primaryTool?.toolName === "get_revenue_summary"
        ? "kpi_metrics"
        : primaryTool?.toolName === "compare_revenue" || primaryTool?.toolName === "get_top_selling_products"
          ? "chart_bar"
          : primaryTool?.toolName === "get_revenue_trend"
            ? "chart_line"
            : primaryTool?.toolName === "get_slow_moving_products"
              ? "product_list"
              : "none";
    const cardData = actionProposal || (cardType === "none" ? null : primaryTool?.result);
    const chartTool = trendTool || compareTool || topProductsTool || null;
    const chartData = !actionProposal && chartTool && chartTool !== primaryTool ? chartTool.result : null;
    const chartCardType =
      chartTool?.toolName === "get_revenue_trend"
        ? "chart_line"
        : chartTool?.toolName === "compare_revenue" || chartTool?.toolName === "get_top_selling_products"
          ? "chart_bar"
          : null;

    conv.messages.push({
      role: "assistant",
      content: assistantContent,
      toolCalls: toolExecutions.map((entry) => ({ id: entry.id, name: entry.toolName, args: entry.args, result: entry.result, status: "success" })),
      cardType,
      cardData,
      actionProposal,
    });
    await conv.save();
    return {
      conversationId: conv._id,
      title: conv.title,
      mode: conv.mode,
      message: assistantContent,
      cardType,
      cardData,
      chartCardType,
      chartData,
      actionProposal,
      toolCalls: toolExecutions,
      providerUsed,
      providerModel: finalResult.model,
      responseOrigin: "LIVE_LLM",
      intent: plan.intent || "GENERAL_CHAT",
      imageProviderUsed: null,
      imageGenerationType: null,
      latencyMs: Date.now() - startedAt,
      fallbackUsed: Boolean(planning.result.fallbackUsed || finalResult.fallbackUsed),
    };
  }

  getMutationTitle(toolName, args) {
    if (toolName === "prepare_promotion") return `Tạo Bản Nháp Ưu Đãi [${args.name}]`;
    if (toolName === "prepare_product_description") return `Cập Nhật Mô Tả Sản Phẩm [${args.productId}]`;
    if (toolName === "prepare_campaign") return `Tạo Bản Nháp Chiến Dịch [${args.name}]`;
    if (toolName === "prepare_voucher") return `Tạo Bản Nháp Voucher [${args.code || "VOUCHER"}]`;
    if (toolName === "prepare_banner_publication") return `Tạo Bản Nháp Banner [${args.title || "Banner"}]`;
    return `Xác Nhận Thao Tác Nghiệp Vụ [${toolName}]`;
  }

  getMutationSummary(toolName, args) {
    if (toolName === "prepare_promotion") return `Lưu ưu đãi nháp "${args.name}" (${args.startAt} – ${args.endAt}) với mức giảm ${args.discountRule.discountValue}${args.discountRule.discountType === 'percentage' ? '%' : 'đ'}; chưa kích hoạt.`;
    if (toolName === "prepare_product_description") return `Mô tả hiện tại: ${args.expectedDescription || "(trống)"}\nMô tả đề xuất: ${args.description}`;
    if (toolName === "prepare_campaign") return `Lưu bản nháp chiến dịch "${args.name}" (${args.startAt} – ${args.endAt}); chiến dịch chưa được kích hoạt.`;
    if (toolName === "prepare_voucher") {
      return `Lưu bản nháp voucher ${args.code} giảm ${args.discountValue}${args.discountType === "percentage" ? "%" : "đ"} cho đơn từ ${new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" }).format(args.minOrderValue || 0)}; voucher chưa được kích hoạt.`;
    }
    if (toolName === "prepare_banner_publication") {
      return `Lưu bản nháp banner "${args.title}" tại vị trí "${args.position || "popup"}" với liên kết "${args.linkUrl || "/collections/sale"}"; banner chưa được xuất bản.`;
    }
    return JSON.stringify(args);
  }

  async recordAudit(data) {
    try {
      const log = new AdminAiAuditLog(data);
      await log.save();
    } catch (err) {
      console.warn("[AdminAiAgent] Không thể ghi Audit Log:", err.message);
    }
  }
}

const adminAiAgentService = new AdminAiAgentService();
export default adminAiAgentService;
