import { ChatMemory } from './ChatMemory.js';
import { CandidateProduct, ChatMessage, ShoppingMemoryState } from '../types/index.js';

export interface AdvisorContext {
  userId?: string | null;
  role?: string;
  conversationId: string;
  state: ShoppingMemoryState;
}

/**
 * Spring AI Advisor pattern: Intercepts request and response, maintaining conversation context
 * and state transitions across multi-turn shopping dialogs with robust Vietnamese Unicode handling.
 */
export class ShoppingMemoryAdvisor {
  private readonly memory: ChatMemory;

  constructor(memory: ChatMemory) {
    this.memory = memory;
  }

  /**
   * Before advising: Load past messages and extract non-destructive turn entity cues.
   * Topic switches and intent transitions are resolved downstream by the Semantic Planner.
   */
  public async beforeCall(
    conversationId: string,
    userPrompt: string
  ): Promise<{ history: ChatMessage[]; state: ShoppingMemoryState }> {
    const history = await this.memory.get(conversationId);
    let state = await this.memory.getState(conversationId);

    const lower = userPrompt.toLowerCase().trim();
    const isCartRemovalOrUpdate = /(?:bỏ|bo|xóa|xoa|bớt|bot|giảm|giam|tăng|tang|sửa|sua|cập nhật|cap nhat).*?(?:khỏi\s*giỏ|khoi\s*gio|trong\s*giỏ|trong\s*gio|giỏ\s*hàng|gio\s*hang)/iu.test(lower);

    // 1. Detect candidate selection: "mẫu đầu tiên", "mẫu 1", "cái đầu", "mẫu số 2", "mẫu thứ hai"
    if (state.candidateProducts.length > 0 && !isCartRemovalOrUpdate) {
      let chosenIndex = -1;
      if (/mẫu\s*(đầu|1|nhất|tiên|thứ\s*nhất|thứ\s*1)|cái\s*(đầu|1|nhất|tiên)|thứ\s*(1|nhất)\b/iu.test(lower)) {
        chosenIndex = 0;
      } else if (/mẫu\s*(?:số\s*)?(2|hai|nhì|thứ\s*hai|thứ\s*2)|cái\s*(2|hai|nhì)|thứ\s*(2|hai)\b/iu.test(lower)) {
        chosenIndex = 1;
      } else if (/mẫu\s*(?:số\s*)?(3|ba|thứ\s*ba|thứ\s*3)|cái\s*(3|ba)|thứ\s*(3|ba)\b/iu.test(lower)) {
        chosenIndex = 2;
      } else if (/mẫu\s*(?:số\s*)?(4|bốn|tư|thứ\s*tư|thứ\s*4)|cái\s*(4|bốn|tư)|thứ\s*(4|bốn|tư)\b/iu.test(lower)) {
        chosenIndex = 3;
      } else {
        for (let i = 0; i < state.candidateProducts.length; i++) {
          const candidate = state.candidateProducts[i];
          if (candidate?.name && lower.includes(candidate.name.toLowerCase())) {
            chosenIndex = i;
            break;
          }
        }
      }

      if (chosenIndex >= 0 && chosenIndex < state.candidateProducts.length) {
        const selected = state.candidateProducts[chosenIndex];
        state = await this.memory.updateState(conversationId, {
          selectedProduct: selected,
        });
      }
    }

    // 2. Extract Color with Unicode boundary
    const colorMatch = lower.match(
      /(?:^|[^\p{L}\p{N}])(?:màu\s+)?(xanh navy|xanh indigo|xanh rêu|xanh dương|trắng kem|đen|trắng|be|nâu|xanh|đỏ|hồng|xám|vàng|tím|ghi|kem|real)(?:$|[^\p{L}\p{N}])/iu
    );
    if (colorMatch) {
      state = await this.memory.updateState(conversationId, {
        selectedColor: colorMatch[1]?.trim().toLowerCase(),
      });
    }

    // 3. Extract Size with Unicode boundary
    const sizeMatch = lower.match(/(?:^|[^\p{L}\p{N}])(?:size|cỡ|kích\s*cỡ)\s*(xxs|xs|[sml]|xl|xxl|2xl|3xl|28|29|30|31|32|33|34)(?:$|[^\p{L}\p{N}])/iu)
      || lower.match(/(?:^|[^\p{L}\p{N}])(xxs|xs|[sml]|xl|xxl|2xl|3xl)(?:$|[^\p{L}\p{N}])/iu);
    if (sizeMatch && !/oversize/i.test(lower)) {
      const s = (sizeMatch[1] || '').toUpperCase();
      state = await this.memory.updateState(conversationId, {
        selectedSize: s,
      });
    }

    // 4. Extract Quantity
    const qtyMatch = lower.match(/(\d+)\s*(?:chiếc|cái|món|sp|áo|quần|váy|đầm)|(?:mua|lấy|thêm)\s*(\d+)/iu);
    if (qtyMatch) {
      const q = parseInt(qtyMatch[1] || qtyMatch[2] || '1', 10);
      if (q > 0 && q <= 10) {
        state = await this.memory.updateState(conversationId, { quantity: q });
      }
    }

    return { history, state };
  }

  public async updateState(
    conversationId: string,
    patch: Partial<ShoppingMemoryState>
  ): Promise<ShoppingMemoryState> {
    return this.memory.updateState(conversationId, patch);
  }

  /**
   * After advising: Save user message, assistant reply, and state changes
   */
  public async afterCall(
    conversationId: string,
    userMessage: ChatMessage,
    assistantMessage: ChatMessage,
    patchState?: Partial<ShoppingMemoryState>
  ): Promise<void> {
    await this.memory.add(conversationId, [userMessage, assistantMessage]);
    if (patchState) {
      await this.memory.updateState(conversationId, patchState);
    }
  }

  public async setCandidateProducts(
    conversationId: string,
    candidates: CandidateProduct[]
  ): Promise<void> {
    await this.memory.updateState(conversationId, {
      candidateProducts: candidates,
    });
  }
}
