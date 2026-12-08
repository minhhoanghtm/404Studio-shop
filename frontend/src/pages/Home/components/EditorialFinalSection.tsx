import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Calendar,
  CheckCircle2,
  Clock,
  Gem,
  Sparkles,
  Star,
  UserCheck,
  X,
} from 'lucide-react';
import { appointmentsApi, reviewsApi } from '../../../shared/api';
import { useAuthStore } from '../../../shared/stores/useAuthStore';
import { useToastStore } from '../../../shared/stores/useToastStore';
import { MaskHeading, RevealImage } from '../../../shared/motion';

interface VerifiedTestimonial {
  id: string;
  rating: number;
  quote: string;
  author: string;
  location?: string;
}

const SERVICE_BENEFITS = [
  { id: 'flexible', title: 'Đặt lịch linh hoạt', Icon: Calendar },
  { id: 'private', title: 'Thử đồ riêng tư', Icon: Sparkles },
  { id: 'personal', title: 'Tư vấn cá nhân', Icon: UserCheck },
  { id: 'luxury', title: 'Không gian cao cấp', Icon: Gem },
];

const DEFAULT_TIME_SLOTS = ['09:30', '11:00', '14:00', '15:30', '17:00', '19:00'];

function getTodayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const EditorialFinalSection: React.FC = () => {
  const { user } = useAuthStore();
  const { addToast } = useToastStore();

  const [testimonials, setTestimonials] = useState<VerifiedTestimonial[]>([]);
  const [reviewsLoaded, setReviewsLoaded] = useState(false);
  const [activeReviewIndex, setActiveReviewIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  const [bookingOpen, setBookingOpen] = useState(false);
  const [fullName, setFullName] = useState(() => user?.name || '');
  const [phone, setPhone] = useState('');
  const [date, setDate] = useState(() => getTodayDateString());
  const [timeSlot, setTimeSlot] = useState('14:00');
  const [consultationType, setConsultationType] = useState<'salon' | 'home'>('salon');
  const [note, setNote] = useState('');
  const [bookedSlots, setBookedSlots] = useState<string[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [bookingError, setBookingError] = useState('');
  const [confirmedBooking, setConfirmedBooking] = useState<{
    id: string;
    fullName: string;
    date: string;
    timeSlot: string;
    consultationType: 'salon' | 'home';
  } | null>(null);

  const sectionRef = useRef<HTMLElement>(null);
  const quoteRef = useRef<HTMLQuoteElement>(null);
  const submitLockRef = useRef(false);

  const [reducedMotion, setReducedMotion] = useState(() =>
    typeof window !== 'undefined'
      ? window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ?? false
      : false
  );

  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!mq) return;
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Load real verified customer reviews from backend
  useEffect(() => {
    let active = true;
    reviewsApi
      .getFeaturedReviews()
      .then((res: any) => {
        if (!active) return;
        const raw = Array.isArray(res?.data) ? res.data : [];
        const mapped: VerifiedTestimonial[] = raw
          .filter((r: any) => r && (r.comment || r.content?.text))
          .map((r: any, idx: number) => ({
            id: String(r._id || r.id || idx),
            rating: Math.min(5, Math.max(1, Number(r.rating) || 5)),
            quote: String(r.comment || r.content?.text || '').trim(),
            author: String(r.user?.fullName || r.user?.name || 'Khách hàng Atelier').trim(),
            location: r.product?.name ? `Trang phục: ${r.product.name}` : undefined,
          }));
        setTestimonials(mapped);
      })
      .catch(() => {
        if (active) setTestimonials([]);
      })
      .finally(() => {
        if (active) setReviewsLoaded(true);
      });
    return () => {
      active = false;
    };
  }, []);

  // Auto-advance testimonial gently
  useEffect(() => {
    if (isPaused || reducedMotion || testimonials.length <= 1) return;
    const interval = setInterval(() => {
      setActiveReviewIndex((prev) => (prev + 1) % testimonials.length);
    }, 6500);
    return () => clearInterval(interval);
  }, [isPaused, reducedMotion, testimonials.length]);

  // Smooth Fade + Slide when testimonial changes
  useEffect(() => {
    if (reducedMotion || typeof window === 'undefined' || !quoteRef.current || testimonials.length === 0) return;
    let disposed = false;
    void import('gsap').then((mod) => {
      if (disposed || !quoteRef.current) return;
      const gsap = mod.gsap || mod.default;
      gsap.fromTo(
        quoteRef.current,
        { autoAlpha: 0, x: 18 },
        { autoAlpha: 1, x: 0, duration: 0.52, ease: 'power3.out', overwrite: true }
      );
    }, () => {});
    return () => {
      disposed = true;
    };
  }, [activeReviewIndex, reducedMotion, testimonials.length]);

  // Fetch real booked slots whenever modal opens or date/type changes
  useEffect(() => {
    if (!bookingOpen || !date) return;
    let active = true;
    setLoadingSlots(true);
    appointmentsApi
      .getAvailability(date, consultationType)
      .then((res: any) => {
        if (!active) return;
        const booked = Array.isArray(res?.data?.bookedSlots) ? res.data.bookedSlots : [];
        setBookedSlots(booked);
        if (booked.includes(timeSlot)) {
          const firstFree = DEFAULT_TIME_SLOTS.find((s) => !booked.includes(s));
          if (firstFree) setTimeSlot(firstFree);
        }
      })
      .catch(() => {
        if (active) setBookedSlots([]);
      })
      .finally(() => {
        if (active) setLoadingSlots(false);
      });
    return () => {
      active = false;
    };
  }, [bookingOpen, date, consultationType]);

  // Close modal with Escape
  useEffect(() => {
    if (!bookingOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setBookingOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [bookingOpen]);

  const handleOpenBooking = () => {
    setBookingError('');
    setConfirmedBooking(null);
    if (user?.name && !fullName) setFullName(user.name);
    setBookingOpen(true);
  };

  const handleSubmitBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitLockRef.current || submitting) return;

    const cleanName = fullName.trim();
    const cleanPhone = phone.trim();
    if (cleanName.length < 2) {
      setBookingError('Vui lòng nhập họ tên đầy đủ (ít nhất 2 ký tự).');
      return;
    }
    if (!/^(0|\+84)[0-9]{8,10}$/.test(cleanPhone)) {
      setBookingError('Số điện thoại Việt Nam không hợp lệ (ví dụ: 0901234567).');
      return;
    }
    if (!date || date < getTodayDateString()) {
      setBookingError('Vui lòng chọn ngày hẹn từ hôm nay trở đi.');
      return;
    }
    if (bookedSlots.includes(timeSlot)) {
      setBookingError('Khung giờ này đã có khách đặt trước. Vui lòng chọn khung giờ khác.');
      return;
    }

    submitLockRef.current = true;
    setSubmitting(true);
    setBookingError('');

    try {
      const res: any = await appointmentsApi.createAppointment({
        fullName: cleanName,
        phone: cleanPhone,
        date,
        timeSlot,
        consultationType,
        note: note.trim(),
      });
      const created = res?.data || {};
      setConfirmedBooking({
        id: String(created.id || ''),
        fullName: created.fullName || cleanName,
        date: created.date || date,
        timeSlot: created.timeSlot || timeSlot,
        consultationType: created.consultationType || consultationType,
      });
      setBookedSlots((prev) => Array.from(new Set([...prev, timeSlot])));
      addToast({
        type: 'success',
        title: 'Đặt lịch hẹn thành công',
        message: `Atelier đã ghi nhận lịch hẹn ${timeSlot} ngày ${date}.`,
      });
    } catch (err: any) {
      const msg = String(err?.message || 'Không thể đặt lịch hẹn lúc này. Vui lòng thử lại.');
      setBookingError(msg);
      if (/đã có khách đặt/i.test(msg)) {
        setBookedSlots((prev) => Array.from(new Set([...prev, timeSlot])));
      }
    } finally {
      submitLockRef.current = false;
      setSubmitting(false);
    }
  };

  const currentReview = testimonials[activeReviewIndex] || null;

  return (
    <section
      ref={sectionRef}
      id="editorial-final"
      data-testid="section-editorial-final"
      aria-labelledby="editorial-final-heading"
      className="av-soft-bg-transition w-full bg-[#F7F5EF] dark:bg-[var(--bg-alt)] text-[var(--text-primary)] py-16 sm:py-20 lg:py-24 border-t border-[#EAE5DB] dark:border-[var(--border)]"
    >
      <div className="max-w-[1360px] mx-auto px-5 sm:px-8 lg:px-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
          {/* LEFT 40% (5 Cols): Framed Portrait Showcase */}
          <div className="lg:col-span-5 relative">
            <div className="relative p-2.5 rounded-t-[200px] rounded-b-[18px] border border-[#C5AD7A]/60 bg-[#FDFCF9] shadow-[0_18px_40px_-20px_rgba(52,72,59,0.2)]">
              <RevealImage
                src="https://images.unsplash.com/photo-1531746020798-e6953c6e8e04?auto=format&fit=crop&fm=webp&w=1000&h=1250&q=85"
                alt="Không gian tư vấn phong cách riêng tư Atelier Vérité"
                width={1000}
                height={1250}
                parallax={false}
                hoverZoom
                wrapperClassName="aspect-[4/5] max-h-[560px] bg-[#DCE8DC]/45 rounded-t-[190px] rounded-b-[12px] overflow-hidden"
              />
            </div>
            {/* Subtle botanical sage leaf motif at bottom-left */}
            <svg
              aria-hidden="true"
              viewBox="0 0 96 96"
              className="pointer-events-none absolute -bottom-4 -left-4 w-24 h-24 text-[#536B5B]/20"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.2"
            >
              <path d="M16 80 C22 50, 42 28, 80 16 C68 50, 48 72, 16 80 Z" />
              <path d="M16 80 C36 60, 56 40, 80 16" />
            </svg>
          </div>

          {/* RIGHT 60% (7 Cols): Service Information + 4 Benefits + CTA + Real Testimonial */}
          <div className="lg:col-span-7 flex flex-col justify-between space-y-8 lg:space-y-10">
            <div className="space-y-4">
              <div className="inline-flex items-center gap-2.5 text-[11px] font-mono uppercase tracking-[0.22em] text-[#536B5B]">
                <span className="w-7 h-px bg-[#C5AD7A]" aria-hidden="true" />
                <span>ATELIER VÉRITÉ – PRIVATE EXPERIENCE</span>
              </div>

              <MaskHeading
                as="h2"
                id="editorial-final-heading"
                lines={['Dịch vụ tư vấn riêng']}
                className="section-title--compact font-serif font-light text-[#34483B] dark:text-[var(--text-heading)]"
              />

              <p className="section-subtitle font-sans text-[15px] lg:text-base text-[var(--text-secondary)] leading-[1.65] max-w-xl">
                Trải nghiệm thử đồ riêng tư tại salon hoặc tư gia cùng chuyên gia định hình phong cách cá nhân.
              </p>
            </div>

            {/* 4 Service Benefits */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 py-5 border-y border-[#EAE5DB] dark:border-[var(--border)]">
              {SERVICE_BENEFITS.map(({ id, title, Icon }) => (
                <div
                  key={id}
                  className="group flex flex-col items-start gap-2 p-2.5 rounded-xl hover:bg-[#FDFCF9] transition-colors duration-200"
                >
                  <Icon className="w-5 h-5 text-[#536B5B] group-hover:text-[#A8BFA9] group-hover:-translate-y-0.5 transition-all duration-200 stroke-[1.5]" />
                  <span className="text-xs sm:text-[13px] font-medium text-[#34483B] dark:text-[var(--text-heading)] leading-snug">
                    {title}
                  </span>
                </div>
              ))}
            </div>

            {/* Primary CTA Button */}
            <div>
              <button
                type="button"
                data-testid="open-private-booking-btn"
                onClick={handleOpenBooking}
                className="group w-full sm:w-auto inline-flex items-center justify-center gap-2.5 px-7 py-3.5 rounded-full bg-[#536B5B] hover:bg-[#34483B] text-[#FDFCF9] font-mono text-xs uppercase tracking-[0.18em] transition-all duration-300 hover:-translate-y-0.5 active:scale-[0.98] shadow-[0_10px_24px_-12px_rgba(52,72,59,0.45)] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-[#536B5B]"
              >
                <span>Đặt lịch hẹn</span>
                <ArrowUpRight className="w-4 h-4 stroke-[1.6] transition-transform duration-300 group-hover:translate-x-1" />
              </button>
            </div>

            {/* Real Verified Patron Testimonial Carousel */}
            <div
              onMouseEnter={() => setIsPaused(true)}
              onMouseLeave={() => setIsPaused(false)}
              className="relative p-6 sm:p-7 rounded-2xl bg-[#FDFCF9] dark:bg-[var(--bg-card)] border border-[#C5AD7A]/40 space-y-4"
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-3 right-5 font-serif text-6xl leading-none text-[#C5AD7A]/20 select-none"
              >
                &rdquo;
              </span>

              {!reviewsLoaded ? (
                <div className="h-28 animate-pulse rounded-lg bg-[#F7F5EF]" />
              ) : currentReview ? (
                <>
                  <div className="flex items-center gap-1 text-[#C5AD7A]">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <Star
                        key={i}
                        className={`w-3.5 h-3.5 ${
                          i < currentReview.rating ? 'fill-current text-[#C5AD7A]' : 'text-[#EAE5DB]'
                        }`}
                      />
                    ))}
                  </div>

                  <blockquote
                    ref={quoteRef}
                    data-testid="private-testimonial-quote"
                    className="font-serif italic font-light text-[clamp(1.2rem,1.9vw,1.5rem)] leading-[1.48] text-[#34483B] dark:text-[var(--text-heading)] min-h-[72px] will-change-transform"
                  >
                    &ldquo;{currentReview.quote}&rdquo;
                  </blockquote>

                  <div className="flex items-center justify-between gap-4 pt-2 border-t border-[#EAE5DB]/80">
                    <div>
                      <p className="font-sans text-[13.5px] font-medium text-[#34483B] dark:text-[var(--text-heading)]">
                        {currentReview.author}
                      </p>
                      {currentReview.location && (
                        <p className="font-sans text-[11.5px] text-[var(--text-muted)]">
                          {currentReview.location}
                        </p>
                      )}
                    </div>

                    {testimonials.length > 1 && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setActiveReviewIndex(
                              (prev) => (prev - 1 + testimonials.length) % testimonials.length
                            )
                          }
                          aria-label="Nhận xét trước"
                          className="w-10 h-10 rounded-full border border-[#EAE5DB] bg-[#F7F5EF] text-[#34483B] hover:bg-[#536B5B] hover:border-[#536B5B] hover:text-[#FDFCF9] flex items-center justify-center transition-colors duration-200 cursor-pointer"
                        >
                          <ArrowLeft className="w-4 h-4 stroke-[1.5]" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setActiveReviewIndex((prev) => (prev + 1) % testimonials.length)
                          }
                          aria-label="Nhận xét kế tiếp"
                          className="w-10 h-10 rounded-full border border-[#EAE5DB] bg-[#F7F5EF] text-[#34483B] hover:bg-[#536B5B] hover:border-[#536B5B] hover:text-[#FDFCF9] flex items-center justify-center transition-colors duration-200 cursor-pointer"
                        >
                          <ArrowRight className="w-4 h-4 stroke-[1.5]" />
                        </button>
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <p className="text-xs sm:text-sm text-[var(--text-secondary)] italic font-serif">
                  Đang cập nhật nhận xét đã xác thực từ khách hàng trải nghiệm dịch vụ tư vấn riêng.
                </p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Private Styling Booking Modal */}
      {bookingOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="private-booking-modal-title"
          onClick={() => setBookingOpen(false)}
          className="fixed inset-0 z-[120] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-lg rounded-2xl bg-[#FDFCF9] border border-[#EAE5DB] shadow-2xl p-6 sm:p-7 text-[#34483B] max-h-[90vh] overflow-y-auto"
          >
            <button
              type="button"
              aria-label="Đóng biểu mẫu đặt lịch"
              onClick={() => setBookingOpen(false)}
              className="absolute top-4 right-4 w-9 h-9 rounded-full border border-[#EAE5DB] text-[#536B5B] hover:bg-[#F7F5EF] flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="space-y-1 mb-5 pr-8">
              <div className="text-[10px] font-mono uppercase tracking-[0.2em] text-[#536B5B]">
                ATELIER VÉRITÉ · PRIVATE STYLING
              </div>
              <h3 id="private-booking-modal-title" className="font-serif text-2xl font-light text-[#34483B]">
                Đặt lịch hẹn tư vấn riêng
              </h3>
            </div>

            {confirmedBooking ? (
              <div data-testid="booking-confirmed-panel" className="py-6 text-center space-y-4">
                <CheckCircle2 className="w-12 h-12 text-[#536B5B] mx-auto" />
                <div className="space-y-1">
                  <h4 className="font-serif text-xl text-[#34483B]">Lịch hẹn đã được xác nhận</h4>
                  <p className="text-xs text-[#536B5B]">
                    Quý khách <strong>{confirmedBooking.fullName}</strong> ·{' '}
                    <strong>{confirmedBooking.timeSlot}</strong> ngày{' '}
                    <strong>{confirmedBooking.date}</strong> (
                    {confirmedBooking.consultationType === 'home' ? 'Tại tư gia' : 'Tại salon'})
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setBookingOpen(false)}
                  className="px-6 py-2.5 rounded-full bg-[#536B5B] text-[#FDFCF9] text-xs font-mono uppercase tracking-wider cursor-pointer"
                >
                  Hoàn tất
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmitBooking} className="space-y-4 text-xs font-sans">
                {bookingError && (
                  <div
                    role="alert"
                    className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs"
                  >
                    {bookingError}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-[#536B5B] font-medium mb-1">Họ và tên *</label>
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="VD: Trần Mai Anh"
                      className="w-full px-3.5 py-2.5 rounded-lg border border-[#EAE5DB] bg-white text-[#34483B] focus:border-[#536B5B] outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[#536B5B] font-medium mb-1">Số điện thoại *</label>
                    <input
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="0901234567"
                      className="w-full px-3.5 py-2.5 rounded-lg border border-[#EAE5DB] bg-white text-[#34483B] focus:border-[#536B5B] outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-[#536B5B] font-medium mb-1">Ngày mong muốn *</label>
                    <input
                      type="date"
                      required
                      min={getTodayDateString()}
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-lg border border-[#EAE5DB] bg-white text-[#34483B] focus:border-[#536B5B] outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[#536B5B] font-medium mb-1">Hình thức tư vấn *</label>
                    <div className="grid grid-cols-2 gap-2">
                      {(['salon', 'home'] as const).map((type) => (
                        <button
                          key={type}
                          type="button"
                          onClick={() => setConsultationType(type)}
                          className={`py-2.5 px-3 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                            consultationType === type
                              ? 'bg-[#536B5B] border-[#536B5B] text-[#FDFCF9]'
                              : 'bg-white border-[#EAE5DB] text-[#34483B] hover:border-[#A8BFA9]'
                          }`}
                        >
                          {type === 'salon' ? 'Tại salon' : 'Tại tư gia'}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div>
                  <label className="flex items-center justify-between text-[#536B5B] font-medium mb-1.5">
                    <span>Khung giờ tư vấn *</span>
                    {loadingSlots && (
                      <span className="text-[10px] font-mono text-[#536B5B]/75">Đang kiểm tra lịch trống...</span>
                    )}
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {DEFAULT_TIME_SLOTS.map((slot) => {
                      const isBooked = bookedSlots.includes(slot);
                      const isSelected = timeSlot === slot && !isBooked;
                      return (
                        <button
                          key={slot}
                          type="button"
                          disabled={isBooked}
                          onClick={() => setTimeSlot(slot)}
                          className={`py-2 px-2.5 rounded-lg border font-mono text-xs inline-flex items-center justify-center gap-1 transition-colors ${
                            isBooked
                              ? 'bg-[#F7F5EF] border-[#EAE5DB] text-[#9CA3AF] line-through cursor-not-allowed'
                              : isSelected
                                ? 'bg-[#34483B] border-[#34483B] text-[#FDFCF9] cursor-pointer'
                                : 'bg-white border-[#EAE5DB] text-[#34483B] hover:border-[#536B5B] cursor-pointer'
                          }`}
                        >
                          <Clock className="w-3 h-3" />
                          <span>{slot}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="block text-[#536B5B] font-medium mb-1">Ghi chú phong cách / nhu cầu</label>
                  <textarea
                    rows={2}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    maxLength={500}
                    placeholder="VD: Tư vấn trang phục dự tiệc tối, size M..."
                    className="w-full px-3.5 py-2 rounded-lg border border-[#EAE5DB] bg-white text-[#34483B] focus:border-[#536B5B] outline-none resize-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3 rounded-full bg-[#536B5B] hover:bg-[#34483B] text-[#FDFCF9] font-mono text-xs uppercase tracking-[0.16em] transition-colors cursor-pointer disabled:opacity-50"
                >
                  {submitting ? 'Đang xác nhận lịch hẹn...' : 'Xác nhận đặt lịch hẹn'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
