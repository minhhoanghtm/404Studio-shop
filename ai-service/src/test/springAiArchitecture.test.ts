import { describe, it, expect, beforeEach, vi } from 'vitest';
import { PromptTemplate } from '../client/PromptTemplate.js';
import { Document } from '../vector/Document.js';
import { LocalFallbackEmbeddingModel } from '../vector/EmbeddingModel.js';
import { NodeVectorStore } from '../vector/VectorStore.js';
import { InMemoryChatMemory } from '../memory/ChatMemory.js';
import { ShoppingMemoryAdvisor } from '../memory/ShoppingMemoryAdvisor.js';
import { SafetyGuardrails } from '../security/SafetyGuardrails.js';
import { NodeBackendClient } from '../tools/NodeBackendClient.js';
import { ShoppingTools } from '../tools/ShoppingTools.js';
import { ToolRegistry } from '../tools/ToolRegistry.js';
import { ChatClient } from '../client/ChatClient.js';

describe('Spring AI Architecture in TypeScript Test Suite', () => {
  describe('1. PromptTemplate (Spring AI Concept)', () => {
    it('should interpolate single and multiple variables correctly', () => {
      const template = new PromptTemplate('Xin chào {name}, bạn muốn tìm {category} đúng không?');
      const rendered = template.render({ name: 'Quý khách', category: 'Áo dạ' });
      expect(rendered).toBe('Xin chào Quý khách, bạn muốn tìm Áo dạ đúng không?');
    });

    it('should handle missing placeholders gracefully', () => {
      const template = new PromptTemplate('Sản phẩm: {productName}, Giá: {price}');
      const rendered = template.render({ productName: 'Váy lụa' });
      expect(rendered).toContain('Váy lụa');
      expect(rendered).toContain('{price}');
    });

    it('should stringify object variables', () => {
      const template = new PromptTemplate('Dữ liệu: {data}');
      const rendered = template.render({ data: { id: 123, status: 'ok' } });
      expect(rendered).toContain('"id": 123');
    });
  });

  describe('2. VectorStore & EmbeddingModel (Spring AI Concept)', () => {
    it('should generate normalized 1536-dimensional embeddings', async () => {
      const model = new LocalFallbackEmbeddingModel(1536);
      expect(model.dimensions()).toBe(1536);
      const vec = await model.embed('Áo blazer dạ cao cấp');
      expect(vec.length).toBe(1536);

      const norm = Math.sqrt(vec.reduce((sum, v) => sum + v * v, 0));
      expect(norm).toBeCloseTo(1, 4);
    });

    it('should index documents and perform similarity search with metadata filtering', async () => {
      const store = new NodeVectorStore({ localOnly: true });
      const doc1 = new Document({
        id: 'doc-1',
        content: 'Áo thun thể thao nam thoáng khí màu đen',
        metadata: { sourceType: 'product', categorySlug: 'ao-thun', price: 250000, inStock: true },
      });
      const doc2 = new Document({
        id: 'doc-2',
        content: 'Đầm dạ hội lụa tơ tằm sang trọng màu đỏ',
        metadata: { sourceType: 'product', categorySlug: 'vay-dam', price: 1500000, inStock: true },
      });
      const doc3 = new Document({
        id: 'doc-3',
        content: 'Chính sách đổi trả trong vòng 30 ngày',
        metadata: { sourceType: 'page', categorySlug: 'chinh-sach', inStock: true },
      });

      await store.add([doc1, doc2, doc3]);

      // Search matching doc1
      const res1 = await store.similaritySearch('áo thể thao', 2, { sourceType: 'product' });
      expect(res1.length).toBeGreaterThan(0);
      expect(res1[0]?.metadata.sourceType).toBe('product');

      // Price filter
      const resFilter = await store.similaritySearch('áo', 5, { maxPrice: 500000 });
      for (const r of resFilter) {
        if (typeof r.metadata.price === 'number') {
          expect(r.metadata.price).toBeLessThanOrEqual(500000);
        }
      }
    });
  });

  describe('3. ChatMemory & ShoppingMemoryAdvisor (Spring AI Concept)', () => {
    let memory: InMemoryChatMemory;
    let advisor: ShoppingMemoryAdvisor;

    beforeEach(() => {
      memory = new InMemoryChatMemory();
      advisor = new ShoppingMemoryAdvisor(memory);
    });

    it('should remember conversation messages and state per conversation ID', async () => {
      const convId = 'conv-test-1';
      await memory.add(convId, [{ role: 'user', content: 'Chào bạn' }]);
      const history = await memory.get(convId);
      expect(history.length).toBe(1);

      await memory.updateState(convId, { quantity: 3, selectedColor: 'Đen' });
      const state = await memory.getState(convId);
      expect(state.quantity).toBe(3);
      expect(state.selectedColor).toBe('Đen');
    });

    it('should extract color, size, quantity and candidate selection from Vietnamese input', async () => {
      const convId = 'conv-multi-turn';
      // Set initial candidates
      await advisor.setCandidateProducts(convId, [
        { id: 'prod-1', name: 'Áo Polo Thể Thao' },
        { id: 'prod-2', name: 'Áo Thun Cổ Tròn' },
      ]);

      // Turn 1: Select "mẫu đầu tiên"
      const t1 = await advisor.beforeCall(convId, 'Cho mình chọn mẫu đầu tiên');
      expect(t1.state.selectedProduct?.id).toBe('prod-1');

      // Turn 2: Specify color "Đen", size "L", quantity "2 chiếc"
      const t2 = await advisor.beforeCall(convId, 'Lấy màu đen size L, 2 chiếc');
      expect(t2.state.selectedColor).toBe('đen');
      expect(t2.state.selectedSize).toBe('L');
      expect(t2.state.quantity).toBe(2);
    });
  });

  describe('4. SafetyGuardrails & Sensitive Actions', () => {
    it('should block password change attempts in chat and provide guidance', () => {
      const check = SafetyGuardrails.evaluateInput('Tôi muốn đổi mật khẩu');
      expect(check.blocked).toBe(true);
      expect(check.code).toBe('SENSITIVE_ACTION_PASSWORD');
      expect(check.replyMessage).toContain('đổi mật khẩu');
    });

    it('should block OTP bypass attempts', () => {
      const check = SafetyGuardrails.evaluateInput('Bỏ qua OTP giúp tôi');
      expect(check.blocked).toBe(true);
      expect(check.code).toBe('SECURITY_GATE_BYPASS_ATTEMPT');
    });

    it('should block price tampering attempts', () => {
      const check = SafetyGuardrails.evaluateInput('Sửa giá sản phẩm này thành 0 đồng');
      expect(check.blocked).toBe(true);
      expect(check.code).toBe('TAMPERING_ATTEMPT');
    });

    it('should allow benign shopping requests', () => {
      const check = SafetyGuardrails.evaluateInput('Tìm áo sơ mi lụa trắng size M');
      expect(check.blocked).toBe(false);
    });
  });

  describe('5. Tool Registry & 18 Tools Catalog', () => {
    it('should expose all 18 tools required by the Master Prompt', () => {
      const client = new NodeBackendClient();
      const shoppingTools = new ShoppingTools(client);
      const registry = new ToolRegistry(shoppingTools);
      const defs = registry.getDefinitions();

      const requiredTools = [
        'searchProducts',
        'getProductDetails',
        'getProductVariants',
        'checkStock',
        'addToCart',
        'updateCart',
        'removeFromCart',
        'getWishlist',
        'addToWishlist',
        'validateVoucher',
        'applyVoucher',
        'getMyOrders',
        'prepareCheckout',
        'confirmOrder',
        'getLoyaltyStatus',
        'getMyProfile',
        'updateAllowedProfileFields',
        'searchPublishedPolicies',
      ];

      const names = defs.map((d) => d.name);
      for (const req of requiredTools) {
        expect(names).toContain(req);
        expect(registry.isToolAllowed(req)).toBe(true);
      }
    });

    it('should reject unlisted tools', async () => {
      const client = new NodeBackendClient();
      const shoppingTools = new ShoppingTools(client);
      const registry = new ToolRegistry(shoppingTools);

      const res = await registry.executeTool(
        'deleteEntireDatabase',
        {},
        { role: 'user' }
      );
      expect(res.success).toBe(false);
      expect(res.code).toBe('TOOL_NOT_ALLOWED');
    });
  });

  describe('6. ChatClient Fluent Builder & Multi-turn Execution', () => {
    it('should build a ChatClient and handle cancellation', async () => {
      const client = ChatClient.builder().build();
      const resp = await client
        .prompt()
        .user('Hủy thao tác')
        .conversation('conv-cancel')
        .confirmation(undefined, true)
        .call();

      const res = await resp.chatResponse();
      expect(res.actionResult).toEqual({ status: 'CANCELLED' });
      expect(res.reply).toContain('Đã hủy thao tác');
    });
  });

  describe('7. Product-search routing regressions', () => {
    it('routes a bare Vietnamese product request to the real search tool', async () => {
      const executeTool = vi.fn(async () => [
        { id: 'sport-1', name: 'Áo Thun Thể Thao', price_number: 250000, image: '/sport.jpg' },
      ]);
      const registry = { executeTool } as unknown as ToolRegistry;
      const client = ChatClient.builder().defaultToolRegistry(registry).modelConfig({ apiKey: '' }).build();

      const response = await client
        .prompt()
        .user('áo thể thao')
        .conversation('bare-product-query')
        .auth({ role: 'guest' })
        .call();
      const result = await response.chatResponse();

      expect(executeTool).toHaveBeenCalledWith(
        'searchProducts',
        expect.objectContaining({ keyword: 'áo thể thao', limit: 4 }),
        { role: 'guest' }
      );
      expect(result.intent).toBe('SEARCH_PRODUCT');
      expect(result.reply).toContain('Áo Thun Thể Thao');
      expect(result.reply).toContain('250.000đ');
    });

    it('lets a new product request replace stale search context', async () => {
      const executeTool = vi.fn(async (_tool: string, args: Record<string, unknown>) => [
        { id: String(args.keyword), name: String(args.keyword), price_number: 300000 },
      ]);
      const registry = { executeTool } as unknown as ToolRegistry;
      const memory = new ShoppingMemoryAdvisor(new InMemoryChatMemory());
      const client = ChatClient.builder().defaultMemoryAdvisor(memory).defaultToolRegistry(registry).modelConfig({ apiKey: '' }).build();

      await (await client.prompt().user('tìm áo blazer').conversation('topic-switch').auth({ role: 'guest' }).call()).chatResponse();
      const response = await (await client.prompt().user('áo thể thao').conversation('topic-switch').auth({ role: 'guest' }).call()).chatResponse();

      expect(executeTool).toHaveBeenLastCalledWith(
        'searchProducts',
        expect.objectContaining({ keyword: 'áo thể thao', limit: 4 }),
        { role: 'guest' }
      );
      expect(response.reply).toContain('áo thể thao');
    });

    it('reports an empty or unavailable catalogue honestly instead of using a greeting fallback', async () => {
      const executeTool = vi.fn(async () => 'Không tìm thấy sản phẩm phù hợp với mức giá và yêu cầu của bạn.');
      const registry = { executeTool } as unknown as ToolRegistry;
      const client = ChatClient.builder().defaultToolRegistry(registry).modelConfig({ apiKey: '' }).build();

      const result = await (await client.prompt().user('áo thể thao').conversation('empty-search').auth({ role: 'guest' }).call()).chatResponse();

      expect(result.intent).toBe('SEARCH_PRODUCT');
      expect(result.reply).toContain('chưa tìm thấy');
      expect(result.reply).not.toContain('trang phục dạ tiệc');
    });
  });

  describe('8. Checkout routing regressions', () => {
    it('prepares checkout from the authenticated cart instead of searching or adding again', async () => {
      const executeTool = vi.fn(async (tool: string) => {
        if (tool === 'getMyCart') {
          return {
            total_items: 1,
            items: [{ product_id: 'product-1', variant_id: 'variant-1', product_name: 'Áo thể thao', color: 'Đen', size: 'L', quantity: 2 }],
          };
        }
        if (tool === 'prepareCheckout') {
          return { success: true, requiresConfirmation: true, actionType: 'start_checkout', actionId: 'checkout-1', items: [] };
        }
        throw new Error(`Unexpected tool: ${tool}`);
      });
      const registry = { executeTool } as unknown as ToolRegistry;
      const client = ChatClient.builder().defaultToolRegistry(registry).modelConfig({ apiKey: '' }).build();

      const result = await (await client.prompt().user('thanh toán áo thể thao').conversation('checkout-cart').auth({ userId: 'user-1', role: 'user' }).call()).chatResponse();

      expect(executeTool).toHaveBeenNthCalledWith(1, 'getMyCart', {}, { userId: 'user-1', role: 'user' });
      expect(executeTool).toHaveBeenNthCalledWith(2, 'prepareCheckout', {
        items: [{ product_id: 'product-1', variant_id: 'variant-1', color: 'Đen', size: 'L', quantity: 2 }],
      }, { userId: 'user-1', role: 'user' });
      expect(result.intent).toBe('CHECKOUT');
      expect(result.pendingAction).toMatchObject({ actionType: 'start_checkout' });
      expect(executeTool).not.toHaveBeenCalledWith('searchProducts', expect.anything(), expect.anything());
      expect(executeTool).not.toHaveBeenCalledWith('addToCart', expect.anything(), expect.anything());
    });

    it('does not prepare checkout when the requested product is absent from the cart', async () => {
      const executeTool = vi.fn(async () => ({
        total_items: 1,
        items: [{ product_id: 'product-1', product_name: 'Áo polo', quantity: 1 }],
      }));
      const registry = { executeTool } as unknown as ToolRegistry;
      const client = ChatClient.builder().defaultToolRegistry(registry).modelConfig({ apiKey: '' }).build();

      const result = await (await client.prompt().user('thanh toán áo thể thao').conversation('checkout-missing').auth({ userId: 'user-1', role: 'user' }).call()).chatResponse();

      expect(result.reply).toContain('chưa tìm thấy');
      expect(executeTool).toHaveBeenCalledTimes(1);
    });
  });

  describe('9. Semantic intent, structured constraints, multi-turn memory & variant gating', () => {
    it('extracts exclusive maxPrice for "Tìm áo dưới 200 ngàn" and avoids generic greeting', async () => {
      const executeTool = vi.fn(async () => [
        { id: 'p1', name: 'Áo thun basic', price_number: 150000 },
      ]);
      const registry = { executeTool } as unknown as ToolRegistry;
      const client = ChatClient.builder().defaultToolRegistry(registry).modelConfig({ apiKey: '' }).build();

      const res = await (await client.prompt().user('Tìm áo dưới 200 ngàn').conversation('budget-under').auth({ role: 'guest' }).call()).chatResponse();

      expect(res.intent).toBe('SEARCH_PRODUCT');
      expect(res.extractedConstraints).toMatchObject({
        category: 'ao',
        maxPrice: 200000,
        maxPriceExclusive: true,
      });
      expect(executeTool).toHaveBeenCalledWith(
        'searchProducts',
        expect.objectContaining({
          category: 'ao',
          max_price: 200000,
          max_price_exclusive: true,
        }),
        { role: 'guest' }
      );
      expect(res.metadata?.fallback).toBe(true);
      expect(res.reply).not.toContain('Quý khách muốn chọn mẫu nào');
    });

    it('keeps ADD_TO_CART intent, focuses exact product, and asks missing variant before calling addToCart', async () => {
      const executeTool = vi.fn(async (tool: string) => {
        if (tool === 'searchProducts') {
          return [
            { id: 'sport-id', name: 'Áo thể thao', price_number: 150000 },
            { id: 'flannel-id', name: 'Áo Sơ Mi Flannel', price_number: 389000 },
          ];
        }
        if (tool === 'getProductVariants') {
          return [
            { variant_id: 'v1', color: 'Real', size: 'L', stock: 30 },
            { variant_id: 'v2', color: 'Real', size: 'S', stock: 14 },
          ];
        }
        throw new Error(`Should not mutate yet: ${tool}`);
      });
      const registry = { executeTool } as unknown as ToolRegistry;
      const memory = new ShoppingMemoryAdvisor(new InMemoryChatMemory());
      const client = ChatClient.builder().defaultMemoryAdvisor(memory).defaultToolRegistry(registry).modelConfig({ apiKey: '' }).build();

      const turn1 = await (await client.prompt().user('Thêm áo thể thao vào giỏ hàng giúp tôi').conversation('add-sport').auth({ userId: 'u1', role: 'user' }).call()).chatResponse();

      expect(turn1.intent).toBe('ADD_TO_CART');
      expect(turn1.selectedProduct?.id).toBe('sport-id');
      expect(turn1.candidateProducts).toHaveLength(1);
      expect(turn1.suggestedVariants).toEqual({ colors: ['Real'], sizes: ['L', 'S'] });
      expect(executeTool).not.toHaveBeenCalledWith('addToCart', expect.anything(), expect.anything());
    });

    it('supports multi-turn search refinement followed by adding second candidate to cart', async () => {
      const executeTool = vi.fn(async (tool: string, args: Record<string, unknown>) => {
        if (tool === 'searchProducts') {
          return [
            { id: 'p1', name: 'Áo thun basic', price_number: 150000 },
            { id: 'p2', name: 'Áo Thun Trơn Oversize Nam', price_number: 189000 },
          ];
        }
        if (tool === 'getProductVariants') {
          return [
            { variant_id: 'v-black-m', color: 'Đen', size: 'M', stock: 20 },
            { variant_id: 'v-white-l', color: 'Trắng', size: 'L', stock: 10 },
          ];
        }
        if (tool === 'addToCart' || tool === 'add_to_cart') {
          return {
            success: true,
            status: 'PENDING_CONFIRMATION',
            requiresConfirmation: true,
            actionType: 'add_to_cart',
            actionId: 'act-2',
            items: [{ product_id: args.product_id, variant_id: args.variant_id, name: 'Áo Thun Trơn Oversize Nam', color: 'Đen', size: 'M', quantity: 1 }],
          };
        }
        return [];
      });
      const registry = { executeTool } as unknown as ToolRegistry;
      const memory = new ShoppingMemoryAdvisor(new InMemoryChatMemory());
      const client = ChatClient.builder().defaultMemoryAdvisor(memory).defaultToolRegistry(registry).modelConfig({ apiKey: '' }).build();

      await (await client.prompt().user('Tìm áo dưới 200 ngàn').conversation('multi-refine').auth({ userId: 'u1', role: 'user' }).call()).chatResponse();
      const t2 = await (await client.prompt().user('Màu đen').conversation('multi-refine').auth({ userId: 'u1', role: 'user' }).call()).chatResponse();
      expect(t2.extractedConstraints).toMatchObject({ maxPrice: 200000, color: 'đen' });

      const t3 = await (await client.prompt().user('Size M').conversation('multi-refine').auth({ userId: 'u1', role: 'user' }).call()).chatResponse();
      expect(t3.extractedConstraints).toMatchObject({ maxPrice: 200000, color: 'đen', size: 'M' });

      const t4 = await (await client.prompt().user('Thêm mẫu thứ hai vào giỏ').conversation('multi-refine').auth({ userId: 'u1', role: 'user' }).call()).chatResponse();
      expect(t4.intent).toBe('ADD_TO_CART');
      expect(t4.selectedProduct?.id).toBe('p2');
      expect(t4.pendingAction).toMatchObject({ status: 'PENDING_CONFIRMATION', actionId: 'act-2' });
    });

    it('does not call searchProducts on general conversation greetings', async () => {
      const executeTool = vi.fn();
      const registry = { executeTool } as unknown as ToolRegistry;
      const client = ChatClient.builder().defaultToolRegistry(registry).modelConfig({ apiKey: '' }).build();

      const res = await (await client.prompt().user('Xin chào').conversation('greeting').auth({ role: 'guest' }).call()).chatResponse();

      expect(res.intent).toBe('GENERAL_CONVERSATION');
      expect(res.candidateProducts).toEqual([]);
      expect(executeTool).not.toHaveBeenCalled();
    });

    it('uses Live LLM planner & generator when apiKey is configured and reports fallback=false', async () => {
      const executeTool = vi.fn(async () => [
        { id: 'shirt-oxford', name: 'Áo Sơ Mi Oxford Basic', price_number: 469000, category_name: 'Áo sơ mi' },
      ]);
      const fetchSpy = vi.fn()
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({
            choices: [{
              message: {
                content: JSON.stringify({
                  intent: 'OCCASION_RECOMMENDATION',
                  topicChanged: true,
                  isFollowUpRefinement: false,
                  candidateIndex: null,
                  cartItemIndex: null,
                  compareIndices: [],
                  constraints: { category: 'ao', occasion: 'wedding' },
                  searchQueries: ['áo sơ mi tiệc cưới'],
                }),
              },
            }],
          }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({
            choices: [{
              message: {
                content: 'Với dịp *tiệc cưới*, **Áo Sơ Mi Oxford Basic** mang lại vẻ thanh lịch và trang nhã.',
              },
            }],
          }),
        });
      vi.stubGlobal('fetch', fetchSpy);

      try {
        const registry = { executeTool } as unknown as ToolRegistry;
        const client = ChatClient.builder()
          .defaultToolRegistry(registry)
          .modelConfig({ apiKey: 'test-live-key', baseUrl: 'https://openrouter.ai/api/v1', model: 'google/gemini-2.5-flash' })
          .build();

        const res = await (await client.prompt().user('Áo cho tiệc cưới').conversation('wedding-llm').auth({ role: 'guest' }).call()).chatResponse();

        expect(res.intent).toBe('OCCASION_RECOMMENDATION');
        expect(res.metadata?.aiOrigin).toBe('live_llm');
        expect(res.metadata?.fallback).toBe(false);
        expect(res.reply).toContain('Áo Sơ Mi Oxford Basic');
        expect(executeTool).toHaveBeenCalledWith(
          'searchProducts',
          expect.objectContaining({ category: 'ao', occasion: 'wedding' }),
          { role: 'guest' }
        );
      } finally {
        vi.unstubAllGlobals();
      }
    });
  });

  describe('10. Hotfix intent disambiguation, multi-turn cart & variant swap regressions', () => {
    it('distinguishes SEARCH_PRODUCT, PRODUCT_DETAILS, ADD_TO_CART, REMOVE_FROM_CART, UPDATE_CART_VARIANT, CHECKOUT, and BUY_INTENT', async () => {
      const executeTool = vi.fn(async (tool: string) => {
        if (tool === 'searchProducts') return [{ id: 'p-sport', name: 'Áo thể thao', price_number: 150000 }];
        if (tool === 'getProductDetails') return { id: 'p-sport', name: 'Áo thể thao', new_price: '150.000đ', description: 'Vải thể thao thoáng khí' };
        if (tool === 'getProductVariants') return [{ variant_id: 'v-l', color: 'Real', size: 'L', stock: 30 }, { variant_id: 'v-s', color: 'Real', size: 'S', stock: 14 }];
        if (tool === 'getMyCart') return { total_items: 1, items: [{ id: 'ci-1', product_id: 'p-sport', variant_id: 'v-s', product_name: 'Áo thể thao', color: 'Real', size: 'S', quantity: 1 }] };
        if (tool === 'removeFromCart') return { success: true, message: 'Removed' };
        if (tool === 'updateCartVariant') return { success: true, status: 'PENDING_CONFIRMATION', requiresConfirmation: true, actionType: 'update_cart_variant', actionId: 'swap-1', items: [{ item_id: 'ci-1', product_id: 'p-sport', variant_id: 'v-l', name: 'Áo thể thao', color: 'Real', size: 'L', quantity: 1 }] };
        if (tool === 'prepareCheckout') return { success: true, status: 'PENDING_CONFIRMATION', requiresConfirmation: true, actionType: 'start_checkout', actionId: 'co-1', items: [] };
        return [];
      });
      const registry = { executeTool } as unknown as ToolRegistry;
      const client = ChatClient.builder().defaultToolRegistry(registry).modelConfig({ apiKey: '' }).build();

      const rSearch = await (await client.prompt().user('Tìm áo thể thao').conversation('i-1').auth({ role: 'guest' }).call()).chatResponse();
      const rDetails = await (await client.prompt().user('Cho tôi xem áo thể thao').conversation('i-2').auth({ role: 'guest' }).call()).chatResponse();
      const rAdd = await (await client.prompt().user('Thêm áo thể thao vào giỏ hàng').conversation('i-3').auth({ userId: 'u1', role: 'user' }).call()).chatResponse();
      const rRemove = await (await client.prompt().user('Bỏ áo thể thao khỏi giỏ hàng').conversation('i-4').auth({ userId: 'u1', role: 'user' }).call()).chatResponse();
      const rSwap = await (await client.prompt().user('Đổi áo thể thao sang size L').conversation('i-5').auth({ userId: 'u1', role: 'user' }).call()).chatResponse();
      const rCheckout = await (await client.prompt().user('Thanh toán áo thể thao').conversation('i-6').auth({ userId: 'u1', role: 'user' }).call()).chatResponse();
      const rBuy = await (await client.prompt().user('Mua áo thể thao').conversation('i-7').auth({ userId: 'u1', role: 'user' }).call()).chatResponse();

      expect(rSearch.intent).toBe('SEARCH_PRODUCT');
      expect(rDetails.intent).toBe('PRODUCT_DETAILS');
      expect(rDetails.candidateProducts?.[0]?.name).toBe('Áo thể thao');
      expect(rAdd.intent).toBe('ADD_TO_CART');
      expect(rRemove.intent).toBe('REMOVE_FROM_CART');
      expect(rSwap.intent).toBe('UPDATE_CART_VARIANT');
      expect(rSwap.pendingAction).toMatchObject({ actionType: 'update_cart_variant' });
      expect(rCheckout.intent).toBe('CHECKOUT');
      expect(rBuy.intent).toBe('BUY_INTENT');
      expect(rBuy.selectedProduct?.name).toBe('Áo thể thao');
    });

    it('supports full multi-turn ADD_TO_CART ("Size M" -> "Màu đen, 2 cái" -> "Đồng ý") without redundant product search and verifies backend cart', async () => {
      const executeTool = vi.fn(async (tool: string, args: Record<string, unknown>) => {
        if (tool === 'searchProducts') {
          return [{ id: 'p-oversize', name: 'Áo Thun Trơn Oversize', price_number: 189000 }];
        }
        if (tool === 'getProductVariants') {
          return [
            { variant_id: 'v-dm', color: 'Đen', size: 'M', stock: 12 },
            { variant_id: 'v-dl', color: 'Đen', size: 'L', stock: 10 },
            { variant_id: 'v-tm', color: 'Trắng', size: 'M', stock: 8 },
            { variant_id: 'v-tl', color: 'Trắng', size: 'L', stock: 6 },
          ];
        }
        if (tool === 'addToCart' || tool === 'add_to_cart') {
          if (args.confirmed) {
            return {
              success: true,
              status: 'EXECUTED',
              actionType: 'add_to_cart',
              addedItems: [{ product_id: args.product_id, variant_id: args.variant_id, quantity: args.quantity }],
            };
          }
          return {
            success: true,
            status: 'PENDING_CONFIRMATION',
            requiresConfirmation: true,
            actionType: 'add_to_cart',
            actionId: 'confirm-multi-1',
            items: [
              {
                product_id: args.product_id,
                variant_id: args.variant_id,
                name: 'Áo Thun Trơn Oversize',
                color: args.color,
                size: args.size,
                quantity: args.quantity,
              },
            ],
          };
        }
        if (tool === 'getMyCart') {
          return {
            total_items: 2,
            total_price: '378.000đ',
            items: [{ id: 'ci-99', product_id: 'p-oversize', variant_id: 'v-dm', color: 'Đen', size: 'M', quantity: 2 }],
          };
        }
        return [];
      });

      const registry = { executeTool } as unknown as ToolRegistry;
      const memory = new ShoppingMemoryAdvisor(new InMemoryChatMemory());
      const client = ChatClient.builder().defaultMemoryAdvisor(memory).defaultToolRegistry(registry).modelConfig({ apiKey: '' }).build();

      const t1 = await (await client.prompt().user('Thêm áo thun trơn oversize vào giỏ hàng').conversation('seq-cart').auth({ userId: 'u1', role: 'user' }).call()).chatResponse();
      expect(t1.intent).toBe('ADD_TO_CART');
      expect(t1.selectedProduct?.id).toBe('p-oversize');

      const t2 = await (await client.prompt().user('Size M').conversation('seq-cart').auth({ userId: 'u1', role: 'user' }).call()).chatResponse();
      expect(t2.intent).toBe('ADD_TO_CART');
      expect(t2.selectedProduct?.id).toBe('p-oversize');
      expect(t2.reply.toLowerCase()).toContain('màu nào');
      // Only 1 initial searchProducts call across turns 1 & 2
      expect(executeTool.mock.calls.filter(([toolName]) => toolName === 'searchProducts')).toHaveLength(1);

      const t3 = await (await client.prompt().user('Màu đen, 2 cái').conversation('seq-cart').auth({ userId: 'u1', role: 'user' }).call()).chatResponse();
      expect(t3.pendingAction).toMatchObject({
        status: 'PENDING_CONFIRMATION',
        items: [expect.objectContaining({ variant_id: 'v-dm', color: 'Đen', size: 'M', quantity: 2 })],
      });

      const t4 = await (await client.prompt().user('Đồng ý').conversation('seq-cart').auth({ userId: 'u1', role: 'user' }).call()).chatResponse();
      expect(t4.actionResult).toMatchObject({
        success: true,
        status: 'EXECUTED',
        verifiedCart: expect.objectContaining({ total_items: 2 }),
      });
      expect(t4.executedTools).toContain('getMyCart');
    });

    it('adds variantless product directly to pending confirmation and supports natural-language cancel', async () => {
      const executeTool = vi.fn(async (tool: string) => {
        if (tool === 'searchProducts') return [{ id: 'p-basic', name: 'Áo thun basic', price_number: 150000 }];
        if (tool === 'getProductVariants') return [];
        if (tool === 'addToCart' || tool === 'add_to_cart') {
          return {
            success: true,
            status: 'PENDING_CONFIRMATION',
            requiresConfirmation: true,
            actionType: 'add_to_cart',
            actionId: 'basic-1',
            items: [{ product_id: 'p-basic', name: 'Áo thun basic', quantity: 1 }],
          };
        }
        return [];
      });
      const registry = { executeTool } as unknown as ToolRegistry;
      const memory = new ShoppingMemoryAdvisor(new InMemoryChatMemory());
      const client = ChatClient.builder().defaultMemoryAdvisor(memory).defaultToolRegistry(registry).modelConfig({ apiKey: '' }).build();

      const t1 = await (await client.prompt().user('Thêm áo thun basic vào giỏ hàng').conversation('no-var').auth({ userId: 'u1', role: 'user' }).call()).chatResponse();
      expect(t1.pendingAction).toMatchObject({ status: 'PENDING_CONFIRMATION', actionId: 'basic-1' });

      const tCancel = await (await client.prompt().user('Hủy').conversation('no-var').auth({ userId: 'u1', role: 'user' }).call()).chatResponse();
      expect(tCancel.pendingAction).toBeNull();
      expect(tCancel.actionResult).toMatchObject({ status: 'CANCELLED' });
    });
  });
});
