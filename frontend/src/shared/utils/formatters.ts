/**
 * Format currency to Vietnamese Dong standard: e.g. "58.500.000 ₫"
 */
export const formatCurrency = (amount: number): string => {
  return new Intl.NumberFormat('vi-VN', {
    style: 'currency',
    currency: 'VND',
    maximumFractionDigits: 0,
  }).format(Number.isFinite(amount) ? amount : 0);
};

/**
 * Format numeric quantities and decimals according to vi-VN conventions.
 */
export const formatNumber = (value: number, maximumFractionDigits = 2): string => {
  return new Intl.NumberFormat('vi-VN', {
    maximumFractionDigits,
  }).format(Number.isFinite(value) ? value : 0);
};

/**
 * Format date to Vietnamese standard: dd/MM/yyyy
 */
export const formatDate = (dateString: any): string => {
  if (!dateString) return '—';
  if (typeof dateString === 'object' && !(dateString instanceof Date)) {
    return '—';
  }
  try {
    const d = new Date(dateString);
    if (isNaN(d.getTime())) {
      return typeof dateString === 'string' ? dateString : '—';
    }
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    return `${day}/${month}/${year}`;
  } catch {
    return '—';
  }
};

/**
 * Format date and time to Vietnamese standard: HH:mm dd/MM/yyyy
 */
export const formatDateTime = (dateString: any): string => {
  if (!dateString) return '—';
  try {
    const d = new Date(dateString);
    if (isNaN(d.getTime())) return '—';
    return new Intl.DateTimeFormat('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(d);
  } catch {
    return '—';
  }
};

/**
 * Normalize raw English/technical AI provider errors into natural Vietnamese messages
 * before rendering to end users or administrators.
 */
export const formatAiProviderError = (rawMessage?: string): string => {
  const msg = String(rawMessage || '').trim();
  if (!msg) {
    return 'Hệ thống AI đang bận hoặc tạm gián đoạn kết nối. Vui lòng thử lại sau giây lát.';
  }
  const lower = msg.toLowerCase();
  if (lower.includes('timeout') || lower.includes('timed out') || lower.includes('aborted')) {
    return 'Kết nối tới mô hình AI quá thời gian chờ. Vui lòng thử lại sau giây lát.';
  }
  if (lower.includes('rate limit') || lower.includes('quota') || lower.includes('429')) {
    return 'Hệ thống AI đang đạt giới hạn lượt xử lý tạm thời. Vui lòng thử lại sau ít phút.';
  }
  if (lower.includes('api key') || lower.includes('unauthorized') || lower.includes('401') || lower.includes('403') || lower.includes('billing') || lower.includes('credits')) {
    return 'Nhà cung cấp AI chưa sẵn sàng hoặc cần kiểm tra hạn mức kết nối.';
  }
  if (lower.includes('network') || lower.includes('fetch') || lower.includes('econnrefused') || lower.includes('unavailable')) {
    return 'Không thể kết nối tới dịch vụ AI lúc này. Vui lòng kiểm tra kết nối và thử lại.';
  }
  // If already contains Vietnamese diacritics, preserve it as-is
  if (/[àáảãạăắằẳẵặâấầẩẫậèéẻẽẹêếềểễệìíỉĩịòóỏõọôốồổỗộơớờởỡợùúủũụưứừửữựỳýỷỹỵđ]/i.test(msg)) {
    return msg;
  }
  return 'Hệ thống AI tạm thời chưa thể xử lý yêu cầu này. Vui lòng thử lại sau giây lát.';
};

const lookup = (map: Record<string, string>, raw?: string | null, fallback = 'Không xác định'): string => {
  if (!raw) return fallback;
  const key = String(raw).trim();
  return map[key] || map[key.toLowerCase()] || map[key.toUpperCase()] || key;
};

const AI_PROVIDER_STATUS_MAP: Record<string, string> = {
  CONNECTED: 'Đã kết nối',
  CONFIGURED_UNVERIFIED: 'Đã cấu hình (chờ xác thực)',
  NOT_CONFIGURED: 'Chưa cấu hình',
  MISSING_API_KEY: 'Thiếu khóa API',
  INVALID_KEY: 'Khóa API không hợp lệ',
  INVALID_API_KEY: 'Khóa API không hợp lệ',
  RATE_LIMITED: 'Vượt giới hạn lượt gọi',
  QUOTA_EXCEEDED: 'Hết hạn mức sử dụng',
  BUDGET_BLOCKED: 'Bị chặn bởi ngân sách',
  BILLING_REQUIRED: 'Cần nạp hạn mức',
  PERMISSION_DENIED: 'Không đủ quyền truy cập',
  UNAVAILABLE: 'Không khả dụng',
  SERVICE_OFFLINE: 'Dịch vụ ngoại tuyến',
  LOCAL_PROVIDER_UNAVAILABLE: 'Dịch vụ cục bộ ngoại tuyến',
  TIMEOUT: 'Quá thời gian chờ',
  NETWORK_ERROR: 'Lỗi kết nối mạng',
  MODEL_NOT_FOUND: 'Không tìm thấy mô hình',
  MODEL_NOT_SUPPORTED: 'Mô hình không hỗ trợ',
  AVAILABLE: 'Sẵn sàng',
};

const ORDER_STATUS_MAP: Record<string, string> = {
  pending: 'Chờ xác nhận',
  confirmed: 'Đã xác nhận',
  processing: 'Đang xử lý',
  shipping: 'Đang giao hàng',
  delivered: 'Đã giao hàng',
  cancelled: 'Đã hủy',
  returned: 'Đã hoàn trả',
};

const PAYMENT_STATUS_MAP: Record<string, string> = {
  paid: 'Đã thanh toán',
  unpaid: 'Chưa thanh toán',
  pending: 'Chờ thanh toán',
  refunded: 'Đã hoàn tiền',
  failed: 'Thanh toán thất bại',
};

const SEVERITY_MAP: Record<string, string> = {
  critical: 'Nghiêm trọng',
  high: 'Cao',
  medium: 'Trung bình',
  low: 'Thấp',
  warning: 'Cảnh báo',
  info: 'Thông tin',
  normal: 'Bình thường',
  none: 'Không có',
};

const AI_MODULE_MAP: Record<string, string> = {
  product_content: 'Nội dung sản phẩm',
  business_analyst: 'Phân tích kinh doanh',
  inventory_forecast: 'Dự báo tồn kho',
  fraud_detection: 'Phát hiện gian lận',
  review_moderation: 'Kiểm duyệt đánh giá',
  smart_pricing: 'Định giá thông minh',
  support_assistant: 'Hỗ trợ CSKH',
};

const SUPPORT_STATUS_MAP: Record<string, string> = {
  open: 'Đang mở',
  waiting_admin: 'Chờ quản trị viên',
  waiting_customer: 'Chờ khách hàng',
  closed: 'Đã đóng',
};

const SUPPORT_CATEGORY_MAP: Record<string, string> = {
  return: 'Đổi trả / Hoàn tiền',
  payment: 'Thanh toán',
  shipping: 'Vận chuyển',
  order: 'Đơn hàng',
  product_advice: 'Tư vấn sản phẩm',
  general: 'Chung',
};

const SUPPORT_SENTIMENT_MAP: Record<string, string> = {
  positive: 'Tích cực',
  neutral: 'Trung lập',
  negative: 'Tiêu cực',
  concerned: 'Băn khoăn',
};

const FRAUD_REVIEW_STATUS_MAP: Record<string, string> = {
  pending: 'Chờ kiểm tra',
  cleared: 'Đã xác nhận an toàn',
  flagged: 'Đã gắn cờ cảnh báo',
  reviewed: 'Đã rà soát',
};

const CAMPAIGN_STATUS_MAP: Record<string, string> = {
  active: 'Đang diễn ra',
  draft: 'Bản nháp',
  scheduled: 'Đã lên lịch',
  paused: 'Tạm dừng',
  ended: 'Đã kết thúc',
  expired: 'Đã hết hạn',
  inactive: 'Ngưng hoạt động',
};

const CAMPAIGN_SCOPE_MAP: Record<string, string> = {
  all: 'Toàn bộ sản phẩm',
  category: 'Theo danh mục',
  product: 'Theo sản phẩm',
};

const RECEIPT_STATUS_MAP: Record<string, string> = {
  draft: 'Phiếu nháp',
  confirmed: 'Đã xác nhận nhập kho',
  cancelled: 'Đã hủy phiếu',
};

export const translateAiProviderStatus = (status?: string | null) =>
  lookup(AI_PROVIDER_STATUS_MAP, status, 'Chưa cấu hình');

export const translateOrderStatus = (status?: string | null) =>
  lookup(ORDER_STATUS_MAP, status, 'Chờ xác nhận');

export const translatePaymentStatus = (status?: string | null) =>
  lookup(PAYMENT_STATUS_MAP, status, 'Chưa thanh toán');

export const translateSeverity = (level?: string | null) =>
  lookup(SEVERITY_MAP, level, 'Bình thường');

export const translateConfidence = (level?: string | null) =>
  lookup(SEVERITY_MAP, level, 'Trung bình');

export const translateAiModule = (moduleKey?: string | null) =>
  lookup(AI_MODULE_MAP, moduleKey, 'Trí tuệ AI');

export const translateSupportStatus = (status?: string | null) =>
  lookup(SUPPORT_STATUS_MAP, status, 'Đang mở');

export const translateSupportCategory = (category?: string | null) =>
  lookup(SUPPORT_CATEGORY_MAP, category, 'Chung');

export const translateSupportSentiment = (sentiment?: string | null) =>
  lookup(SUPPORT_SENTIMENT_MAP, sentiment, 'Trung lập');

export const translateFraudReviewStatus = (status?: string | null) =>
  lookup(FRAUD_REVIEW_STATUS_MAP, status, 'Chờ kiểm tra');

export const translateCampaignStatus = (status?: string | null) =>
  lookup(CAMPAIGN_STATUS_MAP, status, 'Bản nháp');

export const translateCampaignScope = (scope?: string | null) =>
  lookup(CAMPAIGN_SCOPE_MAP, scope, 'Theo sản phẩm');

export const translateReceiptStatus = (status?: string | null) =>
  lookup(RECEIPT_STATUS_MAP, status, 'Phiếu nháp');
