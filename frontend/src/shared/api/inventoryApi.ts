import { api, getAccessToken } from './client';
import { getApiBaseUrl } from '../config/env';

interface ApiResponse<T> {
  success: boolean;
  data: T;
  message?: string;
}

export interface InventoryConfig {
  enabled: boolean;
  remoteDatabase: boolean;
  allowRemoteWrites: boolean;
  lowStockThreshold: number;
  environment: string;
}

export interface InventorySkuOption {
  sku: string;
  productId: string;
  variantId: string;
  productName: string;
  colorName: string;
  size: string;
  currentStock: number;
  currentCost: number;
}

export interface SupplierItem {
  _id: string;
  code: string;
  name: string;
  phone?: string;
  email?: string;
  address?: string;
  taxCode?: string;
  note?: string;
  isActive: boolean;
}

export interface StockReceiptSummary {
  _id: string;
  receiptCode: string;
  warehouse: string;
  supplierId?: { _id: string; code: string; name: string; phone?: string } | string | null;
  supplierCode?: string;
  supplierName: string;
  importDate: string;
  status: 'draft' | 'confirmed' | 'cancelled';
  totalItems: number;
  totalQuantity: number;
  totalAmount: number;
  note?: string;
  createdBy?: { fullName?: string; email?: string } | null;
  confirmedBy?: { fullName?: string; email?: string } | null;
  confirmedAt?: string | null;
  cancelledBy?: { fullName?: string; email?: string } | null;
  cancelledAt?: string | null;
  cancelReason?: string;
  createdAt: string;
}

export interface StockReceiptLineItem {
  _id: string;
  receiptId: string;
  productId: string;
  variantId: string;
  size: string;
  sku: string;
  productName: string;
  colorName: string;
  quantity: number;
  unitCost: number;
  lineTotal: number;
  applied: boolean;
  stockBefore?: number | null;
  stockAfter?: number | null;
  costBefore?: number | null;
  costAfter?: number | null;
  currentStock?: number;
  projectedStock?: number;
  currentCost?: number;
  projectedCost?: number;
  note?: string;
}

export interface StockMovementRow {
  _id: string;
  productId?: { _id: string; name?: string; code?: string } | string;
  variantId?: string;
  size?: string;
  sku: string;
  warehouse: string;
  type: 'opening' | 'import' | 'receipt_cancel' | 'order_deduct' | 'order_restore' | 'manual_adjust';
  quantityDelta: number;
  stockBefore: number;
  stockAfter: number;
  unitCost: number;
  referenceType: string;
  referenceId: string;
  lineKey: string;
  actorId?: { fullName?: string; email?: string } | null;
  note?: string;
  createdAt: string;
}

export const inventoryApi = {
  getConfig: async (): Promise<InventoryConfig> => {
    const res = await api.get<ApiResponse<InventoryConfig>>('/admin/inventory/config');
    return (res as any)?.data ?? res;
  },

  searchSkus: async (q = '', limit = 20): Promise<InventorySkuOption[]> => {
    const res = await api.get<ApiResponse<InventorySkuOption[]>>(
      `/admin/inventory/skus?q=${encodeURIComponent(q)}&limit=${limit}`
    );
    return (res as any)?.data ?? [];
  },

  listReceipts: async (params: {
    status?: string;
    supplierId?: string;
    fromDate?: string;
    toDate?: string;
    q?: string;
    page?: number;
    limit?: number;
  } = {}): Promise<{ receipts: StockReceiptSummary[]; total: number; page: number; limit: number }> => {
    const sp = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '' && v !== 'all') sp.set(k, String(v));
    });
    const res = await api.get<ApiResponse<any>>(`/admin/inventory/stock-receipts?${sp.toString()}`);
    return (res as any)?.data ?? { receipts: [], total: 0, page: 1, limit: 20 };
  },

  getReceiptDetail: async (
    id: string
  ): Promise<{ receipt: StockReceiptSummary; items: StockReceiptLineItem[] }> => {
    const res = await api.get<ApiResponse<any>>(`/admin/inventory/stock-receipts/${encodeURIComponent(id)}`);
    return (res as any)?.data;
  },

  createReceipt: async (payload: {
    receiptCode?: string;
    supplierId?: string;
    supplierCode?: string;
    supplierName?: string;
    importDate?: string;
    note?: string;
    confirmImmediately?: boolean;
    items: Array<{ sku: string; quantity: number; unitCost: number; note?: string }>;
  }) => {
    const res = await api.post<ApiResponse<any>>('/admin/inventory/stock-receipts', payload);
    return (res as any)?.data ?? res;
  },

  confirmReceipt: async (id: string) => {
    const res = await api.post<ApiResponse<any>>(
      `/admin/inventory/stock-receipts/${encodeURIComponent(id)}/confirm`,
      {}
    );
    return (res as any)?.data ?? res;
  },

  cancelReceipt: async (id: string, reason = '') => {
    const res = await api.post<ApiResponse<any>>(
      `/admin/inventory/stock-receipts/${encodeURIComponent(id)}/cancel`,
      { reason }
    );
    return (res as any)?.data ?? res;
  },

  listSuppliers: async (params: { q?: string; isActive?: string } = {}): Promise<SupplierItem[]> => {
    const sp = new URLSearchParams();
    if (params.q) sp.set('q', params.q);
    if (params.isActive && params.isActive !== 'all') sp.set('isActive', params.isActive);
    const res = await api.get<ApiResponse<SupplierItem[]>>(`/admin/inventory/suppliers?${sp.toString()}`);
    return (res as any)?.data ?? [];
  },

  createSupplier: async (data: Partial<SupplierItem>): Promise<SupplierItem> => {
    const res = await api.post<ApiResponse<SupplierItem>>('/admin/inventory/suppliers', data);
    return (res as any)?.data;
  },

  updateSupplier: async (id: string, data: Partial<SupplierItem>): Promise<SupplierItem> => {
    const res = await api.put<ApiResponse<SupplierItem>>(
      `/admin/inventory/suppliers/${encodeURIComponent(id)}`,
      data
    );
    return (res as any)?.data;
  },

  deleteSupplier: async (id: string) => {
    const res = await api.delete<ApiResponse<any>>(`/admin/inventory/suppliers/${encodeURIComponent(id)}`);
    return (res as any)?.data;
  },

  listMovements: async (params: {
    sku?: string;
    type?: string;
    fromDate?: string;
    toDate?: string;
    page?: number;
    limit?: number;
  } = {}): Promise<{ movements: StockMovementRow[]; total: number; page: number; limit: number }> => {
    const sp = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '' && v !== 'all') sp.set(k, String(v));
    });
    const res = await api.get<ApiResponse<any>>(`/admin/inventory/stock-movements?${sp.toString()}`);
    return (res as any)?.data ?? { movements: [], total: 0, page: 1, limit: 30 };
  },

  downloadMovementsExcel: async (params: {
    sku?: string;
    type?: string;
    fromDate?: string;
    toDate?: string;
  } = {}) => {
    const sp = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '' && v !== 'all') sp.set(k, String(v));
    });
    const token = getAccessToken();
    const resp = await fetch(`${getApiBaseUrl()}/admin/inventory/stock-movements/export?${sp.toString()}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      credentials: 'include',
    });
    if (!resp.ok) throw new Error('Không thể xuất sổ biến động kho');
    const blob = await resp.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'so-bien-dong-kho.xlsx';
    a.click();
    URL.revokeObjectURL(url);
  },

  adjustStockManual: async (payload: { sku: string; newStock: number; reason: string }) => {
    const res = await api.post<ApiResponse<any>>('/admin/inventory/stock-adjustments', payload);
    return (res as any)?.data;
  },
};
