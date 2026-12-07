import { ChatMessage, ShoppingMemoryState } from '../types/index.js';

export interface ChatMemory {
  get(conversationId: string): Promise<ChatMessage[]>;
  add(conversationId: string, messages: ChatMessage[]): Promise<void>;
  clear(conversationId: string): Promise<void>;
  getState(conversationId: string): Promise<ShoppingMemoryState>;
  updateState(conversationId: string, patch: Partial<ShoppingMemoryState>): Promise<ShoppingMemoryState>;
}

export class InMemoryChatMemory implements ChatMemory {
  private readonly histories: Map<string, ChatMessage[]> = new Map();
  private readonly states: Map<string, ShoppingMemoryState> = new Map();
  private readonly touchedAt: Map<string, number> = new Map();
  private readonly maxMessages: number;
  private readonly maxConversations: number;
  private readonly ttlMs: number;

  constructor(maxMessages = 20, maxConversations = 500, ttlMs = 30 * 60 * 1000) {
    this.maxMessages = maxMessages;
    this.maxConversations = maxConversations;
    this.ttlMs = ttlMs;
  }

  private touch(conversationId: string): void {
    const now = Date.now();
    this.touchedAt.delete(conversationId);
    this.touchedAt.set(conversationId, now);

    // Evict expired sessions and enforce maxConversations LRU bound
    for (const [key, ts] of this.touchedAt.entries()) {
      if (now - ts > this.ttlMs || this.touchedAt.size > this.maxConversations) {
        this.touchedAt.delete(key);
        this.histories.delete(key);
        this.states.delete(key);
      } else {
        break;
      }
    }
  }

  public async get(conversationId: string): Promise<ChatMessage[]> {
    this.touch(conversationId);
    return this.histories.get(conversationId) || [];
  }

  public async add(conversationId: string, messages: ChatMessage[]): Promise<void> {
    this.touch(conversationId);
    const existing = this.histories.get(conversationId) || [];
    const updated = [...existing, ...messages];
    if (updated.length > this.maxMessages) {
      this.histories.set(conversationId, updated.slice(updated.length - this.maxMessages));
    } else {
      this.histories.set(conversationId, updated);
    }
  }

  public async clear(conversationId: string): Promise<void> {
    this.histories.delete(conversationId);
    this.states.delete(conversationId);
    this.touchedAt.delete(conversationId);
  }

  public async getState(conversationId: string): Promise<ShoppingMemoryState> {
    this.touch(conversationId);
    let state = this.states.get(conversationId);
    if (!state) {
      state = {
        userIntent: null,
        activeConstraints: {},
        lastTopic: null,
        candidateProducts: [],
        selectedProduct: null,
        selectedColor: null,
        selectedSize: null,
        quantity: 1,
        pendingAction: null,
        lastCartItems: [],
        toolResults: [],
      };
      this.states.set(conversationId, state);
    }
    return { ...state };
  }

  public async updateState(
    conversationId: string,
    patch: Partial<ShoppingMemoryState>
  ): Promise<ShoppingMemoryState> {
    const current = await this.getState(conversationId);
    const updated: ShoppingMemoryState = {
      ...current,
      ...patch,
      activeConstraints: patch.activeConstraints !== undefined ? patch.activeConstraints : current.activeConstraints,
      candidateProducts: patch.candidateProducts !== undefined ? patch.candidateProducts : current.candidateProducts,
      lastCartItems: patch.lastCartItems !== undefined ? patch.lastCartItems : current.lastCartItems,
      toolResults: patch.toolResults !== undefined ? patch.toolResults : current.toolResults,
    };
    this.states.set(conversationId, updated);
    return updated;
  }
}
