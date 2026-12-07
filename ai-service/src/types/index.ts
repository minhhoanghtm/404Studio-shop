export type Role = 'system' | 'user' | 'assistant' | 'tool';

export interface ChatMessage {
  role: Role;
  content: string;
  name?: string;
  toolCallId?: string;
  metadata?: Record<string, unknown>;
}

export type CustomerIntent =
  | 'SEARCH_PRODUCT'
  | 'PRODUCT_DETAILS'
  | 'PRODUCT_SUMMARY'
  | 'REVIEW_SUMMARY'
  | 'SIZE_CONSULTATION'
  | 'PRODUCT_COMPARISON'
  | 'FASHION_ADVICE'
  | 'OCCASION_RECOMMENDATION'
  | 'BUDGET_RECOMMENDATION'
  | 'OUTFIT_RECOMMENDATION'
  | 'ADD_TO_CART'
  | 'REMOVE_FROM_CART'
  | 'UPDATE_CART'
  | 'UPDATE_CART_VARIANT'
  | 'VIEW_CART'
  | 'CHECKOUT'
  | 'BUY_INTENT'
  | 'ORDER_TRACKING'
  | 'POLICY_LOOKUP'
  | 'GENERAL_CONVERSATION'
  | 'HUMAN_SUPPORT';

export interface StructuredConstraints {
  productName?: string | null;
  category?: string | null;
  gender?: string | null;
  occasion?: string | null;
  style?: string | null;
  color?: string | null;
  size?: string | null;
  quantity?: number | null;
  minPrice?: number | null;
  maxPrice?: number | null;
  maxPriceExclusive?: boolean | null;
  budget?: number | null;
  material?: string | null;
  inStock?: boolean | null;
  productIds?: string[];
  variantIds?: string[];
}

export interface CandidateProduct {
  id: string;
  name: string;
  slug?: string;
  categoryName?: string;
  description?: string;
  price?: number;
  finalPrice?: number;
  stock?: number;
  image?: string;
  available_colors?: string[];
  available_sizes?: string[];
  variants?: Array<{
    variant_id: string;
    color?: string;
    size?: string;
    stock?: number;
  }>;
}

export interface ShoppingMemoryState {
  userIntent: CustomerIntent | string | null;
  activeConstraints: StructuredConstraints;
  lastTopic: string | null;
  candidateProducts: CandidateProduct[];
  selectedProduct: CandidateProduct | null;
  selectedColor: string | null;
  selectedSize: string | null;
  quantity: number;
  pendingAction: Record<string, unknown> | null;
  lastCartItems: Array<Record<string, unknown>>;
  toolResults: Array<{
    toolName: string;
    args: Record<string, unknown>;
    result: unknown;
    timestamp: number;
  }>;
}

export interface Document {
  id: string;
  content: string;
  metadata: Record<string, unknown>;
  score?: number;
}

export interface FilterExpression {
  sourceType?: string | string[];
  categorySlug?: string;
  minPrice?: number;
  maxPrice?: number;
  inStock?: boolean;
  permissionScope?: string;
  [key: string]: unknown;
}

export interface ToolDefinition {
  name: string;
  description: string;
  parameters: {
    type: 'object';
    properties: Record<string, unknown>;
    required?: string[];
  };
}

export interface ToolExecutionResult {
  success: boolean;
  code?: string;
  message?: string;
  data?: unknown;
  actionId?: string;
  actionType?: string;
  status?: string;
  requiresConfirmation?: boolean;
  [key: string]: unknown;
}

export interface PageProductContext {
  id?: string | null;
  slug?: string | null;
  name?: string | null;
  price?: number | null;
}

export interface ChatRequestPayload {
  content: string;
  conversationId?: string | null;
  currentProductId?: string | null;
  currentProductSlug?: string | null;
  metadata?: Record<string, unknown>;
  confirmAction?: Record<string, unknown>;
  cancelAction?: boolean | Record<string, unknown>;
  mode?: 'agent' | 'rag' | 'search';
}

export interface ChatResponsePayload {
  conversationId: string | null;
  reply: string;
  intent?: string;
  extractedConstraints?: StructuredConstraints;
  candidateProducts?: CandidateProduct[];
  selectedProduct?: CandidateProduct | null;
  actionResult?: unknown;
  pendingAction?: unknown;
  executedTools?: string[];
  sources?: Array<{ id: string; title?: string; snippet?: string; score?: number }>;
  metadata?: Record<string, unknown>;
  quickReplies?: Array<{ label: string; action?: string; url?: string; payload?: any }>;
  suggestedVariants?: { colors?: string[]; sizes?: string[] };
  handoffReady?: boolean;
}
