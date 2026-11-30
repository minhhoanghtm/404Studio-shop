import {
  CandidateProduct,
  ChatMessage,
  CustomerIntent,
  StructuredConstraints,
} from '../types/index.js';
import {
  classifyProviderError,
  LlmConfig,
  ProviderFailureCode,
} from './IntentPlanner.js';

export interface ResponseContext {
  userText: string;
  intent: CustomerIntent;
  constraints: StructuredConstraints;
  history: ChatMessage[];
  candidateProducts: CandidateProduct[];
  selectedProduct: CandidateProduct | null;
  suggestedVariants?: { colors?: string[]; sizes?: string[] };
  missingFields?: Array<'color' | 'size'>;
  selectedVariant?: { color?: string | null; size?: string | null; quantity?: number };
  missingVariantReason?: string;
  actionResult?: any;
  pendingAction?: any;
  cartData?: any;
  orderData?: any;
  policySources?: Array<{ id: string; title?: string; snippet?: string }>;
  productDetailsList?: any[];
  executedTools: string[];
}

export interface GeneratedResponse {
  reply: string;
  origin: 'live_llm' | 'fallback';
  fallbackReason?: ProviderFailureCode;
  fallbackDetail?: string;
}

function formatPriceVnd(price?: number): string {
  return typeof price === 'number' && Number.isFinite(price)
    ? `${price.toLocaleString('vi-VN')}đ`
    : 'Chưa có giá bán';
}

function buildIntentInstructions(ctx: ResponseContext): string {
  switch (ctx.intent) {
    case 'SEARCH_PRODUCT':
    case 'BUDGET_RECOMMENDATION':
      return (
        'Đi thẳng vào câu trả lời, KHÔNG mở đầu bằng "Chào quý khách" hay "Chào mừng Quý khách". ' +
        'Nêu ngắn gọn các bộ lọc đã áp dụng (danh mục, khoảng giá/ngân sách, màu sắc, kích cỡ nếu có) và nhận xét tổng quan về số lượng/tầm giá tìm được. ' +
        'Giao diện đã tự hiển thị Thẻ Sản Phẩm (tên, ảnh, giá, nút Xem/Thêm giỏ) ngay bên dưới, nên KHÔNG lặp lại danh sách liệt kê từng sản phẩm trong văn bản, KHÔNG in link ảnh hay ID. ' +
        'Nếu không có sản phẩm phù hợp, thông báo trung thực và gợi ý điều chỉnh bộ lọc.'
      );
    case 'OCCASION_RECOMMENDATION':
    case 'FASHION_ADVICE':
    case 'OUTFIT_RECOMMENDATION':
      return (
        'Giải thích rõ VÌ SAO các thiết kế được chọn phù hợp với hoàn cảnh/phong cách/phối đồ và ngân sách (nếu có) dựa trên dữ liệu thực tế (chất liệu, phom dáng, màu sắc trong mô tả). ' +
        'Nếu kho chưa có đúng món trang phục chuyên biệt (ví dụ vest/tuxedo), nói trung thực và gợi ý lựa chọn phù hợp nhất hiện có. Không bịa thuộc tính không có trong dữ liệu.'
      );
    case 'PRODUCT_COMPARISON':
      return (
        'So sánh các sản phẩm theo dữ liệu thực tế (giá bán, danh mục, chất liệu/mô tả, màu sắc, kích cỡ, tồn kho) bằng bảng Markdown gọn gàng hoặc gạch đầu dòng rõ ràng, và gợi ý cách chọn phù hợp.'
      );
    case 'PRODUCT_DETAILS':
      return 'Cung cấp thông tin chi tiết chính xác về sản phẩm (giá, màu sắc, kích cỡ, tồn kho, mô tả thực tế).';
    case 'ADD_TO_CART':
      return (
        'Khi người dùng đã chọn rõ một sản phẩm (`selectedProduct`), giữ nguyên sản phẩm đó và CHỈ hỏi đúng trường biến thể còn thiếu trong `missingFields` (ví dụ: nếu đã có size thì CHỈ hỏi màu sắc; nếu đã có màu thì CHỈ hỏi size; KHÔNG hỏi lại thông tin đã cung cấp). ' +
        'Nếu khách chọn màu/size không còn hàng hoặc không tồn tại, thông báo trung thực theo `missingVariantReason` / `actionResult` và chỉ nêu đúng các màu/size hợp lệ trong `suggestedVariants`. ' +
        'Nếu không có `selectedProduct` nhưng có nhiều `candidateProducts` phù hợp, mới liệt kê ngắn gọn các mẫu tìm được để khách chọn mẫu. ' +
        'Nếu đã tạo `pendingAction` xác nhận, tóm tắt chính xác tên sản phẩm, màu sắc, size, số lượng, tổng tạm tính và mời khách xác nhận.'
      );
    case 'UPDATE_CART_VARIANT':
      return (
        'Nếu có `pendingAction` (`update_cart_variant`), tóm tắt rõ sản phẩm trong giỏ, biến thể cũ -> biến thể mới (màu, size, số lượng) và mời khách bấm Xác nhận. ' +
        'Nếu hết hàng hoặc biến thể không hợp lệ, nêu chính xác các màu/size còn hàng theo dữ liệu hệ thống.'
      );
    case 'BUY_INTENT':
      return (
        'Người dùng vừa bày tỏ ý định mua ("Mua <sản phẩm>"). ' +
        'Dựa trên `selectedProduct`, `suggestedVariants` và `cartData` thực tế: cung cấp ngắn gọn giá và các màu/size đang có, đồng thời làm rõ luồng thuận tiện nhất — hỏi khách muốn **thêm vào giỏ hàng** (kèm chọn biến thể nếu còn thiếu) hay **kiểm tra giỏ / tiến hành thanh toán**. KHÔNG tự ý tạo đơn hàng.'
      );
    case 'REMOVE_FROM_CART':
    case 'UPDATE_CART':
    case 'VIEW_CART':
      return 'Thông báo rõ ràng dựa trên dữ liệu giỏ hàng hoặc kết quả cập nhật thực tế từ hệ thống (hoặc nhắc đăng nhập nếu AUTH_REQUIRED).';
    case 'CHECKOUT':
      return 'Dựa trên kết quả giỏ hàng và giữ hàng (reservation) thực tế: nếu đang chờ xác nhận, mời khách bấm Tiếp tục thanh toán; nếu giỏ trống hoặc thiếu sản phẩm hoặc chưa đăng nhập, thông báo rõ ràng.';
    case 'ORDER_TRACKING':
      return 'Tóm tắt tình trạng đơn hàng từ dữ liệu thực tế hoặc hướng dẫn đăng nhập nếu AUTH_REQUIRED.';
    case 'POLICY_LOOKUP':
      return 'Trả lời chính xác dựa trên nội dung chính sách cửa hàng được cung cấp, ngắn gọn, dễ hiểu.';
    case 'HUMAN_SUPPORT':
      return 'Thông báo nhẹ nhàng rằng đã sẵn sàng kết nối với chuyên viên CSKH và hướng dẫn bấm nút chuyển sang Chat với nhân viên.';
    case 'GENERAL_CONVERSATION':
    default:
      return 'Trả lời tự nhiên, lịch thiệp, không tự động liệt kê hay tìm kiếm sản phẩm khi khách chưa hỏi mua/tìm đồ.';
  }
}

export function buildFallbackResponse(
  ctx: ResponseContext,
  reason: ProviderFailureCode = 'MISSING_CONFIG',
  detail = 'No live LLM available'
): GeneratedResponse {
  const { intent, candidateProducts, selectedProduct, suggestedVariants, pendingAction, actionResult } = ctx;

  if (intent === 'HUMAN_SUPPORT') {
    return {
      reply: 'Em đã sẵn sàng chuyển cuộc trò chuyện sang bộ phận Chuyên viên Tư vấn & CSKH. Quý khách vui lòng nhấn nút **Chuyển sang nhân viên** bên dưới để được hỗ trợ trực tiếp ạ.',
      origin: 'fallback',
      fallbackReason: reason,
      fallbackDetail: detail,
    };
  }

  if (intent === 'POLICY_LOOKUP') {
    const snippet = ctx.policySources?.[0]?.snippet;
    const reply = snippet
      ? `Theo chính sách chính thức của Atelier Vérité:\n\n${snippet}`
      : 'Atelier Vérité hỗ trợ đổi trả trong vòng 7 ngày đối với sản phẩm còn nguyên tem mác và chưa qua sử dụng. Quý khách cần kiểm tra thêm điều khoản nào ạ?';
    return { reply, origin: 'fallback', fallbackReason: reason, fallbackDetail: detail };
  }

  if (intent === 'VIEW_CART') {
    if (ctx.cartData?.success === false) {
      return {
        reply: ctx.cartData.message || 'Quý khách vui lòng đăng nhập để xem giỏ hàng.',
        origin: 'fallback',
        fallbackReason: reason,
        fallbackDetail: detail,
      };
    }
    const items = Array.isArray(ctx.cartData?.items) ? ctx.cartData.items : [];
    if (items.length === 0) {
      return {
        reply: 'Giỏ hàng của quý khách hiện đang trống.',
        origin: 'fallback',
        fallbackReason: reason,
        fallbackDetail: detail,
      };
    }
    const lines = items.map(
      (it: any, idx: number) =>
        `${idx + 1}. **${it.product_name || it.name}** (${it.color || 'Tiêu chuẩn'}, Size ${it.size || 'Freesize'}) x${it.quantity} — ${it.price_formatted || formatPriceVnd(it.price)}`
    );
    return {
      reply: `Giỏ hàng hiện có ${items.length} sản phẩm (Tổng: **${ctx.cartData.total_price || '0đ'}**):\n\n${lines.join('\n')}`,
      origin: 'fallback',
      fallbackReason: reason,
      fallbackDetail: detail,
    };
  }

  if (intent === 'REMOVE_FROM_CART' || intent === 'UPDATE_CART' || intent === 'UPDATE_CART_VARIANT') {
    if (pendingAction?.status === 'PENDING_CONFIRMATION' || pendingAction?.requiresConfirmation) {
      const item = pendingAction.items?.[0];
      return {
        reply: `Sẵn sàng đổi **${item?.name || 'sản phẩm trong giỏ'}** sang màu **${item?.color || 'Tiêu chuẩn'}**, size **${item?.size || 'Freesize'}** (SL: ${item?.quantity || 1}). Quý khách vui lòng bấm **Xác nhận thao tác** bên dưới để cập nhật giỏ hàng.`,
        origin: 'fallback',
        fallbackReason: reason,
        fallbackDetail: detail,
      };
    }
    return {
      reply: actionResult?.message || 'Không thể cập nhật giỏ hàng lúc này.',
      origin: 'fallback',
      fallbackReason: reason,
      fallbackDetail: detail,
    };
  }

  if (intent === 'BUY_INTENT') {
    if (selectedProduct) {
      const colors = suggestedVariants?.colors?.join(', ');
      const sizes = suggestedVariants?.sizes?.join(', ');
      const hintParts = [
        colors ? `Màu hiện có: **${colors}**` : '',
        sizes ? `Size hiện có: **${sizes}**` : '',
      ].filter(Boolean);
      return {
        reply: `Quý khách đang quan tâm mua **${selectedProduct.name}** (${formatPriceVnd(selectedProduct.finalPrice ?? selectedProduct.price)})${hintParts.length ? ` — ${hintParts.join(' | ')}` : ''}.\n\nQuý khách muốn **thêm sản phẩm vào giỏ hàng** để chọn biến thể hay **tiến hành thanh toán** ngay ạ?`,
        origin: 'fallback',
        fallbackReason: reason,
        fallbackDetail: detail,
      };
    }
    return {
      reply: 'Quý khách đang muốn mua sản phẩm nào ạ? Vui lòng cho em biết tên sản phẩm để em kiểm tra biến thể còn hàng và hỗ trợ thêm vào giỏ hoặc thanh toán nhé.',
      origin: 'fallback',
      fallbackReason: reason,
      fallbackDetail: detail,
    };
  }

  if (intent === 'CHECKOUT') {
    return {
      reply: actionResult?.message || pendingAction?.message || 'Không thể chuẩn bị thanh toán lúc này.',
      origin: 'fallback',
      fallbackReason: reason,
      fallbackDetail: detail,
    };
  }

  if (intent === 'ORDER_TRACKING') {
    if (typeof ctx.orderData === 'string') {
      return { reply: ctx.orderData, origin: 'fallback', fallbackReason: reason, fallbackDetail: detail };
    }
    if (Array.isArray(ctx.orderData) && ctx.orderData.length > 0) {
      const list = ctx.orderData
        .map((o: any) => `- Đơn \`${o.order_id}\`: ${o.status} — ${o.total_price} (${o.created_at})`)
        .join('\n');
      return {
        reply: `Các đơn hàng gần đây của quý khách:\n\n${list}`,
        origin: 'fallback',
        fallbackReason: reason,
        fallbackDetail: detail,
      };
    }
    return {
      reply: ctx.orderData?.message || 'Hiện chưa tìm thấy thông tin đơn hàng.',
      origin: 'fallback',
      fallbackReason: reason,
      fallbackDetail: detail,
    };
  }

  if (intent === 'ADD_TO_CART') {
    if (actionResult?.code === 'AUTH_REQUIRED') {
      return {
        reply: actionResult.message || 'Quý khách cần đăng nhập tài khoản khách hàng để thêm sản phẩm vào giỏ hàng.',
        origin: 'fallback',
        fallbackReason: reason,
        fallbackDetail: detail,
      };
    }
    if (pendingAction?.status === 'PENDING_CONFIRMATION' || pendingAction?.requiresConfirmation) {
      const item = pendingAction.items?.[0];
      return {
        reply: `Đã kiểm tra tồn kho cho **${item?.name || selectedProduct?.name}** (Màu: ${item?.color || 'Mặc định'}, Size: ${item?.size || 'Freesize'}, Số lượng: ${item?.quantity || 1}). Quý khách vui lòng bấm **Xác nhận thao tác** bên dưới để thêm vào giỏ hàng.`,
        origin: 'fallback',
        fallbackReason: reason,
        fallbackDetail: detail,
      };
    }
    if (ctx.missingVariantReason) {
      return {
        reply: ctx.missingVariantReason,
        origin: 'fallback',
        fallbackReason: reason,
        fallbackDetail: detail,
      };
    }
    if (selectedProduct) {
      const colors = suggestedVariants?.colors?.join(', ');
      const sizes = suggestedVariants?.sizes?.join(', ');
      const missing = ctx.missingFields || [];
      let promptQuestion = 'Vui lòng chọn biến thể còn thiếu';
      if (missing.length === 1 && missing[0] === 'color') {
        promptQuestion = `Quý khách muốn chọn **màu nào**${colors ? ` (Màu hiện có: **${colors}**)` : ''}?`;
      } else if (missing.length === 1 && missing[0] === 'size') {
        promptQuestion = `Quý khách muốn chọn **size nào**${sizes ? ` (Size hiện có: **${sizes}**)` : ''}?`;
      } else {
        const hintParts = [
          colors ? `Màu hiện có: **${colors}**` : '',
          sizes ? `Size hiện có: **${sizes}**` : '',
        ].filter(Boolean);
        promptQuestion = `Vui lòng chọn **màu sắc / size** còn thiếu${hintParts.length ? ` (${hintParts.join(' | ')})` : ''} để em kiểm tra tồn kho và thêm vào giỏ nhé.`;
      }
      return {
        reply: `Đã xác định sản phẩm **${selectedProduct.name}** (${formatPriceVnd(selectedProduct.finalPrice ?? selectedProduct.price)}). ${promptQuestion}`,
        origin: 'fallback',
        fallbackReason: reason,
        fallbackDetail: detail,
      };
    }
    if (candidateProducts.length > 1) {
      const listSummary = candidateProducts
        .map((p) => `- **${p.name}** (${formatPriceVnd(p.finalPrice ?? p.price)})`)
        .join('\n');
      return {
        reply: `Em tìm thấy một số thiết kế phù hợp, quý khách muốn thêm mẫu nào vào giỏ hàng ạ?\n\n${listSummary}`,
        origin: 'fallback',
        fallbackReason: reason,
        fallbackDetail: detail,
      };
    }
    if (candidateProducts.length === 0) {
      return {
        reply: 'Hiện chưa tìm thấy sản phẩm phù hợp để thêm vào giỏ hàng. Quý khách có thể nêu rõ tên sản phẩm giúp em không ạ?',
        origin: 'fallback',
        fallbackReason: reason,
        fallbackDetail: detail,
      };
    }
  }

  if (intent === 'PRODUCT_COMPARISON') {
    const items = ctx.productDetailsList?.length ? ctx.productDetailsList : candidateProducts;
    if (items.length < 2) {
      return {
        reply: 'Hiện chưa có đủ 2 sản phẩm trong ngữ cảnh để so sánh. Quý khách muốn tìm và chọn 2 mẫu nào ạ?',
        origin: 'fallback',
        fallbackReason: reason,
        fallbackDetail: detail,
      };
    }
    const lines = items.slice(0, 3).map(
      (p: any) =>
        `- **${p.name}**: ${p.new_price || formatPriceVnd(p.finalPrice ?? p.price)} | Màu: ${(p.available_colors || []).join(', ') || 'N/A'} | Size: ${(p.available_sizes || []).join(', ') || 'N/A'}`
    );
    return {
      reply: `So sánh nhanh các mẫu đang xem:\n\n${lines.join('\n')}`,
      origin: 'fallback',
      fallbackReason: reason,
      fallbackDetail: detail,
    };
  }

  if (intent === 'PRODUCT_DETAILS' && ctx.productDetailsList?.[0]) {
    const d = ctx.productDetailsList[0];
    return {
      reply: `Thông tin chi tiết **${d.name}**:\n- Giá bán: **${d.new_price}**\n- Màu có sẵn: ${(d.available_colors || []).join(', ') || 'N/A'}\n- Size có sẵn: ${(d.available_sizes || []).join(', ') || 'N/A'}\n- Tồn kho: ${d.total_stock ?? 0}\n- Mô tả: ${d.description || 'Đang cập nhật.'}`,
      origin: 'fallback',
      fallbackReason: reason,
      fallbackDetail: detail,
    };
  }

  if (
    intent === 'SEARCH_PRODUCT' ||
    intent === 'BUDGET_RECOMMENDATION' ||
    intent === 'OCCASION_RECOMMENDATION' ||
    intent === 'FASHION_ADVICE' ||
    intent === 'OUTFIT_RECOMMENDATION'
  ) {
    if (candidateProducts.length === 0) {
      return {
        reply: 'Hiện cửa hàng chưa tìm thấy sản phẩm phù hợp với tiêu chí quý khách vừa nêu. Quý khách có thể điều chỉnh lại màu sắc, kích cỡ hoặc mức giá để em kiểm tra thêm ạ.',
        origin: 'fallback',
        fallbackReason: reason,
        fallbackDetail: detail,
      };
    }
    const listSummary = candidateProducts
      .map((p) => `- **${p.name}** (${formatPriceVnd(p.finalPrice ?? p.price)})`)
      .join('\n');
    return {
      reply: `Các lựa chọn phù hợp hiện có tại Atelier Vérité:\n\n${listSummary}`,
      origin: 'fallback',
      fallbackReason: reason,
      fallbackDetail: detail,
    };
  }

  return {
    reply: 'Chào quý khách! Em là trợ lý mua sắm của Atelier Vérité. Quý khách cần tìm trang phục, tư vấn phối đồ hay kiểm tra đơn hàng, giỏ hàng ạ?',
    origin: 'fallback',
    fallbackReason: reason,
    fallbackDetail: detail,
  };
}

export async function generateDynamicResponse(
  ctx: ResponseContext,
  llmConfig: LlmConfig
): Promise<GeneratedResponse> {
  if (!llmConfig.apiKey || llmConfig.provider === 'none') {
    return buildFallbackResponse(ctx, 'MISSING_CONFIG', 'No LLM API key configured');
  }

  const systemPrompt = [
    'Bạn là Stylist & Chuyên viên Tư vấn Mua sắm cao cấp của Atelier Vérité (Haute Couture & Ready-to-Wear).',
    'Giao tiếp bằng tiếng Việt tự nhiên, tinh tế, đi thẳng vào trọng tâm (KHÔNG mở đầu bằng câu chào cố định như "Chào quý khách" / "Chào mừng Quý khách" trừ khi khách vừa chào hỏi; KHÔNG kết thúc bằng câu mẫu "Quý khách muốn chọn mẫu nào?").',
    'Sử dụng Markdown chuẩn khi cần (*in nghiêng*, **in đậm**, danh sách gạch đầu dòng khi tư vấn/so sánh, bảng so sánh).',
    '',
    'NGUYÊN TẮC TRUNG THỰC DỮ LIỆU (TUYỆT ĐỐI):',
    '1. Chỉ sử dụng tên sản phẩm, giá bán, màu sắc, kích cỡ, tồn kho, mô tả và thông tin giỏ hàng/đơn hàng có trong GROUNDED_DATA bên dưới.',
    '2. Tuyệt đối KHÔNG bịa ID sản phẩm, variant ID, giá, chất liệu hay tồn kho.',
    '3. Không in URL ảnh thô hoặc MongoDB ObjectId trong câu trả lời.',
    '4. Không tự giả định giới tính hay ngân sách khi khách không cung cấp.',
    '',
    `NHIỆM VỤ CHO INTENT [${ctx.intent}]:`,
    buildIntentInstructions(ctx),
  ].join('\n');

  const groundedPayload = {
    intent: ctx.intent,
    constraints: ctx.constraints,
    executedTools: ctx.executedTools,
    candidateProducts: ctx.candidateProducts.map((p, idx) => ({
      index: idx + 1,
      name: p.name,
      category: p.categoryName,
      price: formatPriceVnd(p.finalPrice ?? p.price),
      colors: p.available_colors,
      sizes: p.available_sizes,
      stock: p.stock,
      description: p.description,
    })),
    selectedProduct: ctx.selectedProduct
      ? {
          name: ctx.selectedProduct.name,
          price: formatPriceVnd(ctx.selectedProduct.finalPrice ?? ctx.selectedProduct.price),
        }
      : null,
    suggestedVariants: ctx.suggestedVariants || null,
    missingFields: ctx.missingFields || [],
    selectedVariant: ctx.selectedVariant || null,
    missingVariantReason: ctx.missingVariantReason || null,
    pendingAction: ctx.pendingAction
      ? {
          actionType: ctx.pendingAction.actionType,
          status: ctx.pendingAction.status,
          items: ctx.pendingAction.items,
          totalEstimatedPriceFormatted: ctx.pendingAction.totalEstimatedPriceFormatted,
          holdDurationFormatted: ctx.pendingAction.holdDurationFormatted,
        }
      : null,
    actionResult: ctx.actionResult || null,
    cartData: ctx.cartData || null,
    orderData: ctx.orderData || null,
    productDetails: ctx.productDetailsList || null,
    policySources: ctx.policySources || null,
  };

  const recentHistory = ctx.history.slice(-6).map((m) => ({
    role: m.role === 'assistant' ? 'assistant' : 'user',
    content: m.content,
  }));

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
          { role: 'system', content: systemPrompt },
          ...recentHistory,
          {
            role: 'user',
            content: `Yêu cầu hiện tại của khách: "${ctx.userText}"\n\nGROUNDED_DATA:\n${JSON.stringify(groundedPayload, null, 2)}`,
          },
        ],
        temperature: 0.35,
        max_tokens: 900,
      }),
      signal: AbortSignal.timeout(15000),
    });

    if (!res.ok) {
      const bodyText = await res.text().catch(() => '');
      const failure = classifyProviderError(res.status, bodyText);
      return buildFallbackResponse(ctx, failure.code, failure.detail);
    }

    const json = (await res.json()) as any;
    const text = String(json?.choices?.[0]?.message?.content || '').trim();
    if (!text) {
      return buildFallbackResponse(ctx, 'INVALID_RESPONSE', 'Empty completion content');
    }

    return { reply: text, origin: 'live_llm' };
  } catch (err) {
    const failure = classifyProviderError(undefined, '', err);
    return buildFallbackResponse(ctx, failure.code, failure.detail);
  }
}
