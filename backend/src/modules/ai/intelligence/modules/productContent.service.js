import slugify from "slugify";
import { Product } from "../../../products/product.model.js";
import Category from "../../../categories/category.model.js";
import providerRegistry from "../../providers/ProviderRegistry.js";
import { PROVIDER_STATUS } from "../../providers/BaseAIProvider.js";
import {
  callStructuredAi,
  logIntelligenceActivity,
  wrapUntrustedBlock,
} from "../aiCore.service.js";

function tokenize(text) {
  return new Set(
    String(text || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d")
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((t) => t.length > 2)
  );
}

function jaccardSimilarity(setA, setB) {
  if (!setA.size || !setB.size) return 0;
  let inter = 0;
  for (const token of setA) {
    if (setB.has(token)) inter += 1;
  }
  const union = setA.size + setB.size - inter;
  return union > 0 ? inter / union : 0;
}

async function analyzeImageIfAvailable(imageUrl) {
  if (!imageUrl) return { used: false, observations: [] };
  const candidates = ["openrouter", "gemini", "openai"];
  for (const id of candidates) {
    const provider = providerRegistry.getProvider(id);
    if (!provider || typeof provider.analyzeVision !== "function") continue;
    const status = await provider.getStatus().catch(() => PROVIDER_STATUS.NOT_CONFIGURED);
    if (![PROVIDER_STATUS.CONNECTED, PROVIDER_STATUS.CONFIGURED_UNVERIFIED].includes(status)) {
      continue;
    }
    try {
      const vision = await provider.analyzeVision({
        imageUrls: [imageUrl],
        imageUrl,
        prompt:
          "Describe ONLY visually observable fashion garment traits from this photo in Vietnamese: garment type, silhouette/cut, visible colors, pattern, neckline/sleeves, visible details. NEVER guess fabric composition, brand, or price if not clearly printed/visible. Return concise bullet points.",
      });
      const text = String(vision?.message || vision?.analysis || "").trim();
      if (text) {
        const lines = text
          .split(/\r?\n/)
          .map((l) => l.replace(/^[-*•\d.)\s]+/, "").trim())
          .filter(Boolean)
          .slice(0, 8);
        return { used: true, provider: id, observations: lines, raw: text };
      }
    } catch {
      // Fallback to next vision-capable provider
    }
  }
  return { used: false, observations: [] };
}

async function checkContentDuplication({ name, description, slug }) {
  const existingProducts = await Product.find({})
    .select("_id name slug shortDescription description")
    .limit(200)
    .lean();

  const targetTokens = tokenize(`${name} ${description}`);
  const similar = [];
  let exactSlugConflict = false;

  for (const p of existingProducts) {
    if (slug && p.slug === slug) exactSlugConflict = true;
    const score = jaccardSimilarity(
      targetTokens,
      tokenize(`${p.name} ${p.shortDescription || ""} ${p.description || ""}`)
    );
    if (score >= 0.35 || (name && p.name && p.name.toLowerCase() === name.toLowerCase())) {
      similar.push({
        productId: String(p._id),
        name: p.name,
        slug: p.slug,
        similarityPercent: Math.round(score * 100),
      });
    }
  }

  similar.sort((a, b) => b.similarityPercent - a.similarityPercent);
  const maxSim = similar[0]?.similarityPercent || 0;
  return {
    duplicateRisk: exactSlugConflict || maxSim >= 70 ? "high" : maxSim >= 40 ? "medium" : "low",
    exactSlugConflict,
    highestSimilarityPercent: maxSim,
    similarProducts: similar.slice(0, 5),
    checkedAgainstCount: existingProducts.length,
  };
}

function buildSlug(name) {
  return slugify(String(name || "san-pham"), {
    lower: true,
    strict: true,
    locale: "vi",
  });
}

/**
 * Module 1: AI Product Content Generator & SEO Optimizer
 */
export async function generateProductContent({
  name = "",
  material = "",
  color = "",
  size = "",
  brand = "",
  price = null,
  notes = "",
  imageUrl = "",
  regenerateField = null,
  existingDraft = null,
  provider = "auto",
  authContext = {},
}) {
  const categories = await Category.find({}).select("_id name slug").lean();
  const visionResult = await analyzeImageIfAvailable(imageUrl);

  const safeInput = {
    name: wrapUntrustedBlock("name", name, 200),
    material: wrapUntrustedBlock("material", material, 200),
    color: wrapUntrustedBlock("color", color, 120),
    size: wrapUntrustedBlock("size", size, 120),
    brand: wrapUntrustedBlock("brand", brand, 120),
    notes: wrapUntrustedBlock("notes", notes, 1000),
  };

  const systemPrompt = [
    "Bạn là chuyên gia biên tập nội dung & SEO cho nền tảng thương mại điện tử thời trang Atelier Vérité / 404Studio.",
    "QUY TẮC CHỐNG BỊA ĐẶT (BẮT BUỘC): TUYỆT ĐỐI KHÔNG tự suy đoán chất liệu, thương hiệu, xuất xứ hay thông số kỹ thuật nếu không có trong dữ liệu đầu vào hoặc không quan sát được từ ảnh.",
    "Trả về DUY NHẤT 1 JSON object hợp lệ (không bọc text ngoài JSON) với schema:",
    JSON.stringify({
      name: "Tên sản phẩm chuyên nghiệp bằng tiếng Việt",
      shortDescription: "Mô tả ngắn 1-2 câu súc tích",
      description: "Mô tả chi tiết chuẩn Markdown (chỉ nêu đặc điểm có căn cứ)",
      highlights: ["Đặc điểm nổi bật 1", "Đặc điểm nổi bật 2"],
      tags: ["tag1", "tag2"],
      suggestedCategorySlug: "slug danh mục phù hợp nhất từ danh sách categories",
      seoTitle: "Tiêu đề SEO <= 60 ký tự",
      metaDescription: "Meta description <= 155 ký tự",
      seoKeywords: ["từ khóa 1", "từ khóa 2"],
      searchKeywords: ["từ khóa tìm kiếm khách hàng 1", "từ khóa 2"],
      slug: "url-slug-khong-dau",
      style: "minimalist | classic | luxury | streetwear | casual | office",
      occasion: ["Công sở", "Dạo phố"],
      season: ["Thu - Đông"],
      normalizedColor: "Tên màu chuẩn hóa từ ảnh/đầu vào (để rỗng nếu không rõ)",
      suggestedBrand: "Chỉ điền nếu thương hiệu có trong đầu vào hoặc thấy rõ trên ảnh, nếu không để chuỗi rỗng",
      observedFeatures: ["Đặc điểm quan sát từ ảnh hoặc đầu vào"],
    }),
  ].join("\n");

  const userPrompt = [
    regenerateField
      ? `CHỈ TẠO LẠI trường "${regenerateField}" với góc tiếp cận mới mẻ, giữ nguyên tính trung thực với dữ liệu gốc. Bản nháp hiện tại: ${JSON.stringify(existingDraft || {})}`
      : "Tạo đầy đủ nội dung sản phẩm & SEO từ dữ liệu dưới đây.",
    `DANH MỤC HIỆN CÓ TRONG DB: ${JSON.stringify(categories.map((c) => ({ id: String(c._id), name: c.name, slug: c.slug })))}`,
    `DỮ LIỆU ĐẦU VÀO:\n- Tên: ${safeInput.name.block}\n- Chất liệu: ${safeInput.material.block}\n- Màu sắc: ${safeInput.color.block}\n- Kích thước: ${safeInput.size.block}\n- Thương hiệu: ${safeInput.brand.block}\n- Giá: ${price ? `${Number(price).toLocaleString("vi-VN")} VND` : "Chưa cung cấp"}\n- Ghi chú thêm: ${safeInput.notes.block}`,
    visionResult.used
      ? `QUAN SÁT TỪ VISION AI:\n${visionResult.observations.map((o) => `- ${o}`).join("\n")}`
      : "QUAN SÁT TỪ VISION AI: Không có ảnh hoặc provider chưa hỗ trợ Vision.",
  ].join("\n\n");

  const aiRes = await callStructuredAi({
    systemPrompt,
    userPrompt,
    mode: "marketing",
    requestedProvider: provider,
    authContext,
  });

  const parsed = aiRes.parsed && typeof aiRes.parsed === "object" ? aiRes.parsed : null;

  // Deterministic safe baseline built strictly from verified inputs (never hallucinating)
  const nameHasColor =
    Boolean(color) && String(name || "").toLowerCase().includes(String(color).toLowerCase());
  const nameHasBrand =
    Boolean(brand) && String(name || "").toLowerCase().includes(String(brand).toLowerCase());
  const fallbackName =
    [nameHasBrand ? "" : brand, name, nameHasColor ? "" : color].filter(Boolean).join(" ").trim() ||
    "Thiết kế thời trang mới";
  const observed = [
    ...visionResult.observations,
    ...(material ? [`Chất liệu: ${material}`] : []),
    ...(color ? [`Màu sắc: ${color}`] : []),
    ...(size ? [`Kích thước: ${size}`] : []),
    ...(brand ? [`Thương hiệu: ${brand}`] : []),
  ];

  const merged = {
    name: parsed?.name || existingDraft?.name || fallbackName,
    shortDescription:
      parsed?.shortDescription ||
      existingDraft?.shortDescription ||
      `${fallbackName}${material ? ` chất liệu ${material}` : ""}${color ? `, sắc độ ${color}` : ""}.`,
    description:
      parsed?.description ||
      existingDraft?.description ||
      [
        `### ${fallbackName}`,
        notes ? `\n${notes}` : "",
        observed.length ? `\n**Thông tin ghi nhận:**\n${observed.map((o) => `- ${o}`).join("\n")}` : "",
      ]
        .filter(Boolean)
        .join("\n"),
    highlights:
      Array.isArray(parsed?.highlights) && parsed.highlights.length
        ? parsed.highlights.slice(0, 8)
        : observed.length
          ? observed.slice(0, 6)
          : ["Thiết kế tinh giản, dễ phối đồ hằng ngày"],
    tags:
      Array.isArray(parsed?.tags) && parsed.tags.length
        ? parsed.tags.slice(0, 10)
        : [color, material, brand].filter(Boolean).map((s) => s.toLowerCase()),
    seoTitle: String(parsed?.seoTitle || `${parsed?.name || fallbackName} | Atelier Vérité`).slice(0, 65),
    metaDescription: String(
      parsed?.metaDescription ||
        `${parsed?.shortDescription || fallbackName}. Khám phá thiết kế chính hãng tại Atelier Vérité.`
    ).slice(0, 160),
    seoKeywords:
      Array.isArray(parsed?.seoKeywords) && parsed.seoKeywords.length
        ? parsed.seoKeywords.slice(0, 10)
        : [parsed?.name || fallbackName, color, material].filter(Boolean),
    searchKeywords:
      Array.isArray(parsed?.searchKeywords) && parsed.searchKeywords.length
        ? parsed.searchKeywords.slice(0, 12)
        : [parsed?.name || fallbackName, color, material, brand].filter(Boolean),
    style: parsed?.style || "",
    occasion: Array.isArray(parsed?.occasion) ? parsed.occasion.slice(0, 6) : [],
    season: Array.isArray(parsed?.season) ? parsed.season.slice(0, 4) : [],
    normalizedColor: parsed?.normalizedColor || color || "",
    suggestedBrand: parsed?.suggestedBrand || brand || "",
    slug: buildSlug(parsed?.slug || parsed?.name || fallbackName),
    observedFeatures:
      Array.isArray(parsed?.observedFeatures) && parsed.observedFeatures.length
        ? parsed.observedFeatures
        : observed,
  };

  // If regenerating only a single field, preserve all other fields from existingDraft
  const finalContent =
    regenerateField && existingDraft
      ? {
          ...existingDraft,
          [regenerateField]: merged[regenerateField],
        }
      : merged;

  const matchedCat =
    categories.find((c) => c.slug === parsed?.suggestedCategorySlug) ||
    categories.find((c) =>
      String(finalContent.name || "")
        .toLowerCase()
        .includes(String(c.name || "").toLowerCase())
    ) ||
    categories[0] ||
    null;

  const duplicateCheck = await checkContentDuplication({
    name: finalContent.name,
    description: finalContent.description,
    slug: finalContent.slug,
  });

  const output = {
    ...finalContent,
    suggestedCategory: matchedCat
      ? { _id: String(matchedCat._id), name: matchedCat.name, slug: matchedCat.slug }
      : null,
    availableCategories: categories.map((c) => ({
      _id: String(c._id),
      name: c.name,
      slug: c.slug,
    })),
    visionUsed: visionResult.used,
    duplicateCheck,
    aiEnhanced: Boolean(aiRes.ok && parsed),
    provider: aiRes.provider,
    model: aiRes.model,
    warning: aiRes.ok ? null : `AI provider tạm gián đoạn (${aiRes.error}); đã tạo bản nháp an toàn từ dữ liệu đầu vào.`,
  };

  await logIntelligenceActivity({
    module: "product_content",
    adminId: authContext.userId,
    adminEmail: authContext.email,
    adminRole: authContext.role,
    targetType: "ProductDraft",
    summary: `Tạo nội dung sản phẩm "${output.name}" (trùng lặp: ${duplicateCheck.duplicateRisk})`,
    payload: { name: output.name, slug: output.slug, regenerateField, duplicateRisk: duplicateCheck.duplicateRisk },
    provider: aiRes.provider,
    model: aiRes.model,
    confidence: aiRes.ok ? "high" : "low",
    riskLevel: duplicateCheck.duplicateRisk === "high" ? "Medium" : "None",
  });

  return output;
}
