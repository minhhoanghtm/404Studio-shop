import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { VouchersPage } from '@/pages/Vouchers/VouchersPage';
import { vouchersApi } from '@/shared/api';
import { useAuthStore } from '@/shared/stores/useAuthStore';
import { useCartStore } from '@/shared/stores/useCartStore';

const mockNavigate = vi.fn();

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock('@/shared/components/ProductCard', () => ({
  ProductCard: ({ product }: { product: { id: string; name: string } }) => (
    <div data-testid={`product-card-${product.id}`}>{product.name}</div>
  ),
}));

const activeVoucher = {
  _id: 'v-active-1',
  code: 'SAGE15',
  title: 'Ưu đãi Light Sage 15%',
  description: 'Áp dụng cho toàn bộ thiết kế lụa tự nhiên.',
  type: 'percent' as const,
  discountType: 'percentage' as const,
  value: 15,
  discountValue: 15,
  maxDiscount: 120000,
  minOrder: 500000,
  startAt: new Date(Date.now() - 86400_000).toISOString(),
  endAt: new Date(Date.now() + 20 * 86400_000).toISOString(),
  usageLimit: 100,
  usedCount: 10,
  remainingUses: 90,
  perUserLimit: 1,
  active: true,
};

const expiredVoucher = {
  _id: 'v-expired-1',
  code: 'OLD20',
  title: 'Ưu đãi mùa cũ',
  type: 'fixed' as const,
  discountType: 'fixed' as const,
  value: 100000,
  discountValue: 100000,
  maxDiscount: 0,
  minOrder: 400000,
  startAt: new Date(Date.now() - 20 * 86400_000).toISOString(),
  endAt: new Date(Date.now() - 86400_000).toISOString(),
  usageLimit: 50,
  usedCount: 50,
  remainingUses: 0,
  perUserLimit: 1,
  active: true,
};

const publicOnlyVoucher = {
  _id: 'v-pub-1',
  code: 'VIPWELCOME',
  title: 'Chào mừng thành viên mới',
  type: 'fixed' as const,
  discountType: 'fixed' as const,
  value: 80000,
  discountValue: 80000,
  maxDiscount: 0,
  minOrder: 300000,
  startAt: new Date(Date.now() - 86400_000).toISOString(),
  endAt: new Date(Date.now() + 5 * 86400_000).toISOString(),
  usageLimit: 50,
  usedCount: 5,
  remainingUses: 45,
  perUserLimit: 1,
  active: true,
};

describe('VouchersPage — Light Sage Luxury Voucher Wallet', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    mockNavigate.mockReset();
    localStorage.clear();
    useCartStore.setState({ items: [] });
    useAuthStore.setState({
      isAuthenticated: true,
      user: { _id: 'u1', fullName: 'Khách Atelier', email: 'guest@atelier.vn', role: 'customer' } as any,
    });
  });

  it('shows empty wallet prompt and discovers public vouchers when clicking KHÁM PHÁ ƯU ĐÃI', async () => {
    vi.spyOn(vouchersApi, 'getVouchers').mockResolvedValue({
      success: true,
      data: [publicOnlyVoucher],
    } as any);
    vi.spyOn(vouchersApi, 'getMyVouchers').mockResolvedValue({
      success: true,
      data: [],
    } as any);
    vi.spyOn(vouchersApi, 'getEligibleProducts').mockResolvedValue({
      success: true,
      data: { voucherId: publicOnlyVoucher._id, eligible: true, reason: null, products: [] },
    } as any);

    render(
      <MemoryRouter>
        <VouchersPage />
      </MemoryRouter>
    );

    expect(await screen.findByText('Ví ưu đãi của bạn đang trống.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /KHÁM PHÁ ƯU ĐÃI/i }));

    expect((await screen.findAllByText('Chào mừng thành viên mới')).length).toBeGreaterThan(0);
    expect(screen.getByText('Gợi ý sản phẩm phù hợp')).toBeInTheDocument();
    expect(screen.getByText('Cách dùng voucher')).toBeInTheDocument();
  });

  it('filters wallet tabs, switches voucher details, copies code, and navigates on DÙNG NGAY', async () => {
    vi.spyOn(vouchersApi, 'getVouchers').mockResolvedValue({
      success: true,
      data: [activeVoucher, publicOnlyVoucher],
    } as any);
    vi.spyOn(vouchersApi, 'getMyVouchers').mockResolvedValue({
      success: true,
      data: [
        { voucherId: activeVoucher, status: 'CLAIMED' },
        { voucherId: expiredVoucher, status: 'EXPIRED' },
      ],
    } as any);
    const eligibleSpy = vi.spyOn(vouchersApi, 'getEligibleProducts').mockResolvedValue({
      success: true,
      data: {
        voucherId: activeVoucher._id,
        eligible: true,
        reason: null,
        products: [
          {
            _id: 'prod-1',
            name: 'Áo Lụa Atelier',
            slug: 'ao-lua-atelier',
            new_price: 900000,
            old_price: 900000,
            stock: 5,
            images: ['/img.jpg'],
            voucherDiscount: 120000,
            priceAfterVoucher: 780000,
          },
        ],
      },
    } as any);

    Object.assign(navigator, {
      clipboard: { writeText: vi.fn().mockResolvedValue(undefined) },
    });

    render(
      <MemoryRouter>
        <VouchersPage />
      </MemoryRouter>
    );

    await screen.findByText('GIẢM 15%');
    expect((await screen.findAllByText('Áo Lụa Atelier')).length).toBeGreaterThan(0);

    // Copy code
    fireEvent.click(screen.getByRole('button', { name: 'Sao chép mã SAGE15' }));
    await waitFor(() => {
      expect(navigator.clipboard.writeText).toHaveBeenCalledWith('SAGE15');
    });

    // Use now navigates to /cart
    fireEvent.click(screen.getByRole('button', { name: /DÙNG NGAY/i }));
    expect(mockNavigate).toHaveBeenCalledWith('/cart');

    // Filter tab "Đã hết hạn" shows expiredVoucher and disables DÙNG NGAY
    fireEvent.click(screen.getByRole('tab', { name: 'Đã hết hạn' }));
    expect((await screen.findAllByText('Ưu đãi mùa cũ')).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: /DÙNG NGAY/i })).toBeDisabled();

    // Switching back to "Tất cả" uses cache (eligibleSpy not called again for activeVoucher)
    const callCountBeforeSwitchBack = eligibleSpy.mock.calls.length;
    fireEvent.click(screen.getByRole('tab', { name: 'Tất cả' }));
    const activeCards = await screen.findAllByText('Ưu đãi Light Sage 15%');
    fireEvent.click(activeCards[0]);
    expect(eligibleSpy.mock.calls.length).toBe(callCountBeforeSwitchBack);
  });

  it('validates entered voucher code via backend and allows saving when eligible', async () => {
    vi.spyOn(vouchersApi, 'getVouchers').mockResolvedValue({ success: true, data: [] } as any);
    vi.spyOn(vouchersApi, 'getMyVouchers').mockResolvedValue({ success: true, data: [] } as any);
    vi.spyOn(vouchersApi, 'getEligibleProducts').mockResolvedValue({
      success: true,
      data: { voucherId: publicOnlyVoucher._id, eligible: true, reason: null, products: [] },
    } as any);
    vi.spyOn(vouchersApi, 'checkVoucherByCode').mockResolvedValue({
      success: true,
      data: {
        voucher: publicOnlyVoucher,
        eligible: true,
        reason: null,
        isSaved: false,
        walletStatus: null,
      },
    } as any);
    const saveSpy = vi.spyOn(vouchersApi, 'saveVoucher').mockResolvedValue({
      success: true,
      data: publicOnlyVoucher,
    } as any);

    render(
      <MemoryRouter>
        <VouchersPage />
      </MemoryRouter>
    );

    const input = await screen.findByPlaceholderText('Nhập mã ưu đãi...');
    fireEvent.change(input, { target: { value: 'VIPWELCOME' } });
    fireEvent.click(screen.getByRole('button', { name: 'KIỂM TRA' }));

    expect((await screen.findAllByText(/Mã VIPWELCOME hợp lệ/i)).length).toBeGreaterThan(0);
    fireEvent.click(screen.getAllByRole('button', { name: /LƯU VÀO VÍ/i })[0]);

    await waitFor(() => {
      expect(saveSpy).toHaveBeenCalledWith('v-pub-1');
    });
  });

  it('shows error state and retries loading when API fails', async () => {
    const getVouchersSpy = vi
      .spyOn(vouchersApi, 'getVouchers')
      .mockRejectedValueOnce(new Error('Lỗi kết nối máy chủ'))
      .mockResolvedValueOnce({ success: true, data: [activeVoucher] } as any);
    vi.spyOn(vouchersApi, 'getMyVouchers').mockResolvedValue({
      success: true,
      data: [{ voucherId: activeVoucher, status: 'CLAIMED' }],
    } as any);
    vi.spyOn(vouchersApi, 'getEligibleProducts').mockResolvedValue({
      success: true,
      data: { voucherId: activeVoucher._id, eligible: true, reason: null, products: [] },
    } as any);

    render(
      <MemoryRouter>
        <VouchersPage />
      </MemoryRouter>
    );

    expect(await screen.findByText('Không thể tải ví ưu đãi')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Thử lại/i }));

    await screen.findByText('GIẢM 15%');
    expect(getVouchersSpy).toHaveBeenCalledTimes(2);
  });
});
