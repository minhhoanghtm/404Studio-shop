import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CustomerVoucherSection } from '@/pages/Home/components/CustomerVoucherSection';
import { CouponBox } from '@/pages/Cart/components/CouponBox';
import { CheckoutSummary } from '@/pages/Checkout/components/CheckoutSummary';
import { useAuthStore } from '@/shared/stores/useAuthStore';
import {
  clearPreferredVoucherCode,
  getPreferredVoucherCode,
} from '@/shared/utils/voucherStorage';

const { getPublicHomeVouchersMock, getMyVouchersMock, saveVoucherMock } = vi.hoisted(() => ({
  getPublicHomeVouchersMock: vi.fn(),
  getMyVouchersMock: vi.fn(),
  saveVoucherMock: vi.fn(),
}));

vi.mock('@/shared/api', () => ({
  vouchersApi: {
    getPublicHomeVouchers: getPublicHomeVouchersMock,
    getMyVouchers: getMyVouchersMock,
    saveVoucher: saveVoucherMock,
  },
}));

vi.mock('@/shared/motion', () => ({
  MaskHeading: ({ as: Tag = 'h2', lines, ...props }: any) => (
    <Tag {...props}>{lines.join(' ')}</Tag>
  ),
  MagneticLink: ({ children, to, ...props }: any) => (
    <a href={to} {...props}>
      {children}
    </a>
  ),
}));

const NOW = new Date('2026-12-03T18:00:00.000Z').getTime();

const FOUR_SAMPLE_VOUCHERS = [
  {
    _id: 'v-pct',
    code: 'ATELIER10',
    title: 'Ưu đãi bộ sưu tập mới',
    type: 'percent' as const,
    value: 10,
    maxDiscount: 200000,
    minOrder: 1000000,
    remainingUses: 8,
    endAt: new Date(NOW + 5 * 86400_000).toISOString(),
    isPublic: true,
    active: true,
  },
  {
    _id: 'v-fixed',
    code: 'BESPOKE150K',
    title: 'Đặc quyền khách hàng Atelier',
    type: 'fixed' as const,
    value: 150000,
    maxDiscount: 0,
    minOrder: 1200000,
    remainingUses: 40,
    endAt: new Date(NOW + 10 * 86400_000).toISOString(),
    isPublic: true,
    active: true,
  },
  {
    _id: 'v-ship',
    code: 'FREESHIPATELIER',
    title: 'Miễn phí giao hàng tiêu chuẩn',
    type: 'freeship' as const,
    value: 30000,
    maxDiscount: 0,
    minOrder: 300000,
    remainingUses: 25,
    endAt: new Date(NOW + 7 * 86400_000).toISOString(),
    isPublic: true,
    active: true,
  },
  {
    _id: 'v-expiring',
    code: 'FLASH24H',
    title: 'Ưu đãi giới hạn trong ngày',
    type: 'percent' as const,
    value: 15,
    maxDiscount: 300000,
    minOrder: 1500000,
    remainingUses: 5,
    endAt: new Date(NOW + 3000).toISOString(), // 3 seconds left (< 24h)
    isPublic: true,
    active: true,
  },
];

describe('CustomerVoucherSection ("Ưu đãi dành cho bạn") & Cart/Checkout Auto-fill', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    localStorage.clear();
    clearPreferredVoucherCode();
    useAuthStore.setState({ isAuthenticated: false, user: null });
    getMyVouchersMock.mockResolvedValue({ data: [] });
    saveVoucherMock.mockResolvedValue({ success: true });
    Object.assign(navigator, {
      clipboard: { writeText: vi.fn().mockResolvedValue(undefined) },
    });
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it('shows skeleton while loading, and hides entire section when public list is empty or API errors', async () => {
    let resolveApi!: (val: any) => void;
    getPublicHomeVouchersMock.mockReturnValueOnce(
      new Promise((res) => {
        resolveApi = res;
      })
    );

    render(
      <MemoryRouter>
        <CustomerVoucherSection />
      </MemoryRouter>
    );

    expect(screen.getByTestId('voucher-section-skeleton')).toBeInTheDocument();

    await act(async () => {
      resolveApi({ data: [] });
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(screen.queryByTestId('section-home-vouchers')).not.toBeInTheDocument();

    cleanup();
    getPublicHomeVouchersMock.mockRejectedValueOnce(new Error('Network down'));
    render(
      <MemoryRouter>
        <CustomerVoucherSection />
      </MemoryRouter>
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(screen.queryByTestId('section-home-vouchers')).not.toBeInTheDocument();
  });

  it('renders 4 ticket vouchers, low-stock badge (<=10), <24h countdown, and auto-hides expired card', async () => {
    getPublicHomeVouchersMock.mockResolvedValueOnce({ data: FOUR_SAMPLE_VOUCHERS });

    render(
      <MemoryRouter>
        <CustomerVoucherSection />
      </MemoryRouter>
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(screen.getByText('Ưu đãi dành cho bạn')).toBeInTheDocument();
    expect(screen.getByText('Xem tất cả ưu đãi')).toBeInTheDocument();

    const cards = screen.getAllByTestId('voucher-ticket-card');
    expect(cards).toHaveLength(4);
    expect(screen.getByText('10%')).toBeInTheDocument();
    expect(screen.getByText('150K')).toBeInTheDocument();
    expect(screen.getByText('FREESHIP')).toBeInTheDocument();

    // ATELIER10 (8 left) and FLASH24H (5 left) show "Sắp hết"
    expect(screen.getAllByTestId('voucher-low-stock-badge')).toHaveLength(2);
    expect(screen.getByTestId('voucher-countdown')).toHaveTextContent('Còn 00:00:03');

    // Guest should NOT see "Lưu voucher"
    expect(screen.queryAllByTestId('voucher-save-btn')).toHaveLength(0);

    // Advance 4 seconds -> FLASH24H expires and auto-hides immediately
    await act(async () => {
      await vi.advanceTimersByTimeAsync(4000);
    });
    expect(screen.getAllByTestId('voucher-ticket-card')).toHaveLength(3);
    expect(screen.queryByText('FLASH24H')).not.toBeInTheDocument();
  });

  it('copies code with 1.5s tick feedback, reveals Save button when logged in, and auto-fills Cart & Checkout', async () => {
    useAuthStore.setState({
      isAuthenticated: true,
      user: { id: 'user-1', name: 'Minh Anh', email: 'm@atelier.vn', role: 'customer', addresses: [] } as any,
    });
    getPublicHomeVouchersMock.mockResolvedValueOnce({ data: FOUR_SAMPLE_VOUCHERS });

    render(
      <MemoryRouter>
        <CustomerVoucherSection />
      </MemoryRouter>
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });

    const saveButtons = screen.getAllByTestId('voucher-save-btn');
    expect(saveButtons).toHaveLength(4);

    // Click "Sao chép mã" on first ticket (ATELIER10)
    const copyButtons = screen.getAllByTestId('voucher-copy-btn');
    await act(async () => {
      fireEvent.click(copyButtons[0]);
      await vi.advanceTimersByTimeAsync(0);
    });

    expect(copyButtons[0]).toHaveTextContent('Đã sao chép');
    expect(getPreferredVoucherCode()).toBe('ATELIER10');

    // Reverts back to "Sao chép mã" after 1.5s
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1500);
    });
    expect(copyButtons[0]).toHaveTextContent('Sao chép mã');

    // Click "Lưu voucher" on second ticket (BESPOKE150K)
    await act(async () => {
      fireEvent.click(saveButtons[1]);
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(saveVoucherMock).toHaveBeenCalledWith('v-fixed');
    expect(saveButtons[1]).toHaveTextContent('Đã lưu');
    expect(getPreferredVoucherCode()).toBe('BESPOKE150K');

    // Cart CouponBox & CheckoutSummary automatically pre-fill BESPOKE150K
    cleanup();
    render(
      <MemoryRouter>
        <div>
          <CouponBox
            appliedCoupon={null}
            couponError={null}
            onApplyCoupon={() => true}
            onRemoveCoupon={() => {}}
          />
          <CheckoutSummary
            items={[]}
            subtotal={1850000}
            discount={0}
            shipping={0}
            tax={0}
            total={1850000}
            isProcessing={false}
            onSubmit={() => {}}
            suggestedVoucherCode={getPreferredVoucherCode()}
            onApplyVoucher={async () => {}}
          />
        </div>
      </MemoryRouter>
    );

    expect(screen.getByTestId('cart-voucher-input')).toHaveValue('BESPOKE150K');
    expect(screen.getByLabelText(/Mã Ưu Đãi Atelier/i)).toHaveValue('BESPOKE150K');
  });
});
