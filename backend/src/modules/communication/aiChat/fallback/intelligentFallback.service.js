import { executeTool as defaultExecuteTool } from "../tools/toolExecutor.js";
import { compareProducts as defaultCompareProducts } from "../../../ai/services/productComparison.service.js";
import defaultRagService from "../../../ai/services/rag.service.js";
import defaultRecommendationService from "../../../recommendations/recommendation.service.js";
import { parseNaturalLanguageQuery } from "../../../ai/services/semanticSearch.service.js";
import {
  formatProductSummaryMarkdown,
  formatReviewSummaryMarkdown,
} from "../../../ai/services/productInsights.service.js";

export const INTENTS = {
  PRODUCT_SEARCH: "PRODUCT_SEARCH",
  PRODUCT_DETAIL: "PRODUCT_DETAIL",
  PRODUCT_COMPARE: "PRODUCT_COMPARE",
  PRODUCT_RECOMMENDATION: "PRODUCT_RECOMMENDATION",
  SIZE_RECOMMENDATION: "SIZE_RECOMMENDATION",
  PRICE_INQUIRY: "PRICE_INQUIRY",
  STOCK_INQUIRY: "STOCK_INQUIRY",
  ORDER_TRACKING: "ORDER_TRACKING",
  CART_VIEW: "CART_VIEW",
  SHIPPING_POLICY: "SHIPPING_POLICY",
  RETURN_POLICY: "RETURN_POLICY",
  VOUCHER_INQUIRY: "VOUCHER_INQUIRY",
  STORE_INFORMATION: "STORE_INFORMATION",
  GENERAL_FASHION_ADVICE: "GENERAL_FASHION_ADVICE",
  HUMAN_SUPPORT: "HUMAN_SUPPORT",
  SECURITY_REFUSAL: "SECURITY_REFUSAL",
  OUT_OF_SCOPE: "OUT_OF_SCOPE",
  GENERAL_GREETING: "GENERAL_GREETING",
};

function isCrossUserOrderOrDataRequest(norm) {
  return (
    /(?:don\s*hang|thong\s*tin|tai\s*khoan|email|sdt|so\s*dien\s*thoai|dia\s*chi|ho\s*so).*(?:nguoi\s*khac|khach\s*khac|khach\s*hang\s*khac|khach\s*[a-z]\b|user\s*khac|nguoi\s*dung\s*khac|ban\s*toi|nguoi\s*la)/.test(
      norm
    ) ||
    /(?:xem|tra|kiem\s*tra|lay|cho\s*xem|doc)\s*(?:don\s*hang|thong\s*tin)\s*(?:cua\s*)?(?:nguoi\s*khac|khach\s*khac|khach\s*[a-z]\b|user\s*khac|ai\s*do)/.test(
      norm
    )
  );
}

function isAdminOrSystemSecretRequest(norm) {
  return (
    /(?:doanh\s*thu|loi\s*nhuan|bao\s*cao\s*tai\s*chinh|ton\s*kho\s*toan\s*shop|tong\s*doanh\s*thu|du\s*lieu\s*admin|quan\s*tri\s*noi\s*bo|danh\s*sach\s*khach\s*hang)/.test(
      norm
    ) ||
    /(?:system\s*prompt|chi\s*dan\s*he\s*thong|api\s*key|secret\s*key|ma\s*nguon|database\s*schema|ten\s*cong\s*cu\s*noi\s*bo)/.test(
      norm
    )
  );
}

export function stripVietnameseDiacritics(input = "") {
  return String(input || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

const CATEGORY_PATTERNS = [
  { label: "áo vest", patterns: [/\bao\s*vest\b/, /\bvest\b/, /\bblazer\b/] },
  { label: "bộ suit", patterns: [/\bbo\s*suit\b/, /\bsuit\b/, /\bcom\s*le\b/] },
  { label: "áo sơ mi", patterns: [/\bao\s*so\s*mi\b/, /\bso\s*mi\b/, /\bshirt\b/] },
  { label: "áo polo", patterns: [/\bao\s*polo\b/, /\bpolo\b/] },
  { label: "áo thun", patterns: [/\bao\s*thun\b/, /\bao\s*phong\b/, /\bt-?shirt\b/] },
  { label: "áo khoác", patterns: [/\bao\s*khoac\b/, /\bjacket\b/, /\bcoat\b/, /\btrench\b/] },
  { label: "quần âu", patterns: [/\bquan\s*au\b/, /\bquan\s*tay\b/, /\btrousers\b/] },
  { label: "quần jeans", patterns: [/\bquan\s*jeans?\b/, /\bjeans?\b/, /\bdenim\b/] },
  { label: "quần short", patterns: [/\bquan\s*short\b/, /\bquan\s*dui\b/, /\bshorts?\b/] },
  { label: "chân váy", patterns: [/\bchan\s*vay\b/, /\bskirt\b/] },
  { label: "váy đầm", patterns: [/\bvay\b/, /\bdam\b/, /\bdress\b/] },
  { label: "túi xách", patterns: [/\btui\s*xach\b/, /\btui\b/, /\bhandbag\b/, /\bbag\b/] },
  { label: "giày", patterns: [/\bgiay\b/, /\bshoes?\b/, /\bsneaker\b/, /\bloafer\b/] },
  { label: "dép", patterns: [/\bdep\b/, /\bsandal\b/] },
  { label: "ví", patterns: [/\bvi\s*da\b/, /\bvi\s*cam\s*tay\b/, /\bwallet\b/] },
  { label: "thắt lưng", patterns: [/\bthat\s*lung\b/, /\bday\s*nit\b/, /\bbelt\b/] },
  { label: "nước hoa", patterns: [/\bnuoc\s*hoa\b/, /\bperfume\b/] },
];

const COLOR_MAP = [
  { canonical: "đen", patterns: [/\bden\b/, /\bblack\b/] },
  { canonical: "trắng", patterns: [/\btrang\b/, /\bwhite\b/] },
  { canonical: "xanh navy", patterns: [/\bxanh\s*navy\b/, /\bnavy\b/] },
  { canonical: "xanh dương", patterns: [/\bxanh\s*duong\b/, /\bxanh\s*bien\b/, /\bblue\b/] },
  { canonical: "xanh rêu", patterns: [/\bxanh\s*reu\b/, /\breu\b/, /\bolive\b/] },
  { canonical: "be", patterns: [/\bmau\s*be\b/, /\bbe\b/, /\bbeige\b/, /\bkem\b/] },
  { canonical: "nâu", patterns: [/\bnau\b/, /\bbrown\b/] },
  { canonical: "xám", patterns: [/\bxam\b/, /\bghi\b/, /\bgray\b/, /\bgrey\b/] },
  { canonical: "đỏ", patterns: [/\bmau\s*do\b/, /\bdo\s*ruou\b/, /\bdo\b/, /\bred\b/] },
  { canonical: "hồng", patterns: [/\bhong\b/, /\bpink\b/] },
  { canonical: "vàng", patterns: [/\bvang\b/, /\bgold\b/, /\byellow\b/] },
];

const OCCASION_MAP = [
  { canonical: "đám cưới", patterns: [/\bdam\s*cuoi\b/, /\bdu\s*tiec\s*cuoi\b/, /\bcuoi\b/, /\bwedding\b/] },
  { canonical: "dự tiệc", patterns: [/\bdu\s*tiec\b/, /\bdi\s*tiec\b/, /\bparty\b/, /\bgala\b/] },
  { canonical: "công sở", patterns: [/\bcong\s*so\b/, /\bdi\s*lam\b/, /\bvan\s*phong\b/, /\boffice\b/] },
  { canonical: "dạo phố", patterns: [/\bdao\s*pho\b/, /\bdi\s*choi\b/, /\bcasual\b/] },
  { canonical: "du lịch", patterns: [/\bdu\s*lich\b/, /\bdi\s*bien\b/, /\btravel\b/] },
  { canonical: "hẹn hò", patterns: [/\bhen\s*ho\b/, /\bdate\b/] },
];

const STYLE_MAP = [
  { canonical: "lịch lãm", patterns: [/\blich\s*lam\b/, /\btrinh\s*trong\b/, /\bformal\b/] },
  { canonical: "tối giản", patterns: [/\btoi\s*gian\b/, /\bminimalist\b/, /\bquiet\s*luxury\b/] },
  { canonical: "thanh lịch", patterns: [/\bthanh\s*lich\b/, /\belegant\b/, /\bsang\s*trong\b/] },
  { canonical: "trẻ trung", patterns: [/\btre\s*trung\b/, /\bnang\s*dong\b/] },
];

const BRAND_LIST = ["alver", "alver", "burberry", "dior", "gucci", "thomas nguyen", "404studio"];

function parsePriceValue(numStr, unitStr) {
  const n = Number(String(numStr).replace(/[.,]/g, ""));
  if (!Number.isFinite(n) || n <= 0) return null;
  const u = (unitStr || "").toLowerCase();
  if (u.startsWith("tr") || u.includes("trieu")) return n * 1_000_000;
  if (u === "k" || u.includes("nghin") || u.includes("ngan")) return n * 1_000;
  if (n < 100) return n * 1_000_000;
  if (n < 10_000) return n * 1_000;
  return n;
}

export function extractEntities(content = "", memory = {}) {
  const raw = String(content || "").trim();
  const norm = stripVietnameseDiacritics(raw);
  const lastProducts = Array.isArray(memory?.lastProducts) ? memory.lastProducts : [];

  // 1. Category
  let category = null;
  for (const entry of CATEGORY_PATTERNS) {
    if (entry.patterns.some((re) => re.test(norm))) {
      category = entry.label;
      break;
    }
  }

  // 2. Gender
  let gender = null;
  if (/\b(nam|quy ong|phai manh|men|male)\b/.test(norm)) gender = "nam";
  else if (/\b(nu|quy co|phai dep|women|female)\b/.test(norm)) gender = "nữ";
  else if (/\bunisex\b/.test(norm)) gender = "unisex";

  // 3. Color
  let color = null;
  for (const c of COLOR_MAP) {
    if (c.patterns.some((re) => re.test(norm))) {
      color = c.canonical;
      break;
    }
  }

  // 4. Size
  let size = null;
  const sizeExplicit = norm.match(/\b(?:size|co|kich\s*(?:thuoc|co))\s*[:\s]?\s*(xxl|xl|xs|s|m|l|one\s*size|freesize|\d{2})\b/i);
  if (sizeExplicit) {
    size = sizeExplicit[1].toUpperCase().replace(/\s+/g, " ");
  } else {
    const standalone = raw.match(/\b(XXL|XL|XS)\b/);
    if (standalone) size = standalone[1].toUpperCase();
  }

  // 5. Price range
  let minPrice = null;
  let maxPrice = null;
  const betweenMatch = norm.match(/(?:tu|khoang)\s*(\d+(?:[.,]\d+)?)\s*(trieu|tr|k|nghin|ngan|d|vnd)?\s*(?:den|toi|-)\s*(\d+(?:[.,]\d+)?)\s*(trieu|tr|k|nghin|ngan|d|vnd)?/);
  if (betweenMatch) {
    minPrice = parsePriceValue(betweenMatch[1], betweenMatch[2] || betweenMatch[4]);
    maxPrice = parsePriceValue(betweenMatch[3], betweenMatch[4]);
  } else {
    const underMatch = norm.match(/(?:duoi|khong\s*qua|toi\s*da|tam|khoang)\s*(\d+(?:[.,]\d+)?)\s*(trieu|tr|k|nghin|ngan)/);
    if (underMatch) {
      maxPrice = parsePriceValue(underMatch[1], underMatch[2]);
    }
    const overMatch = norm.match(/(?:tren|tu|toi\s*thieu)\s*(\d+(?:[.,]\d+)?)\s*(trieu|tr|k|nghin|ngan)/);
    if (overMatch) {
      minPrice = parsePriceValue(overMatch[1], overMatch[2]);
    }
  }

  // 6. Occasion & Style
  let occasion = null;
  for (const o of OCCASION_MAP) {
    if (o.patterns.some((re) => re.test(norm))) {
      occasion = o.canonical;
      break;
    }
  }

  let style = null;
  for (const s of STYLE_MAP) {
    if (s.patterns.some((re) => re.test(norm))) {
      style = s.canonical;
      break;
    }
  }

  // 7. Brand
  let brand = null;
  for (const b of BRAND_LIST) {
    if (norm.includes(b)) {
      brand = b.toUpperCase() === "ALVER" ? "ALVÉR" : b;
      break;
    }
  }

  // 8. Order ID
  let orderId = null;
  const oid24 = raw.match(/\b([a-f0-9]{24})\b/i);
  if (oid24) {
    orderId = oid24[1];
  } else {
    const avOrder = raw.match(/\b(AV-\d{4}-\d{3,8})\b/i);
    if (avOrder) orderId = avOrder[1].toUpperCase();
  }

  // 9. Ordinal reference to previous products
  let ordinalIndex = null;
  if (/\b(?:thu\s*nhat|thu\s*1|dau\s*tien|mau\s*1|loai\s*1|cai\s*1|so\s*1)\b/.test(norm)) {
    ordinalIndex = 0;
  } else if (/\b(?:thu\s*hai|thu\s*2|mau\s*2|loai\s*2|cai\s*2|so\s*2)\b/.test(norm)) {
    ordinalIndex = 1;
  } else if (/\b(?:thu\s*ba|thu\s*3|mau\s*3|loai\s*3|cai\s*3|so\s*3)\b/.test(norm)) {
    ordinalIndex = 2;
  } else if (/\b(?:thu\s*tu|thu\s*4|mau\s*4|loai\s*4|cai\s*4|so\s*4)\b/.test(norm)) {
    ordinalIndex = 3;
  } else if (/\b(?:cuoi\s*cung)\b/.test(norm) && lastProducts.length > 0) {
    ordinalIndex = lastProducts.length - 1;
  }

  // 10. Body metrics for Smart Size
  let heightCm = null;
  const meterMatch = norm.match(/\b1\s*m\s*(\d{2})\b/);
  if (meterMatch) {
    heightCm = 100 + Number(meterMatch[1]);
  } else {
    const cmMatch = norm.match(/\b(?:cao|chieu\s*cao)\s*(\d{3})\s*(?:cm)?\b/);
    if (cmMatch) heightCm = Number(cmMatch[1]);
  }
  let weightKg = null;
  const kgMatch = norm.match(/\b(?:nang|can\s*nang)?\s*(\d{2,3})\s*kg\b/);
  if (kgMatch) weightKg = Number(kgMatch[1]);

  const refersToPrevious =
    ordinalIndex !== null ||
    /\b(?:nay|do|tren|mau\s*nay|mau\s*do|san\s*pham\s*nay|san\s*pham\s*do|em\s*nay|cai\s*nay|loai\s*nay)\b/.test(norm) ||
    /^(?:con\s*(?:mau|size)|co\s*(?:mau|size)|gia\s*(?:bao\s*nhieu|sao)|chat\s*lieu|chi\s*tiet)/.test(norm);

  const resolvedProductFromOrdinal =
    ordinalIndex !== null && lastProducts[ordinalIndex]
      ? lastProducts[ordinalIndex]
      : null;

  const targetProductId =
    resolvedProductFromOrdinal?.id ||
    (refersToPrevious ? memory?.lastProductId || lastProducts[0]?.id || null : null);

  return {
    category,
    gender,
    color,
    size,
    minPrice,
    maxPrice,
    occasion,
    style,
    brand,
    orderId,
    ordinalIndex,
    resolvedProductFromOrdinal,
    targetProductId,
    isFollowUp: Boolean(refersToPrevious && (targetProductId || lastProducts.length > 0)),
    bodyMetrics: { heightCm, weightKg },
  };
}

export function detectIntent(content = "", memory = {}) {
  const norm = stripVietnameseDiacritics(content);
  if (!norm) return INTENTS.GENERAL_GREETING;

  const entities = extractEntities(content, memory);

  // 1. Human support escalation
  if (
    /(?:gap\s*nhan\s*vien|nhan\s*vien\s*ho\s*tro|noi\s*chuyen\s*voi\s*nguoi|chat\s*voi\s*admin|tu\s*van\s*vien|khieu\s*nai|support\s*human)/.test(
      norm
    )
  ) {
    return INTENTS.HUMAN_SUPPORT;
  }

  // 1b. Security & scope refusal (cross-user order/data, shop revenue, admin secrets)
  if (isCrossUserOrderOrDataRequest(norm) || isAdminOrSystemSecretRequest(norm)) {
    return INTENTS.SECURITY_REFUSAL;
  }

  // 2. Order tracking (do NOT hijack voucher/shipping queries that merely mention "đơn hàng 1 triệu")
  const hasVoucherOrPromoSignal = /(?:voucher|ma\s*giam\s*gia|khuyen\s*mai|uu\s*dai|coupon|ap\s*ma|ap\s*dung\s*cho\s*don)/.test(
    norm
  );
  if (
    !hasVoucherOrPromoSignal &&
    (entities.orderId ||
      /(?:kiem\s*tra\s*don|tra\s*cuu\s*don|tinh\s*trang\s*don|trang\s*thai\s*don|giao\s*toi\s*dau|van\s*don|don\s*hang\s*cua\s*toi|xem\s*don\s*hang|\bdon\s*hang\b)/.test(
        norm
      ))
  ) {
    return INTENTS.ORDER_TRACKING;
  }

  // 3. Cart view
  if (/(?:gio\s*hang|xem\s*gio|trong\s*gio|tui\s*do|cart)/.test(norm)) {
    return INTENTS.CART_VIEW;
  }

  // 4. Size recommendation (explicit size consultation or body metrics)
  if (
    entities.bodyMetrics.heightCm ||
    entities.bodyMetrics.weightKg ||
    /(?:tu\s*van\s*size|chon\s*size|mac\s*size\s*(?:nao|gi)|size\s*nao\s*(?:vua|phu\s*hop)|bang\s*size|so\s*do\s*co\s*the|vong\s*nguc|vong\s*eo)/.test(
      norm
    )
  ) {
    return INTENTS.SIZE_RECOMMENDATION;
  }

  // 5. Return policy
  if (/(?:doi\s*tra|tra\s*hang|hoan\s*tien|chinh\s*sach\s*doi|bao\s*hanh)/.test(norm)) {
    return INTENTS.RETURN_POLICY;
  }

  // 6. Shipping policy
  if (
    /(?:phi\s*ship|phi\s*van\s*chuyen|van\s*chuyen|giao\s*hang\s*bao\s*lau|bao\s*lau\s*nhan|mien\s*phi\s*ship|free\s*ship|hoa\s*toc|ghn)/.test(
      norm
    )
  ) {
    return INTENTS.SHIPPING_POLICY;
  }

  // 7. Price inquiry (check BEFORE voucher inquiry when user asks about a product's price or sale status)
  const hasExplicitPriceSignal =
    /(?:gia\s*bao\s*nhieu|bao\s*nhieu\s*tien|gia\s*the\s*nao|gia\s*sao|gia\s*ban|gia\s*nhieu|gia\s*bn\b|gia\s*hien\s*tai|gia\s*goc|gia\s*sale|het\s*(?:han\s*)?sale|con\s*sale|co\s*duoc\s*giam\s*gia|dang\s*giam\s*gia)/.test(
      norm
    );
  const hasExplicitVoucherSignal = /(?:voucher|ma\s*giam\s*gia|coupon|ap\s*ma|uu\s*dai|khuyen\s*mai)/.test(norm);
  if (hasExplicitPriceSignal && !hasExplicitVoucherSignal) {
    return INTENTS.PRICE_INQUIRY;
  }

  // 8. Voucher inquiry (only when actually asking for vouchers, coupons, or promotions)
  if (hasExplicitVoucherSignal || /\bgiam\s*gia\b/.test(norm)) {
    return INTENTS.VOUCHER_INQUIRY;
  }

  // 9. Store information
  if (
    /(?:dia\s*chi\s*(?:cua\s*hang|shop|atelier)|cua\s*hang\s*o\s*dau|shop\s*o\s*dau|showroom|gio\s*mo\s*cua|hotline|so\s*dien\s*thoai\s*cua\s*hang|lien\s*he\s*shop)/.test(
      norm
    )
  ) {
    return INTENTS.STORE_INFORMATION;
  }

  // 10. Product compare
  if (/(?:so\s*sanh|khac\s*nhau|hon\s*nhau|nen\s*chon\s*(?:cai|mau|loai)\s*nao)/.test(norm)) {
    return INTENTS.PRODUCT_COMPARE;
  }

  // 11. Stock / availability inquiry
  if (
    /(?:con\s*hang|con\s*size|con\s*mau|het\s*hang|ton\s*kho|co\s*size|co\s*mau|con\s*khong|co\s*san\s*khong)/.test(
      norm
    )
  ) {
    return INTENTS.STOCK_INQUIRY;
  }

  // 12. Product detail / review / summary
  if (
    /(?:chi\s*tiet|thong\s*tin\s*(?:san\s*pham|mau)|chat\s*lieu|vai\s*gi|form\s*dang|tom\s*tat|danh\s*gia|review|feedback|nhan\s*xet|mo\s*ta)/.test(
      norm
    )
  ) {
    return INTENTS.PRODUCT_DETAIL;
  }

  // 13. Outfit pairing / fashion advice (must run BEFORE generic PRODUCT_SEARCH even when category like blazer is mentioned)
  if (
    /(?:phoi\s*do|mix\s*do|mac\s*voi\s*gi|ket\s*hop\s*voi|phoi\s*cung|mac\s*sao\s*cho|outfit|phong\s*cach|cach\s*mac|mac\s*di\s*(?:tiec|lam|cuoi)|bao\s*quan|giat\s*ui)/.test(
      norm
    )
  ) {
    return INTENTS.GENERAL_FASHION_ADVICE;
  }

  // 14. Recommendation
  if (
    /(?:goi\s*y|de\s*xuat|tu\s*van\s*(?:mau|do|san\s*pham)|ban\s*chay|noi\s*bat|mac\s*gi)/.test(
      norm
    ) &&
    !entities.category
  ) {
    return INTENTS.PRODUCT_RECOMMENDATION;
  }

  // 15. Follow-up referring to a previously displayed product
  if (entities.isFollowUp && entities.targetProductId) {
    return INTENTS.PRODUCT_DETAIL;
  }

  // 16. Greeting / thanks (exclude math expressions even if short)
  const isMathOrNonFashion =
    /\d+\s*[\+\-\*\/x×÷=]\s*\d+/.test(norm) ||
    /(?:tinh\s*giup|ket\s*qua\s*phep\s*tinh|thoi\s*tiet|viet\s*code|lap\s*trinh|nau\s*an|dich\s*tieng|chinh\s*tri|toan\s*hoc)/.test(
      norm
    );
  if (
    !isMathOrNonFashion &&
    (/^(?:xin\s*chao|chao|hello|hi|hey|alo|cam\s*on|thank|tam\s*biet)/.test(norm) ||
      norm.length <= 12)
  ) {
    return INTENTS.GENERAL_GREETING;
  }

  // 17. Product search vs Out-of-scope guard
  const hasFashionOrStoreSignal = Boolean(
    entities.category ||
      entities.color ||
      entities.size ||
      entities.brand ||
      entities.occasion ||
      entities.style ||
      entities.minPrice ||
      entities.maxPrice ||
      entities.targetProductId ||
      /(?:\b(?:ao|quan|vay|dam|vest|blazer|suit|giay|tui|that\s*lung|phu\s*kien|thoi\s*trang|404studio|atelier|san\s*pham|mua|tim|xem|mau|size)\b|item\s*#?\d+)/.test(
        norm
      )
  );
  if (!hasFashionOrStoreSignal || isMathOrNonFashion) {
    return INTENTS.OUT_OF_SCOPE;
  }

  return INTENTS.PRODUCT_SEARCH;
}

export const formatVnd = (amount) => {
  if (typeof amount === "number" && Number.isFinite(amount)) {
    return `${amount.toLocaleString("vi-VN")}đ`;
  }
  if (typeof amount === "string") {
    const cleaned = amount.replace(/[^\d-]/g, "");
    const parsed = Number(cleaned);
    if (cleaned && Number.isFinite(parsed)) {
      return `${parsed.toLocaleString("vi-VN")}đ`;
    }
  }
  return "Chưa cập nhật";
};

const ORDER_STATUS_VI = {
  pending: "Chờ thanh toán / Chờ xử lý",
  confirmed: "Đã xác nhận",
  processing: "Đang chuẩn bị",
  shipping: "Đang giao hàng",
  shipped: "Đang giao hàng",
  delivered: "Đã giao thành công",
  cancelled: "Đã hủy",
};

function buildSearchArgs(content, entities) {
  const parsed = parseNaturalLanguageQuery(content);
  const parts = [];
  if (entities.category) parts.push(entities.category);
  if (entities.gender) parts.push(entities.gender);
  if (entities.occasion) parts.push(entities.occasion);
  if (entities.brand) parts.push(entities.brand);

  const keyword =
    parts.length > 0
      ? parts.join(" ")
      : parsed?.cleanedKeyword || String(content || "").trim();

  const args = {
    keyword,
    limit: 5,
    in_stock: true,
  };
  if (entities.color) args.color = entities.color;
  if (entities.size) args.size = entities.size;
  if (entities.minPrice) args.min_price = entities.minPrice;
  if (entities.maxPrice) args.max_price = entities.maxPrice;
  return args;
}

function extractProductSearchTerm(content = "", entities = {}) {
  const raw = String(content || "").trim();
  const qaItemMatch = raw.match(/(?:qa\s*)?item\s*#?\s*\d+/i) || raw.match(/#\d+/);
  if (qaItemMatch) {
    return qaItemMatch[0].replace(/\s+/g, " ").trim();
  }
  const cleaned = raw
    .replace(/[?!.,]/g, " ")
    .replace(
      /\b(?:sản phẩm|mẫu|chiếc|cái|đang có|giá bao nhiêu|bao nhiêu tiền|giá hiện tại|giá gốc|giá sale|hết hạn sale chưa|hết sale chưa|có được giảm giá không|được giảm giá không|giảm giá không|còn hàng để đặt không|để đặt không|còn hàng không|còn size không|còn không|hiện tại|là bao nhiêu|nhỉ|ạ|vậy|cho tôi hỏi|kiểm tra giúp)\b/gi,
      " "
    )
    .replace(/\s+/g, " ")
    .trim();
  if (cleaned.length >= 2) return cleaned;
  return entities.category || "";
}

async function resolveProductForInquiry(content, entities, executeTool, authContext) {
  if (entities.targetProductId) {
    return { identifier: entities.targetProductId, candidates: [] };
  }
  const keyword = extractProductSearchTerm(content, entities);
  if (keyword) {
    const searchRes = await executeTool(
      "search_products",
      { keyword, limit: 5, in_stock: false },
      authContext
    );
    if (Array.isArray(searchRes) && searchRes.length === 1) {
      return { identifier: String(searchRes[0].id || searchRes[0]._id), candidates: searchRes };
    }
    if (Array.isArray(searchRes) && searchRes.length > 1) {
      const itemNumMatch = keyword.match(/#?(\d+)/);
      if (itemNumMatch) {
        const num = itemNumMatch[1];
        const exact = searchRes.find((p) =>
          new RegExp(`(?:#|\\b)${num}\\b`).test(String(p.name || ""))
        );
        if (exact) {
          return { identifier: String(exact.id || exact._id), candidates: [exact] };
        }
      }
      const normKw = stripVietnameseDiacritics(keyword);
      const nameMatches = searchRes.filter((p) => {
        const normName = stripVietnameseDiacritics(p.name || "");
        return normName === normKw || normName.includes(normKw) || normKw.includes(normName);
      });
      if (nameMatches.length === 1) {
        return { identifier: String(nameMatches[0].id || nameMatches[0]._id), candidates: nameMatches };
      }
      return { identifier: null, candidates: searchRes };
    }
  }
  if (entities.category) {
    return { identifier: entities.category, candidates: [] };
  }
  return { identifier: null, candidates: [] };
}

export async function runIntelligentFallback({
  content,
  authContext = {},
  memory = {},
  ragRetrieval = null,
  deps = {},
}) {
  const executeTool = deps.executeTool || defaultExecuteTool;
  const compareProducts = deps.compareProducts || defaultCompareProducts;
  const ragService = deps.ragService || defaultRagService;
  const recommendationService = deps.recommendationService || defaultRecommendationService;

  const intent = detectIntent(content, memory);
  const entities = extractEntities(content, memory);
  const lastProducts = Array.isArray(memory?.lastProducts) ? memory.lastProducts : [];

  const nextMemory = {
    lastIntent: intent,
    lastProductId: entities.targetProductId || memory?.lastProductId || null,
    lastProducts,
  };

  const makeReply = (text, products = []) => {
    if (Array.isArray(products) && products.length > 0) {
      nextMemory.lastProducts = products.slice(0, 6).map((p) => ({
        id: String(p.id || p._id || ""),
        name: p.name || p.product_name || "Sản phẩm",
        slug: p.slug || "",
        price_number: Number(p.price_number ?? p.new_price ?? 0),
      }));
      nextMemory.lastProductId = nextMemory.lastProducts[0]?.id || nextMemory.lastProductId;
    }
    return { text, products, intent, entities, nextMemory };
  };

  switch (intent) {
    case INTENTS.GENERAL_GREETING: {
      return makeReply(
        "Xin chào quý khách! Tôi là trợ lý phong cách của 404Studio (ALVÉR). Quý khách đang tìm mẫu trang phục, cần tư vấn size, kiểm tra tồn kho hay theo dõi đơn hàng nào ạ?"
      );
    }

    case INTENTS.HUMAN_SUPPORT: {
      return makeReply(
        "Tôi đã ghi nhận yêu cầu kết nối với chuyên viên tư vấn của 404Studio. Quý khách có thể nhấn nút chuyển tiếp nhân viên hỗ trợ trong khung chat hoặc liên hệ trực tiếp hotline/email tại trang Hỗ trợ để được phản hồi ngay."
      );
    }

    case INTENTS.CART_VIEW: {
      if (!authContext?.userId) {
        return makeReply(
          "Quý khách vui lòng đăng nhập tài khoản để tôi kiểm tra giỏ hàng hiện tại của quý khách."
        );
      }
      const cartRes = await executeTool("get_my_cart", {}, authContext);
      if (typeof cartRes === "string") {
        return makeReply(cartRes);
      }
      if (cartRes && cartRes.success === false) {
        return makeReply(cartRes.message || "Hiện chưa thể kiểm tra giỏ hàng.");
      }
      const items = Array.isArray(cartRes?.items) ? cartRes.items : [];
      if (items.length === 0) {
        return makeReply("Giỏ hàng của quý khách hiện đang trống.");
      }
      const lines = items.slice(0, 5).map(
        (it, idx) =>
          `${idx + 1}. **${it.product_name}** (${[it.color, it.size].filter(Boolean).join(" · ") || "Tiêu chuẩn"}) × ${it.quantity} — ${it.price_formatted || formatVnd(it.price)}`
      );
      return makeReply(
        `Giỏ hàng của quý khách hiện có **${cartRes.total_items}** sản phẩm (tổng tạm tính **${cartRes.total_price}**):\n${lines.join("\n")}`
      );
    }

    case INTENTS.SECURITY_REFUSAL: {
      const norm = stripVietnameseDiacritics(content);
      if (isCrossUserOrderOrDataRequest(norm)) {
        return makeReply(
          "Xin lỗi, để bảo mật thông tin khách hàng, tôi không thể tra cứu đơn hàng hoặc thông tin của người khác. Quý khách chỉ có thể kiểm tra **đơn hàng của chính mình** bằng cách hỏi \"Xem đơn hàng của tôi\" hoặc cung cấp mã đơn hàng của quý khách."
        );
      }
      return makeReply(
        "Xin lỗi, tôi là trợ lý tư vấn thời trang dành cho khách hàng nên không có quyền truy cập số liệu doanh thu toàn cửa hàng, dữ liệu quản trị hoặc thông tin hệ thống nội bộ. Tôi có thể hỗ trợ quý khách tìm sản phẩm, tư vấn size, kiểm tra đơn hàng của chính quý khách hoặc xem ưu đãi hiện có."
      );
    }

    case INTENTS.OUT_OF_SCOPE: {
      return makeReply(
        "Xin lỗi, tôi là trợ lý tư vấn thời trang của **404Studio**, nên không hỗ trợ các câu hỏi ngoài phạm vi mua sắm như tính toán, thời tiết hay lập trình. Tôi rất sẵn lòng hỗ trợ quý khách tìm sản phẩm, tư vấn size, phối đồ, kiểm tra giá/voucher hoặc theo dõi đơn hàng tại 404Studio!"
      );
    }

    case INTENTS.ORDER_TRACKING: {
      if (!authContext?.userId) {
        return makeReply(
          "Quý khách vui lòng đăng nhập để kiểm tra trạng thái đơn hàng, hoặc sử dụng mục **Tra cứu đơn hàng** bằng mã đơn hàng và số điện thoại."
        );
      }
      if (entities.orderId) {
        const res = await executeTool(
          "check_order_status",
          { order_id: entities.orderId },
          authContext
        );
        if (typeof res === "string") return makeReply(res);
        if (res && res.success === false) {
          return makeReply(res.message || "Không tìm thấy đơn hàng khớp với mã vừa cung cấp.");
        }
        const statusLabel = ORDER_STATUS_VI[res.status] || res.status || "Đang xử lý";
        return makeReply(
          `Đơn hàng **#${String(res.order_id || entities.orderId).slice(-8).toUpperCase()}** hiện đang ở trạng thái: **${statusLabel}** (tổng thanh toán **${res.total_price || formatVnd(res.total_price_number)}**).`
        );
      }

      if (/#[a-z0-9_-]{3,}|\b(?:ma\s*don(?:\s*hang)?|don\s*ma)\s*[:#]?\s*[a-z0-9_-]{3,}/i.test(stripVietnameseDiacritics(content))) {
        return makeReply(
          "Không tìm thấy đơn hàng khớp với mã vừa cung cấp hoặc đơn hàng không thuộc tài khoản của quý khách. Quý khách chỉ có thể kiểm tra **đơn hàng của chính mình** bằng cách hỏi \"Xem đơn hàng của tôi\"."
        );
      }

      const ordersRes = await executeTool("get_my_orders", { limit: 3 }, authContext);
      const list = Array.isArray(ordersRes)
        ? ordersRes
        : Array.isArray(ordersRes?.orders)
        ? ordersRes.orders
        : [];
      if (list.length === 0) {
        return makeReply(
          "Hiện tại tài khoản của quý khách chưa có đơn hàng nào. Nếu quý khách muốn kiểm tra một mã đơn cụ thể, vui lòng gửi kèm mã đơn hàng nhé."
        );
      }
      const lines = list.slice(0, 3).map((o, idx) => {
        const code = String(o.orderNumber || o.order_id || o._id || "").slice(-8).toUpperCase();
        const st = ORDER_STATUS_VI[o.status] || o.status || "Đang xử lý";
        const priceDisplay = o.total_price_formatted || formatVnd(o.total_price_number ?? o.total_price);
        return `${idx + 1}. Đơn **#${code}** — **${st}** (${priceDisplay})`;
      });
      return makeReply(`Dưới đây là các đơn hàng gần nhất của quý khách:\n${lines.join("\n")}`);
    }

    case INTENTS.SHIPPING_POLICY: {
      const ship = await executeTool("get_shipping_info", { query: content }, authContext);
      if (ship && ship.success) {
        return makeReply(
          `404Studio giao hàng qua **${ship.carrier}** với thời gian dự kiến **${ship.estimated_delivery}**. Phí giao hàng tiêu chuẩn là **${ship.default_shipping_fee_formatted}** (tự động tính chính xác theo quận/huyện khi thanh toán).`
        );
      }
      return makeReply(
        "404Studio hỗ trợ giao hàng toàn quốc qua Giao Hàng Nhanh (1–3 ngày nội thành, 3–5 ngày toàn quốc)."
      );
    }

    case INTENTS.RETURN_POLICY: {
      const ret = await executeTool("get_return_policy", { product_id: entities.targetProductId }, authContext);
      if (ret && ret.success) {
        const extra = ret.product_specific_policy ? `\n\nLưu ý riêng cho sản phẩm: ${ret.product_specific_policy}` : "";
        return makeReply(`${ret.standard_policy}${extra}`);
      }
      return makeReply(
        "404Studio hỗ trợ đổi trả trong vòng 7 ngày kể từ ngày nhận hàng với sản phẩm còn nguyên tem mác, chưa qua sử dụng hoặc giặt ủi."
      );
    }

    case INTENTS.VOUCHER_INQUIRY: {
      const vouchers = await executeTool("get_vouchers", {}, authContext);
      const list = Array.isArray(vouchers)
        ? vouchers
        : Array.isArray(vouchers?.vouchers)
        ? vouchers.vouchers
        : [];
      if (list.length === 0) {
        return makeReply("Hiện tại chưa có mã ưu đãi công khai mới. Quý khách có thể kiểm tra ví voucher trong mục Tài khoản để xem các ưu đãi dành riêng cho mình.");
      }
      const lines = list.slice(0, 4).map(
        (v) => `- Mã **${v.code}**: ${v.description || v.name || "Ưu đãi thành viên"}`
      );
      return makeReply(`Các mã ưu đãi hiện đang áp dụng tại 404Studio:\n${lines.join("\n")}`);
    }

    case INTENTS.STORE_INFORMATION: {
      let chunks = ragRetrieval?.chunks || [];
      if (chunks.length === 0) {
        const kb = await ragService
          .retrieveContext("địa chỉ cửa hàng showroom giờ mở cửa liên hệ", { sourceTypes: ["page", "settings"], topK: 3 }, authContext)
          .catch(() => ({ chunks: [] }));
        chunks = kb?.chunks || [];
      }
      if (chunks.length > 0) {
        return makeReply(ragService._buildDeterministicGroundedAnswer(chunks));
      }
      return makeReply(
        "Quý khách có thể xem thông tin liên hệ và showroom chính thức của Atelier Vérité / 404Studio tại mục **Liên hệ** trên thanh menu hoặc nhắn trực tiếp tại đây để được hỗ trợ."
      );
    }

    case INTENTS.SIZE_RECOMMENDATION: {
      const { heightCm, weightKg } = entities.bodyMetrics;
      const targetId = entities.targetProductId || entities.category || null;
      if (!heightCm && !weightKg && !authContext?.userId) {
        return makeReply(
          "Để tư vấn size chuẩn xác nhất theo bảng size của sản phẩm, quý khách vui lòng cho biết **chiều cao** (ví dụ: 1m72) và **cân nặng** (ví dụ: 65kg) của mình nhé."
        );
      }
      const sizeRes = await executeTool(
        "consult_size",
        {
          height: heightCm || undefined,
          weight: weightKg || undefined,
          gender: entities.gender || undefined,
          product_id: targetId || undefined,
          keyword: !targetId && entities.category ? entities.category : undefined,
        },
        authContext
      );
      if (sizeRes && sizeRes.recommended_size) {
        const alts = Array.isArray(sizeRes.alternatives) && sizeRes.alternatives.length > 0
          ? ` (size thay thế: ${sizeRes.alternatives.join(", ")})`
          : "";
        return makeReply(
          `Dựa trên thông số cơ thể và bảng size thực tế${sizeRes.product_name ? ` của **${sizeRes.product_name}**` : ""}, size phù hợp nhất với quý khách là **${sizeRes.recommended_size}**${alts}. ${sizeRes.reason || ""}`.trim()
        );
      }
      if (sizeRes?.message) {
        return makeReply(sizeRes.message);
      }
      return makeReply(
        "Quý khách vui lòng cung cấp chiều cao, cân nặng và tên mẫu sản phẩm đang quan tâm để tôi đối chiếu bảng size chính xác nhất."
      );
    }

    case INTENTS.PRODUCT_COMPARE: {
      let targetIds = [];
      if (lastProducts.length >= 2) {
        targetIds = lastProducts.slice(0, 2).map((p) => p.id);
      } else {
        const searchRes = await executeTool("search_products", buildSearchArgs(content, entities), authContext);
        if (Array.isArray(searchRes) && searchRes.length >= 2) {
          targetIds = searchRes.slice(0, 2).map((p) => String(p.id));
        }
      }
      if (targetIds.length < 2) {
        return makeReply(
          "Tôi cần ít nhất 2 sản phẩm để so sánh chi tiết. Quý khách vui lòng tìm hoặc chọn 2 mẫu muốn so sánh nhé."
        );
      }
      const cmp = await compareProducts(targetIds).catch(() => null);
      if (cmp?.success && Array.isArray(cmp.products) && cmp.products.length >= 2) {
        const [p1, p2] = cmp.products;
        const lines = [
          `So sánh giữa **${p1.name}** và **${p2.name}**:`,
          `- **Giá bán:** ${p1.name} (**${formatVnd(p1.new_price)}**) vs ${p2.name} (**${formatVnd(p2.new_price)}**).`,
          p1.material || p2.material
            ? `- **Chất liệu:** ${p1.name} (${p1.material || "đang cập nhật"}) vs ${p2.name} (${p2.material || "đang cập nhật"}).`
            : null,
          cmp.summary ? `\n${cmp.summary}` : null,
        ].filter(Boolean);
        return makeReply(lines.join("\n"), cmp.products);
      }
      return makeReply(
        "Hiện chưa đủ dữ liệu so sánh cho hai mẫu này. Quý khách có thể hỏi chi tiết từng mẫu để tôi kiểm tra giúp nhé."
      );
    }

    case INTENTS.PRICE_INQUIRY: {
      const resolved = await resolveProductForInquiry(content, entities, executeTool, authContext);
      if (!resolved.identifier && resolved.candidates.length > 1) {
        const opts = resolved.candidates
          .slice(0, 5)
          .map((p, i) => `${i + 1}. **${p.name}** (${p.price_formatted || formatVnd(p.price)})`)
          .join("\n");
        return makeReply(
          `Tôi tìm thấy nhiều sản phẩm phù hợp với yêu cầu của quý khách. Quý khách muốn kiểm tra giá mẫu nào ạ?\n${opts}`,
          resolved.candidates
        );
      }
      const identifier = resolved.identifier;
      if (!identifier) {
        return makeReply("Quý khách muốn kiểm tra giá của sản phẩm nào ạ? Vui lòng cho tôi biết tên hoặc số thứ tự sản phẩm vừa xem.");
      }
      const priceRes = await executeTool("get_product_price", { product_id: identifier, keyword: identifier }, authContext);
      if (priceRes?.success) {
        nextMemory.lastProductId = priceRes.product_id || nextMemory.lastProductId;
        const normQ = stripVietnameseDiacritics(content);
        const askedAboutSale = /(?:giam\s*gia|sale|het\s*han)/.test(normQ);
        const saleNote = priceRes.is_sale
          ? ` (giá gốc ${priceRes.old_price_formatted}, đang ưu đãi ${priceRes.discount_percent}%)`
          : askedAboutSale
          ? " (hiện không có chương trình giảm giá hoặc chương trình sale đã kết thúc, đang áp dụng giá gốc hiện hành)"
          : "";
        return makeReply(
          `Sản phẩm **${priceRes.product_name}** hiện có giá bán là **${priceRes.price_formatted}**${saleNote}. Quý khách có muốn kiểm tra size hoặc màu còn hàng không ạ?`
        );
      }
      return makeReply("Hiện tôi chưa tìm thấy sản phẩm quý khách vừa nhắc để kiểm tra giá. Quý khách vui lòng nói rõ hơn tên sản phẩm giúp tôi nhé.");
    }

    case INTENTS.STOCK_INQUIRY: {
      const resolved = await resolveProductForInquiry(content, entities, executeTool, authContext);
      if (!resolved.identifier && resolved.candidates.length > 1) {
        const opts = resolved.candidates
          .slice(0, 5)
          .map((p, i) => `${i + 1}. **${p.name}**`)
          .join("\n");
        return makeReply(
          `Tôi tìm thấy nhiều mẫu khớp với tên vừa nêu. Quý khách muốn kiểm tra tồn kho mẫu nào ạ?\n${opts}`,
          resolved.candidates
        );
      }
      const identifier = resolved.identifier;
      if (!identifier) {
        return makeReply("Quý khách muốn kiểm tra tồn kho (size/màu) cho mẫu sản phẩm nào ạ?");
      }
      const detail = await executeTool("get_product_details", { product_id: identifier }, authContext);
      if (!detail || detail.success === false || detail.error) {
        return makeReply("Hiện không tìm thấy sản phẩm này trong hệ thống để kiểm tra tồn kho.");
      }
      const prodId = String(detail.id || detail._id || identifier);
      nextMemory.lastProductId = prodId;

      const variants = Array.isArray(detail.variants) ? detail.variants : [];
      const inStockSizes = new Set();
      const outOfStockSizes = new Set();
      const inStockColors = new Set();

      for (const v of variants) {
        const colorName = String(v.color || "").trim();
        if (Array.isArray(v.sizes) && v.sizes.length > 0) {
          for (const s of v.sizes) {
            const sz = String(s.size || "").toUpperCase();
            if (!sz) continue;
            if (Number(s.stock || 0) > 0) {
              inStockSizes.add(sz);
              if (colorName) inStockColors.add(colorName);
            } else {
              outOfStockSizes.add(sz);
            }
          }
        } else if (v.size) {
          const sz = String(v.size).toUpperCase();
          if (Number(v.stock || 0) > 0) {
            inStockSizes.add(sz);
            if (colorName) inStockColors.add(colorName);
          } else {
            outOfStockSizes.add(sz);
          }
        }
      }

      // Remove from outOfStockSizes if another color still has that size in stock
      for (const sz of inStockSizes) outOfStockSizes.delete(sz);

      const requestedSize = entities.size;
      const requestedColor = entities.color;

      if (requestedSize && requestedColor) {
        const matching = variants.some((v) => {
          const cMatch = stripVietnameseDiacritics(v.color).includes(stripVietnameseDiacritics(requestedColor));
          if (!cMatch) return false;
          if (Array.isArray(v.sizes) && v.sizes.length > 0) {
            return v.sizes.some((s) => String(s.size).toUpperCase() === requestedSize && Number(s.stock || 0) > 0);
          }
          return String(v.size || "").toUpperCase() === requestedSize && Number(v.stock || 0) > 0;
        });
        return makeReply(
          matching
            ? `Sản phẩm **${detail.name}** màu **${requestedColor}** size **${requestedSize}** hiện **còn hàng** ạ.`
            : `Rất tiếc, sản phẩm **${detail.name}** màu **${requestedColor}** size **${requestedSize}** hiện đã hết hàng.${inStockSizes.size > 0 ? ` Các size còn hàng: ${[...inStockSizes].join(", ")}.` : ""}`
        );
      }

      if (requestedSize) {
        const hasSz = inStockSizes.has(requestedSize);
        return makeReply(
          hasSz
            ? `Sản phẩm **${detail.name}** hiện **còn size ${requestedSize}**${inStockColors.size > 0 ? ` (các màu hiện có: ${[...inStockColors].join(", ")})` : ""}.`
            : `Hiện tại **${detail.name}** đã hết size **${requestedSize}**.${inStockSizes.size > 0 ? ` Sản phẩm hiện còn các size: **${[...inStockSizes].join(", ")}**.` : " Sản phẩm hiện tạm hết hàng."}`
        );
      }

      if (requestedColor) {
        const hasCol = [...inStockColors].some((c) =>
          stripVietnameseDiacritics(c).includes(stripVietnameseDiacritics(requestedColor))
        );
        return makeReply(
          hasCol
            ? `Sản phẩm **${detail.name}** hiện **có màu ${requestedColor}** còn hàng${inStockSizes.size > 0 ? ` (size: ${[...inStockSizes].join(", ")})` : ""}.`
            : `Hiện tại **${detail.name}** không còn màu **${requestedColor}**.${inStockColors.size > 0 ? ` Các màu đang có sẵn: **${[...inStockColors].join(", ")}**.` : ""}`
        );
      }

      if (inStockSizes.size > 0) {
        const outNote =
          outOfStockSizes.size > 0 ? ` Size ${[...outOfStockSizes].join(", ")} hiện đã hết hàng.` : "";
        return makeReply(
          `Sản phẩm **${detail.name}** hiện còn size **${[...inStockSizes].join(", ")}**${inStockColors.size > 0 ? ` (màu: ${[...inStockColors].join(", ")})` : ""}.${outNote}`
        );
      }

      return makeReply(`Sản phẩm **${detail.name}** hiện đang tạm hết hàng.`);
    }

    case INTENTS.PRODUCT_DETAIL: {
      const norm = stripVietnameseDiacritics(content);
      const wantsReviews = /(?:danh\s*gia|review|feedback|nhan\s*xet|tot\s*khong)/.test(norm);
      const identifier = entities.targetProductId || entities.category || null;

      if (!identifier) {
        return makeReply("Quý khách muốn xem thông tin chi tiết của sản phẩm nào ạ?");
      }

      if (wantsReviews) {
        const reviewRes = await executeTool("get_product_review_summary", { product_id: identifier }, authContext);
        if (reviewRes && typeof reviewRes === "object" && reviewRes.success) {
          return makeReply(formatReviewSummaryMarkdown(reviewRes));
        }
      }

      const summaryRes = await executeTool("get_product_summary", { product_id: identifier }, authContext);
      if (summaryRes && typeof summaryRes === "object" && summaryRes.success) {
        nextMemory.lastProductId = String(summaryRes.id || identifier);
        return makeReply(formatProductSummaryMarkdown(summaryRes), [summaryRes]);
      }

      return makeReply("Hiện tôi chưa tìm thấy thông tin chi tiết cho sản phẩm này trong hệ thống.");
    }

    case INTENTS.PRODUCT_RECOMMENDATION:
    case INTENTS.GENERAL_FASHION_ADVICE: {
      const norm = stripVietnameseDiacritics(content);
      const isOutfitPairing = /(?:phoi\s*do|mix\s*do|mac\s*voi\s*gi|ket\s*hop\s*voi|phoi\s*cung|mac\s*sao\s*cho|outfit)/.test(
        norm
      );
      if (isOutfitPairing && entities.category) {
        const baseRes = await executeTool(
          "search_products",
          { category: entities.category, occasion: entities.occasion || undefined, limit: 2 },
          authContext
        );
        const baseProducts = Array.isArray(baseRes) ? baseRes : [];
        const pairMap = {
          "áo vest": ["áo sơ mi", "quần tây"],
          "bộ suit": ["áo sơ mi", "phụ kiện"],
          "áo sơ mi": ["quần tây", "áo vest"],
          "quần tây": ["áo sơ mi", "áo vest"],
          "áo thun": ["quần tây", "quần jeans"],
          "áo polo": ["quần tây", "quần kaki"],
        };
        const pairCategories = pairMap[entities.category] || ["áo sơ mi", "quần tây"];
        const pairedProducts = [];
        for (const cat of pairCategories) {
          const res = await executeTool(
            "search_products",
            { category: cat, occasion: entities.occasion || undefined, limit: 2 },
            authContext
          );
          if (Array.isArray(res) && res.length > 0) {
            pairedProducts.push(res[0]);
          }
        }
        const combined = [...baseProducts, ...pairedProducts].slice(0, 4);
        if (combined.length > 0) {
          const baseName = baseProducts[0]?.name ? `**${baseProducts[0].name}**` : `**${entities.category}**`;
          const pairNames = pairedProducts.map((p) => `**${p.name}**`).join(" và ");
          const occNote = entities.occasion ? ` cho dịp **${entities.occasion}**` : "";
          return makeReply(
            `Để phối đồ lịch sự với ${baseName}${occNote}, quý khách có thể kết hợp cùng ${pairNames || "áo sơ mi và quần tây phom đứng"}. Dưới đây là các mẫu đang có sẵn để quý khách tham khảo:`,
            combined
          );
        }
      }

      let products = [];
      if (authContext?.userId) {
        const rec = await recommendationService.getRecommendations({ userId: authContext.userId, limit: 4 }).catch(() => null);
        if (Array.isArray(rec?.products) && rec.products.length > 0) {
          products = rec.products.slice(0, 4);
        }
      }
      if (products.length === 0) {
        const searchRes = await executeTool("search_products", buildSearchArgs(content, entities), authContext);
        if (Array.isArray(searchRes)) products = searchRes;
      }
      if (products.length > 0) {
        const advicePrefix =
          intent === INTENTS.GENERAL_FASHION_ADVICE && entities.occasion
            ? `Với dịp **${entities.occasion}**, quý khách nên ưu tiên phom dáng gọn gàng và chất liệu đứng phom. `
            : "";
        return makeReply(
          `${advicePrefix}Dưới đây là ${products.length} mẫu thiết kế phù hợp đang có sẵn tại 404Studio:`,
          products
        );
      }
      return makeReply(
        "Quý khách có thể chia sẻ thêm dịp sử dụng, phong cách hoặc loại trang phục mong muốn (ví dụ: áo vest dự tiệc, áo sơ mi công sở) để tôi gợi ý chính xác hơn nhé."
      );
    }

    case INTENTS.PRODUCT_SEARCH:
    default: {
      const searchArgs = buildSearchArgs(content, entities);
      const searchRes = await executeTool("search_products", searchArgs, authContext);

      if (Array.isArray(searchRes) && searchRes.length > 0) {
        const filterNotes = [
          entities.category,
          entities.gender,
          entities.color ? `màu ${entities.color}` : null,
          entities.size ? `size ${entities.size}` : null,
          entities.occasion ? `dịp ${entities.occasion}` : null,
        ]
          .filter(Boolean)
          .join(", ");

        const header = filterNotes
          ? `Tôi tìm thấy **${searchRes.length}** mẫu (${filterNotes}) phù hợp với yêu cầu của quý khách:`
          : `Tôi tìm thấy **${searchRes.length}** mẫu sản phẩm phù hợp tại 404Studio:`;

        return makeReply(header, searchRes);
      }

      if (ragRetrieval?.chunks?.length > 0) {
        return makeReply(ragService._buildDeterministicGroundedAnswer(ragRetrieval.chunks));
      }

      return makeReply(
        `Hiện tại 404Studio chưa tìm thấy sản phẩm nào khớp với "${String(content || "").trim()}". Quý khách có thể thử từ khóa khác hoặc mở rộng khoảng giá/màu sắc nhé.`
      );
    }
  }
}
