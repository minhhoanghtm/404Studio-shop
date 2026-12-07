import '../config/env.js';
import express, { Request, Response, NextFunction } from 'express';
import { verifyIncomingNodeSignature } from '../security/HmacAuth.js';
import { ChatClient } from '../client/ChatClient.js';
import { ShoppingMemoryAdvisor } from '../memory/ShoppingMemoryAdvisor.js';
import { InMemoryChatMemory } from '../memory/ChatMemory.js';
import { QuestionAnswerAdvisor } from '../rag/QuestionAnswerAdvisor.js';
import { NodeVectorStore } from '../vector/VectorStore.js';
import { ToolRegistry } from '../tools/ToolRegistry.js';
import { ShoppingTools } from '../tools/ShoppingTools.js';
import { NodeBackendClient } from '../tools/NodeBackendClient.js';

export const chatRouter = express.Router();

const MAX_CONCURRENT_AI_REQUESTS = Math.max(1, Number(process.env.AI_MAX_CONCURRENCY || 20));
let activeAiRequests = 0;

function acquireAiConcurrencySlot(res: Response): boolean {
  if (activeAiRequests >= MAX_CONCURRENT_AI_REQUESTS) {
    res.status(429).json({
      success: false,
      status: 429,
      message: 'Trợ lý AI đang xử lý nhiều yêu cầu đồng thời. Quý khách vui lòng thử lại sau giây lát.',
    });
    return false;
  }
  activeAiRequests += 1;
  return true;
}

// Initialize Spring AI architectural singletons
const memory = new InMemoryChatMemory();
const memoryAdvisor = new ShoppingMemoryAdvisor(memory);
const vectorStore = new NodeVectorStore();
const ragAdvisor = new QuestionAnswerAdvisor(vectorStore);
const backendClient = new NodeBackendClient();
const shoppingTools = new ShoppingTools(backendClient);
const toolRegistry = new ToolRegistry(shoppingTools);

const chatClient = ChatClient.builder()
  .defaultMemoryAdvisor(memoryAdvisor)
  .defaultRagAdvisor(ragAdvisor)
  .defaultToolRegistry(toolRegistry)
  .build();

function extractPageProductContext(payload: Record<string, any>) {
  const meta = (payload?.metadata && typeof payload.metadata === 'object' ? payload.metadata : {}) as Record<string, any>;
  const currentProduct = (meta.currentProduct && typeof meta.currentProduct === 'object' ? meta.currentProduct : {}) as Record<string, any>;
  const id = payload?.currentProductId || meta.currentProductId || currentProduct.id || null;
  const slug = payload?.currentProductSlug || meta.currentProductSlug || currentProduct.slug || null;
  const name = currentProduct.name || meta.currentProductName || null;
  const price = typeof currentProduct.price === 'number' ? currentProduct.price : null;
  if (!id && !slug && !name) return undefined;
  return {
    id: id ? String(id) : null,
    slug: slug ? String(slug) : null,
    name: name ? String(name) : null,
    price,
  };
}

/**
 * Internal HMAC-protected Chat Endpoint called by Node.js Backend
 */
chatRouter.post(
  '/internal/v1/chat',
  verifyIncomingNodeSignature,
  async (req: Request, res: Response, next: NextFunction) => {
    if (!acquireAiConcurrencySlot(res)) return;
    try {
      const payload = req.body || {};
      const authContext = (req as any).authContext || { userId: null, role: 'guest' };

      const rawConversationId = String(payload.conversationId || authContext.userId || 'session_default');
      const ownerScope = authContext.userId ? `user:${authContext.userId}` : 'guest';
      const scopedConversationId = `${ownerScope}::${rawConversationId}`;

      const response = await chatClient
        .prompt()
        .user(String(payload.content || ''))
        .conversation(scopedConversationId)
        .auth(authContext)
        .pageContext(extractPageProductContext(payload))
        .confirmation(payload.confirmAction, payload.cancelAction)
        .call();

      const result = await response.chatResponse();
      res.status(200).json({ ...result, conversationId: rawConversationId });
    } catch (err) {
      next(err);
    } finally {
      activeAiRequests = Math.max(0, activeAiRequests - 1);
    }
  }
);

/**
 * Public/Dev Chat Endpoint
 */
chatRouter.post(
  '/api/v1/chat',
  async (req: Request, res: Response, next: NextFunction) => {
    if (!acquireAiConcurrencySlot(res)) return;
    try {
      const payload = req.body || {};
      const authContext = {
        userId: req.get('X-AI-End-User-Id') || null,
        role: req.get('X-AI-End-User-Role') || 'guest',
      };

      const rawConversationId = String(payload.conversationId || authContext.userId || 'dev_session');
      const ownerScope = authContext.userId ? `user:${authContext.userId}` : 'guest';
      const scopedConversationId = `${ownerScope}::${rawConversationId}`;

      const response = await chatClient
        .prompt()
        .user(String(payload.content || ''))
        .conversation(scopedConversationId)
        .auth(authContext)
        .pageContext(extractPageProductContext(payload))
        .confirmation(payload.confirmAction, payload.cancelAction)
        .call();

      const result = await response.chatResponse();
      res.status(200).json({ ...result, conversationId: rawConversationId });
    } catch (err) {
      next(err);
    } finally {
      activeAiRequests = Math.max(0, activeAiRequests - 1);
    }
  }
);
