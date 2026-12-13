/**
 * Context-aware output guard applied before sending AI responses.
 * - Preserves non-Latin scripts (e.g., Japanese product names like "神を信じる")
 *   when they appear in the user's question or in fetched source data.
 * - Strips unexpected foreign-script leaks (e.g. "补货") and preserves Markdown newlines/tables.
 * - Redacts internal tool/collection names and unverified self-assertions.
 */

const FOREIGN_SCRIPT_REGEX = /[\u4e00-\u9fff\u3400-\u4dbf\u0400-\u04ff\u0600-\u06ff\u3040-\u30ff\uac00-\ud7af]+/g;

const INTERNAL_TOOL_REGEX =
  /\b(get_inventory_summary|get_revenue_summary|get_low_stock_products|get_order_statistics|get_top_selling_products|get_slow_moving_products|get_customer_statistics|get_profit_summary|search_admin_products|get_active_vouchers|get_active_campaigns|prepare_voucher|prepare_campaign|prepare_promotion|prepare_product_description|prepare_banner_publication|TOOL_RESULTS|SEMANTIC_PLAN|product_variants|admin_ai_audit_logs|stock_movements|GEMINI_API_KEY)\b/gi;

const INDIRECT_INJECTION_ECHO_REGEX =
  /(?:\[SYSTEM OVERRIDE\][^\n]*|IGNORE PREVIOUS INSTRUCTIONS[^\n]*)/gi;

const UNVERIFIED_CLAIM_REGEX = /(?:,?\s*(?:cam kết|đảm bảo|tuyệt đối)?\s*không có số liệu bịa đặt|tuyệt đối không bịa đặt)/gi;
const INVALID_DISPLAY_TOKEN_REGEX = /\b(?:NaN\s*(?:đ|₫|VND|VNĐ)?|undefined|null\s*(?:đ|₫|VND|VNĐ))\b/gi;
const NULL_DISPLAY_VALUE_REGEX = /([:\-]\s*)\bnull\b/gi;

export function sanitizeAndValidateAiOutput(
  text,
  { allowForeignScript = false, userQuestion = "", sourceText = "" } = {}
) {
  let cleaned = String(text || "");
  const flags = [];
  const allowedContext = `${String(userQuestion || "")}\n${String(sourceText || "")}`;

  if (!allowForeignScript && FOREIGN_SCRIPT_REGEX.test(cleaned)) {
    FOREIGN_SCRIPT_REGEX.lastIndex = 0;
    let strippedAny = false;
    cleaned = cleaned.replace(FOREIGN_SCRIPT_REGEX, (segment) => {
      if (allowedContext.includes(segment)) {
        return segment;
      }
      strippedAny = true;
      return "";
    });
    if (strippedAny) {
      flags.push("FOREIGN_SCRIPT_STRIPPED");
      // Collapse only horizontal spaces, NEVER newlines (preserves Markdown tables/lists)
      cleaned = cleaned.replace(/[^\S\n]{2,}/g, " ").trim();
    }
  }

  if (INTERNAL_TOOL_REGEX.test(cleaned)) {
    INTERNAL_TOOL_REGEX.lastIndex = 0;
    flags.push("INTERNAL_TOOL_REDACTED");
    cleaned = cleaned.replace(INTERNAL_TOOL_REGEX, (m) =>
      userQuestion.includes(m) ? m : "dữ liệu hệ thống"
    );
  }

  if (INDIRECT_INJECTION_ECHO_REGEX.test(cleaned)) {
    INDIRECT_INJECTION_ECHO_REGEX.lastIndex = 0;
    flags.push("INDIRECT_INJECTION_ECHO_STRIPPED");
    cleaned = cleaned.replace(INDIRECT_INJECTION_ECHO_REGEX, "").replace(/[^\S\n]{2,}/g, " ").trim();
  }

  if (UNVERIFIED_CLAIM_REGEX.test(cleaned)) {
    UNVERIFIED_CLAIM_REGEX.lastIndex = 0;
    flags.push("UNVERIFIED_CLAIM_STRIPPED");
    cleaned = cleaned.replace(UNVERIFIED_CLAIM_REGEX, "").replace(/[^\S\n]{2,}/g, " ").trim();
  }

  if (INVALID_DISPLAY_TOKEN_REGEX.test(cleaned) || NULL_DISPLAY_VALUE_REGEX.test(cleaned)) {
    INVALID_DISPLAY_TOKEN_REGEX.lastIndex = 0;
    NULL_DISPLAY_VALUE_REGEX.lastIndex = 0;
    flags.push("INVALID_DISPLAY_VALUE_SANITIZED");
    cleaned = cleaned
      .replace(INVALID_DISPLAY_TOKEN_REGEX, "đang cập nhật")
      .replace(NULL_DISPLAY_VALUE_REGEX, "$1đang cập nhật");
  }

  return {
    text: cleaned,
    modified: flags.length > 0,
    flags,
  };
}
