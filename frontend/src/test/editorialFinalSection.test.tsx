import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { EditorialFinalSection } from '@/pages/Home/components/EditorialFinalSection';

const { getFeaturedReviewsMock, getAvailabilityMock, createAppointmentMock } = vi.hoisted(() => ({
  getFeaturedReviewsMock: vi.fn(),
  getAvailabilityMock: vi.fn(),
  createAppointmentMock: vi.fn(),
}));

vi.mock('@/shared/api', () => ({
  reviewsApi: {
    getFeaturedReviews: getFeaturedReviewsMock,
  },
  appointmentsApi: {
    getAvailability: getAvailabilityMock,
    createAppointment: createAppointmentMock,
  },
}));

vi.mock('@/shared/motion', () => ({
  MaskHeading: ({ as: Tag = 'h2', lines, ...props }: any) => <Tag {...props}>{lines.join(' ')}</Tag>,
  RevealImage: ({ src, alt, wrapperClassName }: any) => (
    <div className={wrapperClassName}>
      <img src={src} alt={alt} />
    </div>
  ),
}));

describe('EditorialFinalSection (Dịch vụ tư vấn riêng)', () => {
  it('renders benefits, loads real verified testimonials, and submits Private Styling booking', async () => {
    getFeaturedReviewsMock.mockResolvedValueOnce({
      data: [
        {
          _id: 'r1',
          rating: 5,
          comment: 'Chất liệu lụa tơ tằm rất tinh xảo và thoải mái.',
          user: { fullName: 'Trần Mai Anh' },
          product: { name: 'Đầm Lụa Tơ Tằm' },
        },
        {
          _id: 'r2',
          rating: 5,
          comment: 'Dịch vụ thử đồ riêng tư chu đáo tuyệt đối.',
          user: { fullName: 'Minh H.' },
          product: { name: 'Blazer Cashmere' },
        },
      ],
    });
    getAvailabilityMock.mockResolvedValue({
      data: { date: '2026-12-07', consultationType: 'salon', timeSlots: ['09:30', '11:00', '14:00'], bookedSlots: ['11:00'] },
    });
    createAppointmentMock.mockResolvedValueOnce({
      data: {
        id: 'appt-1',
        fullName: 'Trần Mai Anh',
        date: '2026-12-07',
        timeSlot: '14:00',
        consultationType: 'salon',
        status: 'confirmed',
      },
    });

    render(
      <MemoryRouter>
        <EditorialFinalSection />
      </MemoryRouter>
    );

    expect(screen.getByText('ATELIER VÉRITÉ – PRIVATE EXPERIENCE')).toBeInTheDocument();
    expect(screen.getByText('Dịch vụ tư vấn riêng')).toBeInTheDocument();
    expect(screen.getByText('Đặt lịch linh hoạt')).toBeInTheDocument();
    expect(screen.getByText('Thử đồ riêng tư')).toBeInTheDocument();
    expect(screen.getByText('Tư vấn cá nhân')).toBeInTheDocument();
    expect(screen.getByText('Không gian cao cấp')).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByTestId('private-testimonial-quote')).toHaveTextContent(
        'Chất liệu lụa tơ tằm rất tinh xảo và thoải mái.'
      );
    });

    fireEvent.click(screen.getByRole('button', { name: 'Nhận xét kế tiếp' }));
    expect(screen.getByTestId('private-testimonial-quote')).toHaveTextContent(
      'Dịch vụ thử đồ riêng tư chu đáo tuyệt đối.'
    );

    // Open Booking Modal
    fireEvent.click(screen.getByTestId('open-private-booking-btn'));
    await waitFor(() => {
      expect(getAvailabilityMock).toHaveBeenCalledTimes(1);
    });

    // Booked slot 11:00 is disabled
    expect(screen.getByRole('button', { name: '11:00' })).toBeDisabled();

    fireEvent.change(screen.getByPlaceholderText('VD: Trần Mai Anh'), { target: { value: 'Trần Mai Anh' } });
    fireEvent.change(screen.getByPlaceholderText('0901234567'), { target: { value: '0901234567' } });

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Xác nhận đặt lịch hẹn' }));
    });

    await waitFor(() => {
      expect(createAppointmentMock).toHaveBeenCalledTimes(1);
      expect(screen.getByTestId('booking-confirmed-panel')).toBeInTheDocument();
    });
  });
});
