/**
 * Output guard applied before sending AI responses to Admin or Customer UI.
 * Prevents foreign-script leaks (CJK/Cyrillic/Arabic), internal tool/DB leaks,
 * and unverified self-assertions.
 */

const FOREIGN_SCRIPT_REGEX = /[\u4e00-\u9fff\u3400-\u4dbf\u0400-\u04ff\u0600-\u06ff\u3040-\u30ff\uac00-\ud7af]+/g;

const INTERNAL_TOOL_REGEX =
  /\b(get_inventory_summary|get_revenue_summary|get_low_stock_products|get_order_statistics|get_top_selling_products|get_slow_moving_products|get_customer_statistics|get_profit_summary|search_admin_products|prepare_voucher|prepare_campaign|prepare_promotion|prepare_product_description|prepare_banner_publication|TOOL_RESULTS|SEMANTIC_PLAN|product_variants|admin_ai_audit_logs|stock_movements)\b/gi;

const UNVERIFIED_CLAIM_REGEX = /(?:,?\s*(?:cam kết|đảm bảo|tuyệt đối)?\s*không có số liệu bịa đặt|tuyệt đối không bịa đặt)/gi;

export function sanitizeAndValidateAiOutput(text, { allowForeignScript = false } = {}) {
  let cleaned = String(text || "");
  const flags = [];

  if (!allowForeignScript && FOREIGN_SCRIPT_REGEX.test(cleaned)) {
    flags.push("FOREIGN_SCRIPT_STRIPPED");
    cleaned = cleaned.replace(FOREIGN_SCRIPT_REGEX, "").replace(/\s{2,}/g, " ").trim();
  }

  if (INTERNAL_TOOL_REGEX.test(cleaned)) {
    flags.push("INTERNAL_TOOL_REDACTED");
    cleaned = cleaned.replace(INTERNAL_TOOL_REGEX, "dữ liệu hệ thống");
  }

  if (UNVERIFIED_CLAIM_REGEX.test(cleaned)) {
    flags.push("UNVERIFIED_CLAIM_STRIPPED");
    cleaned = cleaned.replace(UNVERIFIED_CLAIM_REGEX, "").replace(/\s{2,}/g, " ").trim();
  }

  return {
    text: cleaned,
    modified: flags.length > 0,
    flags,
  };
}
