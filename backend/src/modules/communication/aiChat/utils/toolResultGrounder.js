/**
 * Deterministic grounding verifier/enricher for Customer Stylist final answers.
 * If the LLM returns an intro-only reply (e.g. "Dưới đây là thông tin giá bán...")
 * that omits key numbers/facts returned by structured tools, this helper appends
 * the exact grounded facts from the tool results without fabricating anything.
 */

export function ensureToolResultGrounding({ finalResponse = "", toolExecutions = [], userQuestion = "" } = {}) {
  const text = String(finalResponse || "").trim();
  if (!Array.isArray(toolExecutions) || toolExecutions.length === 0) {
    return { text, groundedFallbackApplied: false, reasons: [] };
  }

  const additions = [];
  const reasons = [];

  for (const exec of toolExecutions) {
    const name = exec?.name;
    const res = exec?.result;
    if (!res || typeof res !== "object" || res.success === false) continue;

    if (name === "get_product_price" && res.price_formatted) {
      const priceNumStr = String(res.price_number || "");
      const hasPrice =
        text.includes(res.price_formatted) ||
        (priceNumStr && text.replace(/[.,]/g, "").includes(priceNumStr));
      if (!hasPrice) {
        const saleNote = res.is_sale
          ? ` (giá gốc ${res.old_price_formatted}, đang ưu đãi ${res.discount_percent}%)`
          : " (hiện không có chương trình giảm giá, áp dụng giá gốc hiện hành)";
        additions.push(`Sản phẩm **${res.product_name}** hiện có giá bán **${res.price_formatted}**${saleNote}.`);
        reasons.push("GROUNDED_PRICE_APPENDED");
      }
    }

    if (name === "get_product_details" && res.name) {
      const asksStock = /(?:còn hàng|hết hàng|còn size|tồn kho|còn không|đặt không)/i.test(userQuestion);
      const hasStockMention = /(?:còn hàng|hết hàng|tạm hết|size\s+[a-z0-9]+)/i.test(text);
      if (asksStock && !hasStockMention) {
        const variants = Array.isArray(res.variants) ? res.variants : [];
        const inStockSizes = [];
        for (const v of variants) {
          if (Array.isArray(v.sizes)) {
            for (const s of v.sizes) {
              if (Number(s.stock || 0) > 0 && s.size) inStockSizes.push(String(s.size).toUpperCase());
            }
          } else if (Number(v.stock || 0) > 0 && v.size) {
            inStockSizes.push(String(v.size).toUpperCase());
          }
        }
        const uniqueInStock = [...new Set(inStockSizes)];
        if (uniqueInStock.length > 0) {
          additions.push(`Sản phẩm **${res.name}** hiện **còn hàng** (các size: **${uniqueInStock.join(", ")}**).`);
        } else {
          additions.push(`Sản phẩm **${res.name}** hiện **đang tạm hết hàng** (tồn kho: 0).`);
        }
        reasons.push("GROUNDED_STOCK_APPENDED");
      }
    }

    if (name === "get_vouchers") {
      const list = Array.isArray(res) ? res : Array.isArray(res.vouchers) ? res.vouchers : [];
      if (list.length > 0) {
        const hasAnyCode = list.some((v) => v?.code && text.toUpperCase().includes(String(v.code).toUpperCase()));
        if (!hasAnyCode) {
          const lines = list
            .slice(0, 5)
            .map((v) => `- Mã **${v.code}**: ${v.discount || v.description || "Ưu đãi"} (${v.min_order || ""})`.trim());
          additions.push(`Các mã ưu đãi hiện đang áp dụng:\n${lines.join("\n")}`);
          reasons.push("GROUNDED_VOUCHERS_APPENDED");
        }
      }
    }
  }

  if (additions.length === 0) {
    return { text, groundedFallbackApplied: false, reasons: [] };
  }

  const base = text.replace(/[:\s]+$/, "");
  const merged = base ? `${base}:\n${additions.join("\n")}` : additions.join("\n");
  return { text: merged, groundedFallbackApplied: true, reasons };
}
