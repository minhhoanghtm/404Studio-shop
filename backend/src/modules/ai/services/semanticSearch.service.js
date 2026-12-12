import mongoose from "mongoose";
import VectorEmbedding from "../models/vectorEmbedding.model.js";
import embeddingService from "./embedding.service.js";
import Product from "../../products/product.model.js";
import Category from "../../categories/category.model.js";
import pricingService from "../../campaigns/pricing.service.js";
import { toNoAccent } from "../../../common/utils/removeAccents.js";
import { AppError } from "../../../common/exceptions/AppError.js";
import logger from "../../../common/logger.js";

/**
 * Compute cosine similarity between two numeric vectors
 */
export function cosineSimilarity(vecA, vecB) {
  if (!Array.isArray(vecA) || !Array.isArray(vecB) || vecA.length === 0 || vecB.length === 0) {
    return 0;
  }
  const len = Math.min(vecA.length, vecB.length);
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < len; i++) {
    const a = vecA[i] || 0;
    const b = vecB[i] || 0;
    dot += a * b;
    normA += a * a;
    normB += b * b;
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

/**
 * Parse Vietnamese price token such as "200k", "1.5tr", "500.000đ", "300 nghìn"
 */
export function parseVietnamesePriceToken(amountStr, unitStr = "") {
  if (!amountStr) return null;
  const unit = String(unitStr || "").toLowerCase().trim();
  let raw = String(amountStr).trim();

  if (["k", "nghin", "ngan", "nghìn", "ngàn"].includes(unit)) {
    const num = parseFloat(raw.replace(/,/g, "."));
    return Number.isFinite(num) ? Math.round(num * 1000) : null;
  }
  if (["tr", "trieu", "triệu", "m", "cu", "củ"].includes(unit)) {
    const num = parseFloat(raw.replace(/,/g, "."));
    return Number.isFinite(num) ? Math.round(num * 1000000) : null;
  }

  // Plain number like 200.000 or 200000
  const digitsOnly = raw.replace(/[.,\s]/g, "");
  const parsed = parseInt(digitsOnly, 10);
  if (!Number.isFinite(parsed)) return null;
  return parsed < 1000 ? parsed * 1000 : parsed;
}

export const VIETNAMESE_FASHION_SYNONYMS = [
  { match: /(?<!\p{L})(?:quần\s+bò|quan\s+bo)(?!\p{L})/giu, canonical: "quần jean" },
  { match: /(?<!\p{L})(?:áo\s+cộc(?:\s+tay)?|ao\s+coc(?:\s+tay)?)(?!\p{L})/giu, canonical: "áo thun" },
  { match: /(?<!\p{L})(?:áo\s+phông|ao\s+phong)(?!\p{L})/giu, canonical: "áo thun" },
  { match: /(?<!\p{L})(?:quần\s+sooc|quan\s+sooc|quần\s+sọt|quan\s+sot)(?!\p{L})/giu, canonical: "quần short" },
  { match: /(?<!\p{L})(?:đồ\s+mùa\s+đông|do\s+mua\s+dong|mùa\s+đông|mua\s+dong|đồ\s+ấm|do\s+am)(?!\p{L})/giu, canonical: "áo khoác áo hoodie áo len ấm" },
  { match: /(?<!\p{L})(?:đồ\s+mùa\s+hè|do\s+mua\s+he|đồ\s+đi\s+biển|do\s+di\s+bien|đi\s+biển|di\s+bien|thoáng\s+mát|thoang\s+mat)(?!\p{L})/giu, canonical: "áo thun linen quần short mùa hè thoáng mát" },
  { match: /(?<!\p{L})(?:trang\s+phục\s+đi\s+học|trang\s+phuc\s+di\s+hoc|đi\s+học|di\s+hoc|công\s+sở|cong\s+so|đi\s+làm|di\s+lam)(?!\p{L})/giu, canonical: "áo sơ mi polo quần tây" },
  { match: /(?<!\p{L})(?:tiệc\s+cưới|tiec\s+cuoi|đám\s+cưới|dam\s+cuoi|dự\s+tiệc|du\s+tiec|trang\s+trọng|trang\s+trong)(?!\p{L})/giu, canonical: "áo sơ mi oxford linen polo quần tây chân váy đầm thanh lịch lịch sự" },
  { match: /(?<!\p{L})(?:tập\s+gym|tap\s+gym|chạy\s+bộ|chay\s+bo|thể\s+dục|the\s+duc|vận\s+động|van\s+dong)(?!\p{L})/giu, canonical: "áo thể thao quần short sport gió" },
  { match: /(?<!\p{L})(?:hẹn\s+hò|hen\s+ho|đi\s+chơi|di\s+choi|dạo\s+phố|dao\s+pho)(?!\p{L})/giu, canonical: "đầm chân váy áo sơ mi linen polo trẻ trung" },
];

const CATEGORY_PATTERNS = [
  { key: "ao_khoac", match: /(?<!\p{L})(?:áo\s+khoác|ao\s+khoac|jacket|bomber|windbreaker|blazer)(?!\p{L})/iu },
  { key: "ao_so_mi", match: /(?<!\p{L})(?:áo\s+sơ\s+mi|ao\s+so\s+mi|sơ\s+mi|so\s+mi|oxford)(?!\p{L})/iu },
  { key: "ao_thun", match: /(?<!\p{L})(?:áo\s+thun|ao\s+thun|áo\s+phông|ao\s+phong|t[- ]?shirt|crop\s*top)(?!\p{L})/iu },
  { key: "do_the_thao", match: /(?<!\p{L})(?:đồ\s+thể\s+thao|do\s+the\s+thao|áo\s+thể\s+thao|ao\s+the\s+thao|đồ\s+đá\s+banh|do\s+da\s+banh)(?!\p{L})/iu },
  { key: "ao_vest", match: /(?<!\p{L})(?:áo\s+vest|ao\s+vest|blazer|vest|bộ\s+suit|bo\s+suit|suit|com\s+lê|com\s+le)(?!\p{L})/iu },
  { key: "ao_len", match: /(?<!\p{L})(?:áo\s+len|ao\s+len)(?!\p{L})/iu },
  { key: "ao_hoodie", match: /(?<!\p{L})(?:hoodie|áo\s+nỉ|ao\s+ni)(?!\p{L})/iu },
  { key: "ao_polo", match: /(?<!\p{L})(?:áo\s+polo|ao\s+polo|polo)(?!\p{L})/iu },
  { key: "ao", match: /(?<!\p{L})(?:áo|ao)(?!\p{L})/iu },
  { key: "quan_jean", match: /(?<!\p{L})(?:quần\s+jean[s]?|quan\s+jean[s]?|quần\s+bò|quan\s+bo|denim)(?!\p{L})/iu },
  { key: "quan_tay", match: /(?<!\p{L})(?:quần\s+tây|quan\s+tay|quần\s+âu|quan\s+au|quần\s+kaki|quan\s+kaki)(?!\p{L})/iu },
  { key: "quan_short", match: /(?<!\p{L})(?:quần\s+short|quan\s+short|quần\s+sooc|quan\s+sooc|quần\s+đùi|quan\s+dui)(?!\p{L})/iu },
  { key: "quan", match: /(?<!\p{L})(?:quần|quan)(?!\p{L})/iu },
  { key: "dam_vay", match: /(?<!\p{L})(?:váy|vay|đầm|dam|chân\s+váy|chan\s+vay|maxi)(?!\p{L})/iu },
  { key: "phu_kien", match: /(?<!\p{L})(?:phụ\s+kiện|phu\s+kien|mũ|mu|nón|non|túi|tui|thắt\s+lưng|that\s+lung)(?!\p{L})/iu },
];

const OCCASION_RULES = [
  {
    key: "wedding",
    match: /(?<!\p{L})(?:tiệc\s+cưới|tiec\s+cuoi|đám\s+cưới|dam\s+cuoi|dự\s+tiệc|du\s+tiec|đi\s+tiệc|di\s+tiec|tiệc|tiec|cưới|cuoi|trang\s+trọng|trang\s+trong|sự\s+kiện|su\s+kien|gala|wedding|party|formal|ceremony)(?!\p{L})/iu,
    positive: ["sơ mi", "oxford", "linen", "polo", "quần tây", "kaki", "chân váy", "đầm", "voan", "thanh lịch", "lịch sự", "tinh tế"],
    negative: ["thể thao", "đá banh", "bóng đá", "sport", "hoodie", "crop top", "quần short", "windbreaker", "áo gió", "bomber"],
  },
  {
    key: "office",
    match: /(?<!\p{L})(?:đi\s+làm|di\s+lam|công\s+sở|cong\s+so|văn\s+phòng|van\s+phong|đi\s+học|di\s+hoc|họp|office|work|business|school)(?!\p{L})/iu,
    positive: ["sơ mi", "oxford", "polo", "quần tây", "kaki", "chân váy midi", "đầm sơ mi", "thanh lịch", "lịch sự", "office", "straight leg"],
    negative: ["đá banh", "bóng đá", "đi biển", "maxi", "sport flex", "crop top"],
  },
  {
    key: "beach",
    match: /(?<!\p{L})(?:đi\s+biển|di\s+bien|biển|bien|du\s+lịch|du\s+lich|mùa\s+hè|mua\s+he|summer|resort|beach|travel|vacation)(?!\p{L})/iu,
    positive: ["maxi", "voan", "hoa nhí", "linen", "summer", "short", "thoáng mát", "bucket", "tote", "windbreaker", "mùa hè", "crop top"],
    negative: ["len", "cổ lọ", "nỉ bông", "hoodie", "quần tây"],
  },
  {
    key: "sport",
    match: /(?<!\p{L})(?:tập\s+gym|tap\s+gym|gym|thể\s+thao|the\s+thao|chạy\s+bộ|chay\s+bo|đá\s+banh|da\s+banh|bóng\s+đá|bong\s+da|tennis|tập\s+luyện|tap\s+luyen|sport|workout|fitness|running)(?!\p{L})/iu,
    positive: ["thể thao", "sport", "đá banh", "bóng đá", "windbreaker", "áo gió", "tennis", "thoáng khí", "chống nước"],
    negative: ["sơ mi", "oxford", "quần tây", "đầm", "len", "maxi", "flannel"],
  },
  {
    key: "date",
    match: /(?<!\p{L})(?:hẹn\s+hò|hen\s+ho|đi\s+chơi|di\s+choi|dạo\s+phố|dao\s+pho|sinh\s+nhật|sinh\s+nhat|date|birthday|hangout)(?!\p{L})/iu,
    positive: ["đầm", "chân váy", "sơ mi", "linen", "polo", "len", "oversize", "jeans", "kaki", "trẻ trung", "nữ tính", "thanh lịch"],
    negative: ["đá banh", "bóng đá"],
  },
];

const STYLE_RULES = [
  { key: "minimalist", match: /(?<!\p{L})(?:tối\s+giản|toi\s+gian|minimal|basic|đơn\s+giản|don\s+gian|trơn|tron)(?!\p{L})/iu, positive: ["basic", "trơn", "essential", "mono", "oxford", "linen", "thanh lịch"], negative: ["hoa nhí", "caro", "graphic"] },
  { key: "office", match: /(?<!\p{L})(?:công\s+sở|cong\s+so|lịch\s+sự|lich\s+su|thanh\s+lịch|thanh\s+lich|formal)(?!\p{L})/iu, positive: ["sơ mi", "oxford", "polo", "quần tây", "kaki", "đầm sơ mi", "chân váy", "thanh lịch"], negative: ["đá banh", "hoodie", "bomber"] },
  { key: "casual", match: /(?<!\p{L})(?:casual|hàng\s+ngày|hang\s+ngay|thoải\s+mái|thoai\s+mai|năng\s+động|nang\s+dong|streetwear)(?!\p{L})/iu, positive: ["thun", "oversize", "polo", "jeans", "short", "hoodie", "bomber", "denim", "thoải mái"], negative: [] },
  { key: "vintage", match: /(?<!\p{L})(?:vintage|retro|cổ\s+điển|co\s+dien)(?!\p{L})/iu, positive: ["vintage", "retro", "denim", "len", "flannel", "cổ điển"], negative: [] },
];

const MATERIAL_PATTERNS = [
  { key: "cotton", match: /\bcotton\b/iu },
  { key: "linen", match: /\blinen\b|\bđũi\b|\bdui\b/iu },
  { key: "voan", match: /\bvoan\b|\blụa\b|\blua\b/iu },
  { key: "len", match: /(?<!\p{L})len(?!\p{L})/iu },
  { key: "ni", match: /(?:nỉ|ni\s+bông|fleece)/iu },
  { key: "denim", match: /\bdenim\b|\bjean[s]?\b|\bbò\b/iu },
  { key: "kaki", match: /\bkaki\b/iu },
  { key: "canvas", match: /\bcanvas\b/iu },
  { key: "da", match: /\bda\b/iu },
];

function normalizeText(value = "") {
  return toNoAccent(String(value || "").normalize("NFC").toLowerCase()).trim();
}

export function matchesCategoryConstraint(categoryKey, productName = "", categoryName = "") {
  if (!categoryKey) return true;
  const prodNorm = normalizeText(productName);
  const catNorm = normalizeText(categoryName);
  const combined = `${prodNorm} ${catNorm}`;

  switch (categoryKey) {
    case "ao":
      return (
        (prodNorm.startsWith("ao ") || prodNorm.includes(" hoodie") || catNorm.includes("ao") || catNorm.includes("the thao")) &&
        !prodNorm.startsWith("quan ") &&
        !prodNorm.startsWith("chan vay") &&
        !prodNorm.startsWith("dam ") &&
        !catNorm.includes("phu kien")
      );
    case "ao_vest":
      return combined.includes("vest") || combined.includes("blazer") || combined.includes("suit");
    case "ao_khoac":
      return combined.includes("ao khoac") || combined.includes("bomber") || combined.includes("windbreaker") || combined.includes("blazer");
    case "ao_so_mi":
      return combined.includes("so mi") || combined.includes("oxford");
    case "ao_thun":
      return combined.includes("ao thun") || combined.includes("crop top") || combined.includes("t-shirt");
    case "do_the_thao":
      return combined.includes("the thao") || combined.includes("da banh") || combined.includes("sport") || combined.includes("windbreaker");
    case "ao_len":
      return combined.includes("ao len");
    case "ao_hoodie":
      return combined.includes("hoodie") || combined.includes("ni bong");
    case "ao_polo":
      return combined.includes("polo");
    case "quan":
      return prodNorm.startsWith("quan ") || catNorm.includes("quan");
    case "quan_jean":
      return combined.includes("jean") || combined.includes("denim");
    case "quan_tay":
      return combined.includes("quan tay") || combined.includes("quan au") || combined.includes("trouser") || combined.includes("kaki");
    case "quan_short":
      return combined.includes("short");
    case "dam_vay":
      return combined.includes("dam") || combined.includes("vay") || combined.includes("maxi");
    case "phu_kien":
      return catNorm.includes("phu kien") || combined.includes("mu ") || combined.includes("tui ") || combined.includes("that lung");
    default:
      return combined.includes(normalizeText(categoryKey));
  }
}

export function matchesGenderConstraint(gender, productName = "", categoryName = "") {
  if (!gender) return true;
  const g = normalizeText(gender);
  const combined = `${normalizeText(productName)} ${normalizeText(categoryName)}`;
  if (g === "nam" || g === "male" || g === "men") {
    if (combined.includes(" nu") || combined.includes("dam ") || combined.includes("chan vay") || combined.includes("crop top")) {
      return combined.includes("nam nu") || combined.includes("unisex");
    }
    return true;
  }
  if (g === "nu" || g === "female" || g === "women") {
    if (combined.includes(" nam") && !combined.includes("nam nu") && !combined.includes("unisex")) {
      return false;
    }
    return true;
  }
  return true;
}

/**
 * Extract structured constraints (minPrice, maxPrice, maxPriceExclusive, category, gender, occasion, style, material, quantity, colors, sizes, inStock)
 * from a Vietnamese natural language query.
 */
export function parseNaturalLanguageQuery(rawQuery = "") {
  const original = String(rawQuery || "").normalize("NFC").trim();
  const lower = original.toLowerCase();
  const noAccent = toNoAccent(lower);

  let minPrice = null;
  let maxPrice = null;
  let maxPriceExclusive = false;
  let requestedQuantity = null;
  let inStockOnly = null;

  // 1. Price range: "từ 200k đến 500k", "trong khoảng 100k - 300k"
  const rangeMatch = lower.match(
    /(?:từ|tu|khoảng|khoang)\s*(\d+(?:[.,]\d+)?)\s*(k|nghìn|ngàn|nghin|ngan|tr|triệu|trieu|đ|d|vnd)?\s*(?:đến|den|tới|toi|-|~)\s*(\d+(?:[.,]\d+)?)\s*(k|nghìn|ngàn|nghin|ngan|tr|triệu|trieu|đ|d|vnd)?/i
  );
  if (rangeMatch) {
    const p1 = parseVietnamesePriceToken(rangeMatch[1], rangeMatch[2] || rangeMatch[4]);
    const p2 = parseVietnamesePriceToken(rangeMatch[3], rangeMatch[4] || rangeMatch[2]);
    if (p1 !== null && p2 !== null) {
      minPrice = Math.min(p1, p2);
      maxPrice = Math.max(p1, p2);
    }
  } else {
    // 2. Max price: "dưới 200k", "nhỏ hơn 500k", "tối đa 300k", "< 400k", "không quá 500k", "ngân sách 500 ngàn"
    const underExclusiveMatch = lower.match(
      /(?:dưới|duoi|nhỏ hơn|nho hon|ít hơn|it hon|<)\s*(\d+(?:[.,]\d+)?)\s*(k|nghìn|ngàn|nghin|ngan|tr|triệu|trieu|đ|d|vnd)?/i
    );
    const underInclusiveMatch = lower.match(
      /(?:tối đa|toi da|không quá|khong qua|tầm|tam|ngân sách|ngan sach|<=)\s*(\d+(?:[.,]\d+)?)\s*(k|nghìn|ngàn|nghin|ngan|tr|triệu|trieu|đ|d|vnd)?/i
    );
    if (underExclusiveMatch) {
      maxPrice = parseVietnamesePriceToken(underExclusiveMatch[1], underExclusiveMatch[2]);
      maxPriceExclusive = true;
    } else if (underInclusiveMatch) {
      maxPrice = parseVietnamesePriceToken(underInclusiveMatch[1], underInclusiveMatch[2]);
      maxPriceExclusive = false;
    }

    // 3. Min price: "trên 300k", "từ 300k trở lên", "lớn hơn 500k", "tối thiểu 200k", "> 300k"
    const overMatch = lower.match(
      /(?:trên|tren|lớn hơn|lon hon|tối thiểu|toi thieu|từ|tu|>=|>)\s*(\d+(?:[.,]\d+)?)\s*(k|nghìn|ngàn|nghin|ngan|tr|triệu|trieu|đ|d|vnd)?(?:\s*trở lên|\s*tro len)?/i
    );
    if (overMatch && !underExclusiveMatch && !underInclusiveMatch) {
      minPrice = parseVietnamesePriceToken(overMatch[1], overMatch[2]);
    }
  }

  // Fallback price ceiling for budget intent: "giá rẻ", "tiết kiệm", "bình dân", "sinh viên"
  if (maxPrice === null && /(?:giá\s+rẻ|gia\s+re|tiết\s+kiệm|tiet\s+kiem|sinh\s+viên|sinh\s+vien|bình\s+dân|binh\s+dan)/i.test(lower)) {
    maxPrice = 350000;
  }

  // 4. Quantity extraction: e.g., "tìm cho tôi 3 áo thun", "mua 2 quần jean", "thêm 2 áo thể thao"
  const qtyMatch = lower.match(
    /(?:tìm|tim|mua|lấy|lay|thêm|them|cho tôi|cho minh|cho mình)\s+(\d{1,2})\s+(?:cái|chiếc|bộ|đôi|sản phẩm|áo|quần|váy|đầm|món)?/i
  );
  if (qtyMatch) {
    const q = parseInt(qtyMatch[1], 10);
    if (q > 0 && q <= 20) requestedQuantity = q;
  }

  // 5. Stock intent
  if (/(?:còn hàng|con hang|có sẵn|co san|in stock)/i.test(lower)) {
    inStockOnly = true;
  }

  // 6. Size extraction: "size M", "cỡ XL"
  let size = null;
  const sizeMatch = lower.match(/\b(?:size|cỡ|co|kích cỡ|kich co)\s+(xxs|xs|s|m|l|xl|2xl|xxl|3xl|28|29|30|31|32|33|34)\b/i);
  if (sizeMatch) {
    size = sizeMatch[1].toUpperCase();
  }

  // 7. Color extraction: "màu đen", "màu trắng", or standalone "đen", "trắng"
  let color = null;
  const colorPrefixMatch = lower.match(
    /(?:màu|mau)\s+(xanh dương|xanh navy|xanh indigo|xanh rêu|xanh lá|xanh đậm|hoa nhí|trắng kem|đen|trắng|xám|đỏ|xanh|vàng|hồng|nâu|be|kem|tím|cam|black|white|grey|gray|navy|blue|green|red|beige|brown|pink)/iu
  );
  if (colorPrefixMatch) {
    color = colorPrefixMatch[1].trim();
  } else {
    const directColorMatch = lower.match(
      /(?<!\p{L})(xanh navy|xanh indigo|xanh rêu|đen|trắng|xám|đỏ|vàng|hồng|nâu|be|kem|tím|cam|black|white|grey|gray|navy|beige|brown|pink)(?!\p{L})/iu
    );
    if (directColorMatch) {
      color = directColorMatch[1].trim();
    }
  }

  // 8. Category, Gender, Occasion, Style, Material extraction
  let category = null;
  for (const cat of CATEGORY_PATTERNS) {
    if (cat.match.test(original)) {
      category = cat.key;
      break;
    }
  }

  let gender = null;
  if (/(?<!\p{L})(?:nam|cho nam|bạn nam)(?!\p{L})/iu.test(original)) {
    gender = "nam";
  } else if (/(?<!\p{L})(?:nữ|nu|cho nữ|bạn nữ)(?!\p{L})/iu.test(original)) {
    gender = "nu";
  } else if (/\bunisex\b/iu.test(original)) {
    gender = "unisex";
  }

  let occasion = null;
  for (const rule of OCCASION_RULES) {
    if (rule.match.test(original)) {
      occasion = rule.key;
      break;
    }
  }

  let style = null;
  for (const rule of STYLE_RULES) {
    if (rule.match.test(original)) {
      style = rule.key;
      break;
    }
  }

  let material = null;
  for (const mat of MATERIAL_PATTERNS) {
    if (mat.match.test(original)) {
      material = mat.key;
      break;
    }
  }

  // Clean semantic query text by removing price constraint phrases so vector focuses on product semantics
  let semanticText = original
    .replace(
      /(?:từ|tu|khoảng|khoang)\s*\d+(?:[.,]\d+)?\s*(?:k|nghìn|ngàn|nghin|ngan|tr|triệu|trieu|đ|d|vnd)?\s*(?:đến|den|tới|toi|-|~)\s*\d+(?:[.,]\d+)?\s*(?:k|nghìn|ngàn|nghin|ngan|tr|triệu|trieu|đ|d|vnd)?/gi,
      " "
    )
    .replace(
      /(?:dưới|duoi|nhỏ hơn|nho hon|tối đa|toi da|không quá|khong qua|trên|tren|lớn hơn|lon hon|tối thiểu|toi thieu|ngân sách|ngan sach|<=|<|>=|>)\s*\d+(?:[.,]\d+)?\s*(?:k|nghìn|ngàn|nghin|ngan|tr|triệu|trieu|đ|d|vnd)?/gi,
      " "
    )
    .replace(/\s+/g, " ")
    .trim();

  // Expand Vietnamese fashion synonyms in semantic text
  for (const item of VIETNAMESE_FASHION_SYNONYMS) {
    if (item.match.test(semanticText)) {
      semanticText = `${semanticText} ${item.canonical}`;
    }
    item.match.lastIndex = 0;
  }
  semanticText = semanticText.replace(/\s+/g, " ").trim();

  return {
    rawQuery: original,
    semanticQuery: semanticText || original,
    noAccentQuery: noAccent,
    extractedFilters: {
      minPrice,
      maxPrice,
      maxPriceExclusive,
      size,
      color,
      category,
      gender,
      occasion,
      style,
      material,
      inStockOnly,
      requestedQuantity,
    },
  };
}

const VIETNAMESE_STOPWORDS = new Set([
  "tim", "kiem", "cho", "toi", "minh", "co", "khong", "nao", "nhung", "cac", "mot", "cai", "chiec",
  "duoi", "tren", "tu", "den", "gia", "khoang", "va", "hoac", "la", "cua", "o", "tai",
  "shop", "cua", "hang", "muon", "mua", "xem", "hoi", "ve", "voi", "loai", "san", "pham",
  "ton", "hien", "dang", "giup", "ho", "vao", "gio", "them", "bo", "xoa", "mac", "di", "du",
  "buoi", "su", "kien", "ngan", "nghin", "trieu", "dong", "vnd", "mau", "nhe", "a", "gi",
  "em", "anh", "chi", "ban", "quy", "khach", "the", "duoc", "nho", "hon", "lon", "toi", "da",
  "thieu", "qua", "tam", "ngan", "sach", "tu", "van", "goi", "y", "phu", "hop", "bo", "do",
  "size", "co", "kich", "mau",
]);

const GENERIC_CATEGORY_TOKENS = new Set(["ao", "quan", "vay", "dam", "do", "trang", "phuc"]);

/**
 * Compute lexical/keyword relevance score [0, 1] for hybrid search
 */
export function computeKeywordScore(queryText, doc) {
  if (!queryText || !doc) return 0;
  const qNorm = toNoAccent(String(queryText).toLowerCase()).trim();
  const titleNorm = toNoAccent(String(doc.title || "").toLowerCase());
  const contentNorm = doc.contentNoAccents || toNoAccent(String(doc.content || "").toLowerCase());

  if (!qNorm) return 0;

  // Exact phrase match in title or content
  let score = 0;
  if (titleNorm.includes(qNorm)) {
    score += 0.65;
  } else if (contentNorm.includes(qNorm)) {
    score += 0.4;
  }

  let expandedQuery = qNorm;
  for (const item of VIETNAMESE_FASHION_SYNONYMS) {
    if (item.match.test(expandedQuery)) {
      expandedQuery += ` ${toNoAccent(item.canonical)}`;
    }
    item.match.lastIndex = 0;
  }

  const tokens = expandedQuery
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !VIETNAMESE_STOPWORDS.has(t));

  if (tokens.length === 0) return Math.min(1, score);

  let titleHits = 0;
  let contentHits = 0;
  for (const token of tokens) {
    if (titleNorm.includes(token)) titleHits++;
    if (contentNorm.includes(token)) contentHits++;
  }

  const titleRatio = titleHits / tokens.length;
  const contentRatio = contentHits / tokens.length;

  if (titleHits > 0) {
    score += titleRatio * 0.55 + contentRatio * 0.35;
  } else if (contentHits >= 2 || (tokens.length === 1 && contentHits === 1)) {
    score += contentRatio * 0.35;
  }
  return Math.min(1, Number(score.toFixed(4)));
}

function scoreOccasionAndStyle(textNorm, occasion, style, material) {
  let bonus = 0;
  let hasPositive = false;
  let hasNegative = false;

  if (occasion) {
    const occNorm = normalizeText(occasion);
    const rule = OCCASION_RULES.find(
      (r) => r.key === occNorm || r.match.test(occasion)
    );
    if (rule) {
      for (const pos of rule.positive) {
        if (textNorm.includes(normalizeText(pos))) {
          bonus += 0.22;
          hasPositive = true;
        }
      }
      for (const neg of rule.negative) {
        if (textNorm.includes(normalizeText(neg))) {
          bonus -= 0.75;
          hasNegative = true;
        }
      }
    }
  }

  if (style) {
    const stNorm = normalizeText(style);
    const rule = STYLE_RULES.find(
      (r) => r.key === stNorm || r.match.test(style)
    );
    if (rule) {
      for (const pos of rule.positive) {
        if (textNorm.includes(normalizeText(pos))) {
          bonus += 0.16;
          hasPositive = true;
        }
      }
      for (const neg of rule.negative) {
        if (textNorm.includes(normalizeText(neg))) {
          bonus -= 0.45;
          hasNegative = true;
        }
      }
    }
  }

  if (material) {
    const matNorm = normalizeText(material);
    if (textNorm.includes(matNorm)) {
      bonus += 0.25;
      hasPositive = true;
    }
  }

  return { bonus, hasPositive, hasNegative };
}

function matchesVariantConstraints(variants = [], totalStock = 0, color = null, size = null, requireInStock = false) {
  if (!color && !size) {
    return !requireInStock || totalStock > 0;
  }
  const activeVariants = Array.isArray(variants) ? variants.filter((v) => v.is_active !== false) : [];
  if (activeVariants.length === 0) {
    return false;
  }
  const targetColor = color ? normalizeText(color) : null;
  const targetSize = size ? String(size).toUpperCase().trim() : null;

  return activeVariants.some((v) => {
    if (requireInStock && Number(v.stock || 0) <= 0) return false;
    if (targetColor) {
      const vc = normalizeText(v.color || "");
      if (!vc || (!vc.includes(targetColor) && !targetColor.includes(vc))) return false;
    }
    if (targetSize) {
      const vs = String(v.size || "").toUpperCase().trim();
      if (!vs || vs !== targetSize) return false;
    }
    return true;
  });
}

export class SemanticSearchService {
  constructor() {
    this.metrics = {
      totalSearches: 0,
      hybridSearches: 0,
      fallbackSearches: 0,
      lastLatencyMs: 0,
      avgLatencyMs: 0,
    };
  }

  _recordLatency(ms) {
    this.metrics.lastLatencyMs = ms;
    const n = this.metrics.totalSearches;
    this.metrics.avgLatencyMs = Number(
      (((this.metrics.avgLatencyMs * Math.max(0, n - 1)) + ms) / Math.max(1, n)).toFixed(2)
    );
  }

  /**
   * Build MongoDB filter query enforcing permissionScope, active state, and exact metadata filters
   */
  buildMetadataFilter(filters = {}, authContext = {}) {
    const mongoFilter = {
      isActive: filters.includeInactive ? { $in: [true, false] } : true,
    };

    // Permission / Tenant scope enforcement
    const userRole = authContext?.role || "guest";
    const userId = authContext?.userId ? String(authContext.userId) : null;
    if (userRole !== "admin") {
      const allowedScopes = ["public"];
      if (userId) {
        allowedScopes.push(`user:${userId}`);
      }
      if (filters.permissionScope) {
        // Never allow non-admin to request a scope outside their allowedScopes
        if (!allowedScopes.includes(filters.permissionScope)) {
          mongoFilter.permissionScope = "__unauthorized_scope__";
        } else {
          mongoFilter.permissionScope = filters.permissionScope;
        }
      } else {
        mongoFilter.permissionScope = { $in: allowedScopes };
      }
    } else if (filters.permissionScope) {
      mongoFilter.permissionScope = filters.permissionScope;
    }

    if (filters.tenantId) {
      mongoFilter.tenantId = filters.tenantId;
    }

    // Source type filtering
    if (filters.sourceType) {
      if (Array.isArray(filters.sourceType)) {
        mongoFilter.sourceType = { $in: filters.sourceType };
      } else {
        mongoFilter.sourceType = filters.sourceType;
      }
    }

    // Exact product metadata filters (price, stock, category, rating)
    if (filters.minPrice !== undefined && filters.minPrice !== null) {
      mongoFilter["metadata.price"] = {
        ...mongoFilter["metadata.price"],
        $gte: Number(filters.minPrice),
      };
    }
    if (filters.maxPrice !== undefined && filters.maxPrice !== null) {
      mongoFilter["metadata.price"] = {
        ...mongoFilter["metadata.price"],
        $lte: Number(filters.maxPrice),
      };
    }
    if (filters.inStock === true) {
      mongoFilter["metadata.inStock"] = true;
    }
    if (filters.categoryId) {
      const catIds = String(filters.categoryId)
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      if (catIds.length === 1) {
        mongoFilter["metadata.categoryId"] = catIds[0];
      } else if (catIds.length > 1) {
        mongoFilter["metadata.categoryId"] = { $in: catIds };
      }
    }
    if (filters.minRating !== undefined && filters.minRating !== null) {
      mongoFilter["metadata.rating"] = { $gte: Number(filters.minRating) };
    }

    return mongoFilter;
  }

  /**
   * Perform Hybrid Semantic Search (Vector + Keyword + Metadata Filter + Re-ranking + Fallback)
   */
  async search(params = {}, authContext = {}) {
    const startTime = Date.now();
    this.metrics.totalSearches++;

    const rawQuery = String(params.query ?? params.keyword ?? params.search ?? "").trim();
    if (!rawQuery) {
      throw new AppError("Vui lòng nhập nội dung tìm kiếm (query)", 400);
    }

    const topK = Math.min(Math.max(Number(params.topK || params.limit || 10), 1), 50);
    const parsedNL = parseNaturalLanguageQuery(rawQuery);

    let explicitCategoryKey = null;
    if (params.category && typeof params.category === "string" && !/^[a-f\d]{24}$/i.test(params.category)) {
      const catParsed = parseNaturalLanguageQuery(params.category);
      explicitCategoryKey = catParsed.extractedFilters.category || normalizeText(params.category).replace(/\s+/g, "_");
    }

    // Merge explicit filters with NL-extracted filters (explicit filters take precedence)
    const effectiveFilters = {
      sourceType: params.sourceType || "product",
      minPrice: params.minPrice ?? parsedNL.extractedFilters.minPrice,
      maxPrice: params.maxPrice ?? parsedNL.extractedFilters.maxPrice,
      maxPriceExclusive: params.maxPriceExclusive ?? parsedNL.extractedFilters.maxPriceExclusive ?? false,
      inStock: params.inStock ?? parsedNL.extractedFilters.inStockOnly,
      categoryId: params.categoryId || (/^[a-f\d]{24}$/i.test(String(params.category || "")) ? params.category : null),
      category: explicitCategoryKey || parsedNL.extractedFilters.category || null,
      gender: params.gender || parsedNL.extractedFilters.gender || null,
      occasion: params.occasion || parsedNL.extractedFilters.occasion || null,
      style: params.style || parsedNL.extractedFilters.style || null,
      material: params.material || parsedNL.extractedFilters.material || null,
      color: params.color || parsedNL.extractedFilters.color || null,
      size: params.size || parsedNL.extractedFilters.size || null,
      minRating: params.minRating ?? params.rating ?? null,
      permissionScope: params.permissionScope || null,
      tenantId: params.tenantId || null,
    };

    // Resolve category slug if provided
    if (params.categorySlug && !effectiveFilters.categoryId) {
      const cat = await Category.findOne({ slug: params.categorySlug }).select("_id").lean();
      if (cat) effectiveFilters.categoryId = String(cat._id);
    }

    const mongoFilter = this.buildMetadataFilter(effectiveFilters, authContext);

    try {
      // 1. Check candidate documents in Vector Storage matching metadata filter
      let candidates = [];
      const engine = (process.env.VECTOR_SEARCH_ENGINE || "mongo_cosine").toLowerCase();

      // Embed query text
      const queryEmbed = await embeddingService.embedText(parsedNL.semanticQuery, {
        allowLocalFallback: true,
      });

      // If provider was unreachable and returned fallback hash vector, immediately fallback to lexical product search
      if (queryEmbed.fallback && effectiveFilters.sourceType === "product") {
        return await this._fallbackProductKeywordSearch(
          parsedNL,
          effectiveFilters,
          topK,
          startTime,
          "embedding_provider_offline_lexical_fallback"
        );
      }

      const activeModel = queryEmbed.model || "openai/text-embedding-3-small";
      const activeDimensions = queryEmbed.dimensions || queryEmbed.vector.length;
      const baseModel = activeModel.includes("/") ? activeModel.split("/").pop() : activeModel;
      const allowedModels = [
        activeModel,
        baseModel,
        `openai/${baseModel}`,
        `openrouter/${baseModel}`,
      ];

      // Enforce dimension and model isolation to prevent mixing vector spaces
      mongoFilter.dimensions = activeDimensions;
      mongoFilter.embeddingModel = { $in: allowedModels };

      if (engine === "atlas") {
        try {
          candidates = await VectorEmbedding.aggregate([
            {
              $vectorSearch: {
                index: process.env.VECTOR_INDEX_NAME || "vector_index",
                path: "embedding",
                queryVector: queryEmbed.vector,
                numCandidates: Math.max(topK * 10, 100),
                limit: topK * 3,
              },
            },
            { $match: mongoFilter },
            {
              $addFields: {
                atlasScore: { $meta: "vectorSearchScore" },
              },
            },
          ]);
        } catch (atlasErr) {
          logger.warn("Atlas $vectorSearch not available, falling back to mongo_cosine", {
            error: atlasErr.message,
          });
          candidates = await VectorEmbedding.find(mongoFilter).lean();
        }
      } else {
        candidates = await VectorEmbedding.find(mongoFilter).lean();
      }

      // If no vector candidates matched (empty index or strict metadata filter), gracefully fallback to lexical keyword search
      if (candidates.length === 0 && effectiveFilters.sourceType === "product") {
        return await this._fallbackProductKeywordSearch(
          parsedNL,
          effectiveFilters,
          topK,
          startTime,
          "no_candidate_vectors_matched"
        );
      }

      // 2. Post-filter by price/category/gender/color/size & compute Hybrid Score (Vector + Keyword + Semantic Context)
      const isLocalModel =
        queryEmbed.model?.includes("local") || Boolean(queryEmbed.fallback);
      const defaultThreshold = isLocalModel
        ? 0.16
        : Number(process.env.VECTOR_MIN_SIMILARITY || 0.28);
      const minScore =
        params.minScore !== undefined ? Number(params.minScore) : defaultThreshold;

      const scoredResults = [];

      for (const doc of candidates) {
        if (doc.sourceType === "product") {
          const docPrice = Number(doc.metadata?.price ?? 0);
          if (
            effectiveFilters.maxPriceExclusive &&
            effectiveFilters.maxPrice !== null &&
            effectiveFilters.maxPrice !== undefined &&
            docPrice >= Number(effectiveFilters.maxPrice)
          ) {
            continue;
          }
          if (
            effectiveFilters.category &&
            !matchesCategoryConstraint(
              effectiveFilters.category,
              doc.metadata?.name || doc.title || "",
              doc.metadata?.categoryName || ""
            )
          ) {
            continue;
          }
          if (
            effectiveFilters.gender &&
            !matchesGenderConstraint(
              effectiveFilters.gender,
              doc.metadata?.name || doc.title || "",
              doc.metadata?.categoryName || ""
            )
          ) {
            continue;
          }
          if (
            Array.isArray(doc.metadata?.variants) &&
            doc.metadata.variants.length > 0 &&
            (effectiveFilters.color || effectiveFilters.size)
          ) {
            if (
              !matchesVariantConstraints(
                doc.metadata.variants,
                Number(doc.metadata?.stock || 0),
                effectiveFilters.color,
                effectiveFilters.size,
                Boolean(effectiveFilters.inStock)
              )
            ) {
              continue;
            }
          } else {
            if (effectiveFilters.color) {
              const targetColor = toNoAccent(effectiveFilters.color).toLowerCase();
              const docColors = (doc.metadata?.colors || []).map((c) =>
                toNoAccent(String(c)).toLowerCase()
              );
              if (
                docColors.length > 0 &&
                !docColors.some((c) => c.includes(targetColor) || targetColor.includes(c))
              ) {
                continue;
              }
            }
            if (effectiveFilters.size) {
              const targetSize = String(effectiveFilters.size).toUpperCase().trim();
              const docSizes = (doc.metadata?.sizes || []).map((s) =>
                String(s).toUpperCase().trim()
              );
              if (docSizes.length > 0 && !docSizes.includes(targetSize)) {
                continue;
              }
            }
          }
        }

        // Compute vector similarity only when dimensions and model family match
        let vectorScore = 0;
        if (typeof doc.atlasScore === "number") {
          vectorScore = doc.atlasScore;
        } else if (
          Array.isArray(doc.embedding) &&
          doc.embedding.length === queryEmbed.vector.length &&
          (!doc.embeddingModel || allowedModels.includes(doc.embeddingModel))
        ) {
          vectorScore = Math.max(0, cosineSimilarity(queryEmbed.vector, doc.embedding));
        }

        const keywordScore = computeKeywordScore(parsedNL.semanticQuery, doc);
        const docTextNorm = normalizeText(`${doc.title || ""} ${doc.metadata?.categoryName || ""} ${doc.content || ""}`);
        const affinity = scoreOccasionAndStyle(
          docTextNorm,
          effectiveFilters.occasion,
          effectiveFilters.style,
          effectiveFilters.material
        );
        if (affinity.hasNegative && !affinity.hasPositive) {
          continue;
        }

        // Hybrid fusion: weighted combination + strong keyword boost when exact concepts match
        const hybridWeightVector = params.vectorWeight ?? (isLocalModel ? 0.55 : 0.72);
        const hybridWeightKeyword = 1 - hybridWeightVector;

        let combinedScore =
          vectorScore * hybridWeightVector + keywordScore * hybridWeightKeyword + affinity.bonus;

        // If both vector and keyword agree, apply synergy bonus
        if (vectorScore >= 0.35 && keywordScore >= 0.35) {
          combinedScore = Math.min(1, combinedScore + 0.08);
        }

        // Small business quality tie-breaker boost for products (stock + rating)
        if (doc.sourceType === "product" && doc.metadata) {
          if (doc.metadata.inStock) combinedScore += 0.015;
          if (doc.metadata.rating >= 4.5) combinedScore += 0.01;
        }

        combinedScore = Number(Math.max(0, Math.min(1, combinedScore)).toFixed(4));

        const hasExplicitMinScore = params.minScore !== undefined;
        const isQualified = hasExplicitMinScore
          ? combinedScore >= minScore
          : (keywordScore >= 0.2 && combinedScore >= minScore) ||
            (keywordScore === 0 && vectorScore >= 0.50) ||
            keywordScore >= 0.45 ||
            affinity.hasPositive;

        if (isQualified) {
          scoredResults.push({
            sourceId: doc.sourceId,
            sourceType: doc.sourceType,
            title: doc.title,
            content: doc.content,
            score: combinedScore,
            vectorScore: Number(vectorScore.toFixed(4)),
            keywordScore: Number(keywordScore.toFixed(4)),
            metadata: doc.metadata || {},
            permissionScope: doc.permissionScope,
            updatedAt: doc.updatedAt,
          });
        }
      }

      // 3. Re-rank by combined score descending
      scoredResults.sort((a, b) => b.score - a.score);
      const topResults = scoredResults.slice(0, topK);

      this.metrics.hybridSearches++;
      const latencyMs = Date.now() - startTime;
      this._recordLatency(latencyMs);

      return {
        query: rawQuery,
        semanticQuery: parsedNL.semanticQuery,
        appliedFilters: effectiveFilters,
        searchMode: "hybrid_vector",
        model: queryEmbed.model,
        fallback: false,
        totalCandidates: candidates.length,
        totalMatched: scoredResults.length,
        latencyMs,
        results: topResults,
      };
    } catch (error) {
      logger.error("SemanticSearchService error, executing keyword fallback:", error);
      if (effectiveFilters.sourceType === "product") {
        return await this._fallbackProductKeywordSearch(
          parsedNL,
          effectiveFilters,
          topK,
          startTime,
          error.message
        );
      }
      throw error;
    }
  }

  /**
   * Fallback keyword + semantic constraint search directly on MongoDB Product collection when Vector Search is unavailable
   */
  async _fallbackProductKeywordSearch(parsedNL, effectiveFilters, topK, startTime, reason) {
    this.metrics.fallbackSearches++;
    const query = { is_active: true };

    if (effectiveFilters.permissionScope && effectiveFilters.permissionScope !== "public") {
      return {
        query: parsedNL.rawQuery,
        semanticQuery: parsedNL.semanticQuery,
        appliedFilters: effectiveFilters,
        searchMode: "keyword_fallback",
        fallback: true,
        fallbackReason: reason,
        totalCandidates: 0,
        totalMatched: 0,
        latencyMs: Date.now() - startTime,
        results: [],
      };
    }

    if (effectiveFilters.minPrice !== null && effectiveFilters.minPrice !== undefined) {
      query.new_price = { ...query.new_price, $gte: Number(effectiveFilters.minPrice) };
    }
    if (effectiveFilters.maxPrice !== null && effectiveFilters.maxPrice !== undefined) {
      query.new_price = { ...query.new_price, $lte: Number(effectiveFilters.maxPrice) };
    }
    if (effectiveFilters.categoryId) {
      query.category_id = effectiveFilters.categoryId;
    }

    const rawProducts = await Product.find(query)
      .limit(100)
      .populate("variants")
      .populate("category_id", "name")
      .lean();

    // If mock populate() didn't hydrate variants/category_id, resolve from ProductVariant model when needed
    const needsVariantLookup = rawProducts.some((p) => !Array.isArray(p.variants));
    let variantMap = new Map();
    const VariantModel = mongoose.models?.product_variants;
    if (needsVariantLookup && rawProducts.length > 0 && typeof VariantModel?.find === "function") {
      try {
        const allVars = await VariantModel.find({
          product_id: { $in: rawProducts.map((p) => p._id) },
        }).lean();
        if (Array.isArray(allVars)) {
          for (const v of allVars) {
            const k = String(v.product_id);
            if (!variantMap.has(k)) variantMap.set(k, []);
            variantMap.get(k).push(v);
          }
        }
      } catch {
        // Ignore if mocked
      }
    }

    const pricedProducts = await pricingService
      .resolvePricesForProducts(rawProducts)
      .catch(() => rawProducts);

    // Meaningful query tokens (excluding stopwords & generic category words if specific signals exist)
    const rawNorm = normalizeText(parsedNL.rawQuery);
    const expandedTokens = normalizeText(parsedNL.semanticQuery)
      .replace(/[^\p{L}\p{N}\s]/gu, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 2 && !VIETNAMESE_STOPWORDS.has(w));
    const specificRawTokens = rawNorm
      .replace(/[^\p{L}\p{N}\s]/gu, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 2 && !VIETNAMESE_STOPWORDS.has(w) && !GENERIC_CATEGORY_TOKENS.has(w));

    const hasSpecificIntent = Boolean(
      specificRawTokens.length > 0 ||
      effectiveFilters.occasion ||
      effectiveFilters.style ||
      effectiveFilters.material
    );
    const hasFilterOnlyIntent = Boolean(
      effectiveFilters.category ||
      effectiveFilters.minPrice !== null ||
      effectiveFilters.maxPrice !== null ||
      effectiveFilters.color ||
      effectiveFilters.size ||
      effectiveFilters.gender
    );

    const scoredCandidates = [];

    for (const p of pricedProducts) {
      const variants = Array.isArray(p.variants)
        ? p.variants
        : variantMap.get(String(p._id)) || [];
      const totalStock =
        variants.length > 0
          ? variants.reduce((s, v) => s + Number(v.stock || 0), 0)
          : Number(p.stock || 0);

      const effectivePrice = Number(p.finalPrice ?? p.new_price ?? p.price ?? 0);
      const categoryName = p.category_id?.name || "Thời trang";

      // 1. Hard backend constraints
      if (effectiveFilters.minPrice !== null && effectiveFilters.minPrice !== undefined) {
        if (effectivePrice < Number(effectiveFilters.minPrice)) continue;
      }
      if (effectiveFilters.maxPrice !== null && effectiveFilters.maxPrice !== undefined) {
        const limit = Number(effectiveFilters.maxPrice);
        if (effectiveFilters.maxPriceExclusive ? effectivePrice >= limit : effectivePrice > limit) {
          continue;
        }
      }
      if (effectiveFilters.inStock === true && totalStock <= 0) {
        continue;
      }
      if (
        effectiveFilters.category &&
        !matchesCategoryConstraint(effectiveFilters.category, p.name || "", categoryName)
      ) {
        continue;
      }
      if (
        effectiveFilters.gender &&
        !matchesGenderConstraint(effectiveFilters.gender, p.name || "", categoryName)
      ) {
        continue;
      }
      if (
        (effectiveFilters.color || effectiveFilters.size) &&
        !matchesVariantConstraints(
          variants,
          totalStock,
          effectiveFilters.color,
          effectiveFilters.size,
          Boolean(effectiveFilters.inStock)
        )
      ) {
        continue;
      }

      // 2. Semantic + Lexical relevance scoring
      const cleanDesc = String(p.description || "")
        .replace(/<[^>]*>/g, " ")
        .replace(/\s+/g, " ")
        .trim();
      const titleNorm = normalizeText(p.name || "");
      const catNorm = normalizeText(categoryName);
      const fullNorm = normalizeText(`${p.name || ""} ${categoryName} ${cleanDesc}`);

      let score = 0;

      // Exact phrase / product name match (strip leading verbs like "thêm", "tìm", "mua")
      const cleanPhrase = rawNorm
        .replace(/^(?:them|tim|mua|xem|lay|cho|bo|xoa)\s+/i, "")
        .replace(/\s+(?:vao\s+gio(?:\s+hang)?|giup\s+toi|giup\s+minh|giup|ho|nhe|a)\s*$/i, "")
        .trim();
      if (cleanPhrase && cleanPhrase.length >= 3) {
        if (titleNorm === cleanPhrase) {
          score += 1.0;
        } else if (titleNorm.includes(cleanPhrase) || (titleNorm.length >= 4 && cleanPhrase.includes(titleNorm))) {
          score += 0.78;
        }
      }

      // Specific token overlap (excluding generic "ao"/"quan" when specific modifiers exist)
      const tokensToCheck = specificRawTokens.length > 0 ? specificRawTokens : expandedTokens;
      let tokenHits = 0;
      for (const tok of tokensToCheck) {
        if (titleNorm.includes(tok)) {
          score += 0.32;
          tokenHits++;
        } else if (catNorm.includes(tok)) {
          score += 0.2;
          tokenHits++;
        } else if (fullNorm.includes(tok)) {
          score += 0.14;
          tokenHits++;
        }
      }

      // Occasion, style, material affinity & negative mismatch filtering
      const affinity = scoreOccasionAndStyle(
        fullNorm,
        effectiveFilters.occasion,
        effectiveFilters.style,
        effectiveFilters.material
      );
      if (affinity.hasNegative && !affinity.hasPositive) {
        continue;
      }
      score += affinity.bonus;

      // Require genuine relevance when query has specific keywords/occasions/styles
      if (hasSpecificIntent && score <= 0.05) {
        continue;
      }
      // If query is purely filter-based (e.g. "Tìm áo dưới 200 ngàn" or "Tìm áo màu đen size M")
      if (!hasSpecificIntent && hasFilterOnlyIntent) {
        score = Math.max(score, 0.55);
      }

      // Small business quality tie-breakers
      if (totalStock > 0) score += 0.02;
      if (Number(p.rating || 0) >= 4.5) score += 0.015;
      if (Number(p.sold || 0) > 0) score += Math.min(0.02, Number(p.sold) * 0.0002);

      const finalScore = Number(Math.max(0, Math.min(1, score)).toFixed(4));
      if (finalScore <= 0.1 && hasSpecificIntent && !hasFilterOnlyIntent) {
        continue;
      }

      const activeVars = variants.filter((v) => v.is_active !== false);
      const inStockVars = activeVars.filter((v) => Number(v.stock || 0) > 0);
      const colorSource = inStockVars.length > 0 ? inStockVars : activeVars;

      scoredCandidates.push({
        sourceId: String(p._id),
        sourceType: "product",
        title: p.name,
        content: `${p.name}. Danh mục: ${categoryName}. ${cleanDesc}`.trim(),
        score: finalScore,
        vectorScore: 0,
        keywordScore: finalScore,
        metadata: {
          productId: String(p._id),
          name: p.name,
          slug: p.slug,
          categoryId: String(p.category_id?._id || p.category_id || ""),
          categoryName,
          description: cleanDesc.slice(0, 260),
          price: effectivePrice,
          oldPrice: Number(p.old_price ?? effectivePrice),
          stock: totalStock,
          inStock: totalStock > 0,
          colors: [...new Set(colorSource.map((v) => v.color).filter(Boolean))],
          sizes: [...new Set(colorSource.map((v) => v.size).filter(Boolean))],
          variants: activeVars.map((v) => ({
            variant_id: String(v._id || ""),
            color: v.color,
            size: v.size,
            stock: Number(v.stock || 0),
          })),
          rating: Number(p.rating || 0),
          sold: Number(p.sold || 0),
          image: p.displayProduct?.[0] || activeVars[0]?.image_url || "",
        },
        permissionScope: "public",
      });
    }

    scoredCandidates.sort((a, b) => b.score - a.score);
    const results = scoredCandidates.slice(0, topK);

    const latencyMs = Date.now() - startTime;
    this._recordLatency(latencyMs);

    return {
      query: parsedNL.rawQuery,
      semanticQuery: parsedNL.semanticQuery,
      appliedFilters: effectiveFilters,
      searchMode: "keyword_fallback",
      fallback: true,
      fallbackReason: reason,
      totalCandidates: rawProducts.length,
      totalMatched: scoredCandidates.length,
      latencyMs,
      results,
    };
  }

  getMetrics() {
    return { ...this.metrics };
  }
}

const semanticSearchService = new SemanticSearchService();
export default semanticSearchService;
