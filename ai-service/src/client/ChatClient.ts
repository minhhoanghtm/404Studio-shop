import {
  ChatResponsePayload,
  CandidateProduct,
  CustomerIntent,
  PageProductContext,
  StructuredConstraints,
} from '../types/index.js';
import { ShoppingMemoryAdvisor } from '../memory/ShoppingMemoryAdvisor.js';
import { QuestionAnswerAdvisor } from '../rag/QuestionAnswerAdvisor.js';
import { ToolRegistry } from '../tools/ToolRegistry.js';
import { SafetyGuardrails } from '../security/SafetyGuardrails.js';
import { BackendAuthContext } from '../tools/NodeBackendClient.js';
import {
  LlmConfig,
  planDeterministicFallback,
  planIntentWithLlm,
  resolveLlmConfig,
  SemanticPlan,
} from './IntentPlanner.js';
import {
  buildFallbackResponse,
  generateDynamicResponse,
  ResponseContext,
} from './ResponseGenerator.js';

function normalizeStr(s: string): string {
  return String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .trim();
}

function extractSearchItems(result: unknown): CandidateProduct[] {
  const value = result as any;
  const rawList = Array.isArray(value)
    ? value
    : Array.isArray(value?.results)
      ? value.results
      : Array.isArray(value?.data?.results)
        ? value.data.results
        : Array.isArray(value?.data)
          ? value.data
          : [];

  return rawList
    .map((item: any) => {
      const product = item?.product || item?.metadata || item;
      const id = product?._id || product?.id || item?.sourceId;
      if (!id) return null;
      const price = product?.price ?? product?.price_number ?? product?.new_price;
      const numericPrice = typeof price === 'number' ? price : Number(String(price).replace(/[^\d]/g, ''));
      return {
        id: String(id),
        name: String(product?.name || product?.title || 'Sản phẩm Atelier'),
        slug: product?.slug,
        categoryName: product?.category_name || product?.categoryName,
        description: product?.description,
        price: Number.isFinite(numericPrice) ? numericPrice : undefined,
        finalPrice: Number.isFinite(numericPrice) ? numericPrice : undefined,
        stock: typeof product?.stock === 'number' ? product.stock : undefined,
        image: product?.image || product?.displayProduct?.[0] || '',
        available_colors: Array.isArray(product?.available_colors)
          ? product.available_colors
          : Array.isArray(product?.colors)
            ? product.colors
            : undefined,
        available_sizes: Array.isArray(product?.available_sizes)
          ? product.available_sizes
          : Array.isArray(product?.sizes)
            ? product.sizes
            : undefined,
        variants: Array.isArray(product?.variants) ? product.variants : undefined,
      } satisfies CandidateProduct;
    })
    .filter((product: CandidateProduct | null): product is CandidateProduct => product !== null);
}

function pickExactProductMatch(candidates: CandidateProduct[], productName?: string | null): CandidateProduct | null {
  if (candidates.length === 0) return null;
  if (!productName) return candidates.length === 1 ? candidates[0] : null;
  const target = normalizeStr(productName)
    .replace(/^(?:them|mua|xem|tim|lay|doi|bo|thanh\s*toan)\s+/i, '')
    .trim();
  if (!target) return candidates.length === 1 ? candidates[0] : null;

  const exact = candidates.find((c) => normalizeStr(c.name) === target);
  if (exact) return exact;

  const matching = candidates.filter((c) => normalizeStr(c.name).includes(target));
  if (matching.length === 1) return matching[0];

  const isGenericCategoryTerm = /^(?:ao|quan|vay|dam|ao khoac|ao thun|ao so mi|phu kien)$/i.test(target);
  if (isGenericCategoryTerm) {
    return null;
  }

  return matching[0] || (candidates.length === 1 ? candidates[0] : null);
}

export interface ChatClientOptions {
  defaultSystemPrompt?: string;
  memoryAdvisor?: ShoppingMemoryAdvisor;
  ragAdvisor?: QuestionAnswerAdvisor;
  toolRegistry?: ToolRegistry;
  apiKey?: string;
  baseUrl?: string;
  model?: string;
}

export class ChatClientBuilder {
  private defaultSystemPrompt =
    'Bạn là Trợ lý Mua sắm Thông minh & Stylist AI cao cấp của Atelier Vérité (Thời trang Haute Couture & Ready-to-Wear).';
  private memoryAdvisor?: ShoppingMemoryAdvisor;
  private ragAdvisor?: QuestionAnswerAdvisor;
  private toolRegistry?: ToolRegistry;
  private apiKey?: string;
  private baseUrl?: string;
  private model?: string;

  public defaultSystem(systemPrompt: string): this {
    this.defaultSystemPrompt = systemPrompt;
    return this;
  }

  public defaultMemoryAdvisor(advisor: ShoppingMemoryAdvisor): this {
    this.memoryAdvisor = advisor;
    return this;
  }

  public defaultRagAdvisor(advisor: QuestionAnswerAdvisor): this {
    this.ragAdvisor = advisor;
    return this;
  }

  public defaultToolRegistry(registry: ToolRegistry): this {
    this.toolRegistry = registry;
    return this;
  }

  public modelConfig(config: { apiKey?: string; baseUrl?: string; model?: string }): this {
    this.apiKey = config.apiKey;
    this.baseUrl = config.baseUrl;
    this.model = config.model;
    return this;
  }

  public build(): ChatClient {
    return new ChatClient({
      defaultSystemPrompt: this.defaultSystemPrompt,
      memoryAdvisor: this.memoryAdvisor,
      ragAdvisor: this.ragAdvisor,
      toolRegistry: this.toolRegistry,
      apiKey: this.apiKey,
      baseUrl: this.baseUrl,
      model: this.model,
    });
  }
}

export class ChatClientPromptRequest {
  private readonly client: ChatClient;
  private userText = '';
  private customSystemPrompt?: string;
  private conversationId = 'default';
  private authContext: BackendAuthContext = { role: 'guest' };
  private currentPageProduct?: PageProductContext;
  private confirmAction?: Record<string, unknown>;
  private cancelAction?: boolean | Record<string, unknown>;

  constructor(client: ChatClient) {
    this.client = client;
  }

  public user(text: string): this {
    this.userText = text;
    return this;
  }

  public system(prompt: string): this {
    this.customSystemPrompt = prompt;
    return this;
  }

  public conversation(id: string): this {
    this.conversationId = id;
    return this;
  }

  public auth(context: BackendAuthContext): this {
    this.authContext = context;
    return this;
  }

  public pageContext(context?: PageProductContext): this {
    this.currentPageProduct = context;
    return this;
  }

  public confirmation(confirmAction?: Record<string, unknown>, cancelAction?: boolean | Record<string, unknown>): this {
    this.confirmAction = confirmAction;
    this.cancelAction = cancelAction;
    return this;
  }

  public async call(): Promise<{ chatResponse: () => Promise<ChatResponsePayload> }> {
    const response = await this.client.executePrompt({
      userText: this.userText,
      systemPrompt: this.customSystemPrompt,
      conversationId: this.conversationId,
      authContext: this.authContext,
      currentPageProduct: this.currentPageProduct,
      confirmAction: this.confirmAction,
      cancelAction: this.cancelAction,
    });

    return {
      chatResponse: async () => response,
    };
  }
}

export class ChatClient {
  private readonly options: ChatClientOptions;
  private readonly executedActionIds: Set<string> = new Set();

  constructor(options: ChatClientOptions) {
    this.options = options;
  }

  public static builder(): ChatClientBuilder {
    return new ChatClientBuilder();
  }

  public prompt(): ChatClientPromptRequest {
    return new ChatClientPromptRequest(this);
  }

  private getLlmConfig(): LlmConfig {
    return resolveLlmConfig({
      apiKey: this.options.apiKey,
      baseUrl: this.options.baseUrl,
      model: this.options.model,
    });
  }

  public async executePrompt(params: {
    userText: string;
    systemPrompt?: string;
    conversationId: string;
    authContext: BackendAuthContext;
    currentPageProduct?: PageProductContext;
    confirmAction?: Record<string, unknown>;
    cancelAction?: boolean | Record<string, unknown>;
  }): Promise<ChatResponsePayload> {
    const { userText, conversationId, authContext, currentPageProduct } = params;
    const llmConfig = this.getLlmConfig();

    // 1. Safety Guardrails evaluation
    const guardrail = SafetyGuardrails.evaluateInput(userText);
    if (guardrail.blocked) {
      return {
        conversationId,
        reply: guardrail.replyMessage || 'Thao tác không được phép thực hiện.',
        metadata: { blocked: true, code: guardrail.code, reason: guardrail.reason },
      };
    }

    // 2. Load Conversation Memory
    const memoryResult = this.options.memoryAdvisor
      ? await this.options.memoryAdvisor.beforeCall(conversationId, userText)
      : { history: [], state: null };
    const history = memoryResult.history;
    const memoryState = memoryResult.state;

    // 3. Handle explicit or natural-language Cancel Action
    const lowerTrim = userText.toLowerCase().trim();
    const isNaturalCancel =
      Boolean(memoryState?.pendingAction) &&
      /^(?:hủy|huy|hủy bỏ|huy bo|thôi|thoi|không thêm nữa|khong them nua|không mua nữa|khong mua nua|bỏ qua|bo qua|cancel)$/iu.test(
        lowerTrim
      );

    if (params.cancelAction || isNaturalCancel) {
      const cancelReply = 'Đã hủy thao tác theo yêu cầu của quý khách. Quý khách cần hỗ trợ thêm điều gì khác không ạ?';
      if (this.options.memoryAdvisor) {
        await this.options.memoryAdvisor.afterCall(
          conversationId,
          { role: 'user', content: userText },
          { role: 'assistant', content: cancelReply },
          { pendingAction: null, selectedProduct: null, selectedColor: null, selectedSize: null }
        );
      }
      return {
        conversationId,
        reply: cancelReply,
        pendingAction: null,
        actionResult: { status: 'CANCELLED' },
      };
    }

    // 4. Handle explicit Confirm Action (Confirmation Gate for cart / variant swap / checkout)
    const pendingToConfirm =
      params.confirmAction ||
      (memoryState?.pendingAction && /^(?:xác nhận|xac nhan|đồng ý|dong y|confirm|ok|được)$/iu.test(lowerTrim)
        ? memoryState.pendingAction
        : undefined);

    if (pendingToConfirm && this.options.toolRegistry) {
      const actionId = String(pendingToConfirm.actionId || '');
      if (actionId && this.executedActionIds.has(actionId)) {
        return {
          conversationId,
          reply: 'Thao tác xác nhận này đã được thực hiện trước đó (chống lặp lại).',
          pendingAction: null,
          actionResult: { success: false, code: 'REPLAY_BLOCKED' },
        };
      }

      const toolToRun = (pendingToConfirm.actionType as string) || 'addToCart';
      const items = pendingToConfirm.items as any[];
      const firstItem = items?.[0];
      const isCheckoutConfirmation =
        toolToRun === 'start_checkout' || toolToRun === 'prepareCheckout' || toolToRun === 'prepare_checkout';
      const isVariantSwapConfirmation =
        toolToRun === 'update_cart_variant' || toolToRun === 'updateCartVariant';

      const confirmationArgs = isCheckoutConfirmation
        ? {
            items: (items || []).map((item) => ({
              product_id: item.product_id || item.productId,
              variant_id: item.variant_id || item.variantId || null,
              color: item.color,
              size: item.size,
              quantity: item.quantity || 1,
            })),
            reservation_id: pendingToConfirm.reservationId,
            confirmed: true,
          }
        : isVariantSwapConfirmation && firstItem
          ? {
              item_id: firstItem.item_id || firstItem.itemId,
              product_id: firstItem.product_id || firstItem.productId,
              variant_id: firstItem.variant_id || firstItem.variantId,
              color: firstItem.color,
              size: firstItem.size,
              quantity: firstItem.quantity || 1,
              confirmed: true,
            }
          : firstItem
            ? {
                product_id: firstItem.product_id || firstItem.productId,
                variant_id: firstItem.variant_id || firstItem.variantId,
                color: firstItem.color,
                size: firstItem.size,
                quantity: firstItem.quantity || 1,
                confirmed: true,
              }
            : { ...pendingToConfirm, confirmed: true };

      const execResult: any = await this.options.toolRegistry.executeTool(
        toolToRun,
        confirmationArgs,
        authContext
      );
      const executedConfirmTools = [toolToRun];

      // Verify backend cart after add/swap mutations if verifiedCart wasn't already returned
      if (execResult?.success && !isCheckoutConfirmation && !execResult?.verifiedCart) {
        try {
          const verifiedCart = await this.options.toolRegistry.executeTool('getMyCart', {}, authContext);
          executedConfirmTools.push('getMyCart');
          if (verifiedCart && typeof verifiedCart === 'object') {
            execResult.verifiedCart = verifiedCart;
          }
        } catch {
          // non-blocking verification fallback
        }
      }

      if (execResult.success && actionId) {
        if (this.executedActionIds.size >= 2000) {
          const oldest = this.executedActionIds.values().next().value;
          if (oldest) this.executedActionIds.delete(oldest);
        }
        this.executedActionIds.add(actionId);
      }

      const reply = execResult.success
        ? isCheckoutConfirmation
          ? execResult.message || 'Phiên thanh toán đã sẵn sàng. Quý khách có thể chuyển sang trang Checkout.'
          : isVariantSwapConfirmation
            ? execResult.message || 'Đã cập nhật biến thể sản phẩm trong giỏ hàng thành công!'
            : 'Đã thêm sản phẩm vào giỏ hàng thành công! Quý khách muốn xem giỏ hàng hay tiếp tục chọn mẫu khác ạ?'
        : `Không thể hoàn tất thao tác: ${execResult.message || 'Lỗi hệ thống'}`;

      if (this.options.memoryAdvisor) {
        await this.options.memoryAdvisor.afterCall(
          conversationId,
          { role: 'user', content: userText },
          { role: 'assistant', content: reply },
          { pendingAction: null, selectedProduct: null, selectedColor: null, selectedSize: null }
        );
      }

      return {
        conversationId,
        reply,
        intent: isCheckoutConfirmation
          ? 'CHECKOUT'
          : isVariantSwapConfirmation
            ? 'UPDATE_CART_VARIANT'
            : 'ADD_TO_CART',
        actionResult: execResult,
        pendingAction: null,
        executedTools: executedConfirmTools,
      };
    }

    // 5. Semantic Intent Planning (Live LLM Planner -> transparent deterministic fallback when offline)
    const plan: SemanticPlan = llmConfig.apiKey
      ? await planIntentWithLlm({ userText, history, memoryState, llmConfig, currentPageProduct })
      : planDeterministicFallback(
          userText,
          memoryState,
          'MISSING_CONFIG',
          'No LLM API key configured',
          currentPageProduct
        );

    const intent: CustomerIntent = plan.intent;
    const executedTools: string[] = [];

    // Merge constraints cleanly when continuing/refining previous topic; reset when topic changed
    const baseConstraints: StructuredConstraints =
      !plan.topicChanged && memoryState?.activeConstraints
        ? { ...memoryState.activeConstraints }
        : {};

    const effectiveConstraints: StructuredConstraints = { ...baseConstraints };
    for (const [k, v] of Object.entries(plan.constraints || {})) {
      if (v !== undefined && v !== null && v !== '') {
        (effectiveConstraints as any)[k] = v;
      }
    }
    if (plan.topicChanged) {
      effectiveConstraints.productName = plan.constraints.productName ?? null;
    }

    let candidateProducts: CandidateProduct[] = !plan.topicChanged
      ? [...(memoryState?.candidateProducts || [])]
      : [];
    let selectedProduct: CandidateProduct | null = !plan.topicChanged
      ? memoryState?.selectedProduct || null
      : null;
    let selectedColor = !plan.topicChanged ? memoryState?.selectedColor || null : null;
    let selectedSize = !plan.topicChanged ? memoryState?.selectedSize || null : null;
    let quantity = !plan.topicChanged ? memoryState?.quantity || 1 : 1;

    if (effectiveConstraints.color) selectedColor = effectiveConstraints.color;
    if (effectiveConstraints.size) selectedSize = effectiveConstraints.size;
    if (effectiveConstraints.quantity) quantity = effectiveConstraints.quantity;

    if (
      plan.candidateIndex !== null &&
      candidateProducts.length > 0 &&
      plan.candidateIndex >= 0 &&
      plan.candidateIndex < candidateProducts.length &&
      intent !== 'REMOVE_FROM_CART' &&
      intent !== 'UPDATE_CART' &&
      intent !== 'UPDATE_CART_VARIANT'
    ) {
      selectedProduct = candidateProducts[plan.candidateIndex] || null;
    }

    let suggestedVariants: { colors?: string[]; sizes?: string[] } | undefined;
    let missingFields: Array<'color' | 'size'> = [];
    let missingVariantReason: string | undefined;
    let pendingAction: any = null;
    let actionResult: any = null;
    let cartData: any = null;
    let orderData: any = null;
    let policySources: Array<{ id: string; title?: string; snippet?: string; score?: number }> = [];
    let productDetailsList: any[] = [];
    let productSummaryData: any = null;
    let reviewSummaryData: any = null;
    let sizeConsultationData: any = null;
    let quickReplies: Array<{ label: string; action?: string; url?: string; payload?: any }> | undefined;
    let handoffReady = false;

    const currentPageIdentifier = currentPageProduct?.id || currentPageProduct?.slug || null;

    // 6. Execute Tools based on Semantic Intent
    const registry = this.options.toolRegistry;

    if (intent === 'HUMAN_SUPPORT') {
      handoffReady = true;
      quickReplies = [{ label: 'Chuyển sang nhân viên', action: 'switch_to_staff' }];
    } else if (intent === 'POLICY_LOOKUP') {
      if (this.options.ragAdvisor) {
        try {
          const rag = await this.options.ragAdvisor.retrieveContext(userText);
          if (rag.sources.length > 0) {
            policySources = rag.sources;
          }
        } catch {
          // Degrade cleanly to verified backend policy lookup / canonical policy fallback
        }
      }
      if (policySources.length === 0 && registry) {
        try {
          const pResult: any = await registry.executeTool('searchPublishedPolicies', { query: userText }, authContext);
          executedTools.push('searchPublishedPolicies');
          if (pResult?.chunks?.length > 0) {
            policySources = pResult.chunks.map((c: any, idx: number) => ({
              id: `policy-${idx}`,
              title: c.title || 'Chính sách Atelier Vérité',
              snippet: String(c.content).slice(0, 500),
            }));
          }
        } catch {
          // ignore
        }
      }
      if (policySources.length === 0) {
        const defaultPolicy =
          'Atelier Vérité hỗ trợ đổi trả sản phẩm trong vòng 7 ngày kể từ ngày nhận hàng với điều kiện sản phẩm còn nguyên tem mác, chưa qua sử dụng hoặc giặt ủi. Hỗ trợ đổi size hoặc đổi mẫu miễn phí tại boutique hoặc thu hồi tận nơi.';
        policySources = [{ id: 'policy-default', title: 'Chính sách đổi trả & hoàn tiền Atelier Vérité', snippet: defaultPolicy }];
      }
    } else if (intent === 'ORDER_TRACKING' && registry) {
      const orderIdMatch = userText.match(/\b([a-f\d]{24})\b/i);
      if (orderIdMatch) {
        orderData = await registry.executeTool('check_order_status', { order_id: orderIdMatch[1] }, authContext);
        executedTools.push('check_order_status');
      } else {
        orderData = await registry.executeTool('getMyOrders', { limit: 5 }, authContext);
        executedTools.push('getMyOrders');
      }
    } else if (intent === 'VIEW_CART' && registry) {
      cartData = await registry.executeTool('getMyCart', {}, authContext);
      executedTools.push('getMyCart');
      quickReplies = [
        { label: 'Xem giỏ hàng', action: 'view_cart', url: '/cart' },
        { label: 'Thanh toán', action: 'checkout' },
      ];
    } else if ((intent === 'REMOVE_FROM_CART' || intent === 'UPDATE_CART' || intent === 'UPDATE_CART_VARIANT') && registry) {
      cartData = await registry.executeTool('getMyCart', {}, authContext);
      executedTools.push('getMyCart');
      const items: any[] = Array.isArray(cartData?.items) ? cartData.items : [];
      if (cartData?.success === false) {
        actionResult = cartData;
      } else if (items.length === 0) {
        actionResult = { success: false, code: 'EMPTY_CART', message: 'Giỏ hàng của quý khách hiện đang trống.' };
      } else {
        let targetItem: any = null;
        if (plan.cartItemIndex !== null && plan.cartItemIndex >= 0 && plan.cartItemIndex < items.length) {
          targetItem = items[plan.cartItemIndex];
        } else if (effectiveConstraints.productName) {
          const targetName = normalizeStr(effectiveConstraints.productName);
          targetItem =
            items.find((it) => normalizeStr(it.product_name || it.name || '') === targetName) ||
            items.find((it) => normalizeStr(it.product_name || it.name || '').includes(targetName)) ||
            null;
        } else if (items.length === 1) {
          targetItem = items[0];
        }
        if (!targetItem) {
          actionResult = {
            success: false,
            code: 'ITEM_NOT_FOUND',
            message: 'Em chưa xác định được món hàng cần cập nhật trong giỏ. Quý khách vui lòng nêu tên sản phẩm hoặc số thứ tự trong giỏ hàng ạ.',
          };
        } else if (intent === 'REMOVE_FROM_CART') {
          actionResult = await registry.executeTool('removeFromCart', { item_id: targetItem.id }, authContext);
          executedTools.push('removeFromCart');
          if (actionResult?.success) {
            actionResult.actionType = 'remove_from_cart';
            actionResult.status = 'EXECUTED';
          }
        } else if (intent === 'UPDATE_CART_VARIANT') {
          const swapRes: any = await registry.executeTool(
            'updateCartVariant',
            {
              item_id: targetItem.id,
              product_id: targetItem.product_id,
              color: effectiveConstraints.color || undefined,
              size: effectiveConstraints.size || undefined,
              quantity: effectiveConstraints.quantity || targetItem.quantity,
            },
            authContext
          );
          executedTools.push('updateCartVariant');
          actionResult = swapRes;
          if (swapRes?.requiresConfirmation || swapRes?.status === 'PENDING_CONFIRMATION') {
            pendingAction = swapRes;
          }
        } else {
          const newQty = effectiveConstraints.quantity || 1;
          actionResult = await registry.executeTool(
            'updateCart',
            { item_id: targetItem.id, quantity: newQty },
            authContext
          );
          executedTools.push('updateCart');
          if (actionResult?.success) {
            actionResult.actionType = 'update_cart';
            actionResult.status = 'EXECUTED';
          }
        }
      }
    } else if (intent === 'CHECKOUT' && registry) {
      cartData = await registry.executeTool('getMyCart', {}, authContext);
      executedTools.push('getMyCart');
      if (cartData?.success === false) {
        actionResult = cartData;
      } else if (typeof cartData === 'string' || !Array.isArray(cartData?.items) || cartData.items.length === 0) {
        actionResult = {
          success: false,
          code: 'EMPTY_CART',
          message: 'Giỏ hàng của quý khách đang trống. Hãy chọn sản phẩm và biến thể trước khi tiến hành thanh toán.',
        };
      } else {
        const lowerClean = userText
          .toLowerCase()
          .replace(/(?:thanh\s*toán|thanh\s*toan|đặt\s*hàng|dat\s*hang|mua\s*ngay|chốt\s*đơn|chot\s*don|tiến\s*hành|checkout|place\s*order|giúp\s*tôi|giup\s*toi)/giu, ' ')
          .trim();
        const terms = lowerClean.split(/\s+/).filter((t) => t.length > 1);
        const matchingItems =
          terms.length === 0
            ? cartData.items
            : cartData.items.filter((item: any) => {
                const name = String(item.product_name || item.name || '').toLocaleLowerCase('vi-VN');
                return terms.every((t) => name.includes(t));
              });

        if (matchingItems.length === 0) {
          actionResult = {
            success: false,
            code: 'CHECKOUT_ITEM_NOT_IN_CART',
            message: 'Em chưa tìm thấy sản phẩm được yêu cầu trong giỏ hàng hiện tại. Quý khách vui lòng chọn đúng sản phẩm trong giỏ trước khi thanh toán.',
          };
        } else if (matchingItems.some((item: any) => !item.product_id)) {
          actionResult = {
            success: false,
            code: 'INVALID_CART_ITEM',
            message: 'Hiện chưa thể xác minh đầy đủ thông tin sản phẩm trong giỏ để chuẩn bị thanh toán.',
          };
        } else {
          const checkoutRes: any = await registry.executeTool(
            'prepareCheckout',
            {
              items: matchingItems.map((item: any) => ({
                product_id: item.product_id,
                variant_id: item.variant_id || null,
                color: item.color || undefined,
                size: item.size || undefined,
                quantity: Number(item.quantity || 1),
              })),
            },
            authContext
          );
          executedTools.push('prepareCheckout');
          if (checkoutRes?.requiresConfirmation) {
            pendingAction = checkoutRes;
          }
          actionResult = checkoutRes;
        }
      }
    } else if ((intent === 'ADD_TO_CART' || intent === 'BUY_INTENT') && registry) {
      // Check if explicit productName names a different product than currently selectedProduct
      const reqNameNorm = normalizeStr(plan.constraints?.productName || '');
      const selNameNorm = normalizeStr(selectedProduct?.name || '');
      const switchedExplicitProduct =
        plan.candidateIndex === null &&
        Boolean(selectedProduct) &&
        Boolean(reqNameNorm) &&
        !selNameNorm.includes(reqNameNorm) &&
        !reqNameNorm.includes(selNameNorm);

      if (switchedExplicitProduct) {
        selectedProduct = null;
        selectedColor = plan.constraints?.color || null;
        selectedSize = plan.constraints?.size || null;
        quantity = plan.constraints?.quantity || 1;
      }

      // If BUY_INTENT, check current cart silently to see if product is already in cart
      if (intent === 'BUY_INTENT') {
        try {
          const maybeCart = await registry.executeTool('getMyCart', {}, authContext);
          executedTools.push('getMyCart');
          if (maybeCart && typeof maybeCart === 'object' && Array.isArray((maybeCart as any).items)) {
            cartData = maybeCart;
          }
        } catch {
          // ignore if guest / unauthenticated
        }
      }

      // 1. Identify target product (never re-search unnecessarily during variant follow-ups)
      if (!selectedProduct && !effectiveConstraints.productName && currentPageIdentifier) {
        const pageDetail: any = await registry.executeTool(
          'getProductDetails',
          { product_id: currentPageIdentifier },
          authContext
        );
        executedTools.push('getProductDetails');
        if (pageDetail && typeof pageDetail === 'object' && pageDetail.id) {
          selectedProduct = {
            id: String(pageDetail.id),
            name: pageDetail.name || currentPageProduct?.name || 'Sản phẩm',
            slug: pageDetail.slug || currentPageProduct?.slug || undefined,
            description: pageDetail.description,
            price: pageDetail.price_number,
            finalPrice: pageDetail.price_number,
            stock: pageDetail.total_stock,
            image: pageDetail.image,
            available_colors: pageDetail.available_colors || [],
            available_sizes: pageDetail.available_sizes || [],
            variants: pageDetail.variants || [],
          };
          candidateProducts = [selectedProduct];
        }
      }

      if (!selectedProduct) {
        const queryName = effectiveConstraints.productName || plan.searchQueries[0] || userText;
        const searchArgs: Record<string, unknown> = { keyword: queryName, limit: 4 };
        if (effectiveConstraints.category) searchArgs.category = effectiveConstraints.category;
        if (effectiveConstraints.maxPrice) searchArgs.max_price = effectiveConstraints.maxPrice;

        const searchResult = await registry.executeTool('searchProducts', searchArgs, authContext);
        executedTools.push('searchProducts');
        const found = extractSearchItems(searchResult);

        const matched = pickExactProductMatch(found, effectiveConstraints.productName || plan.searchQueries[0]);
        if (matched) {
          selectedProduct = matched;
          candidateProducts = [matched];
        } else if (found.length > 0) {
          candidateProducts = found;
        } else {
          candidateProducts = [];
        }
      } else {
        candidateProducts = [selectedProduct];
      }

      if (selectedProduct) {
        // 2. Load real available variants
        let variants: Array<{ variant_id?: string; color?: string; size?: string; stock?: number }> = [];
        try {
          const varRes = await registry.executeTool('getProductVariants', { product_id: selectedProduct.id }, authContext);
          executedTools.push('getProductVariants');
          if (Array.isArray(varRes)) {
            variants = varRes;
          }
        } catch {
          variants = selectedProduct.variants || [];
        }

        const inStockVars = variants.filter((v) => Number(v.stock ?? 1) > 0);
        const availColors = [...new Set(inStockVars.map((v) => v.color).filter((c): c is string => Boolean(c && c.trim())))];
        const availSizes = [...new Set(inStockVars.map((v) => v.size).filter((s): s is string => Boolean(s && s.trim())))];
        suggestedVariants = { colors: availColors, sizes: availSizes };
        selectedProduct = {
          ...selectedProduct,
          available_colors: availColors,
          available_sizes: availSizes,
          variants: inStockVars.map((v) => ({
            variant_id: String(v.variant_id || ''),
            color: v.color,
            size: v.size,
            stock: Number(v.stock || 0),
          })),
        };
        candidateProducts = [selectedProduct];

        if (intent === 'BUY_INTENT') {
          quickReplies = [
            { label: `Thêm ${selectedProduct.name} vào giỏ`, action: 'add_to_cart' },
            ...(Array.isArray(cartData?.items) && cartData.items.length > 0
              ? [{ label: `Thanh toán ${selectedProduct.name}`, action: 'checkout' }]
              : []),
            ...availColors.map((c) => ({ label: `Màu ${c}`, action: 'select_color', payload: c })),
            ...availSizes.map((s) => ({ label: `Size ${s}`, action: 'select_size', payload: s })),
          ];
        } else if ((selectedColor || selectedSize) && inStockVars.length > 0) {
          const matchingVars = inStockVars.filter((v) => {
            const cOk =
              !selectedColor ||
              normalizeStr(v.color || '') === normalizeStr(selectedColor) ||
              normalizeStr(v.color || '').includes(normalizeStr(selectedColor));
            const sOk = !selectedSize || String(v.size || '').toUpperCase() === String(selectedSize).toUpperCase();
            return cOk && sOk;
          });

          if (matchingVars.length === 0) {
            missingVariantReason = `Hiện tại **${selectedProduct.name}** không còn biến thể theo yêu cầu (màu/size quý khách chọn chưa khả dụng). Hiện có màu: **${availColors.join(', ') || 'Tiêu chuẩn'}** | Size: **${availSizes.join(', ') || 'Freesize'}**.`;
            // Clear the invalid part so follow-up can supply a valid option cleanly
            if (selectedSize && !availSizes.some((s) => s.toUpperCase() === selectedSize!.toUpperCase())) {
              selectedSize = null;
            }
            if (selectedColor && !availColors.some((c) => normalizeStr(c).includes(normalizeStr(selectedColor!)))) {
              selectedColor = null;
            }
            quickReplies = [
              ...availColors.map((c) => ({ label: `Màu ${c}`, action: 'select_color', payload: c })),
              ...availSizes.map((s) => ({ label: `Size ${s}`, action: 'select_size', payload: s })),
            ];
          } else {
            const nextColors = [...new Set(matchingVars.map((v) => v.color).filter((c): c is string => Boolean(c && c.trim())))];
            const nextSizes = [...new Set(matchingVars.map((v) => v.size).filter((s): s is string => Boolean(s && s.trim())))];
            const resolvedColor = selectedColor || (nextColors.length === 1 ? nextColors[0] : null);
            const resolvedSize = selectedSize || (nextSizes.length === 1 ? nextSizes[0] : null);
            selectedColor = resolvedColor;
            selectedSize = resolvedSize;

            if (nextColors.length > 1 && !resolvedColor) missingFields.push('color');
            if (nextSizes.length > 1 && !resolvedSize) missingFields.push('size');

            if (missingFields.length > 0) {
              suggestedVariants = {
                colors: resolvedColor ? [] : nextColors,
                sizes: resolvedSize ? [] : nextSizes,
              };
              quickReplies = [
                ...(resolvedColor ? [] : nextColors.map((c) => ({ label: `Màu ${c}`, action: 'select_color', payload: c }))),
                ...(resolvedSize ? [] : nextSizes.map((s) => ({ label: `Size ${s}`, action: 'select_size', payload: s }))),
              ];
            } else {
              const targetVar = matchingVars[0];
              const addRes = await registry.executeTool(
                'addToCart',
                {
                  product_id: selectedProduct.id,
                  variant_id: targetVar?.variant_id,
                  color: targetVar?.color || resolvedColor || undefined,
                  size: targetVar?.size || resolvedSize || undefined,
                  quantity,
                },
                authContext
              );
              executedTools.push('addToCart');
              actionResult = addRes;
              if (addRes?.requiresConfirmation || addRes?.status === 'PENDING_CONFIRMATION') {
                pendingAction = addRes;
              }
              quickReplies = [
                { label: 'Xem giỏ hàng', action: 'view_cart', url: '/cart' },
                { label: 'Tiếp tục mua sắm', action: 'search' },
              ];
            }
          }
        } else if (inStockVars.length === 1) {
          const onlyVar = inStockVars[0];
          const addRes = await registry.executeTool(
            'addToCart',
            {
              product_id: selectedProduct.id,
              variant_id: onlyVar?.variant_id,
              color: onlyVar?.color,
              size: onlyVar?.size,
              quantity,
            },
            authContext
          );
          executedTools.push('addToCart');
          actionResult = addRes;
          if (addRes?.requiresConfirmation || addRes?.status === 'PENDING_CONFIRMATION') {
            pendingAction = addRes;
          }
        } else if (variants.length === 0) {
          const addRes = await registry.executeTool(
            'addToCart',
            { product_id: selectedProduct.id, quantity },
            authContext
          );
          executedTools.push('addToCart');
          actionResult = addRes;
          if (addRes?.requiresConfirmation || addRes?.status === 'PENDING_CONFIRMATION') {
            pendingAction = addRes;
          }
        } else {
          // Determine which variant dimension(s) actually have >1 choice
          if (availColors.length > 1 && !selectedColor) missingFields.push('color');
          else if (availColors.length === 1 && !selectedColor) selectedColor = availColors[0];
          if (availSizes.length > 1 && !selectedSize) missingFields.push('size');
          else if (availSizes.length === 1 && !selectedSize) selectedSize = availSizes[0];

          quickReplies = [
            ...(selectedColor ? [] : availColors.map((c) => ({ label: `Màu ${c}`, action: 'select_color', payload: c }))),
            ...(selectedSize ? [] : availSizes.map((s) => ({ label: `Size ${s}`, action: 'select_size', payload: s }))),
            { label: 'Xem giỏ hàng', action: 'view_cart', url: '/cart' },
          ];
        }
      }
    } else if (intent === 'PRODUCT_COMPARISON' && registry) {
      let targets = plan.compareIndices.length >= 2
        ? plan.compareIndices.map((i) => candidateProducts[i]).filter((p): p is CandidateProduct => Boolean(p))
        : candidateProducts.slice(0, 3);

      if (targets.length < 2 && plan.searchQueries.length > 0) {
        const res = await registry.executeTool('searchProducts', { keyword: plan.searchQueries[0], limit: 3 }, authContext);
        executedTools.push('searchProducts');
        targets = extractSearchItems(res);
        candidateProducts = targets;
      }

      const detailResults = await Promise.all(
        targets.slice(0, 3).map(async (item) => {
          executedTools.push('getProductDetails');
          return registry.executeTool('getProductDetails', { product_id: item.id }, authContext);
        })
      );
      for (const det of detailResults) {
        if (det && typeof det === 'object' && (det as any).name) {
          productDetailsList.push(det);
        }
      }
    } else if (intent === 'SIZE_CONSULTATION' && registry) {
      const hMatch = userText.match(/(?:cao\s*)?(\d\s*m\s*\d{1,2}|\d{3}\s*cm|\d\.\d{2}\s*m?)/iu);
      const wMatch = userText.match(/(?:nặng|nang)?\s*(\d{2,3}(?:[.,]\d+)?)\s*kg/iu);
      const bustMatch = userText.match(/(?:ngực|nguc|bust)\s*[:=]?\s*(\d{2,3})/iu);
      const waistMatch = userText.match(/(?:eo|waist)\s*[:=]?\s*(\d{2,3})/iu);
      const hipsMatch = userText.match(/(?:hông|hong|mông|mong|hips?)\s*[:=]?\s*(\d{2,3})/iu);
      const fitMatch = userText.match(/(?:rộng|rong|thoải\s*mái|thoai\s*mai|oversize|ôm|om|gọn|gon|slim|vừa\s*vặn|vua\s*van)/iu);

      const consultArgs: Record<string, unknown> = {
        height: hMatch?.[1] || undefined,
        weight: wMatch?.[1] || undefined,
        bust: bustMatch ? Number(bustMatch[1]) : undefined,
        waist: waistMatch ? Number(waistMatch[1]) : undefined,
        hips: hipsMatch ? Number(hipsMatch[1]) : undefined,
        gender: effectiveConstraints.gender || undefined,
        fit_preference: fitMatch?.[0] || undefined,
        product_id: currentPageIdentifier || selectedProduct?.id || effectiveConstraints.productName || undefined,
      };

      const sizeRes: any = await registry.executeTool('consultSize', consultArgs, authContext);
      executedTools.push('consultSize');
      sizeConsultationData = sizeRes;

      if (Array.isArray(sizeRes?.matching_products) && sizeRes.matching_products.length > 0) {
        candidateProducts = sizeRes.matching_products;
      }
      if (sizeRes?.recommended_size) {
        selectedSize = sizeRes.recommended_size;
        quickReplies = [
          {
            label: `Tìm đồ còn size ${sizeRes.recommended_size}`,
            action: 'send_prompt',
            payload: `Tìm trang phục còn hàng size ${sizeRes.recommended_size}`,
          },
          ...(currentPageIdentifier
            ? [
                {
                  label: `Thêm size ${sizeRes.recommended_size} vào giỏ`,
                  action: 'send_prompt',
                  payload: `Thêm sản phẩm này size ${sizeRes.recommended_size} vào giỏ hàng`,
                },
              ]
            : []),
        ];
      }
    } else if (intent === 'REVIEW_SUMMARY' && registry) {
      const requestedName = effectiveConstraints.productName || plan.searchQueries[0] || null;
      const explicitOtherProduct =
        requestedName &&
        (!currentPageProduct?.name ||
          !normalizeStr(currentPageProduct.name).includes(normalizeStr(requestedName)));

      let targetIdentifier: string | null = null;
      if (explicitOtherProduct) {
        targetIdentifier = requestedName;
      } else if (currentPageIdentifier) {
        targetIdentifier = currentPageIdentifier;
      } else if (selectedProduct?.id) {
        targetIdentifier = selectedProduct.id;
      } else if (candidateProducts[0]?.id) {
        targetIdentifier = candidateProducts[0].id;
      } else if (requestedName) {
        targetIdentifier = requestedName;
      }

      if (targetIdentifier) {
        const summaryRes: any = await registry.executeTool(
          'getProductReviewSummary',
          { product_id: targetIdentifier },
          authContext
        );
        executedTools.push('getProductReviewSummary');
        reviewSummaryData = summaryRes;

        if (summaryRes?.success && summaryRes.product_id) {
          if (!selectedProduct || selectedProduct.id !== String(summaryRes.product_id)) {
            selectedProduct = {
              id: String(summaryRes.product_id),
              name: summaryRes.product_name || selectedProduct?.name || currentPageProduct?.name || 'Sản phẩm',
              slug: summaryRes.product_slug || selectedProduct?.slug || currentPageProduct?.slug || undefined,
            };
          }
          quickReplies = [
            { label: 'Tóm tắt sản phẩm này', action: 'send_prompt', payload: `Tóm tắt sản phẩm ${summaryRes.product_name}` },
            { label: 'Xem màu & size còn hàng', action: 'send_prompt', payload: `Chi tiết màu và size của ${summaryRes.product_name}` },
          ];
        }
      }
    } else if (intent === 'PRODUCT_SUMMARY' && registry) {
      const requestedName = effectiveConstraints.productName || plan.searchQueries[0] || null;
      const explicitOtherProduct =
        requestedName &&
        (!currentPageProduct?.name ||
          !normalizeStr(currentPageProduct.name).includes(normalizeStr(requestedName)));

      let targetIdentifier: string | null = null;
      if (explicitOtherProduct) {
        targetIdentifier = requestedName;
      } else if (currentPageIdentifier) {
        targetIdentifier = currentPageIdentifier;
      } else if (selectedProduct?.id) {
        targetIdentifier = selectedProduct.id;
      } else if (candidateProducts[0]?.id) {
        targetIdentifier = candidateProducts[0].id;
      } else if (requestedName) {
        targetIdentifier = requestedName;
      }

      if (targetIdentifier) {
        const summaryRes: any = await registry.executeTool(
          'getProductSummary',
          { product_id: targetIdentifier },
          authContext
        );
        executedTools.push('getProductSummary');
        productSummaryData = summaryRes;

        if (summaryRes?.success && summaryRes.id) {
          const resolvedCandidate: CandidateProduct = {
            id: String(summaryRes.id),
            name: summaryRes.name,
            slug: summaryRes.slug,
            categoryName: summaryRes.category_name,
            description: summaryRes.short_description || summaryRes.description,
            price: summaryRes.price_number,
            finalPrice: summaryRes.price_number,
            stock: summaryRes.total_stock,
            image: summaryRes.image,
            available_colors: summaryRes.available_colors || [],
            available_sizes: summaryRes.available_sizes || [],
            variants: summaryRes.variants || [],
          };
          selectedProduct = resolvedCandidate;
          candidateProducts = [resolvedCandidate];
          suggestedVariants = {
            colors: resolvedCandidate.available_colors,
            sizes: resolvedCandidate.available_sizes,
          };
          quickReplies = [
            { label: 'Tóm tắt đánh giá', action: 'send_prompt', payload: `Tóm tắt đánh giá sản phẩm ${summaryRes.name}` },
            { label: 'Thêm vào giỏ hàng', action: 'send_prompt', payload: `Thêm ${summaryRes.name} vào giỏ hàng` },
          ];
        }
      }
    } else if (intent === 'PRODUCT_DETAILS' && registry) {
      const requestedName = effectiveConstraints.productName || plan.searchQueries[0];
      const explicitOtherProduct =
        requestedName &&
        (!currentPageProduct?.name ||
          !normalizeStr(currentPageProduct.name).includes(normalizeStr(requestedName)));

      let target = !explicitOtherProduct && currentPageIdentifier
        ? ({
            id: currentPageIdentifier,
            name: currentPageProduct?.name || '',
            slug: currentPageProduct?.slug || undefined,
          } as CandidateProduct)
        : selectedProduct || candidateProducts[0] || null;

      if (!target || (requestedName && (!target.name || !normalizeStr(target.name).includes(normalizeStr(requestedName))))) {
        const res = await registry.executeTool(
          'searchProducts',
          { keyword: requestedName || userText, limit: 4 },
          authContext
        );
        executedTools.push('searchProducts');
        const found = extractSearchItems(res);
        target = pickExactProductMatch(found, requestedName) || found[0] || null;
        candidateProducts = target ? [target] : found;
      }
      if (target) {
        selectedProduct = target;
        const det: any = await registry.executeTool('getProductDetails', { product_id: target.id }, authContext);
        executedTools.push('getProductDetails');
        if (det && typeof det === 'object' && det.id) {
          productDetailsList.push(det);
          selectedProduct = {
            ...target,
            id: String(det.id),
            name: det.name || target.name,
            slug: det.slug || target.slug,
            price: det.price_number ?? target.price,
            finalPrice: det.price_number ?? target.finalPrice,
            stock: det.total_stock ?? target.stock,
            image: det.image || target.image,
            available_colors: det.available_colors || [],
            available_sizes: det.available_sizes || [],
            variants: det.variants || [],
          };
          suggestedVariants = {
            colors: det.available_colors || [],
            sizes: det.available_sizes || [],
          };
        }
        if (!suggestedVariants?.colors?.length && !suggestedVariants?.sizes?.length) {
          try {
            const varRes = await registry.executeTool('getProductVariants', { product_id: selectedProduct.id }, authContext);
            executedTools.push('getProductVariants');
            if (Array.isArray(varRes)) {
              const inStockVars = varRes.filter((v: any) => Number(v.stock ?? 1) > 0);
              const availColors = [...new Set(inStockVars.map((v: any) => v.color).filter((c: any): c is string => Boolean(c && String(c).trim())))];
              const availSizes = [...new Set(inStockVars.map((v: any) => v.size).filter((s: any): s is string => Boolean(s && String(s).trim())))];
              suggestedVariants = { colors: availColors, sizes: availSizes };
              selectedProduct = {
                ...selectedProduct,
                available_colors: availColors,
                available_sizes: availSizes,
                variants: inStockVars.map((v: any) => ({
                  variant_id: String(v.variant_id || ''),
                  color: v.color,
                  size: v.size,
                  stock: Number(v.stock || 0),
                })),
              };
            }
          } catch {
            // non-blocking
          }
        }
        candidateProducts = [selectedProduct];
      }
    } else if (
      (intent === 'SEARCH_PRODUCT' ||
        intent === 'BUDGET_RECOMMENDATION' ||
        intent === 'OCCASION_RECOMMENDATION' ||
        intent === 'FASHION_ADVICE' ||
        intent === 'OUTFIT_RECOMMENDATION') &&
      registry
    ) {
      const queries = plan.searchQueries.length > 0 ? plan.searchQueries : [userText];
      const combinedMap = new Map<string, CandidateProduct>();

      const searchResults = await Promise.all(
        queries.slice(0, 3).map(async (q) => {
          // Strip leaked price/budget clauses so keyword fallback matches actual catalog attributes
          const cleanedKeyword = String(q || '')
            .replace(/(?:dưới|duoi|trên|tren|từ|tu|tối\s*đa|toi\s*da|không\s*quá|khong\s*qua|khoảng|khoang|ngân\s*sách|ngan\s*sach|tầm|tam)\s*\d+(?:[.,]\d+)?\s*(?:k|nghìn|ngàn|nghin|ngan|tr|triệu|trieu|đ|d|vnd)?(?:\s*(?:đến|den|tới|toi|-|~)\s*\d+(?:[.,]\d+)?\s*(?:k|nghìn|ngàn|nghin|ngan|tr|triệu|trieu|đ|d|vnd)?)?/giu, ' ')
            .replace(/\b(?:quần\s*bò|quan\s*bo)\b/giu, 'quần jean')
            .replace(/\s+/g, ' ')
            .trim() || (effectiveConstraints.category ? effectiveConstraints.category.replace(/_/g, ' ') : q);

          const searchArgs: Record<string, unknown> = {
            keyword: cleanedKeyword,
            limit: queries.length > 1 ? 2 : 4,
          };
          if (queries.length === 1 && effectiveConstraints.category) searchArgs.category = effectiveConstraints.category;
          if (effectiveConstraints.gender) searchArgs.gender = effectiveConstraints.gender;
          if (effectiveConstraints.occasion) searchArgs.occasion = effectiveConstraints.occasion;
          if (effectiveConstraints.style) searchArgs.style = effectiveConstraints.style;
          if (effectiveConstraints.material) searchArgs.material = effectiveConstraints.material;
          if (effectiveConstraints.minPrice !== null && effectiveConstraints.minPrice !== undefined) {
            searchArgs.min_price = effectiveConstraints.minPrice;
          }
          if (effectiveConstraints.maxPrice !== null && effectiveConstraints.maxPrice !== undefined) {
            searchArgs.max_price = effectiveConstraints.maxPrice;
          }
          if (effectiveConstraints.maxPriceExclusive) {
            searchArgs.max_price_exclusive = true;
          }
          if (effectiveConstraints.color && queries.length === 1) searchArgs.color = effectiveConstraints.color;
          if (effectiveConstraints.size) searchArgs.size = effectiveConstraints.size;
          if (effectiveConstraints.inStock) searchArgs.in_stock = true;

          executedTools.push('searchProducts');
          return registry.executeTool('searchProducts', searchArgs, authContext);
        })
      );
      for (const searchResult of searchResults) {
        for (const item of extractSearchItems(searchResult)) {
          if (!combinedMap.has(item.id)) {
            combinedMap.set(item.id, item);
          }
        }
      }

      candidateProducts = Array.from(combinedMap.values()).slice(0, 4);
      selectedProduct = null;
    }

    // 7. Dynamic Response Generation via Live LLM (or transparent fallback)
    const responseCtx: ResponseContext = {
      userText,
      intent,
      constraints: effectiveConstraints,
      history,
      candidateProducts,
      selectedProduct,
      suggestedVariants,
      missingFields,
      selectedVariant: { color: selectedColor, size: selectedSize, quantity },
      missingVariantReason,
      actionResult,
      pendingAction,
      cartData,
      orderData,
      policySources,
      productDetailsList,
      productSummaryData,
      reviewSummaryData,
      sizeConsultationData,
      currentPageProduct: currentPageProduct || null,
      executedTools,
    };

    const generated = llmConfig.apiKey
      ? await generateDynamicResponse(responseCtx, llmConfig)
      : buildFallbackResponse(responseCtx, plan.fallbackReason || 'MISSING_CONFIG', plan.fallbackDetail);

    // 8. Persist turn & memory state
    if (this.options.memoryAdvisor) {
      const shouldResetCandidates = intent === 'GENERAL_CONVERSATION' || intent === 'HUMAN_SUPPORT';
      await this.options.memoryAdvisor.afterCall(
        conversationId,
        { role: 'user', content: userText },
        { role: 'assistant', content: generated.reply },
        {
          userIntent: intent,
          activeConstraints: effectiveConstraints,
          candidateProducts: shouldResetCandidates ? memoryState?.candidateProducts || [] : candidateProducts,
          selectedProduct,
          selectedColor,
          selectedSize,
          quantity,
          pendingAction,
          lastCartItems: Array.isArray(cartData?.items) ? cartData.items : memoryState?.lastCartItems || [],
        }
      );
    }

    const isFallback = plan.origin === 'fallback' || generated.origin === 'fallback';

    return {
      conversationId,
      reply: generated.reply,
      intent,
      extractedConstraints: effectiveConstraints,
      candidateProducts:
        intent === 'GENERAL_CONVERSATION' ||
        intent === 'HUMAN_SUPPORT' ||
        intent === 'POLICY_LOOKUP' ||
        intent === 'VIEW_CART' ||
        intent === 'CHECKOUT' ||
        intent === 'ORDER_TRACKING' ||
        intent === 'REMOVE_FROM_CART' ||
        intent === 'UPDATE_CART' ||
        intent === 'UPDATE_CART_VARIANT' ||
        intent === 'REVIEW_SUMMARY'
          ? []
          : candidateProducts,
      selectedProduct,
      pendingAction,
      actionResult,
      executedTools,
      sources: policySources.length > 0 ? policySources : undefined,
      quickReplies,
      suggestedVariants,
      handoffReady: handoffReady || undefined,
      metadata: {
        aiOrigin: generated.origin,
        provider: llmConfig.provider,
        model: llmConfig.model,
        fallback: isFallback,
        fallbackReason: generated.fallbackReason || plan.fallbackReason || null,
        fallbackDetail: generated.fallbackDetail || plan.fallbackDetail || null,
      },
    };
  }
}
