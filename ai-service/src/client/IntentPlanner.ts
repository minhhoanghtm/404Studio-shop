import {
  ChatMessage,
  CustomerIntent,
  PageProductContext,
  ShoppingMemoryState,
  StructuredConstraints,
} from '../types/index.js';

export type ProviderFailureCode =
  | 'MISSING_CONFIG'
  | 'INVALID_MODEL'
  | 'AUTH_FAILED'
  | 'QUOTA_EXCEEDED'
  | 'BILLING_REQUIRED'
  | 'TIMEOUT'
  | 'NETWORK_ERROR'
  | 'INVALID_RESPONSE';

export interface LlmConfig {
  provider: 'openrouter' | 'openai' | 'gemini' | 'custom' | 'none';
  apiKey: string;
  baseUrl: string;
  model: string;
}

export interface SemanticPlan {
  intent: CustomerIntent;
  constraints: StructuredConstraints;
  topicChanged: boolean;
  isFollowUpRefinement: boolean;
  candidateIndex: number | null;
  cartItemIndex: number | null;
  compareIndices: number[];
  searchQueries: string[];
  origin: 'live_llm' | 'fallback';
  fallbackReason?: ProviderFailureCode;
  fallbackDetail?: string;
}

export function clipHistoryWindow(
  history: ChatMessage[] = [],
  maxMessages = 8,
  maxChars = 4000
): Array<{ role: 'user' | 'assistant'; content: string }> {
  const selected: Array<{ role: 'user' | 'assistant'; content: string }> = [];
  let charCount = 0;
  for (let i = history.length - 1; i >= 0 && selected.length < maxMessages; i--) {
    const m = history[i];
    if (!m?.content) continue;
    const clipped = String(m.content).slice(0, 1200);
    if (charCount + clipped.length > maxChars && selected.length > 0) break;
    selected.unshift({
      role: m.role === 'assistant' ? 'assistant' : 'user',
      content: clipped,
    });
    charCount += clipped.length;
  }
  return selected;
}

export const VALID_INTENTS: ReadonlySet<CustomerIntent> = new Set([
  'SEARCH_PRODUCT',
  'PRODUCT_DETAILS',
  'PRODUCT_SUMMARY',
  'REVIEW_SUMMARY',
  'SIZE_CONSULTATION',
  'PRODUCT_COMPARISON',
  'FASHION_ADVICE',
  'OCCASION_RECOMMENDATION',
  'BUDGET_RECOMMENDATION',
  'OUTFIT_RECOMMENDATION',
  'ADD_TO_CART',
  'REMOVE_FROM_CART',
  'UPDATE_CART',
  'UPDATE_CART_VARIANT',
  'VIEW_CART',
  'CHECKOUT',
  'BUY_INTENT',
  'ORDER_TRACKING',
  'POLICY_LOOKUP',
  'GENERAL_CONVERSATION',
  'HUMAN_SUPPORT',
]);

function normalizeOpenRouterModel(model: string): string {
  const trimmed = model.trim();
  if (!trimmed) return 'google/gemini-2.5-flash';
  if (trimmed.includes('/')) return trimmed;
  if (trimmed.startsWith('gemini-')) return `google/${trimmed}`;
  if (trimmed.startsWith('gpt-') || trimmed.startsWith('o1') || trimmed.startsWith('o3')) {
    return `openai/${trimmed}`;
  }
  if (trimmed.startsWith('claude-')) return `anthropic/${trimmed}`;
  if (trimmed.startsWith('deepseek-')) return `deepseek/${trimmed}`;
  return trimmed;
}

export function resolveLlmConfig(overrides: {
  apiKey?: string;
  baseUrl?: string;
  model?: string;
} = {}): LlmConfig {
  if (overrides.apiKey !== undefined) {
    if (!overrides.apiKey || overrides.apiKey.startsWith('sk-or-v1-your')) {
      return { provider: 'none', apiKey: '', baseUrl: '', model: '' };
    }
    const base = overrides.baseUrl || 'https://openrouter.ai/api/v1';
    const isOr = base.includes('openrouter.ai');
    return {
      provider: isOr ? 'openrouter' : 'custom',
      apiKey: overrides.apiKey,
      baseUrl: base.replace(/\/$/, ''),
      model: isOr
        ? normalizeOpenRouterModel(overrides.model || 'google/gemini-2.5-flash')
        : overrides.model || 'gpt-4o-mini',
    };
  }

  const orKey = process.env.OPENROUTER_API_KEY?.trim();
  if (orKey && !orKey.startsWith('sk-or-v1-your')) {
    return {
      provider: 'openrouter',
      apiKey: orKey,
      baseUrl: 'https://openrouter.ai/api/v1',
      model: normalizeOpenRouterModel(
        overrides.model || process.env.OPENROUTER_MODEL || process.env.OPENAI_MODEL || 'google/gemini-2.5-flash'
      ),
    };
  }

  const openaiKey = process.env.OPENAI_API_KEY?.trim();
  if (openaiKey && !openaiKey.startsWith('sk-your')) {
    if (openaiKey.startsWith('AQ.') || openaiKey.startsWith('AIza')) {
      return {
        provider: 'gemini',
        apiKey: openaiKey,
        baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
        model: overrides.model || process.env.GEMINI_MODEL || 'gemini-3.8-flash',
      };
    }
    return {
      provider: 'openai',
      apiKey: openaiKey,
      baseUrl: 'https://api.openai.com/v1',
      model: overrides.model || process.env.OPENAI_MODEL || 'gpt-4o-mini',
    };
  }

  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  if (geminiKey) {
    return {
      provider: 'gemini',
      apiKey: geminiKey,
      baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
      model: overrides.model || process.env.GEMINI_MODEL || 'gemini-3.8-flash',
    };
  }

  return { provider: 'none', apiKey: '', baseUrl: '', model: '' };
}

export function classifyProviderError(
  status?: number,
  bodyText = '',
  err?: unknown
): { code: ProviderFailureCode; detail: string } {
  const errObj = err as any;
  const msg = String(errObj?.message || bodyText || '').toLowerCase();
  if (errObj?.name === 'TimeoutError' || errObj?.name === 'AbortError' || msg.includes('timed out') || msg.includes('timeout')) {
    return { code: 'TIMEOUT', detail: errObj?.message || 'Provider request timed out' };
  }
  if (status === 401 || status === 403 || msg.includes('invalid_api_key') || msg.includes('unauthorized')) {
    return { code: 'AUTH_FAILED', detail: bodyText.slice(0, 200) || `HTTP ${status}` };
  }
  if (status === 402 || msg.includes('insufficient credits') || msg.includes('billing')) {
    return { code: 'BILLING_REQUIRED', detail: bodyText.slice(0, 200) || 'Billing required' };
  }
  if (status === 429 || msg.includes('rate limit') || msg.includes('quota')) {
    return { code: 'QUOTA_EXCEEDED', detail: bodyText.slice(0, 200) || 'Quota exceeded' };
  }
  if (status === 404 || msg.includes('not found') || msg.includes('invalid model') || msg.includes('no longer available')) {
    return { code: 'INVALID_MODEL', detail: bodyText.slice(0, 200) || 'Invalid model' };
  }
  if (status && status >= 400) {
    return { code: 'NETWORK_ERROR', detail: bodyText.slice(0, 200) || `HTTP ${status}` };
  }
  if (msg.includes('json') || msg.includes('invalid_response')) {
    return { code: 'INVALID_RESPONSE', detail: errObj?.message || 'Invalid JSON response' };
  }
  return { code: 'NETWORK_ERROR', detail: errObj?.message || 'Network failure' };
}

function parsePriceValue(numStr: string, unitStr = ''): number | null {
  const num = parseFloat(numStr.replace(/,/g, '.'));
  if (!Number.isFinite(num)) return null;
  const u = unitStr.toLowerCase().trim();
  if (['k', 'nghin', 'ngan', 'nghìn', 'ngàn'].includes(u)) return Math.round(num * 1000);
  if (['tr', 'trieu', 'triệu', 'm', 'cu', 'củ'].includes(u)) return Math.round(num * 1000000);
  const digits = parseInt(numStr.replace(/[.,\s]/g, ''), 10);
  if (!Number.isFinite(digits)) return null;
  return digits < 1000 ? digits * 1000 : digits;
}

export function extractConstraintsDeterministic(text: string): StructuredConstraints {
  const lower = text.toLowerCase().normalize('NFC').trim();
  const c: StructuredConstraints = {};

  // Price range
  const rangeMatch = lower.match(
    /(?:từ|tu|khoảng|khoang)\s*(\d+(?:[.,]\d+)?)\s*(k|nghìn|ngàn|nghin|ngan|tr|triệu|trieu|đ|d|vnd)?\s*(?:đến|den|tới|toi|-|~)\s*(\d+(?:[.,]\d+)?)\s*(k|nghìn|ngàn|nghin|ngan|tr|triệu|trieu|đ|d|vnd)?/i
  );
  if (rangeMatch) {
    const p1 = parsePriceValue(rangeMatch[1] || '', rangeMatch[2] || rangeMatch[4] || '');
    const p2 = parsePriceValue(rangeMatch[3] || '', rangeMatch[4] || rangeMatch[2] || '');
    if (p1 !== null && p2 !== null) {
      c.minPrice = Math.min(p1, p2);
      c.maxPrice = Math.max(p1, p2);
      c.maxPriceExclusive = false;
    }
  } else {
    const underExcl = lower.match(
      /(?:dưới|duoi|nhỏ hơn|nho hon|<)\s*(\d+(?:[.,]\d+)?)\s*(k|nghìn|ngàn|nghin|ngan|tr|triệu|trieu|đ|d|vnd)?/i
    );
    const underIncl = lower.match(
      /(?:tối đa|toi da|không quá|khong qua|tầm|tam|ngân sách|ngan sach|<=)\s*(\d+(?:[.,]\d+)?)\s*(k|nghìn|ngàn|nghin|ngan|tr|triệu|trieu|đ|d|vnd)?/i
    );
    if (underExcl) {
      c.maxPrice = parsePriceValue(underExcl[1] || '', underExcl[2] || '');
      c.maxPriceExclusive = true;
      c.budget = c.maxPrice;
    } else if (underIncl) {
      c.maxPrice = parsePriceValue(underIncl[1] || '', underIncl[2] || '');
      c.maxPriceExclusive = false;
      c.budget = c.maxPrice;
    }
    const overMatch = lower.match(
      /(?:trên|tren|lớn hơn|lon hon|tối thiểu|toi thieu|>=|>)\s*(\d+(?:[.,]\d+)?)\s*(k|nghìn|ngàn|nghin|ngan|tr|triệu|trieu|đ|d|vnd)?/i
    );
    if (overMatch && !underExcl && !underIncl) {
      c.minPrice = parsePriceValue(overMatch[1] || '', overMatch[2] || '');
    }
  }

  // Color & Size & Quantity
  // Require explicit "màu" prefix for unaccented color words like "tim" ("tìm"), "do" ("đồ") to prevent false matches
  const colorMatch =
    lower.match(
      /(?:^|[^\p{L}\p{N}])màu\s+(xanh navy|xanh indigo|xanh rêu|xanh dương|trắng kem|đen|trắng|be|nâu|xanh|đỏ|hồng|xám|vàng|tím|ghi|kem|real|den|trang|nau|do|hong|xam|vang|tim)(?:$|[^\p{L}\p{N}])/iu
    ) ||
    lower.match(
      /(?:^|[^\p{L}\p{N}])(xanh navy|xanh indigo|xanh rêu|xanh dương|trắng kem|đen|trắng|nâu|xanh|đỏ|hồng|xám|vàng|tím|kem)(?:$|[^\p{L}\p{N}])/iu
    );
  if (colorMatch) {
    const rawCol = colorMatch[1]!.toLowerCase();
    const colMap: Record<string, string> = {
      den: 'đen',
      trang: 'trắng',
      nau: 'nâu',
      do: 'đỏ',
      hong: 'hồng',
      xam: 'xám',
      vang: 'vàng',
      tim: 'tím',
    };
    c.color = colMap[rawCol] || rawCol;
  }

  const sizeMatch =
    lower.match(/(?:^|[^\p{L}\p{N}])(?:size|cỡ|co|kích\s*cỡ)\s*(xxs|xs|[sml]|xl|xxl|2xl|3xl|28|29|30|31|32|33|34)(?:$|[^\p{L}\p{N}])/iu) ||
    lower.match(/(?:^|[^\p{L}\p{N}])(xxs|xs|[sml]|xl|xxl|2xl|3xl)(?:$|[^\p{L}\p{N}])/iu);
  if (sizeMatch && !/oversize/i.test(lower)) {
    c.size = (sizeMatch[1] || '').toUpperCase();
  }

  const qtyMatch = lower.match(/(?:thêm|them|mua|lấy|lay|đặt|dat)\s+(\d{1,2})\s+(?:cái|chiếc|món|áo|ao|quần|quan|váy|vay|đầm|dam|bộ|bo)?/iu)
    || lower.match(/(\d{1,2})\s+(?:cái|chiếc|món|sp)\b/iu);
  if (qtyMatch) {
    const q = parseInt(qtyMatch[1] || '1', 10);
    if (q > 0 && q <= 20) c.quantity = q;
  }

  // Category
  if (/(?<!\p{L})(?:áo\s*khoác|ao\s*khoac|jacket|bomber|windbreaker|blazer)(?!\p{L})/iu.test(lower)) c.category = 'ao_khoac';
  else if (/(?<!\p{L})(?:áo\s*sơ\s*mi|ao\s*so\s*mi|sơ\s*mi|so\s*mi)(?!\p{L})/iu.test(lower)) c.category = 'ao_so_mi';
  else if (/(?<!\p{L})(?:áo\s*thun|ao\s*thun|áo\s*phông|ao\s*phong)(?!\p{L})/iu.test(lower)) c.category = 'ao_thun';
  else if (/(?<!\p{L})(?:đồ\s*thể\s*thao|do\s*the\s*thao|áo\s*thể\s*thao|ao\s*the\s*thao)(?!\p{L})/iu.test(lower)) c.category = 'do_the_thao';
  else if (/(?<!\p{L})(?:áo|ao)(?!\p{L})/iu.test(lower)) c.category = 'ao';
  else if (/(?<!\p{L})(?:quần\s*jean[s]?|quan\s*jean[s]?|quần\s*bò|quan\s*bo)(?!\p{L})/iu.test(lower)) c.category = 'quan_jean';
  else if (/(?<!\p{L})(?:quần|quan)(?!\p{L})/iu.test(lower)) c.category = 'quan';
  else if (/(?<!\p{L})(?:váy|vay|đầm|dam)(?!\p{L})/iu.test(lower)) c.category = 'dam_vay';

  // Gender (only if user explicitly mentions)
  if (/(?<!\p{L})(?:nam|cho nam)(?!\p{L})/iu.test(lower)) c.gender = 'nam';
  else if (/(?<!\p{L})(?:nữ|nu|cho nữ|cho nu)(?!\p{L})/iu.test(lower)) c.gender = 'nu';

  // Occasion
  if (/(?<!\p{L})(?:tiệc\s*cưới|tiec\s*cuoi|đám\s*cưới|dam\s*cuoi|dự\s*tiệc|du\s*tiec|đi\s*tiệc|di\s*tiec|tiệc|tiec)(?!\p{L})/iu.test(lower)) c.occasion = 'wedding';
  else if (/(?<!\p{L})(?:đi\s*làm|di\s*lam|công\s*sở|cong\s*so|đi\s*học|di\s*hoc)(?!\p{L})/iu.test(lower)) c.occasion = 'office';
  else if (/(?<!\p{L})(?:đi\s*biển|di\s*bien|du\s*lịch|du\s*lich)(?!\p{L})/iu.test(lower)) c.occasion = 'beach';
  else if (/(?<!\p{L})(?:tập\s*gym|tap\s*gym|gym|chạy\s*bộ|chay\s*bo|tập\s*luyện|tap\s*luyen|chơi\s*thể\s*thao|choi\s*the\s*thao|đi\s*tập|di\s*tap)(?!\p{L})/iu.test(lower)) c.occasion = 'sport';
  else if (/(?<!\p{L})(?:hẹn\s*hò|hen\s+ho|đi\s*chơi|di\s*choi|sinh\s*nhật|sinh\s*nhat)(?!\p{L})/iu.test(lower)) c.occasion = 'date';

  // Extract explicit product name only when concise (avoid capturing entire budget/occasion sentences or variant-only follow-ups)
  const cleanName = text
    .replace(/^(?:tôi\s+chọn|toi\s+chon|chọn|chon|lấy|lay|thêm|them|đổi|doi|chuyển|chuyen|bỏ|bo|xóa|xoa|thanh\s*toán|thanh\s*toan|cho\s+tôi\s+xem|cho\s+minh\s+xem|cho\s+em\s+xem|cho\s+xem|cho|mua|xem|tìm|tim|kiểm\s*tra|kiem\s*tra|chi\s*tiết|chi\s*tiet)\s+/iu, '')
    .replace(/(?:^|\s)\d+\s+(?:cái|chiếc|món)?\s*/giu, ' ')
    .replace(/(?:vào|vao|vô|vo|khỏi|khoi|trong)\s+giỏ(?:\s+hàng)?/giu, '')
    .replace(/(?:sang|thành|thanh)\s+(?:size|cỡ|co|màu|mau)?[\s\p{L}\p{N}]*$/giu, '')
    .replace(/(?:giúp\s*tôi|giup\s*toi|giúp\s*mình|giup\s*minh|giúp\s*em|với|nhé|nhe|ạ)/giu, '')
    .replace(/\b(?:size|cỡ|co)\s*(?:xxs|xs|[sml]|xl|xxl|2xl|3xl|\d{2})\b/giu, '')
    .replace(/(?:^|\s)(?:màu|mau)\s+[a-zA-ZÀ-ỹ\s]+$/giu, '')
    .replace(/[,.;:!?]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  const isBareVariantWord =
    /^(?:(?:màu|mau)\s+)?(?:đen|trắng|be|nâu|xanh|đỏ|hồng|xám|vàng|tím|ghi|kem|real|den|trang|xxs|xs|[sml]|xl|xxl|2xl|3xl)$/iu.test(cleanName);
  const isOrdinalReference =
    /^(?:mẫu|mau|cái|cai|sản\s*phẩm|san\s*pham|sp)\s*(?:đầu(?:\s*tiên)?|dau(?:\s*tien)?|(?:thứ|thu|số|so)?\s*(?:\d+|nhất|nhat|hai|nhì|nhi|ba|bốn|bon|tư|tu))$/iu.test(cleanName);
  if (
    cleanName &&
    !isBareVariantWord &&
    !isOrdinalReference &&
    cleanName.length >= 2 &&
    cleanName.split(/\s+/).length <= 5 &&
    !/(?:ngân\s*sách|ngan\s*sach|tư\s*vấn|tu\s*van|dưới|duoi|từ\s*\d+|khoảng\s*\d+)/iu.test(cleanName)
  ) {
    c.productName = cleanName;
  }

  return c;
}

function parseCandidateIndex(lower: string): number | null {
  if (/mẫu\s*(đầu|1|nhất|tiên|thứ\s*nhất|thứ\s*1)|cái\s*(đầu|1|nhất|tiên)|mau\s*(dau|1|thu\s*nhat|thu\s*1)/iu.test(lower)) return 0;
  if (/mẫu\s*(?:số\s*)?(2|hai|nhì|thứ\s*hai|thứ\s*2)|cái\s*(2|hai|nhì)|mau\s*(?:so\s*)?(2|hai|thu\s*hai|thu\s*2)/iu.test(lower)) return 1;
  if (/mẫu\s*(?:số\s*)?(3|ba|thứ\s*ba|thứ\s*3)|cái\s*(3|ba)|mau\s*(?:so\s*)?(3|ba|thu\s*ba|thu\s*3)/iu.test(lower)) return 2;
  if (/mẫu\s*(?:số\s*)?(4|bốn|tư|thứ\s*tư|thứ\s*4)|cái\s*(4|bốn|tư)|mau\s*(?:so\s*)?(4|bon|tu|thu\s*tu|thu\s*4)/iu.test(lower)) return 3;
  return null;
}

function extractSummaryTargetName(userText: string): string | null {
  const cleaned = userText
    .replace(
      /(?<!\p{L})(?:hãy|hay|giúp\s*(?:tôi|toi|mình|minh|em)|cho\s*(?:tôi|toi|mình|minh|em)|làm\s*ơn|lam\s*on|xem|hỏi|hoi|tóm\s*tắt|tom\s*tat|tổng\s*hợp|tong\s*hop|tổng\s*quan|tong\s*quan|điểm\s*nổi\s*bật|diem\s*noi\s*bat|giới\s*thiệu\s*ngắn(?:\s*gọn)?|gioi\s*thieu\s*ngan(?:\s*gon)?|đánh\s*giá|danh\s*gia|review|reviews|feedback|nhận\s*xét|nhan\s*xet|bình\s*luận|binh\s*luan|ưu\s*nhược\s*điểm|uu\s*nhuoc\s*diem|khách\s*hàng|khach\s*hang|mọi\s*người|moi\s*nguoi|người\s*mua|nguoi\s*mua|sản\s*phẩm\s*này|san\s*pham\s*nay|mẫu\s*này|mau\s*nay|món\s*này|mon\s*nay|cái\s*này|cai\s*nay|em\s*này|em\s*nay|đang\s*xem|dang\s*xem|sản\s*phẩm|san\s*pham|của|cua|về|ve|có\s*tốt\s*không|co\s*tot\s*khong|có\s*ổn\s*không|co\s*on\s*khong|có\s*đẹp\s*không|co\s*dep\s*khong|mặc\s*có\s*đẹp\s*không|mac\s*co\s*dep\s*khong|như\s*thế\s*nào|nhu\s*the\s*nao|ra\s*sao|thế\s*nào|the\s*nao|có\s*gì\s*(?:đặc\s*biệt|nổi\s*bật)|co\s*gi\s*(?:dac\s*biet|noi\s*bat)|bằng\s*ai|bang\s*ai|với|voi|nhé|nhe|ạ|đi|di|không|khong)(?!\p{L})|[?.,!:;]/giu,
      ' '
    )
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned || cleaned.length < 2) return null;
  if (/^(?:này|nay|đó|do|kia|nó|no|mẫu|mau|áo\s*này|ao\s*nay|quần\s*này|quan\s*nay|váy\s*này|vay\s*nay|đầm\s*này|dam\s*nay|túi\s*này|tui\s*nay)$/iu.test(cleaned)) {
    return null;
  }
  return cleaned.split(/\s+/).slice(0, 6).join(' ');
}

export function planDeterministicFallback(
  userText: string,
  memoryState: ShoppingMemoryState | null,
  reason: ProviderFailureCode = 'MISSING_CONFIG',
  detail = 'No live LLM provider available',
  currentPageProduct?: PageProductContext | null
): SemanticPlan {
  const lower = userText.toLowerCase().normalize('NFC').trim();
  const extracted = extractConstraintsDeterministic(userText);
  const idx = parseCandidateIndex(lower);

  const hasCandidates = Boolean(memoryState?.candidateProducts?.length);
  const hasPageProduct = Boolean(currentPageProduct?.id || currentPageProduct?.slug || currentPageProduct?.name);
  const isDeicticProductRef =
    /(?:sản\s*phẩm\s*này|san\s*pham\s*nay|mẫu\s*này|mau\s*nay|món\s*này|mon\s*nay|cái\s*này|cai\s*nay|em\s*này|em\s*nay|áo\s*này|ao\s*nay|quần\s*này|quan\s*nay|váy\s*này|vay\s*nay|đầm\s*này|dam\s*nay|túi\s*này|tui\s*nay|đang\s*xem|dang\s*xem)/iu.test(
      lower
    );
  const isOnlyVariantFollowUp =
    (Boolean(memoryState?.selectedProduct) || hasCandidates) &&
    !/(?:tìm|tim|search|gợi ý|goi y|phối|phoi|so sánh|so sanh|tiệc|tiec|biển|bien|làm|lam|gym|xem giỏ|xem gio|thanh toán|thanh toan|đơn hàng|don hang|chính sách|chinh sach|nhân viên|nhan vien)/iu.test(lower) &&
    (
      idx !== null ||
      /^(?:tôi chọn|toi chon|chọn|chon|lấy|lay|màu|mau|size|cỡ|co|\d+\s*(?:cái|chiếc)|[sml]|xl)\b/iu.test(lower)
    );

  // 1. Human support
  if (/(?:gặp|chuyển|nói\s*chuyện|liên\s*hệ)\s*(?:nhân\s*viên|tư\s*vấn\s*viên|người\s*thật|cskh)|(?:gặp|chat\s*với)\s*nhân\s*viên/iu.test(lower)) {
    return {
      intent: 'HUMAN_SUPPORT',
      constraints: {},
      topicChanged: true,
      isFollowUpRefinement: false,
      candidateIndex: null,
      cartItemIndex: null,
      compareIndices: [],
      searchQueries: [],
      origin: 'fallback',
      fallbackReason: reason,
      fallbackDetail: detail,
    };
  }

  // 2. Policy lookup
  if (/(?:chính\s*sách|chinh\s*sach|đổi\s*trả|doi\s*tra|giao\s*hàng|giao\s*hang|bảo\s*hành|bao\s*hanh|bảng\s*size|bang\s*size|vận\s*chuyển|van\s*chuyen|hoàn\s*tiền|hoan\s*tien)/iu.test(lower)) {
    return {
      intent: 'POLICY_LOOKUP',
      constraints: {},
      topicChanged: true,
      isFollowUpRefinement: false,
      candidateIndex: null,
      cartItemIndex: null,
      compareIndices: [],
      searchQueries: [],
      origin: 'fallback',
      fallbackReason: reason,
      fallbackDetail: detail,
    };
  }

  // 3. Order tracking
  if (/(?:đơn\s*hàng|don\s*hang|trạng\s*thái\s*đơn|trang\s*thai\s*don|kiểm\s*tra\s*đơn|kiem\s*tra\s*don|tra\s*cứu\s*đơn|tra\s*cuu\s*don)/iu.test(lower)) {
    return {
      intent: 'ORDER_TRACKING',
      constraints: {},
      topicChanged: true,
      isFollowUpRefinement: false,
      candidateIndex: null,
      cartItemIndex: null,
      compareIndices: [],
      searchQueries: [],
      origin: 'fallback',
      fallbackReason: reason,
      fallbackDetail: detail,
    };
  }

  // 4. Remove / Update Cart
  if (/(?:bỏ|bo|xóa|xoa|loại|loai).*?(?:khỏi\s*giỏ|khoi\s*gio|trong\s*giỏ|trong\s*gio|giỏ\s*hàng|gio\s*hang)/iu.test(lower)) {
    return {
      intent: 'REMOVE_FROM_CART',
      constraints: extracted,
      topicChanged: false,
      isFollowUpRefinement: false,
      candidateIndex: null,
      cartItemIndex: idx,
      compareIndices: [],
      searchQueries: [],
      origin: 'fallback',
      fallbackReason: reason,
      fallbackDetail: detail,
    };
  }

  if (/(?:đổi|doi|chuyển|chuyen|thay).*?(?:sang|thành|thanh)?\s*(?:size|cỡ|co|màu|mau)/iu.test(lower)) {
    return {
      intent: 'UPDATE_CART_VARIANT',
      constraints: extracted,
      topicChanged: false,
      isFollowUpRefinement: false,
      candidateIndex: null,
      cartItemIndex: idx,
      compareIndices: [],
      searchQueries: [],
      origin: 'fallback',
      fallbackReason: reason,
      fallbackDetail: detail,
    };
  }

  if (/(?:cập\s*nhật|cap\s*nhat|đổi\s*số\s*lượng|doi\s*so\s*luong|tăng|tang|giảm|giam).*?(?:giỏ|gio|số\s*lượng|so\s*luong)/iu.test(lower)) {
    return {
      intent: 'UPDATE_CART',
      constraints: extracted,
      topicChanged: false,
      isFollowUpRefinement: false,
      candidateIndex: null,
      cartItemIndex: idx,
      compareIndices: [],
      searchQueries: [],
      origin: 'fallback',
      fallbackReason: reason,
      fallbackDetail: detail,
    };
  }

  // 5. View Cart
  if (/(?:xem|kiểm\s*tra|check|coi)\s*(?:giỏ|gio|gio\s*hang|giỏ\s*hàng)|^giỏ\s*hàng$/iu.test(lower)) {
    return {
      intent: 'VIEW_CART',
      constraints: {},
      topicChanged: true,
      isFollowUpRefinement: false,
      candidateIndex: null,
      cartItemIndex: null,
      compareIndices: [],
      searchQueries: [],
      origin: 'fallback',
      fallbackReason: reason,
      fallbackDetail: detail,
    };
  }

  // 6. Checkout vs Buy Intent
  if (/(?:thanh\s*toán|thanh\s*toan|đặt\s*hàng|dat\s*hang|mua\s*ngay|chốt\s*đơn|chot\s*don|checkout|place\s*order)/iu.test(lower)) {
    return {
      intent: 'CHECKOUT',
      constraints: extracted,
      topicChanged: false,
      isFollowUpRefinement: false,
      candidateIndex: idx,
      cartItemIndex: null,
      compareIndices: [],
      searchQueries: [],
      origin: 'fallback',
      fallbackReason: reason,
      fallbackDetail: detail,
    };
  }

  // 7. Add to cart (explicit OR variant follow-up while ADD_TO_CART / BUY_INTENT / selectedProduct active)
  if (
    /(?:thêm|them|cho|bỏ|bo).*?(?:vào\s*giỏ|vao\s*gio|vô\s*giỏ|vo\s*gio)|add\s*to\s*cart/iu.test(lower) ||
    (isOnlyVariantFollowUp && (memoryState?.userIntent === 'ADD_TO_CART' || memoryState?.userIntent === 'BUY_INTENT' || Boolean(memoryState?.selectedProduct) || idx !== null))
  ) {
    return {
      intent: 'ADD_TO_CART',
      constraints: extracted,
      topicChanged: false,
      isFollowUpRefinement: isOnlyVariantFollowUp,
      candidateIndex: idx,
      cartItemIndex: null,
      compareIndices: [],
      searchQueries: extracted.productName ? [extracted.productName] : [userText],
      origin: 'fallback',
      fallbackReason: reason,
      fallbackDetail: detail,
    };
  }

  // 7b. Buy Intent (e.g. "Mua áo thể thao" without explicit cart/checkout)
  if (/^(?:tôi\s+muốn\s+|toi\s+muon\s+|em\s+muốn\s+|muốn\s+|muon\s+)?(?:mua|đặt\s+mua|dat\s+mua)\b/iu.test(lower)) {
    return {
      intent: 'BUY_INTENT',
      constraints: extracted,
      topicChanged: Boolean(extracted.productName && (!memoryState?.selectedProduct || !extracted.productName.toLowerCase().includes(memoryState.selectedProduct.name.toLowerCase()))),
      isFollowUpRefinement: false,
      candidateIndex: idx,
      cartItemIndex: null,
      compareIndices: [],
      searchQueries: extracted.productName ? [extracted.productName] : [userText],
      origin: 'fallback',
      fallbackReason: reason,
      fallbackDetail: detail,
    };
  }

  // 8. Product comparison
  if (/(?:so\s*sánh|so\s*sanh|khác\s*nhau|khac\s*nhau|nên\s*chọn\s*mẫu\s*nào|nen\s*chon\s*mau\s*nao)/iu.test(lower)) {
    return {
      intent: 'PRODUCT_COMPARISON',
      constraints: extracted,
      topicChanged: false,
      isFollowUpRefinement: false,
      candidateIndex: null,
      cartItemIndex: null,
      compareIndices: hasCandidates ? [0, 1] : [],
      searchQueries: [],
      origin: 'fallback',
      fallbackReason: reason,
      fallbackDetail: detail,
    };
  }

  // 8a. AI Size Consultation ("Tôi cao 1m70 nặng 65kg nên mặc size gì?", "What size for 170cm 65kg?")
  if (
    /(?:nên\s*mặc\s*size\s*gì|nen\s*mac\s*size\s*gi|tư\s*vấn\s*(?:chọn\s*)?size|tu\s*van\s*(?:chon\s*)?size|chọn\s*size|chon\s*size|size\s*nào\s*vừa|size\s*nao\s*vua|what\s+size|size\s+recommendation|which\s+size)/iu.test(
      lower
    ) ||
    (/(?:cao\s*\d|nặng\s*\d|nang\s*\d|\d\s*m\s*\d{1,2}|\d{3}\s*cm|\d{2,3}\s*kg)/iu.test(lower) &&
      /(?:size|cỡ|co|vừa|vua|mặc|mac|fit)/iu.test(lower))
  ) {
    return {
      intent: 'SIZE_CONSULTATION',
      constraints: extracted,
      topicChanged: false,
      isFollowUpRefinement: false,
      candidateIndex: idx,
      cartItemIndex: null,
      compareIndices: [],
      searchQueries: [],
      origin: 'fallback',
      fallbackReason: reason,
      fallbackDetail: detail,
    };
  }

  // 8b. Review Summary ("Tóm tắt đánh giá sản phẩm này", "Đánh giá áo blazer có tốt không?", "Khách hàng nhận xét thế nào?")
  if (
    /(?:tóm\s*tắt\s*(?:đánh\s*giá|review|nhận\s*xét|feedback)|tom\s*tat\s*(?:danh\s*gia|review|nhan\s*xet|feedback)|(?:đánh\s*giá|danh\s*gia|review|reviews|feedback|nhận\s*xét|nhan\s*xet)|khách\s*hàng\s*(?:nói|khen|chê|đánh\s*giá|nhận\s*xét)|khach\s*hang\s*(?:noi|khen|che|danh\s*gia|nhan\s*xet)|mọi\s*người\s*(?:nói|khen|chê|đánh\s*giá|nhận\s*xét)|moi\s*nguoi\s*(?:noi|khen|che|danh\s*gia|nhan\s*xet)|ưu\s*nhược\s*điểm|uu\s*nhuoc\s*diem|(?:có\s*tốt\s*không|co\s*tot\s*khong|có\s*ổn\s*không|co\s*on\s*khong|mặc\s*có\s*đẹp\s*không|mac\s*co\s*dep\s*khong))/iu.test(
      lower
    )
  ) {
    const namedTarget = isDeicticProductRef ? null : extractSummaryTargetName(userText);
    return {
      intent: 'REVIEW_SUMMARY',
      constraints: { ...extracted, productName: namedTarget },
      topicChanged: Boolean(namedTarget),
      isFollowUpRefinement: false,
      candidateIndex: idx,
      cartItemIndex: null,
      compareIndices: [],
      searchQueries: namedTarget ? [namedTarget] : [],
      origin: 'fallback',
      fallbackReason: reason,
      fallbackDetail: detail,
    };
  }

  // 8c. Product Summary ("Tóm tắt sản phẩm này", "Tóm tắt áo khoác dạ", "Sản phẩm này có gì nổi bật?")
  if (
    /(?:tóm\s*tắt\s*(?:sản\s*phẩm|mẫu|món|thiết\s*kế|áo|quần|váy|đầm|túi|về|giúp|cho)|tom\s*tat\s*(?:san\s*pham|mau|mon|thiet\s*ke|ao|quan|vay|dam|tui|ve|giup|cho)|^tóm\s*tắt\b|^tom\s*tat\b|điểm\s*nổi\s*bật|diem\s*noi\s*bat|tổng\s*quan\s*(?:sản\s*phẩm|mẫu)|tong\s*quan\s*(?:san\s*pham|mau)|giới\s*thiệu\s*ngắn|gioi\s*thieu\s*ngan|(?:sản\s*phẩm|mẫu|áo|quần|váy|đầm)\s*(?:này\s*)?có\s*gì\s*(?:đặc\s*biệt|nổi\s*bật|hay))/iu.test(
      lower
    )
  ) {
    const namedTarget = isDeicticProductRef ? null : extractSummaryTargetName(userText);
    return {
      intent: 'PRODUCT_SUMMARY',
      constraints: { ...extracted, productName: namedTarget },
      topicChanged: Boolean(namedTarget),
      isFollowUpRefinement: false,
      candidateIndex: idx,
      cartItemIndex: null,
      compareIndices: [],
      searchQueries: namedTarget ? [namedTarget] : [],
      origin: 'fallback',
      fallbackReason: reason,
      fallbackDetail: detail,
    };
  }

  // 9. Product details ("Cho tôi xem áo thể thao", "Xem chi tiết ...", "Chất liệu...")
  const isSpecificViewProduct =
    /^(?:cho\s+(?:tôi|mình|em)\s+)?xem\s+/iu.test(lower) &&
    Boolean(extracted.productName) &&
    extracted.productName!.split(/\s+/).length >= 2;
  if (
    isSpecificViewProduct ||
    (/(?:chi\s*tiết|chi\s*tiet|thông\s*tin|thong\s*tin|chất\s*liệu|chat\s*lieu|phom\s*dáng|phom\s*dang|form|bảo\s*quản|bao\s*quan|còn\s*size|con\s*size|còn\s*màu|con\s*mau|còn\s*hàng|con\s*hang|giá\s*bao\s*nhiêu|gia\s*bao\s*nhieu)/iu.test(lower) &&
      (hasPageProduct || memoryState?.selectedProduct || hasCandidates || extracted.productName))
  ) {
    const explicitProductName = isDeicticProductRef ? null : extracted.productName || null;
    return {
      intent: 'PRODUCT_DETAILS',
      constraints: { ...extracted, productName: explicitProductName },
      topicChanged: Boolean(explicitProductName),
      isFollowUpRefinement: false,
      candidateIndex: idx ?? (hasPageProduct ? null : 0),
      cartItemIndex: null,
      compareIndices: [],
      searchQueries: explicitProductName ? [explicitProductName] : [],
      origin: 'fallback',
      fallbackReason: reason,
      fallbackDetail: detail,
    };
  }

  // 10. Outfit recommendation
  if (/(?:phối\s*đồ|phoi\s*do|mix\s*đồ|mix\s*do|mặc\s*với|mac\s*voi|kết\s*hợp\s*với|ket\s*hop\s*voi|bộ\s*đồ|bo\s*do|outfit)/iu.test(lower)) {
    return {
      intent: 'OUTFIT_RECOMMENDATION',
      constraints: extracted,
      topicChanged: true,
      isFollowUpRefinement: false,
      candidateIndex: null,
      cartItemIndex: null,
      compareIndices: [],
      searchQueries: [userText],
      origin: 'fallback',
      fallbackReason: reason,
      fallbackDetail: detail,
    };
  }

  // 11. Occasion recommendation
  if (extracted.occasion) {
    return {
      intent: 'OCCASION_RECOMMENDATION',
      constraints: extracted,
      topicChanged: true,
      isFollowUpRefinement: false,
      candidateIndex: null,
      cartItemIndex: null,
      compareIndices: [],
      searchQueries: [userText],
      origin: 'fallback',
      fallbackReason: reason,
      fallbackDetail: detail,
    };
  }

  // 12. Budget recommendation
  if (extracted.budget && !/(?:^tìm|^tim|^search)/iu.test(lower)) {
    return {
      intent: 'BUDGET_RECOMMENDATION',
      constraints: extracted,
      topicChanged: true,
      isFollowUpRefinement: false,
      candidateIndex: null,
      cartItemIndex: null,
      compareIndices: [],
      searchQueries: [userText],
      origin: 'fallback',
      fallbackReason: reason,
      fallbackDetail: detail,
    };
  }

  // 13. Fashion advice
  if (/(?:tư\s*vấn|tu\s*van|phong\s*cách|phong\s*cach|tối\s*giản|toi\s*gian|công\s*sở|cong\s*so|casual)/iu.test(lower)) {
    return {
      intent: 'FASHION_ADVICE',
      constraints: extracted,
      topicChanged: true,
      isFollowUpRefinement: false,
      candidateIndex: null,
      cartItemIndex: null,
      compareIndices: [],
      searchQueries: [userText],
      origin: 'fallback',
      fallbackReason: reason,
      fallbackDetail: detail,
    };
  }

  // 14. Follow-up refinement on an active search (e.g. "Màu đen", "Size M", "Dưới 200k")
  const isSearchFollowUp =
    memoryState?.userIntent === 'SEARCH_PRODUCT' &&
    !/(?:tìm|tim|search|xin\s*chào|xin\s*chao|hello|hi|bạn\s*là\s*ai|làm\s*được\s*gì)/iu.test(lower) &&
    (Boolean(extracted.color) || Boolean(extracted.size) || Boolean(extracted.maxPrice) || Boolean(extracted.minPrice));

  if (isSearchFollowUp) {
    return {
      intent: 'SEARCH_PRODUCT',
      constraints: { ...memoryState?.activeConstraints, ...extracted },
      topicChanged: false,
      isFollowUpRefinement: true,
      candidateIndex: null,
      cartItemIndex: null,
      compareIndices: [],
      searchQueries: [userText],
      origin: 'fallback',
      fallbackReason: reason,
      fallbackDetail: detail,
    };
  }

  // 15. General conversation (greetings, capability questions, chit-chat)
  if (/^(?:xin\s*chào|chào|hello|hi|hey|alo|bạn\s*có\s*thể\s*làm\s*gì|bạn\s*làm\s*được\s*gì|bạn\s*là\s*ai|cảm\s*ơn|thank)/iu.test(lower)) {
    return {
      intent: 'GENERAL_CONVERSATION',
      constraints: {},
      topicChanged: false,
      isFollowUpRefinement: false,
      candidateIndex: null,
      cartItemIndex: null,
      compareIndices: [],
      searchQueries: [],
      origin: 'fallback',
      fallbackReason: reason,
      fallbackDetail: detail,
    };
  }

  // 16. Explicit product search or apparel query
  if (
    /^(?:tìm|tim|search|gợi\s*ý|goi\s*y|xem|kiếm|kiem)/iu.test(lower) ||
    /(?<!\p{L})(?:áo|ao|quần|quan|váy|vay|đầm|dam|jacket|blazer|polo|shirt|t[- ]?shirt|hoodie|mũ|mu|túi|tui|thắt\s*lưng|that\s*lung|thể\s*thao|the\s*thao)(?!\p{L})/iu.test(lower)
  ) {
    const cleanFallbackQuery =
      extracted.productName?.replace(/\b(?:quần\s*bò|quan\s*bo)\b/iu, 'quần jean') ||
      (extracted.category ? extracted.category.replace(/_/g, ' ') : userText);
    return {
      intent: 'SEARCH_PRODUCT',
      constraints: extracted,
      topicChanged: true,
      isFollowUpRefinement: false,
      candidateIndex: null,
      cartItemIndex: null,
      compareIndices: [],
      searchQueries: [cleanFallbackQuery],
      origin: 'fallback',
      fallbackReason: reason,
      fallbackDetail: detail,
    };
  }

  return {
    intent: 'GENERAL_CONVERSATION',
    constraints: {},
    topicChanged: false,
    isFollowUpRefinement: false,
    candidateIndex: null,
    cartItemIndex: null,
    compareIndices: [],
    searchQueries: [],
    origin: 'fallback',
    fallbackReason: reason,
    fallbackDetail: detail,
  };
}

export async function planIntentWithLlm(params: {
  userText: string;
  history: ChatMessage[];
  memoryState: ShoppingMemoryState | null;
  llmConfig: LlmConfig;
  currentPageProduct?: PageProductContext | null;
}): Promise<SemanticPlan> {
  const { userText, history, memoryState, llmConfig, currentPageProduct } = params;
  if (!llmConfig.apiKey || llmConfig.provider === 'none') {
    return planDeterministicFallback(
      userText,
      memoryState,
      'MISSING_CONFIG',
      'No LLM API key configured',
      currentPageProduct
    );
  }

  const candidatesSummary = (memoryState?.candidateProducts || []).map((p, idx) => ({
    index: idx,
    id: p.id,
    name: p.name,
    price: p.finalPrice ?? p.price,
    colors: p.available_colors || [],
    sizes: p.available_sizes || [],
  }));

  const stateSummary = {
    lastIntent: memoryState?.userIntent || null,
    activeConstraints: memoryState?.activeConstraints || {},
    currentPageProduct: currentPageProduct
      ? {
          id: currentPageProduct.id || null,
          slug: currentPageProduct.slug || null,
          name: currentPageProduct.name || null,
        }
      : null,
    selectedProduct: memoryState?.selectedProduct
      ? { id: memoryState.selectedProduct.id, name: memoryState.selectedProduct.name }
      : null,
    selectedColor: memoryState?.selectedColor || null,
    selectedSize: memoryState?.selectedSize || null,
    quantity: memoryState?.quantity || 1,
    candidates: candidatesSummary,
    cartItemsCount: memoryState?.lastCartItems?.length || 0,
  };

  const plannerPrompt = [
    'You are the Semantic Intent Planner for Atelier Vérité (a Vietnamese fashion e-commerce store).',
    'Analyze the user message and conversation state. Return ONLY a single valid JSON object (no markdown fences, no commentary).',
    '',
    'Allowed intents:',
    '- SEARCH_PRODUCT: searching/browsing products by name, category, color, size, price range (e.g. "Tìm áo thể thao", "Tìm áo dưới 200 ngàn").',
    '- PRODUCT_DETAILS: asking to view details/material/stock/variants of a specific product (e.g. "Cho tôi xem áo thể thao", "Sản phẩm này còn size M không?").',
    '- PRODUCT_SUMMARY: asking for a concise product summary, key highlights, overview (e.g. "Tóm tắt sản phẩm này", "Tóm tắt áo khoác dạ", "Sản phẩm này có gì nổi bật?").',
    '- REVIEW_SUMMARY: asking for a summary of customer reviews/ratings/feedback/pros & cons, or whether customers like a product (e.g. "Tóm tắt đánh giá sản phẩm này", "Review áo blazer thế nào?", "Sản phẩm này có tốt không?").',
    '- SIZE_CONSULTATION: asking which clothing size fits given height/weight/measurements (e.g. "Tôi cao 1m70 nặng 65kg nên mặc size gì?", "Tư vấn size cho người 1m62 50kg", "What size fits 170cm 65kg?").',
    '- PRODUCT_COMPARISON: comparing 2+ products (e.g. "so sánh hai mẫu áo này").',
    '- FASHION_ADVICE: style advice (minimalist, office, casual, streetwear, vintage).',
    '- OCCASION_RECOMMENDATION: outfit/clothing for an occasion (tiệc cưới, đi làm, đi biển, tập gym, hẹn hò, sinh nhật, đi chơi, du lịch, sự kiện trang trọng).',
    '- BUDGET_RECOMMENDATION: recommending items/outfits given a budget (e.g. "ngân sách 500 ngàn tư vấn bộ đồ đi tiệc").',
    '- OUTFIT_RECOMMENDATION: styling/pairing items together (e.g. "phối đồ với quần jean đen").',
    '- ADD_TO_CART: user explicitly wants to add item(s) to cart (e.g. "Thêm áo thể thao vào giỏ hàng", "Thêm 2 áo thể thao size M"), or is answering color/size/quantity to complete an active ADD_TO_CART flow.',
    '- REMOVE_FROM_CART: removing an item from cart (e.g. "Bỏ áo thể thao khỏi giỏ hàng", "bỏ mẫu thứ hai khỏi giỏ").',
    '- UPDATE_CART: changing quantity of an item in cart.',
    '- UPDATE_CART_VARIANT: changing size or color of an item already in cart (e.g. "Đổi áo thể thao sang size L").',
    '- VIEW_CART: viewing current cart.',
    '- CHECKOUT: paying/checking out from cart (e.g. "Thanh toán áo thể thao", "thanh toán", "mua ngay", "chốt đơn").',
    '- BUY_INTENT: user says "Mua <product>" without specifying cart vs direct checkout (e.g. "Mua áo thể thao"). Clarify flow / resolve product & variants.',
    '- ORDER_TRACKING: checking order status/history.',
    '- POLICY_LOOKUP: store policies (đổi trả, bảo hành, giao hàng, thanh toán, bảng size, liên hệ).',
    '- GENERAL_CONVERSATION: greetings, "bạn có thể làm gì?", thanks, chit-chat.',
    '- HUMAN_SUPPORT: asking to talk to human staff/CSKH.',
    '',
    'JSON Schema:',
    '{',
    '  "intent": "<one of the 18 intents>",',
    '  "topicChanged": <boolean: true if starting a new search/occasion/topic/product unrelated to previous candidates; false if refining previous search or continuing ADD_TO_CART/BUY_INTENT/COMPARISON/CHECKOUT/REMOVE_FROM_CART/UPDATE_CART_VARIANT>,',
    '  "isFollowUpRefinement": <boolean: true if user only adds color/size/quantity/price filter or picks candidate from previous turn>,',
    '  "candidateIndex": <number 0-based or null: e.g. "mẫu đầu tiên"->0, "mẫu thứ hai"->1>,',
    '  "cartItemIndex": <number 0-based or null: e.g. "bỏ mẫu thứ hai khỏi giỏ"->1>,',
    '  "compareIndices": <array of 0-based indices from candidates if comparing, e.g. [0,1]>,',
    '  "constraints": {',
    '    "productName": <string or null: exact requested product name e.g. "áo thể thao"; MUST be null if user only specifies color/size/quantity like "Size M" or "Màu đen, 2 cái">,',
    '    "category": <"ao"|"ao_khoac"|"ao_so_mi"|"ao_thun"|"do_the_thao"|"ao_len"|"ao_hoodie"|"ao_polo"|"quan"|"quan_jean"|"quan_tay"|"quan_short"|"dam_vay"|"phu_kien"|null>,',
    '    "gender": <"nam"|"nu"|"unisex"|null — ONLY if explicitly mentioned, NEVER assume>,',
    '    "occasion": <"wedding"|"office"|"beach"|"sport"|"date"|string|null>,',
    '    "style": <"minimalist"|"office"|"casual"|"vintage"|string|null>,',
    '    "color": <string or null>,',
    '    "size": <string uppercase or null>,',
    '    "quantity": <number or null>,',
    '    "minPrice": <number in VND or null>,',
    '    "maxPrice": <number in VND or null>,',
    '    "maxPriceExclusive": <boolean: true ONLY for strict "dưới X" / "nhỏ hơn X" / "< X">,',
    '    "budget": <number in VND or null>,',
    '    "material": <string or null>,',
    '    "inStock": <boolean or null>',
    '  },',
    '  "searchQueries": <array of 1-3 short clean product/category search keywords WITHOUT price/budget words (e.g. ["áo"] or ["áo sơ mi", "áo polo"], NEVER ["áo dưới 200 ngàn"]); [] for GENERAL_CONVERSATION/HUMAN_SUPPORT/POLICY_LOOKUP/VIEW_CART/ORDER_TRACKING>',
    '}',
    '',
    'CRITICAL RULES:',
    '1. Do NOT classify "Áo cho tiệc cưới" as plain SEARCH_PRODUCT — use OCCASION_RECOMMENDATION with occasion="wedding", category="ao".',
    '2. Do NOT classify "Thêm áo thể thao vào giỏ" or "Thêm 2 áo thể thao size M" as SEARCH_PRODUCT — use ADD_TO_CART with productName="áo thể thao".',
    '3. Distinguish carefully: "Tìm áo thể thao" -> SEARCH_PRODUCT; "Cho tôi xem áo thể thao" -> PRODUCT_DETAILS; "Thêm áo thể thao vào giỏ hàng" -> ADD_TO_CART; "Đổi áo thể thao sang size L" -> UPDATE_CART_VARIANT; "Bỏ áo thể thao khỏi giỏ hàng" -> REMOVE_FROM_CART; "Thanh toán áo thể thao" -> CHECKOUT; "Mua áo thể thao" -> BUY_INTENT.',
    '4. If stateSummary.lastIntent is ADD_TO_CART (or selectedProduct is set) and user replies ONLY with variant info like "Size M", "Màu đen, 2 cái", keep intent="ADD_TO_CART", topicChanged=false, constraints.productName=null.',
    '5. For "Phối đồ với quần jean đen", use OUTFIT_RECOMMENDATION and searchQueries for complementary tops/jackets/accessories (e.g. ["áo sơ mi", "áo thun", "áo polo", "áo khoác"]).',
    '6. For "Tôi có ngân sách 500 ngàn, tư vấn một bộ đồ đi tiệc", use BUDGET_RECOMMENDATION (or OUTFIT_RECOMMENDATION) with occasion="wedding", budget=500000, maxPrice=500000, and searchQueries for party outfit options.',
    '7. Never invent gender or budget if not stated by the user.',
    '8. If stateSummary.currentPageProduct is present and the user refers to "sản phẩm này", "mẫu này", "cái này", or omits the product name when asking for summary/reviews/details/variants, set constraints.productName=null and topicChanged=false so the system uses currentPageProduct. If the user explicitly names a DIFFERENT product, put that name in constraints.productName.',
    '',
    `Current conversation state: ${JSON.stringify(stateSummary)}`,
  ].join('\n');

  const recentHistory = clipHistoryWindow(history);

  try {
    const res = await fetch(`${llmConfig.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${llmConfig.apiKey}`,
      },
      body: JSON.stringify({
        model: llmConfig.model,
        messages: [
          { role: 'system', content: plannerPrompt },
          ...recentHistory,
          { role: 'user', content: userText },
        ],
        temperature: 0.1,
        max_tokens: 550,
      }),
      signal: AbortSignal.timeout(12000),
    });

    if (!res.ok) {
      const bodyText = await res.text().catch(() => '');
      const failure = classifyProviderError(res.status, bodyText);
      return planDeterministicFallback(userText, memoryState, failure.code, failure.detail, currentPageProduct);
    }

    const json = (await res.json()) as any;
    const rawContent = String(json?.choices?.[0]?.message?.content || '');
    const match = rawContent.match(/\{[\s\S]*\}/);
    if (!match) {
      return planDeterministicFallback(
        userText,
        memoryState,
        'INVALID_RESPONSE',
        'Planner did not return JSON',
        currentPageProduct
      );
    }

    const parsed = JSON.parse(match[0]) as any;
    const intent: CustomerIntent = VALID_INTENTS.has(parsed?.intent)
      ? parsed.intent
      : planDeterministicFallback(userText, memoryState, 'MISSING_CONFIG', 'Fallback intent', currentPageProduct).intent;

    // Cross-check deterministic constraints (like strict VND numbers / exclusive "dưới") so arithmetic never drifts
    const det = extractConstraintsDeterministic(userText);
    const llmC = (parsed?.constraints && typeof parsed.constraints === 'object') ? parsed.constraints : {};
    const mergedConstraints: StructuredConstraints = {
      productName: det.productName ?? (typeof llmC.productName === 'string' && llmC.productName.split(/\s+/).length <= 5 ? llmC.productName : null),
      category: llmC.category ?? det.category ?? null,
      gender: llmC.gender ?? det.gender ?? null,
      occasion: llmC.occasion ?? det.occasion ?? null,
      style: llmC.style ?? det.style ?? null,
      color: llmC.color ?? det.color ?? null,
      size: llmC.size ? String(llmC.size).toUpperCase() : det.size ?? null,
      quantity: typeof llmC.quantity === 'number' ? llmC.quantity : det.quantity ?? null,
      minPrice: det.minPrice ?? (typeof llmC.minPrice === 'number' ? llmC.minPrice : null),
      maxPrice: det.maxPrice ?? (typeof llmC.maxPrice === 'number' ? llmC.maxPrice : null),
      maxPriceExclusive: det.maxPrice !== undefined && det.maxPrice !== null
        ? Boolean(det.maxPriceExclusive)
        : Boolean(llmC.maxPriceExclusive),
      budget: det.budget ?? (typeof llmC.budget === 'number' ? llmC.budget : null),
      material: llmC.material ?? det.material ?? null,
      inStock: typeof llmC.inStock === 'boolean' ? llmC.inStock : det.inStock ?? null,
    };

    return {
      intent,
      constraints: mergedConstraints,
      topicChanged: Boolean(parsed?.topicChanged),
      isFollowUpRefinement: Boolean(parsed?.isFollowUpRefinement),
      candidateIndex: typeof parsed?.candidateIndex === 'number' ? parsed.candidateIndex : parseCandidateIndex(userText.toLowerCase()),
      cartItemIndex: typeof parsed?.cartItemIndex === 'number' ? parsed.cartItemIndex : null,
      compareIndices: Array.isArray(parsed?.compareIndices)
        ? parsed.compareIndices.filter((n: unknown) => typeof n === 'number')
        : [],
      searchQueries: Array.isArray(parsed?.searchQueries)
        ? parsed.searchQueries.map((s: unknown) => String(s || '').trim()).filter(Boolean).slice(0, 3)
        : [],
      origin: 'live_llm',
    };
  } catch (err) {
    const failure = classifyProviderError(undefined, '', err);
    return planDeterministicFallback(userText, memoryState, failure.code, failure.detail, currentPageProduct);
  }
}
