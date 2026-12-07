import { describe, test, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AdminLayout } from '@/pages/Admin/AdminLayout';
import { AdminInventoryPage } from '@/pages/AdminInventory/AdminInventoryPage';
import { AdminStockReceiptDetailPage } from '@/pages/AdminInventory/AdminStockReceiptDetailPage';
import { ImportDialog } from '@/shared/components/import/ImportDialog';
import { inventoryApi } from '@/shared/api/inventoryApi';
import { useAuthStore } from '@/shared/stores/useAuthStore';
import { api } from '@/shared/api/client';

vi.mock('@/shared/components/adminAi/AdminAiSidebar', () => ({
  AdminAiSidebar: () => null,
}));
vi.mock('@/shared/components/profile', () => ({
  UserProfileModal: () => null,
}));

describe('Admin Inventory UI & Feature Flag Suite', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    useAuthStore.setState({
      user: { id: 'u1', _id: 'u1', name: 'Admin', email: 'admin@test.local', role: 'admin' } as any,
      permissions: ['inventory:view', 'inventory:import', 'inventory:confirm', 'inventory:cancel'],
      isAuthenticated: true,
    });
  });

  test('Hides "Kho Hàng" menu when feature flag enabled=false and shows it + remote banner when enabled=true', async () => {
    const cfgSpy = vi.spyOn(inventoryApi, 'getConfig').mockResolvedValueOnce({
      enabled: false,
      remoteDatabase: false,
      allowRemoteWrites: false,
      lowStockThreshold: 5,
      environment: 'development',
    });

    const { unmount } = render(
      <MemoryRouter initialEntries={['/admin']}>
        <AdminLayout title="Test">
          <div>Body</div>
        </AdminLayout>
      </MemoryRouter>
    );

    await waitFor(() => expect(cfgSpy).toHaveBeenCalled());
    expect(screen.queryByText('Kho Hàng')).not.toBeInTheDocument();
    unmount();

    cfgSpy.mockResolvedValueOnce({
      enabled: true,
      remoteDatabase: true,
      allowRemoteWrites: true,
      lowStockThreshold: 5,
      environment: 'staging',
    });

    render(
      <MemoryRouter initialEntries={['/admin']}>
        <AdminLayout title="Test">
          <div>Body</div>
        </AdminLayout>
      </MemoryRouter>
    );

    await waitFor(() => expect(screen.getByText('Kho Hàng')).toBeInTheDocument());
    expect(screen.getByRole('alert')).toHaveTextContent(/ĐANG GHI VÀO DATABASE TỪ XA/);
  });

  test('AdminInventoryPage renders receipts table and validates manual receipt creation', async () => {
    vi.spyOn(inventoryApi, 'getConfig').mockResolvedValue({
      enabled: true,
      remoteDatabase: false,
      allowRemoteWrites: false,
      lowStockThreshold: 5,
      environment: 'local',
    });
    vi.spyOn(inventoryApi, 'listReceipts').mockResolvedValue({
      receipts: [
        {
          _id: 'r1',
          receiptCode: 'PN-20261206-001',
          warehouse: 'main',
          supplierName: 'Xưởng Lụa Demo',
          importDate: '2026-12-06T09:00:00Z',
          status: 'draft',
          totalItems: 2,
          totalQuantity: 15,
          totalAmount: 1500000,
          createdAt: '2026-12-06T09:00:00Z',
        },
      ],
      total: 1,
      page: 1,
      limit: 20,
    });
    vi.spyOn(inventoryApi, 'listSuppliers').mockResolvedValue([]);

    render(
      <MemoryRouter initialEntries={['/admin/inventory']}>
        <AdminInventoryPage />
      </MemoryRouter>
    );

    await waitFor(() => expect(screen.getByText('PN-20261206-001')).toBeInTheDocument());
    expect(screen.getByText('Xưởng Lụa Demo')).toBeInTheDocument();
    expect(screen.getAllByText('Nháp').length).toBeGreaterThanOrEqual(1);

    fireEvent.click(screen.getByText('Tạo phiếu thủ công'));
    expect(screen.getByRole('dialog', { name: /Tạo phiếu nhập kho thủ công/i })).toBeInTheDocument();

    // Submit empty supplier -> shows validation error
    fireEvent.click(screen.getByText('Lưu Phiếu Nháp'));
    expect(await screen.findByRole('alert')).toHaveTextContent(/nhà cung cấp/i);
  });

  test('ImportDialog supports stock-receipts dry-run -> confirm flow with confirmImmediately option', async () => {
    const postSpy = vi
      .spyOn(api, 'post')
      .mockResolvedValueOnce({
        data: {
          previewId: 'prev-123',
          dryRun: true,
          canConfirm: true,
          summary: { totalRows: 2, created: 1, updated: 0, skipped: 0, errorCount: 0 },
          errors: [],
          diffs: [
            {
              code: 'DEMO-01-S',
              name: 'Áo Lụa / Trắng / S',
              changes: [
                { field: 'Tồn kho', old: 10, new: 20 },
                { field: 'Giá vốn', old: 100000, new: 120000 },
              ],
            },
          ],
        },
      } as any)
      .mockResolvedValueOnce({
        data: {
          previewId: 'prev-123',
          dryRun: false,
          summary: { totalRows: 2, created: 1, updated: 0, skipped: 0, errorCount: 0 },
          errors: [],
        },
      } as any);

    const onSuccess = vi.fn();
    render(
      <ImportDialog
        isOpen={true}
        onClose={() => {}}
        feature="stock-receipts"
        title="Nhập hàng bằng Excel"
        canConfirmImmediately={true}
        onSuccess={onSuccess}
      />
    );

    expect(screen.getByText('Nhập và cộng kho ngay')).toBeInTheDocument();

    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    const file = new File(['dummy'], 'nhap-hang.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    fireEvent.change(fileInput, { target: { files: [file] } });

    fireEvent.click(screen.getByText('Kiểm tra (Dry-run)'));
    await waitFor(() => expect(screen.getByText(/DEMO-01-S/)).toBeInTheDocument());

    fireEvent.click(screen.getByText('Xác nhận nhập'));
    await waitFor(() => expect(onSuccess).toHaveBeenCalledTimes(1));
    expect(postSpy).toHaveBeenCalledTimes(2);
  });

  test('AdminStockReceiptDetailPage shows confirm dialog with SKU/qty count and displays API cancel error', async () => {
    vi.spyOn(inventoryApi, 'getConfig').mockResolvedValue({
      enabled: true,
      remoteDatabase: false,
      allowRemoteWrites: false,
      lowStockThreshold: 5,
      environment: 'local',
    });
    vi.spyOn(inventoryApi, 'getReceiptDetail').mockResolvedValue({
      receipt: {
        _id: 'r1',
        receiptCode: 'PN-DETAIL-01',
        warehouse: 'main',
        supplierName: 'Xưởng Lụa',
        importDate: '2026-12-06T09:00:00Z',
        status: 'draft',
        totalItems: 1,
        totalQuantity: 10,
        totalAmount: 1000000,
        createdAt: '2026-12-06T09:00:00Z',
      },
      items: [
        {
          _id: 'i1',
          receiptId: 'r1',
          productId: 'p1',
          variantId: 'v1',
          size: 'S',
          sku: 'SKU-S',
          productName: 'Áo Lụa',
          colorName: 'Trắng',
          quantity: 10,
          unitCost: 100000,
          lineTotal: 1000000,
          applied: false,
          currentStock: 5,
          projectedStock: 15,
          currentCost: 100000,
          projectedCost: 100000,
        },
      ],
    });
    vi.spyOn(inventoryApi, 'cancelReceipt').mockRejectedValueOnce(
      new Error('Không đủ tồn kho để hủy phiếu: SKU-S (cần 10, hiện còn 2)')
    );

    render(
      <MemoryRouter initialEntries={['/admin/inventory/receipts/r1']}>
        <Routes>
          <Route path="/admin/inventory/receipts/:id" element={<AdminStockReceiptDetailPage />} />
        </Routes>
      </MemoryRouter>
    );

    await waitFor(() => expect(screen.getAllByText(/PN-DETAIL-01/).length).toBeGreaterThanOrEqual(1));
    fireEvent.click(screen.getByText('Xác nhận nhập kho'));
    expect(screen.getByRole('dialog', { name: /Xác nhận nhập kho/i })).toHaveTextContent(/1 SKU/);
    expect(screen.getByRole('dialog', { name: /Xác nhận nhập kho/i })).toHaveTextContent(/10 sản phẩm/);
    fireEvent.click(screen.getByText('Đóng'));

    fireEvent.click(screen.getByText('Hủy phiếu'));
    fireEvent.click(screen.getByText('Xác nhận hủy'));
    await waitFor(() =>
      expect(screen.getAllByText(/Không đủ tồn kho để hủy phiếu: SKU-S/).length).toBeGreaterThanOrEqual(1)
    );
  });
});
