import { api, ApiResponse } from './client';
import { getApiBaseUrl } from '../config/env';

export * from './client';
export * from './adminAiApi';

// ============================================================================
// AUTH & USER APIs
// ============================================================================
export const authApi = {
  login: (credentials: { email: string; passWord: string }) =>
    api.post<ApiResponse<{ user: any; accessToken: string; refreshToken?: string }>>('/auth/login', credentials),

  register: (payload: { email: string; passWord?: string; password?: string; fullName?: string; name?: string; phone?: string; termsAccepted?: boolean; privacyAccepted?: boolean; marketingAccepted?: boolean; policyVersion?: string }) =>
    api.post<ApiResponse<{ message: string; user?: any; accessToken?: string; refreshToken?: string }>>('/auth/register', payload),

  forgotPassword: (payload: { email?: string; phone?: string }) =>
    api.post<ApiResponse<{ message: string }>>('/auth/forgot-password', payload),

  resetPasswordWithToken: (token: string, payload: { password: string }) =>
    api.post<ApiResponse<{ message: string }>>(`/auth/reset-password/${encodeURIComponent(token)}`, payload),

  loginWithGoogle: (credential: string) =>
    api.post<
      ApiResponse<{
        user?: any;
        accessToken?: string;
        refreshToken?: string;
        requiresOtp?: boolean;
        email?: string;
        fullName?: string;
        cooldown?: number;
        ttl?: number;
      }>
    >('/auth/google', { credential }),

  verifyGoogleOtp: (payload: { email: string; otp: string }) =>
    api.post<ApiResponse<{ user: any; accessToken: string; refreshToken?: string }>>(
      '/auth/google/verify-otp',
      payload
    ),

  signUp: (payload: { email: string; passWord: string; fullName: string; phone?: string; termsAccepted: true; privacyAccepted: true; marketingAccepted?: boolean; policyVersion: string }) =>
    api.post<ApiResponse<{ message: string; user?: any; accessToken?: string; refreshToken?: string }>>('/auth/signUp', payload),

  refresh: (refreshToken?: string) =>
    api.post<ApiResponse<{ accessToken: string; refreshToken: string; user: any }>>(
      '/auth/refresh',
      refreshToken ? { refreshToken } : {}
    ),

  sendOtp: (payload: { email?: string; phone?: string; purpose?: string }) =>
    api.post<ApiResponse<{ message: string }>>('/auth/register/send-otp', {
      purpose: 'register',
      ...payload,
    }),

  verifyOtp: (payload: { email?: string; phone?: string; otp: string; purpose?: string }) =>
    api.post<ApiResponse<{ token?: string; message: string }>>('/auth/verify-otp', {
      purpose: 'register',
      ...payload,
    }),

  forgotPasswordOtp: (payload: { email?: string; phone?: string; identifier?: string; channel?: string }) =>
    api.post<ApiResponse<{ message: string; data?: any }>>('/auth/password/forgot', payload),

  resetPassword: (payload: { email?: string; phone?: string; identifier?: string; otp: string; newPassword: string }) =>
    api.post<ApiResponse<{ message: string }>>('/auth/password/reset', payload),

  logout: () => api.post<ApiResponse>('/auth/signOut'),

  updatePassword: (payload: { currentPassword?: string; newPassword: string }) =>
    api.put<ApiResponse<any>>('/user/updatePassword', payload),

  sendPhoneUpdateOtp: (payload: { phone: string }) =>
    api.put<ApiResponse<any>>('/user/phone/send-otp', payload),

  verifyAndUpdatePhone: (payload: { phone: string; otp: string }) =>
    api.put<ApiResponse<any>>('/user/phone/verify', payload),

  resendOtp: (payload: { identifier: string; purpose: string }) =>
    api.post<ApiResponse<any>>('/auth/otp/resend', payload),

  getMe: () => api.get<ApiResponse<any>>('/user/me'),

  getPermissions: () =>
    api.get<
      ApiResponse<{
        role: string;
        permissions: string[];
        overrides: { allow: string[]; deny: string[] };
      }>
    >('/auth/me/permissions'),

  updateProfile: (data: { fullName?: string; phone?: string; avatar_url?: string }) =>
    api.put<ApiResponse<any>>('/user/updateProfile', data),

  addAddress: (addressData: any) =>
    api.post<ApiResponse<any>>('/user/addresses', addressData),

  setDefaultAddress: (addressId: string) =>
    api.put<ApiResponse<any>>(`/user/addresses/${encodeURIComponent(addressId)}/default`, {}),

  removeAddress: (addressId: string) =>
    api.delete<ApiResponse<any>>(`/user/addresses/${encodeURIComponent(addressId)}`),
};

// ============================================================================
// ROLES & RBAC MANAGEMENT APIs
// ============================================================================
export const rolesApi = {
  getRoles: () => api.get<ApiResponse<any[]>>('/admin/roles'),

  createRole: (data: {
    name: string;
    displayName: string;
    description?: string;
    permissions: string[];
  }) => api.post<ApiResponse<any>>('/admin/roles', data),

  updateRole: (
    id: string,
    data: {
      displayName?: string;
      description?: string;
      permissions?: string[];
    }
  ) => api.put<ApiResponse<any>>(`/admin/roles/${id}`, data),

  deleteRole: (id: string) => api.delete<ApiResponse<any>>(`/admin/roles/${id}`),

  getStandardPermissions: () =>
    api.get<
      ApiResponse<{
        groups: { group: string; items: { key: string; label: string; description?: string }[] }[];
        allPermissions: string[];
      }>
    >('/admin/permissions'),

  getRbacUsers: (params?: {
    page?: number;
    limit?: number;
    search?: string;
    role?: string;
    status?: string;
  }) => {
    const query = new URLSearchParams();
    if (params?.page) query.set('page', params.page.toString());
    if (params?.limit) query.set('limit', params.limit.toString());
    if (params?.search) query.set('search', params.search);
    if (params?.role) query.set('role', params.role);
    if (params?.status) query.set('status', params.status);
    const qs = query.toString();
    return api.get<
      ApiResponse<{
        users: any[];
        total: number;
        page: number;
        totalPages: number;
      }>
    >(`/admin/rbac/users${qs ? `?${qs}` : ''}`);
  },

  getUsers: (params?: {
    page?: number;
    limit?: number;
    search?: string;
    role?: string;
    status?: string;
  }) => rolesApi.getRbacUsers(params),

  updateUserRoleAndOverrides: (
    userId: string,
    data: {
      role?: string;
      allow?: string[];
      deny?: string[];
    }
  ) => api.put<ApiResponse<any>>(`/admin/rbac/users/${userId}/role`, data),

  updateUserStatus: (userId: string, status: 'active' | 'locked' | 'blocked') =>
    api.put<ApiResponse<any>>(`/admin/rbac/users/${userId}/status`, { status }),

  getAuditLogs: (params?: { page?: number; limit?: number }) => {
    const query = new URLSearchParams();
    if (params?.page) query.set('page', params.page.toString());
    if (params?.limit) query.set('limit', params.limit.toString());
    const qs = query.toString();
    return api.get<
      ApiResponse<{
        logs: any[];
        total: number;
        page: number;
        totalPages: number;
      }>
    >(`/admin/rbac/audit-logs${qs ? `?${qs}` : ''}`);
  },
};

// ============================================================================
// PRODUCTS & CATALOG APIs
// ============================================================================
export const productsApi = {
  getProducts: (params?: {
    category?: string;
    gender?: string;
    sort?: string;
    minPrice?: number;
    maxPrice?: number;
    page?: number;
    limit?: number;
    search?: string;
    onlyInStock?: boolean;
  }) => {
    const query = new URLSearchParams();
    if (params?.category && params.category !== 'all') query.set('category', params.category);
    if (params?.gender) query.set('gender', params.gender);
    if (params?.sort) query.set('sort', params.sort);
    if (params?.minPrice) query.set('minPrice', params.minPrice.toString());
    if (params?.maxPrice) query.set('maxPrice', params.maxPrice.toString());
    if (params?.page) query.set('page', params.page.toString());
    if (params?.limit) query.set('limit', params.limit.toString());
    if (params?.search) query.set('q', params.search);
    if (params?.onlyInStock) query.set('onlyInStock', 'true');

    const qs = query.toString();
    return api.get<ApiResponse<any[]>>(`/products/catalog${qs ? `?${qs}` : ''}`);
  },

  searchProducts: (queryText: string, limit: number = 8) =>
    api.get<ApiResponse<any[]>>(`/products/search?search=${encodeURIComponent(queryText)}&limit=${limit}`),

  getProductBySlug: (slug: string) =>
    api.get<ApiResponse<any>>(`/products/${slug}`),

  getProductDetail: (id: string) =>
    api.get<ApiResponse<any>>(`/products/detail/${id}`),

  getProductOutfit: (id: string) =>
    api.get<ApiResponse<any>>(`/products/${id}/outfit`),

  getProductRecommendations: (id: string, limit: number = 10) =>
    api.get<ApiResponse<{ mode: 'personalized' | 'guest'; products: any[]; source?: string }>>(
      `/products/${id}/recommendations?limit=${limit}`
    ),

  checkAvailability: (productId: string) =>
    api.get<ApiResponse<{ available: boolean; stock: number }>>(`/products/${productId}/availability`),

  getVariants: (productId: string) =>
    api.get<ApiResponse<any[]>>(`/product_variants/${productId}`),
};

// ============================================================================
// UPLOAD APIs
// ============================================================================
export interface UploadedImageMetadata {
  url: string;
  secure_url?: string;
  public_id?: string | null;
  resource_type?: 'image' | 'video' | 'raw';
  folder?: string;
  format?: string;
  bytes?: number;
  storage?: 'cloudinary' | 'local';
  hash?: string;
  width?: number;
  height?: number;
  aspectRatio?: number;
  fit?: 'cover' | 'contain';
  dominantColor?: string;
  blurUrl?: string;
  blurDataURL?: string;
  focalPoint?: { x: number; y: number };
  lowRes?: boolean;
  offRatio?: boolean;
  warnings?: string[];
  variants?: Array<{ width: number; height?: number; format: string; url: string; size?: number }>;
}

export const uploadApi = {
  uploadImage: (
    file: File,
    options?: {
      type?: 'product' | 'banner' | 'category' | 'avatar' | 'review' | 'blog' | 'ai' | 'general';
      existingHashes?: string[];
      focalPoint?: { x: number; y: number };
      onProgress?: (percent: number) => void;
    }
  ) => {
    const formData = new FormData();
    formData.append('image', file);
    if (options?.type) formData.append('type', options.type);
    if (options?.existingHashes?.length) {
      formData.append('existingHashes', JSON.stringify(options.existingHashes));
    }
    if (options?.focalPoint) {
      formData.append('focalPoint', JSON.stringify(options.focalPoint));
    }
    if (options?.onProgress) {
      return api.upload<ApiResponse<UploadedImageMetadata> & UploadedImageMetadata>(
        '/upload',
        formData,
        options.onProgress
      );
    }
    return api.post<ApiResponse<UploadedImageMetadata> & UploadedImageMetadata>('/upload', formData);
  },

  uploadVideo: (
    file: File,
    options?: {
      type?: 'video' | 'ai_video';
      onProgress?: (percent: number) => void;
    }
  ) => {
    const formData = new FormData();
    formData.append('video', file);
    if (options?.type) formData.append('type', options.type);
    if (options?.onProgress) {
      return api.upload<ApiResponse<UploadedImageMetadata> & UploadedImageMetadata>(
        '/upload/video',
        formData,
        options.onProgress
      );
    }
    return api.post<ApiResponse<UploadedImageMetadata> & UploadedImageMetadata>('/upload/video', formData);
  },
};

// ============================================================================
// CATEGORIES APIs
// ============================================================================
let inFlightCategoriesPromise: Promise<ApiResponse<any[]>> | null = null;

export const categoriesApi = {
  getCategories: () => {
    if (!inFlightCategoriesPromise) {
      inFlightCategoriesPromise = api
        .get<ApiResponse<any[]>>('/categories')
        .finally(() => {
          inFlightCategoriesPromise = null;
        });
    }
    return inFlightCategoriesPromise;
  },
  getCategoryById: (id: string) => api.get<ApiResponse<any>>(`/categories/${id}`),
};

export const collectionsApi = {
  getCollections: () => api.get<ApiResponse<any[]>>('/collections'),
  getCollectionBySlug: (slug: string) => api.get<ApiResponse<any>>(`/collections/${slug}`),
};

export const journalApi = {
  getArticles: (category?: string) =>
    api.get<ApiResponse<any[]>>(
      category && category !== 'all'
        ? `/journal?category=${encodeURIComponent(category)}`
        : '/journal'
    ),
  getArticlesPaginated: (params: { page?: number; limit?: number; category?: string } = {}) => {
    const search = new URLSearchParams();
    search.set('page', String(params.page ?? 1));
    search.set('limit', String(params.limit ?? 6));
    if (params.category && params.category !== 'all') {
      search.set('category', params.category);
    }
    return api.get<
      ApiResponse<{
        articles: any[];
        featured: any[];
        categories: string[];
        pagination: { page: number; limit: number; total: number; hasMore: boolean };
      }>
    >(`/journal?${search.toString()}`);
  },
  getArticleBySlug: (slug: string, includeRelated = false) =>
    api.get<ApiResponse<any>>(
      includeRelated
        ? `/journal/${encodeURIComponent(slug)}?includeRelated=true`
        : `/journal/${encodeURIComponent(slug)}`
    ),
  getBookmarks: () => api.get<ApiResponse<string[]>>('/journal/bookmarks'),
  toggleBookmark: (articleId: string) =>
    api.post<ApiResponse<{ bookmarked: boolean; articleId: string }>>(
      `/journal/${encodeURIComponent(articleId)}/bookmark`,
      {}
    ),
  adminListArticles: (params?: { category?: string; search?: string }) => {
    const search = new URLSearchParams();
    if (params?.category && params.category !== 'all') search.set('category', params.category);
    if (params?.search?.trim()) search.set('search', params.search.trim());
    const qs = search.toString();
    return api.get<ApiResponse<any[]>>(qs ? `/journal/admin?${qs}` : '/journal/admin');
  },
  adminCreateArticle: (payload: Record<string, any>) =>
    api.post<ApiResponse<any>>('/journal/admin', payload),
  adminUpdateArticle: (id: string, payload: Record<string, any>) =>
    api.put<ApiResponse<any>>(`/journal/admin/${encodeURIComponent(id)}`, payload),
  adminDeleteArticle: (id: string) =>
    api.delete<ApiResponse<{ id: string }>>(`/journal/admin/${encodeURIComponent(id)}`),
};

export const supportInfoApi = {
  getInfo: () => api.get<ApiResponse<{ faqs: any[]; sizeChart: { women: any[]; men: any[] } }>>('/support/info'),
};

export const appointmentsApi = {
  getAvailability: (date: string, consultationType: 'salon' | 'home' = 'salon') =>
    api.get<ApiResponse<{ date: string; consultationType: 'salon' | 'home'; timeSlots: string[]; bookedSlots: string[] }>>(
      `/appointments/availability?date=${encodeURIComponent(date)}&consultationType=${encodeURIComponent(consultationType)}`
    ),
  createAppointment: (payload: {
    fullName: string;
    phone: string;
    date: string;
    timeSlot: string;
    consultationType: 'salon' | 'home';
    note?: string;
  }) => api.post<ApiResponse<any>>('/appointments', payload),
};

// ============================================================================
// CART APIs
// ============================================================================
export const cartApi = {
  getCart: () => api.get<ApiResponse<any>>('/cart'),
  getItems: (cartId: string) => api.get<ApiResponse<any[]>>(`/cart_items/${encodeURIComponent(cartId)}`),
  addItem: (payload: { product_id: string; variant_id?: string; color?: string; size?: string; quantity: number }) =>
    api.post<ApiResponse<any>>('/cart_items', payload),
  updateItem: (
    id: string,
    payload: number | { quantity?: number; variant_id?: string; size?: string; color?: string }
  ) =>
    api.put<ApiResponse<any>>(
      `/cart_items/${id}`,
      typeof payload === 'number' ? { quantity: payload } : payload
    ),
  removeItem: (id: string) =>
    api.delete<ApiResponse<any>>(`/cart_items/${id}`),
};

// ============================================================================
// ORDERS APIs
// ============================================================================
export const ordersApi = {
  quote: (payload: { items: Array<{ product_id: string; variant_id?: string; quantity: number }>; voucher_code?: string; reservation_id?: string }) =>
    api.post<ApiResponse<{ items: Array<{ product_id: string; variant_id: string | null; quantity: number; unitPrice: number }>; subtotal: number; shipping: number; discount: number; tax: number; total: number }>>('/order/quote', payload),
  createOrder: (orderPayload: {
    items: Array<{ product_id: string; variant_id?: string; size?: string; color?: string; quantity: number; price?: number }>;
    shipping_address: Record<string, unknown>;
    payment_method: 'cod' | 'momo' | 'vnpay';
    voucher_code?: string;
    reservation_id?: string;
  }) => api.post<ApiResponse<any> & { order?: any }>('/order', orderPayload),

  getMyOrders: () => api.get<ApiResponse<any[]> & { orders?: any[] }>('/order'),

  getPaymentDetails: (id: string) => api.get<ApiResponse<any>>(`/order/${id}/payment`),

  lookupOrder: (orderCode: string, phone: string) =>
    api.get<ApiResponse<any>>(`/order/guest-lookup?orderCode=${encodeURIComponent(orderCode)}&phone=${encodeURIComponent(phone)}`),
};

export const checkoutReservationsApi = {
  get: (id: string) => api.get<ApiResponse<any>>(`/checkout/reservations/${encodeURIComponent(id)}`),
};

// ============================================================================
// PAYMENTS APIs
// ============================================================================
export const paymentsApi = {
  createMomoPayment: (orderId: string) =>
    api.post<ApiResponse<{ paymentUrl: string }> & { paymentUrl?: string }>(`/payments/momo/create/${encodeURIComponent(orderId)}`),

  createVnpayPayment: (orderId: string) =>
    api.post<ApiResponse<{ paymentUrl: string }> & { paymentUrl?: string }>(`/payments/vnpay/create/${encodeURIComponent(orderId)}`),
};

// ============================================================================
// VOUCHERS APIs
// ============================================================================
export interface PublicVoucherItem {
  _id: string;
  code: string;
  title?: string;
  name?: string;
  description?: string;
  type?: 'percent' | 'fixed' | 'freeship';
  voucherType?: 'order' | 'shipping' | 'product';
  discountType?: 'percentage' | 'fixed';
  value?: number;
  discountValue?: number;
  maxDiscount?: number;
  maxDiscountAmount?: number;
  minOrder?: number;
  minOrderValue?: number;
  startAt?: string;
  startDate?: string;
  endAt?: string;
  endDate?: string;
  usageLimit?: number;
  totalQuantity?: number;
  usedCount?: number;
  usedQuantity?: number;
  remainingUses?: number;
  remainingQuantity?: number;
  perUserLimit?: number;
  isPublic?: boolean;
  active?: boolean;
  targetAudience?: 'all' | 'new' | 'member' | 'vip';
  applicableCategories?: string[];
  applicableProducts?: string[];
  categoryNames?: string[];
}

export interface ValidateVoucherResult {
  voucherId: string;
  code: string;
  name: string;
  title?: string;
  type?: 'percent' | 'fixed' | 'freeship';
  discountType: 'percentage' | 'fixed';
  discountValue: number;
  discountAmount: number;
  voucherType: 'order' | 'shipping' | 'product';
  maxDiscountAmount?: number;
  minOrderValue?: number;
  finalTotal: number;
}

export const vouchersApi = {
  getPublicHomeVouchers: () => api.get<ApiResponse<PublicVoucherItem[]>>('/vouchers/public'),
  getVouchers: () => api.get<ApiResponse<PublicVoucherItem[]>>('/vouchers'),
  getMyVouchers: (status?: string) =>
    api.get<ApiResponse<any[]>>(
      status ? `/vouchers/wallet?status=${encodeURIComponent(status)}` : '/vouchers/wallet'
    ),
  saveVoucher: (voucherId: string) => api.post<ApiResponse<any>>('/vouchers/claim', { voucherId }),
  unsaveVoucher: (voucherId: string) => api.delete<ApiResponse<any>>(`/vouchers/${encodeURIComponent(voucherId)}/save`),
  checkVoucherByCode: (code: string) =>
    api.get<
      ApiResponse<{
        voucher: PublicVoucherItem;
        eligible: boolean;
        reason: string | null;
        isSaved: boolean;
        walletStatus: 'CLAIMED' | 'USED' | 'EXPIRED' | null;
      }>
    >(`/vouchers/check?code=${encodeURIComponent(code.trim().toUpperCase())}`),
  getEligibleProducts: (voucherId: string) =>
    api.get<
      ApiResponse<{
        voucherId: string;
        eligible: boolean;
        reason: string | null;
        products: Array<any & { voucherDiscount?: number; priceAfterVoucher?: number }>;
      }>
    >(`/vouchers/${encodeURIComponent(voucherId)}/eligible-products`),
  applyVoucher: (
    code: string,
    subtotal: number,
    shippingFee?: number,
    items?: Array<{ product_id: string; variant_id?: string | null; quantity: number; price: number }>
  ) =>
    api.post<ApiResponse<ValidateVoucherResult>>('/vouchers/validate', {
      code,
      subtotal,
      ...(shippingFee !== undefined ? { shippingFee } : {}),
      ...(items ? { items } : {}),
    }),
};

// ============================================================================
// FAVORITES / WISHLIST APIs
// ============================================================================
export const favoritesApi = {
  getFavorites: () => api.get<ApiResponse<any[]>>('/favorites'),
  addFavorite: (productId: string) => api.post<ApiResponse<any>>('/favorites', { product_id: productId }),
  removeFavorite: (id: string) => api.delete<ApiResponse<any>>(`/favorites/${id}`),
  clearFavorites: () => api.delete<ApiResponse<any[]>>('/favorites'),
};

// ============================================================================
// REVIEWS APIs
// ============================================================================
export interface CreateReviewPayload {
  productId: string;
  orderId: string;
  rating: number;
  comment: string;
  consentToDisplay: boolean;
  images?: File[];
}

export interface AdminReviewFilter {
  status?: 'pending' | 'approved' | 'rejected';
  featured?: boolean;
  page?: number;
  limit?: number;
  search?: string;
  productId?: string;
}

export interface ModerateReviewPayload {
  status?: 'pending' | 'approved' | 'rejected';
  featured?: boolean;
  featuredOrder?: number;
  staffNote?: string;
}

export const reviewsApi = {
  getProductReviews: (productId: string, params?: { page?: number; limit?: number }) => {
    const query = new URLSearchParams();
    if (params?.page) query.set('page', params.page.toString());
    if (params?.limit) query.set('limit', params.limit.toString());
    const qs = query.toString();
    return api.get<ApiResponse<any>>(`/products/${encodeURIComponent(productId)}/reviews${qs ? `?${qs}` : ''}`);
  },
  getFeaturedReviews: () => api.get<ApiResponse<any[]>>('/reviews/featured'),
  createReview: (payload: FormData | CreateReviewPayload) => {
    if (payload instanceof FormData) {
      return api.post<ApiResponse<any>>('/reviews', payload);
    }
    const formData = new FormData();
    formData.append('productId', payload.productId);
    formData.append('orderId', payload.orderId);
    formData.append('rating', String(payload.rating));
    formData.append('comment', payload.comment);
    formData.append('consentToDisplay', payload.consentToDisplay ? 'true' : 'false');
    if (payload.images && payload.images.length > 0) {
      payload.images.forEach((file) => {
        formData.append('images', file);
      });
    }
    return api.post<ApiResponse<any>>('/reviews', formData);
  },
  checkCanReview: async (productId: string): Promise<{ canReview: boolean; orderId?: string }> => {
    try {
      const res = await ordersApi.getMyOrders();
      const rawOrders: any = res?.data || res;
      const ordersList: any[] = Array.isArray(rawOrders) ? rawOrders : (rawOrders.orders || rawOrders.items || []);
      for (const order of ordersList) {
        const isDelivered = order.status === 'delivered' || order.status === 'Đã giao hàng' || order.status === 'Đã giao thành công';
        if (isDelivered && Array.isArray(order.items)) {
          const matchedItem = order.items.find((item: any) => {
            const pId = String(item.product_id || item.product?._id || item.product || item.id || '');
            return pId === String(productId);
          });
          if (matchedItem) {
            return { canReview: true, orderId: order._id || order.id };
          }
        }
      }
      return { canReview: false };
    } catch {
      return { canReview: false };
    }
  },

  // Admin / Staff Moderation APIs
  getAdminReviews: (params?: AdminReviewFilter) => {
    const query = new URLSearchParams();
    if (params?.status) query.set('status', params.status);
    if (params?.featured !== undefined) query.set('featured', String(params.featured));
    if (params?.page) query.set('page', String(params.page));
    if (params?.limit) query.set('limit', String(params.limit));
    if (params?.search) query.set('search', params.search);
    if (params?.productId) query.set('productId', params.productId);
    const qs = query.toString();
    return api.get<ApiResponse<{ reviews: any[]; pagination: any }>>(`/admin/reviews${qs ? `?${qs}` : ''}`);
  },

  moderateReview: (reviewId: string, payload: ModerateReviewPayload) => {
    return api.patch<ApiResponse<any>>(`/admin/reviews/${encodeURIComponent(reviewId)}`, payload);
  },

  reorderFeaturedReviews: async (items: Array<{ id: string; featuredOrder: number }>) => {
    return Promise.all(
      items.map((item) =>
        api.patch<ApiResponse<any>>(`/admin/reviews/${encodeURIComponent(item.id)}`, {
          featuredOrder: item.featuredOrder,
        })
      )
    );
  },
};

// ============================================================================
// LOOKBOOKS & BANNERS APIs
// ============================================================================
export const lookbooksApi = {
  getLookbooks: () => api.get<ApiResponse<any[]>>('/lookbooks'),
  getBanners: () => api.get<ApiResponse<any[]>>('/banners'),
  getCampaigns: () => api.get<ApiResponse<any[]>>('/campaigns'),
  getSettings: () => api.get<ApiResponse<any>>('/settings'),
};

export const bannersApi = {
  getActiveBanners: () => api.get<ApiResponse<any[]>>('/banners/active'),
  getAllBanners: (params?: { page?: number; limit?: number; keyword?: string; position?: string; status?: boolean }) => {
    const query = new URLSearchParams();
    if (params?.page) query.set('page', params.page.toString());
    if (params?.limit) query.set('limit', params.limit.toString());
    if (params?.keyword) query.set('keyword', params.keyword);
    if (params?.position) query.set('position', params.position);
    if (params?.status !== undefined) query.set('status', params.status.toString());
    const qs = query.toString();
    return api.get<ApiResponse<{ items: any[]; pagination: any }>>(`/banners${qs ? `?${qs}` : ''}`);
  },
  getBannerById: (id: string) => api.get<ApiResponse<any>>(`/banners/${encodeURIComponent(id)}`),
  createBanner: (data: any) => api.post<ApiResponse<any>>('/banners', data),
  updateBanner: (id: string, data: any) => api.put<ApiResponse<any>>(`/banners/${encodeURIComponent(id)}`, data),
  deleteBanner: (id: string) => api.delete<ApiResponse<any>>(`/banners/${encodeURIComponent(id)}`),
  trackClick: (id: string) => api.post<ApiResponse<any>>(`/banners/${encodeURIComponent(id)}/click`, {}),
};

export const salesApi = {
  getActiveSale: () =>
    api.get<
      ApiResponse<{
        campaign: {
          _id: string | null;
          id: string | null;
          name: string;
          slug: string;
          description?: string;
          type?: string;
          status?: string;
          saleStartAt: string;
          saleEndAt: string;
          startAt?: string;
          endAt?: string;
          remainingSeconds?: number;
        } | null;
        products: Array<{
          productId: string;
          _id: string;
          variantId?: string | null;
          name: string;
          slug: string;
          image?: string | null;
          price: number;
          salePrice: number;
          discountPercent: number;
          saleStock?: number | null;
          saleStartAt: string;
          saleEndAt: string;
        }>;
        serverTime: string;
        endsAt: string | null;
      }>
    >('/sales/active'),
};

export const campaignsApi = {
  getActiveCampaigns: () =>
    api.get<ApiResponse<{ serverTime: string; campaigns: any[] }>>('/campaigns/active'),

  getCampaignBySlug: (slug: string, params?: { page?: number; limit?: number }) => {
    const query = new URLSearchParams();
    if (params?.page) query.set('page', params.page.toString());
    if (params?.limit) query.set('limit', params.limit.toString());
    const qs = query.toString();
    return api.get<ApiResponse<any>>(`/campaigns/${encodeURIComponent(slug)}${qs ? `?${qs}` : ''}`);
  },

  getAdminCampaigns: (params?: {
    page?: number;
    limit?: number;
    search?: string;
    status?: string;
    type?: string;
  }) => {
    const query = new URLSearchParams();
    if (params?.page) query.set('page', params.page.toString());
    if (params?.limit) query.set('limit', params.limit.toString());
    if (params?.search) query.set('search', params.search);
    if (params?.status) query.set('status', params.status);
    if (params?.type) query.set('type', params.type);
    const qs = query.toString();
    return api.get<ApiResponse<{ campaigns: any[]; pagination: any }>>(`/admin/campaigns${qs ? `?${qs}` : ''}`);
  },

  getAdminCampaignDetail: (id: string) =>
    api.get<ApiResponse<any>>(`/admin/campaigns/${encodeURIComponent(id)}`),

  createCampaign: (data: any) =>
    api.post<ApiResponse<any>>('/admin/campaigns', data),

  updateCampaign: (id: string, data: any) =>
    api.put<ApiResponse<any>>(`/admin/campaigns/${encodeURIComponent(id)}`, data),

  deleteCampaign: (id: string) =>
    api.delete<ApiResponse<any>>(`/admin/campaigns/${encodeURIComponent(id)}`),

  addCampaignProduct: (campaignId: string, payload: {
    product_id: string;
    variant_id?: string | null;
    sale_price: number;
    quota: number;
    per_user_limit?: number | null;
  }) => api.post<ApiResponse<any>>(`/admin/campaigns/${encodeURIComponent(campaignId)}/products`, payload),

  updateCampaignProduct: (campaignId: string, productId: string, payload: {
    sale_price?: number;
    quota?: number;
    per_user_limit?: number | null;
  }) => api.put<ApiResponse<any>>(`/admin/campaigns/${encodeURIComponent(campaignId)}/products/${encodeURIComponent(productId)}`, payload),

  removeCampaignProduct: (campaignId: string, productId: string) =>
    api.delete<ApiResponse<any>>(`/admin/campaigns/${encodeURIComponent(campaignId)}/products/${encodeURIComponent(productId)}`),
};

// ============================================================================
// SHIPPING APIs
// ============================================================================
export const shippingApi = {
  getProvinces: () => api.get<ApiResponse<any[]>>('/shipping/provinces'),
  getDistricts: (provinceId: number) =>
    api.get<ApiResponse<any[]>>(`/shipping/districts?provinceId=${encodeURIComponent(provinceId)}`),
  getWards: (districtId: number) =>
    api.get<ApiResponse<any[]>>(`/shipping/wards?districtId=${encodeURIComponent(districtId)}`),
  calculateFee: (payload: { districtId?: number; wardCode?: string; weight?: number; serviceTypeId?: number }) =>
    api.post<ApiResponse<{ total?: number; service_fee?: number; is_fallback?: boolean }>>('/shipping/calculate-fee', payload),
};

// ============================================================================
// RECOMMENDATIONS & BEHAVIORAL TRACKING APIs
// ============================================================================
export interface RecommendationResponse {
  mode: 'personalized' | 'popular' | 'empty';
  algorithm?: string;
  products: any[];
  experiment?: {
    experiment_id?: string;
    variant?: string;
    request_id?: string;
    reason?: string;
  };
}

export const recommendationsApi = {
  getRecommendations: (params?: { limit?: number; anonymousId?: string }) => {
    const qs = new URLSearchParams();
    if (params?.limit) qs.set('limit', params.limit.toString());
    if (params?.anonymousId) qs.set('anonymous_id', params.anonymousId);
    return api.get<ApiResponse<RecommendationResponse>>(`/recommendations${qs.toString() ? `?${qs.toString()}` : ''}`, {
      headers: params?.anonymousId ? { 'X-Anonymous-ID': params.anonymousId } : undefined,
    });
  },
  getHomeFeed: (limit: number = 20) =>
    api.get<ApiResponse<{ mode: 'personalized' | 'guest'; products: any[]; source?: string }>>(
      `/recommendations/home-feed?limit=${limit}`
    ),
  getFrequentlyBoughtTogether: (productId: string, limit: number = 4) =>
    api.get<ApiResponse<{ mode: string; source: string; products: any[] }>>(
      `/recommendations/frequently-bought-together/${encodeURIComponent(productId)}?limit=${limit}`
    ),
  getCartRecommendations: (payload: { productIds?: string[]; subtotal?: number; limit?: number }) =>
    api.post<ApiResponse<{ mode: string; source: string; products: any[]; voucherNudge?: any }>>(
      '/recommendations/cart',
      payload
    ),
};

export const trackingApi = {
  sendHeartbeat: (payload: {
    visitorId: string;
    page: string;
    status: 'active' | 'idle' | 'away' | 'background';
    [key: string]: any;
  }) => api.post('/events/presence/heartbeat', payload),

  trackEvent: (eventPayload: Record<string, unknown>) =>
    api.post<ApiResponse<{ processed: number }> & { accepted?: boolean }>('/events', eventPayload, {
      headers: eventPayload.anonymous_id ? { 'X-Anonymous-ID': String(eventPayload.anonymous_id) } : undefined,
    }),

  trackBatch: (events: Record<string, unknown>[]) =>
    api.post<ApiResponse<{ processed: number }>>('/events/batch', { events }),

  trackInterestBatch: (
    events: Array<{
      type: string;
      productId?: string;
      categoryId?: string;
      keyword?: string;
      section?: string;
      position?: number;
    }>
  ) => api.post<{ accepted: number }>('/events', events),

  getSearchHistory: () =>
    api.get<ApiResponse<{ keywords: string[] }>>('/search/history'),

  clearMyData: (anonymousId?: string, anonymousToken?: string) =>
    api.delete<ApiResponse>('/events/me', {
      headers: {
        ...(anonymousId ? { 'X-Anonymous-ID': anonymousId } : {}),
        ...(anonymousToken ? { 'X-Anonymous-Token': anonymousToken } : {}),
      },
    }),
};

// ============================================================================
// AI SHOPPING ASSISTANT APIs
// ============================================================================
export const aiApi = {
  chat: (
    content: string,
    payload?: {
      conversationId?: string;
      currentProductId?: string | null;
      currentProductSlug?: string | null;
      metadata?: Record<string, unknown>;
      confirmAction?: unknown;
      cancelAction?: unknown;
    }
  ) =>
    api.post<ApiResponse<any>>('/ai/chat', { content, mode: 'agent', ...payload }),
  getReviewSummary: (productId: string) =>
    api.get<ApiResponse<any>>(`/ai/reviews/summary/${encodeURIComponent(productId)}`),
  compareProducts: (productIds: string[], need?: string) =>
    api.post<ApiResponse<any>>('/ai/compare', { productIds, ...(need ? { need } : {}) }),
  consultSize: (payload: {
    height?: string | number;
    weight?: string | number;
    bust?: number;
    waist?: number;
    hips?: number;
    gender?: string;
    fitPreference?: string;
    productId?: string;
  }) => api.post<ApiResponse<any>>('/ai/size-consult', payload),
};

// ============================================================================
// ADMIN APIs
// ============================================================================
export const adminApi = {
  getStats: () => api.get<ApiResponse<any>>('/order/admin/kpi'),
  getRevenue: (
    type: 'week' | 'month' | 'quarter' | '90d' | 'year' | 'custom' = 'month',
    params?: { startDate?: string; endDate?: string }
  ) => {
    const query = new URLSearchParams({ type });
    if (params?.startDate) query.set('startDate', params.startDate);
    if (params?.endDate) query.set('endDate', params.endDate);
    return api.get<ApiResponse<Array<{ date: string; revenue: number; orders?: number }>>>(
      `/order/admin/revenue?${query.toString()}`
    );
  },
  getOrderStats: (userId?: string) =>
    api.get<ApiResponse<any>>(`/order/admin/stats${userId ? `?userId=${userId}` : ''}`),
  getVoucherStats: () => api.get<ApiResponse<any>>('/vouchers/admin/stats'),
  getAllOrders: (params?: { page?: number; limit?: number; status?: string; search?: string; startDate?: string; endDate?: string }) => {
    const query = new URLSearchParams();
    if (params?.page) query.set('page', String(params.page));
    if (params?.limit) query.set('limit', String(params.limit));
    if (params?.status && params.status !== 'all') query.set('status', params.status);
    if (params?.search) query.set('search', params.search);
    if (params?.startDate) query.set('startDate', params.startDate);
    if (params?.endDate) query.set('endDate', params.endDate);
    const qs = query.toString();
    return api.get<ApiResponse<{ items: any[]; pagination: { page: number; limit: number; total: number; totalPages: number } }>>(
      `/order/admin/orders${qs ? `?${qs}` : ''}`
    );
  },
  getOrderItems: (orderId: string) =>
    api.get<ApiResponse<any[]>>(`/order_items/${encodeURIComponent(orderId)}`),
  updateOrderStatus: (id: string, status: string) =>
    api.patch<ApiResponse<any>>(`/order/admin/orders/${id}/status`, { status }),
  getCustomers: (params?: any) => {
    const query = new URLSearchParams(params || {});
    return api.get<ApiResponse<any>>(`/user/admin/all${query.toString() ? `?${query.toString()}` : ''}`);
  },
  updateCustomerStatus: (id: string, status: string) =>
    api.put<ApiResponse<any>>(`/user/admin/${id}/status`, { status }),
  getConversations: () => api.get<ApiResponse<any[]>>('/admin/conversations'),
  getMessages: (conversationId: string) => api.get<ApiResponse<any[]>>(`/admin/messages/${conversationId}`),
  getProducts: (params?: { category?: string; sort?: string; page?: number; limit?: number; search?: string }) => {
    const query = new URLSearchParams();
    if (params?.category && params.category !== 'all') query.set('category', params.category);
    if (params?.sort) query.set('sort', params.sort);
    if (params?.page) query.set('page', params.page.toString());
    if (params?.limit) query.set('limit', params.limit.toString());
    if (params?.search) query.set('q', params.search);
    const qs = query.toString();
    return api.get<ApiResponse<{ products: any[]; pagination?: any }>>(`/products/admin${qs ? `?${qs}` : ''}`);
  },
  createProduct: (data: any) => api.post<ApiResponse<any>>('/products', data),
  updateProduct: (id: string, data: any) => api.put<ApiResponse<any>>(`/products/${id}`, data),
  createAdminFormProduct: (data: any) => api.post<ApiResponse<any>>('/products/admin-form', data),
  updateAdminFormProduct: (id: string, data: any) => api.put<ApiResponse<any>>(`/products/admin-form/${id}`, data),
  deleteProduct: (id: string) => api.delete<ApiResponse<any>>(`/products/${id}`),
  createProductVariant: (data: any) => api.post<ApiResponse<any>>('/product_variants', data),
  updateProductVariant: (id: string, data: any) => api.put<ApiResponse<any>>(`/product_variants/${id}`, data),
  deleteProductVariant: (id: string) => api.delete<ApiResponse<any>>(`/product_variants/${id}`),
  createCategory: (data: any) => api.post<ApiResponse<any>>('/categories', data),
  updateCategory: (id: string, data: any) => api.put<ApiResponse<any>>(`/categories/${id}`, data),
  deleteCategory: (id: string) => api.delete<ApiResponse<any>>(`/categories/${id}`),
  getAdminVouchers: (params?: {
    page?: number;
    limit?: number;
    search?: string;
    status?: string;
    discountType?: string;
    sortBy?: string;
    sortOrder?: string;
  }) => {
    const query = new URLSearchParams();
    if (params?.page) query.set('page', String(params.page));
    if (params?.limit) query.set('limit', String(params.limit));
    if (params?.search) query.set('search', params.search);
    if (params?.status) query.set('status', params.status);
    if (params?.discountType) query.set('discountType', params.discountType);
    if (params?.sortBy) query.set('sortBy', params.sortBy);
    if (params?.sortOrder) query.set('sortOrder', params.sortOrder);
    const qs = query.toString();
    return api.get<ApiResponse<any[]>>(`/vouchers/admin${qs ? `?${qs}` : ''}`);
  },
  createVoucher: (data: any) => api.post<ApiResponse<any>>('/vouchers/admin', data),
  updateVoucher: (id: string, data: any) => api.put<ApiResponse<any>>(`/vouchers/admin/${id}`, data),
  deleteVoucher: (id: string) => api.delete<ApiResponse<any>>(`/vouchers/admin/${id}`),
  toggleVoucherStatus: (id: string) => api.patch<ApiResponse<any>>(`/vouchers/admin/${id}/status`),
  getSettings: () => api.get<ApiResponse<any>>('/settings'),
  updateSettings: (data: any) => api.put<ApiResponse<any>>('/settings', data),

  // Product Excel with Embedded Images
  downloadProductTemplate: async () => {
    const res = await fetch(`${getApiBaseUrl()}/products/excel/template`, {
      method: 'GET',
      credentials: 'include',
    });
    if (!res.ok) throw new Error('Không thể tải tệp mẫu Excel');
    return await res.blob();
  },

  exportProductsExcel: async (options: {
    scope?: 'all' | 'filtered' | 'selected';
    ids?: string[];
    category?: string;
    search?: string;
    includeImages?: boolean;
    maxItems?: number;
  }) => {
    const { getAccessToken } = await import('./client');
    const token = getAccessToken();
    const res = await fetch(`${getApiBaseUrl()}/products/excel/export`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      credentials: 'include',
      body: JSON.stringify(options),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => null);
      throw new Error(data?.message || 'Lỗi khi xuất tệp Excel');
    }
    return await res.blob();
  },

  previewProductsExcel: (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return api.post<ApiResponse<any>>('/products/excel/preview', formData);
  },

  confirmProductsExcel: (previewId: string) =>
    api.post<ApiResponse<any>>('/products/excel/confirm', { previewId }),

  downloadErrorReport: async (previewId: string) => {
    const { getAccessToken } = await import('./client');
    const token = getAccessToken();
    const res = await fetch(`${getApiBaseUrl()}/products/excel/error-report/${encodeURIComponent(previewId)}`, {
      method: 'GET',
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      credentials: 'include',
    });
    if (!res.ok) throw new Error('Không thể tải tệp báo cáo lỗi');
    return await res.blob();
  },
};

// ============================================================================
// POLICY MANAGEMENT APIs (Admin & Public Synchronized)
// ============================================================================
export interface PolicySection {
  _id?: string;
  type: 'hero' | 'story' | 'gallery' | 'quote' | 'image_text' | 'products' | 'banner' | 'cta';
  order?: number;
  sortOrder?: number;
  isActive?: boolean;
  data: Record<string, any>;
}

export interface PolicyDocument {
  _id: string;
  title: string;
  slug: string;
  type: string;
  excerpt?: string;
  status: 'draft' | 'published' | 'archived';
  seoTitle?: string;
  seoDescription?: string;
  seoKeywords?: string;
  displayOrder?: number;
  publishedAt?: string | null;
  viewCount?: number;
  isFeatured?: boolean;
  sections?: PolicySection[];
  createdAt?: string;
  updatedAt?: string;
}

export interface PolicyListResponse {
  pages: PolicyDocument[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export const adminPoliciesApi = {
  getPolicies: (params?: {
    type?: string;
    status?: string;
    search?: string;
    sortBy?: string;
    sortOrder?: 'asc' | 'desc';
    page?: number;
    limit?: number;
  }) => {
    const query = new URLSearchParams();
    query.set('type', params?.type || 'policy');
    if (params?.status) query.set('status', params.status);
    if (params?.search) query.set('search', params.search);
    if (params?.sortBy) query.set('sortBy', params.sortBy);
    if (params?.sortOrder) query.set('sortOrder', params.sortOrder);
    if (params?.page) query.set('page', params.page.toString());
    if (params?.limit) query.set('limit', params.limit.toString());
    return api.get<ApiResponse<PolicyListResponse>>(`/admin/pages?${query.toString()}`);
  },

  getPolicyById: (id: string) =>
    api.get<ApiResponse<PolicyDocument>>(`/admin/pages/${encodeURIComponent(id)}`),

  getPolicyDetail: (id: string) =>
    api.get<ApiResponse<{ page: PolicyDocument; sections: PolicySection[] }>>(`/admin/pages/${encodeURIComponent(id)}/detail`),

  createPolicy: (data: Partial<PolicyDocument> & { sections?: PolicySection[] }) =>
    api.post<ApiResponse<PolicyDocument>>('/admin/pages', {
      ...data,
      type: data.type || 'policy',
    }),

  updatePolicy: (id: string, data: Partial<PolicyDocument> & { sections?: PolicySection[] }) =>
    api.put<ApiResponse<PolicyDocument>>(`/admin/pages/${encodeURIComponent(id)}`, data),

  deletePolicy: (id: string) =>
    api.delete<ApiResponse<null>>(`/admin/pages/${encodeURIComponent(id)}`),

  toggleFeature: (id: string) =>
    api.put<ApiResponse<PolicyDocument>>(`/admin/pages/${encodeURIComponent(id)}/feature`, {}),
};

export const publicPoliciesApi = {
  getPublishedPolicies: (type: string = 'policy') =>
    api.get<ApiResponse<PolicyListResponse>>(`/pages?type=${encodeURIComponent(type)}&status=published`),

  getPolicyBySlug: (slug: string) =>
    api.get<ApiResponse<PolicyDocument>>(`/pages/${encodeURIComponent(slug)}`),

  incrementPageView: (slug: string) =>
    api.patch<ApiResponse<{ viewCount: number }>>(`/pages/${encodeURIComponent(slug)}/view`, {}),
};

// ============================================================================
// CMS PAGES & VISUAL PAGE BUILDER APIs
// ============================================================================
export const cmsPagesApi = {
  getPages: (params?: {
    type?: string;
    excludeType?: string;
    status?: string;
    search?: string;
    sortBy?: string;
    sortOrder?: 'asc' | 'desc';
    page?: number;
    limit?: number;
  }) => {
    const query = new URLSearchParams();
    if (params?.type) query.set('type', params.type);
    if (params?.excludeType) query.set('excludeType', params.excludeType);
    if (params?.status) query.set('status', params.status);
    if (params?.search) query.set('search', params.search);
    if (params?.sortBy) query.set('sortBy', params.sortBy);
    if (params?.sortOrder) query.set('sortOrder', params.sortOrder);
    if (params?.page) query.set('page', params.page.toString());
    if (params?.limit) query.set('limit', params.limit.toString());
    return api.get<ApiResponse<PolicyListResponse>>(`/admin/pages?${query.toString()}`);
  },

  getPageById: (id: string) =>
    api.get<ApiResponse<PolicyDocument>>(`/admin/pages/${encodeURIComponent(id)}`),

  getPageDetail: (id: string) =>
    api.get<ApiResponse<{ page: PolicyDocument; sections: any[] }>>(`/admin/pages/${encodeURIComponent(id)}/detail`),

  createPage: (data: Partial<PolicyDocument> & { sections?: any[] }) =>
    api.post<ApiResponse<PolicyDocument>>('/admin/pages', data),

  updatePage: (id: string, data: Partial<PolicyDocument> & { sections?: any[] }) =>
    api.put<ApiResponse<PolicyDocument>>(`/admin/pages/${encodeURIComponent(id)}`, data),

  deletePage: (id: string) =>
    api.delete<ApiResponse<null>>(`/admin/pages/${encodeURIComponent(id)}`),

  toggleFeature: (id: string) =>
    api.put<ApiResponse<PolicyDocument>>(`/admin/pages/${encodeURIComponent(id)}/feature`, {}),

  getPublicPages: (params?: { type?: string; search?: string; page?: number; limit?: number }) => {
    const query = new URLSearchParams();
    if (params?.type) query.set('type', params.type);
    if (params?.search) query.set('search', params.search);
    if (params?.page) query.set('page', params.page.toString());
    if (params?.limit) query.set('limit', params.limit.toString());
    return api.get<ApiResponse<PolicyListResponse>>(`/pages?${query.toString()}`);
  },

  getPublicPageBySlug: (slug: string) =>
    api.get<ApiResponse<PolicyDocument & { sections: any[] }>>(`/pages/${encodeURIComponent(slug)}`),

  incrementViewCount: (slug: string) =>
    api.patch<ApiResponse<{ viewCount: number }>>(`/pages/${encodeURIComponent(slug)}/view`, {}),
};

export const pageSectionsApi = {
  getSectionsByPageId: (pageId: string) =>
    api.get<ApiResponse<any[]>>(`/admin/page-sections/${encodeURIComponent(pageId)}`),

  replaceSections: (pageId: string, sections: any[]) =>
    api.post<ApiResponse<any[]>>(`/admin/page-sections/${encodeURIComponent(pageId)}/replace`, { sections }),

  reorderSections: (pageId: string, sectionOrders: { id: string; sortOrder: number }[]) =>
    api.put<ApiResponse<any[]>>(`/admin/page-sections/${encodeURIComponent(pageId)}/reorder`, { sections: sectionOrders }),
};

// ============================================================================
// ADMIN TRACKING & BEHAVIORAL ANALYTICS APIs
// ============================================================================
export interface TrackingOverviewMetrics {
  trafficSources?: Array<{ source: string; count: number }>;
  totalEvents: number;
  activeUsersCount: number;
  activeSessionsCount: number;
  eventTypeStats: Record<string, number>;
  recommendationMetrics: {
    impressions: number;
    clicks: number;
    ctrPercentage: number;
  };
  aiMetrics: {
    recommendedCount: number;
    clickedCount: number;
    ctrPercentage: number;
    cartActionConfirmedCount: number;
  };
  topViewedProducts: Array<{
    _id: string;
    views: number;
    name: string;
    price: number;
    image?: string;
  }>;
  topSearches: Array<{
    query: string;
    count: number;
  }>;
}

export interface FunnelStage {
  stage: string;
  count: number;
  dropOffRate?: number;
  conversionRate?: number;
}

export interface FunnelAnalyticsResponse {
  sessionFunnel: FunnelStage[];
  userFunnel: FunnelStage[];
  rawStages: Record<string, number>;
}

export interface ActivityAnalyticsResponse {
  period: { start: string; end: string };
  pageAnalytics: Array<{
    pathname: string;
    views: number;
    avgDwellSec: number;
    avgActiveSec: number;
    avgIdleSec: number;
  }>;
  trafficSources: Array<{ source: string; count: number }>;
  apiMetrics: Array<{
    endpoint: string;
    count: number;
    avgLatencyMs: number;
    slowCount: number;
    errorCount: number;
  }>;
  checkoutFunnel: Record<string, number>;
}

export interface LiveSession {
  sessionId: string;
  visitorId?: string;
  userId?: string;
  displayName?: string;
  userDisplay?: string;
  type?: 'user' | 'guest';
  isAnonymous: boolean;
  currentRoute?: string;
  page?: string;
  status: 'active' | 'idle' | 'away' | 'background' | 'disconnected';
  lastSeen: string;
  lastHeartbeatAt?: number;
  deviceType?: string;
  tabCount?: number;
}

export interface LivePresenceResponse {
  sessions: LiveSession[];
  counts: {
    total: number;
    active: number;
    idle: number;
    away: number;
    background: number;
    disconnected: number;
    guestCount?: number;
    authenticatedCount?: number;
  };
  redisConnected: boolean;
}

export const adminTrackingApi = {
  getOverview: (params?: { startDate?: string; endDate?: string }) => {
    const query = new URLSearchParams();
    if (params?.startDate) query.set('startDate', params.startDate);
    if (params?.endDate) query.set('endDate', params.endDate);
    const qs = query.toString();
    return api.get<ApiResponse<TrackingOverviewMetrics>>(`/events/analytics/overview${qs ? `?${qs}` : ''}`);
  },

  getFunnel: (params?: { startDate?: string; endDate?: string }) => {
    const query = new URLSearchParams();
    if (params?.startDate) query.set('startDate', params.startDate);
    if (params?.endDate) query.set('endDate', params.endDate);
    const qs = query.toString();
    return api.get<ApiResponse<FunnelAnalyticsResponse>>(`/events/analytics/funnel${qs ? `?${qs}` : ''}`);
  },

  getActivity: (params?: { startDate?: string; endDate?: string }) => {
    const query = new URLSearchParams();
    if (params?.startDate) query.set('startDate', params.startDate);
    if (params?.endDate) query.set('endDate', params.endDate);
    const qs = query.toString();
    return api.get<ApiResponse<ActivityAnalyticsResponse>>(`/events/analytics/activity${qs ? `?${qs}` : ''}`);
  },

  getLiveSessions: (params?: { statusFilter?: string; routeFilter?: string; limit?: number }) => {
    const query = new URLSearchParams();
    if (params?.statusFilter) query.set('statusFilter', params.statusFilter);
    if (params?.routeFilter) query.set('routeFilter', params.routeFilter);
    if (params?.limit) query.set('limit', params.limit.toString());
    const qs = query.toString();
    return api.get<ApiResponse<LivePresenceResponse>>(`/events/presence/live${qs ? `?${qs}` : ''}`);
  },

  getSessionTimeline: (sessionId: string) =>
    api.get<ApiResponse<any>>(`/events/presence/session/${encodeURIComponent(sessionId)}`),

  terminateSession: (sessionId: string, reason?: string) =>
    api.post<ApiResponse<any>>('/events/presence/terminate-session', {
      sessionId,
      visitorId: sessionId,
      reason,
    }),

  getPolicyMetadata: () =>
    api.get<ApiResponse<{ version: string; effectiveDate: string }>>('/privacy/policy'),

  getDataSubjectRequests: () =>
    api.get<ApiResponse<any[]>>('/privacy/data-requests'),
};

export const loyaltyApi = {
  getProfile: () => api.get<ApiResponse<any>>('/loyalty/profile'),
  getTransactions: (params?: any) => {
    const query = new URLSearchParams(params || {});
    const qs = query.toString();
    return api.get<ApiResponse<any>>(`/loyalty/transactions${qs ? `?${qs}` : ''}`);
  },
  getTiers: () => api.get<ApiResponse<any>>('/loyalty/tiers'),
  getAdminStats: () => api.get<ApiResponse<any>>('/loyalty/admin/stats'),
  getAdminCustomers: (params?: any) => {
    const query = new URLSearchParams(params || {});
    const qs = query.toString();
    return api.get<ApiResponse<any>>(`/loyalty/admin/customers${qs ? `?${qs}` : ''}`);
  },
  getAdminTransactions: (params?: any) => {
    const query = new URLSearchParams(params || {});
    const qs = query.toString();
    return api.get<ApiResponse<any>>(`/loyalty/admin/transactions${qs ? `?${qs}` : ''}`);
  },
  updateTierSettings: (data: any) => api.put<ApiResponse<any>>('/loyalty/admin/tiers', data),
  adjustPoints: (data: { customerId: string; pointsDelta: number; reason: string; referenceCode?: string }) =>
    api.post<ApiResponse<any>>('/loyalty/admin/adjust', data),
};

export interface SizeMeasurementsInput {
  heightCm?: number | null;
  weightKg?: number | null;
  chestCm?: number | null;
  waistCm?: number | null;
  hipsCm?: number | null;
  shoulderCm?: number | null;
  footLengthCm?: number | null;
  fitPreference?: 'slim' | 'regular' | 'relaxed' | 'oversized';
  gender?: 'Nam' | 'Nữ' | 'Unisex' | '';
}

export interface SizeRecommendationResult {
  recommendedSize: string | null;
  confidence: number;
  needsConfirmation: boolean;
  outOfStock: boolean;
  needsProfileInput: boolean;
  fitType: string;
  reason: string;
  alternativeSizes: string[];
  inStock: boolean;
  availableSizes: Array<{ size: string; stock: number; sku?: string }>;
  hasSizeChart: boolean;
  source: string;
}

export const sizeRecommendationsApi = {
  recommend: (payload: {
    productId: string;
    variantId?: string | null;
    measurements?: SizeMeasurementsInput | null;
  }) => api.post<ApiResponse<SizeRecommendationResult>>('/size-recommendations', payload),
  getProfile: () => api.get<ApiResponse<SizeMeasurementsInput | null>>('/size-recommendations/profile'),
  updateProfile: (data: SizeMeasurementsInput) =>
    api.put<ApiResponse<SizeMeasurementsInput>>('/size-recommendations/profile', data),
  deleteProfile: () => api.delete<ApiResponse<null>>('/size-recommendations/profile'),
};

export * from './communicationApi';

