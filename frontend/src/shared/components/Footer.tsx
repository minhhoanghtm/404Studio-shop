import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { SlidersHorizontal, ArrowRight, CheckCircle2, ShieldCheck, Mail } from 'lucide-react';
import { useConsentStore } from '../consent';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const Footer: React.FC = () => {
  const [currency, setCurrency] = useState('VND (₫)');
  const openPreferences = useConsentStore((state) => state.openPreferences);

  // Newsletter state
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [newsletterConsent, setNewsletterConsent] = useState(false);
  const [newsletterStatus, setNewsletterStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const [newsletterMsg, setNewsletterMsg] = useState('');

  const handleNewsletterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newsletterEmail.trim();

    if (!trimmed) {
      setNewsletterStatus('error');
      setNewsletterMsg('Quý khách vui lòng nhập địa chỉ email.');
      return;
    }

    if (!EMAIL_REGEX.test(trimmed)) {
      setNewsletterStatus('error');
      setNewsletterMsg('Địa chỉ email không hợp lệ. Vui lòng kiểm tra lại.');
      return;
    }

    if (!newsletterConsent) {
      setNewsletterStatus('error');
      setNewsletterMsg('Quý khách vui lòng đánh dấu đồng ý chính sách bảo mật.');
      return;
    }

    setNewsletterStatus('success');
    setNewsletterMsg(`Trân trọng cảm ơn quý khách. Thư mời đã được gửi tới ${trimmed}.`);
    setNewsletterEmail('');
  };

  return (
    <footer className="w-full bg-[#1A1A17] border-t border-white/15 text-[#FAF8F3] pt-12 pb-8 transition-colors duration-300 relative overflow-hidden">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">

        {/* =========================================
            HÀNG 1: LOGO, TÔN CHỈ & NEWSLETTER INVITATION
            ========================================= */}
        <div className="pb-8 border-b border-white/15">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Brand Intro & Locations */}
            <div className="lg:col-span-5 space-y-3">
              <div className="flex flex-wrap items-center gap-3">
                <Link
                  to="/"
                  className="font-serif text-2xl tracking-[0.14em] text-[#FAF8F3] hover:text-[#D4AF37] transition-colors font-medium"
                  aria-label="Trang chủ Atelier Vérité"
                >
                  ATELIER VÉRITÉ
                </Link>
                <span className="text-[11px] font-mono uppercase tracking-[0.16em] sm:tracking-[0.18em] text-[#D4AF37] border-l-0 sm:border-l border-white/20 pl-0 sm:pl-3">
                  PARIS · MILAN · TOKYO · SÀI GÒN
                </span>
              </div>
              <p className="text-xs text-[#FAF8F3]/75 leading-relaxed max-w-md">
                Nhà mốt may đo kiến trúc và phục trang đương đại. Từng phom dáng được định hình để chuyển động tự nhiên cùng cơ thể trong đời sống thực.
              </p>
            </div>

            {/* Newsletter Private Invitation */}
            <div className="lg:col-span-7">
              {newsletterStatus === 'success' ? (
                <div className="p-3 border border-emerald-500/40 bg-emerald-500/15 text-emerald-300 text-xs flex items-center gap-2.5">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{newsletterMsg}</span>
                </div>
              ) : (
                <form onSubmit={handleNewsletterSubmit} className="space-y-2">
                  <div className="flex items-center justify-between text-xs text-[#F0D478] font-mono font-medium">
                    <span className="flex items-center gap-1.5 uppercase tracking-wider text-[11px]">
                      <Mail className="w-3 h-3" /> THƯ MỜI RIÊNG · ĐẶC QUYỀN HỘI VIÊN KÍN
                    </span>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="email"
                      value={newsletterEmail}
                      onChange={(e) => {
                        setNewsletterEmail(e.target.value);
                        if (newsletterStatus === 'error') setNewsletterStatus('idle');
                      }}
                      placeholder="Nhập địa chỉ email của quý khách..."
                      className="flex-1 min-h-[44px] bg-[var(--surface)] border border-white/20 px-3.5 py-2.5 text-xs text-[var(--text)] placeholder-[var(--text-muted)] focus:outline-none focus:border-[#D4AF37] font-light"
                      aria-label="Email nhận thư mời"
                    />
                    <button
                      type="submit"
                      className="min-h-[44px] inline-flex items-center justify-center gap-2 px-6 py-2.5 bg-[#D4AF37] text-[#121217] text-xs uppercase tracking-[0.2em] font-semibold hover:bg-[#E5C158] transition-colors shrink-0 cursor-pointer"
                    >
                      <span>Đăng Ký</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>

                  <div className="flex items-center gap-2 pt-0.5">
                    <input
                      type="checkbox"
                      id="footer-newsletter-consent"
                      checked={newsletterConsent}
                      onChange={(e) => setNewsletterConsent(e.target.checked)}
                      className="accent-[#D4AF37] cursor-pointer"
                    />
                    <label
                      htmlFor="footer-newsletter-consent"
                      className="text-[11px] text-[#FAF8F3]/75 font-light cursor-pointer select-none leading-none"
                    >
                      Tôi đồng ý nhận thư mời và xác nhận đã đọc{' '}
                      <Link to="/privacy-policy" className="underline hover:text-[#F0D478]">
                        Chính sách bảo mật
                      </Link>{' '}
                      (Luật 91/2025/QH15).
                    </label>
                  </div>

                  {newsletterStatus === 'error' && (
                    <p className="text-xs text-red-400 pt-0.5">{newsletterMsg}</p>
                  )}
                </form>
              )}
            </div>
          </div>
        </div>

        {/* =========================================
            HÀNG 2: 4 CỘT LINK TINH GỌN
            ========================================= */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-6 sm:gap-8 py-8 border-b border-white/15 text-xs">
          {/* Cột 1: BỘ SƯU TẬP */}
          <div className="space-y-2.5">
            <h4 className="font-mono text-[11px] tracking-[0.16em] uppercase text-[#F0D478] font-semibold">
              BỘ SƯU TẬP
            </h4>
            <ul className="space-y-2 text-[#FAF8F3]/75 text-xs">
              <li>
                <Link to="/collections" className="hover:text-[#FAF8F3] hover:underline transition-colors py-0.5 inline-block">
                  Noir Absolu (FW26)
                </Link>
              </li>
              <li>
                <Link to="/collections" className="hover:text-[#FAF8F3] hover:underline transition-colors py-0.5 inline-block">
                  L'Ombre Claire (SS26)
                </Link>
              </li>
              <li>
                <Link to="/collections" className="hover:text-[#FAF8F3] hover:underline transition-colors py-0.5 inline-block">
                  Géométrie Pure (Couture)
                </Link>
              </li>
              <li>
                <Link to="/lookbooks" className="hover:text-[#FAF8F3] hover:underline transition-colors py-0.5 inline-block">
                  Ấn phẩm Lookbooks mùa mới
                </Link>
              </li>
              <li>
                <Link to="/products" className="hover:text-[#FAF8F3] hover:underline transition-colors py-0.5 inline-block">
                  Toàn bộ danh mục sản phẩm
                </Link>
              </li>
            </ul>
          </div>

          {/* Cột 2: PHÁP LÝ & QUYỀN RIÊNG TƯ */}
          <div className="space-y-2.5">
            <h4 className="font-mono text-[11px] tracking-[0.16em] uppercase text-[#F0D478] font-semibold">
              PHÁP LÝ & QUYỀN RIÊNG TƯ
            </h4>
            <ul className="space-y-2 text-[#FAF8F3]/75 text-xs">
              <li>
                <Link to="/privacy-policy" className="hover:text-[#FAF8F3] hover:underline transition-colors py-0.5 inline-block">
                  Chính sách bảo mật (Luật 91/2025)
                </Link>
              </li>
              <li>
                <Link to="/terms-of-service" className="hover:text-[#FAF8F3] hover:underline transition-colors py-0.5 inline-block">
                  Điều khoản sử dụng dịch vụ
                </Link>
              </li>
              <li>
                <Link to="/cookie-policy" className="hover:text-[#FAF8F3] hover:underline transition-colors py-0.5 inline-block">
                  Chính sách Cookie riêng biệt
                </Link>
              </li>
              <li>
                <Link to="/returns-refunds" className="hover:text-[#FAF8F3] hover:underline transition-colors py-0.5 inline-block">
                  Chính sách đổi trả & hoàn tiền
                </Link>
              </li>
              <li>
                <button
                  type="button"
                  onClick={openPreferences}
                  className="text-[#F0D478] hover:underline inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider cursor-pointer py-1 font-semibold"
                >
                  <SlidersHorizontal className="w-3 h-3" /> Cài đặt Cookie
                </button>
              </li>
            </ul>
          </div>

          {/* Cột 3: DỊCH VỤ KHÁCH HÀNG */}
          <div className="space-y-2.5">
            <h4 className="font-mono text-[11px] tracking-[0.16em] uppercase text-[#F0D478] font-semibold">
              DỊCH VỤ KHÁCH HÀNG
            </h4>
            <ul className="space-y-2 text-[#FAF8F3]/75 text-xs">
              <li>
                <Link to="/support#faq" className="hover:text-[#FAF8F3] hover:underline transition-colors py-0.5 inline-block">
                  Câu hỏi thường gặp (FAQ)
                </Link>
              </li>
              <li>
                <Link to="/support#shipping" className="hover:text-[#FAF8F3] hover:underline transition-colors py-0.5 inline-block">
                  Vận chuyển găng tay trắng
                </Link>
              </li>
              <li>
                <Link to="/returns-refunds" className="hover:text-[#FAF8F3] hover:underline transition-colors py-0.5 inline-block">
                  Đổi trả trong 07 ngày
                </Link>
              </li>
              <li>
                <Link to="/order-lookup" className="hover:text-[#FAF8F3] hover:underline transition-colors py-0.5 inline-block">
                  Tra cứu đơn hàng vãng lai
                </Link>
              </li>
              <li>
                <Link to="/vouchers" className="hover:text-[#FAF8F3] hover:underline transition-colors py-0.5 inline-block">
                  Kho ưu đãi & Mã đặc quyền
                </Link>
              </li>
            </ul>
          </div>

          {/* Cột 4: ATELIER */}
          <div className="space-y-2.5">
            <h4 className="font-mono text-[11px] tracking-[0.16em] uppercase text-[#F0D478] font-semibold">
              ATELIER
            </h4>
            <ul className="space-y-2 text-[#FAF8F3]/75 text-xs">
              <li>
                <Link to="/about" className="hover:text-[#FAF8F3] hover:underline transition-colors py-0.5 inline-block">
                  Tôn chỉ sáng tạo & Lịch sử
                </Link>
              </li>
              <li>
                <Link to="/journal" className="hover:text-[#FAF8F3] hover:underline transition-colors py-0.5 inline-block">
                  Tạp chí chuyên đề & Khảo luận
                </Link>
              </li>
              <li>
                <Link to="/account" className="hover:text-[#FAF8F3] hover:underline transition-colors py-0.5 inline-block">
                  Không gian Quý khách (Patron Portal)
                </Link>
              </li>
              <li>
                <Link to="/contact" className="hover:text-[#FAF8F3] hover:underline transition-colors py-0.5 inline-block">
                  Liên hệ Concierge riêng
                </Link>
              </li>
              <li>
                <Link to="/admin" className="hover:text-[#F0D478] hover:underline transition-colors py-0.5 inline-block text-[#FAF8F3]/75">
                  Cổng quản trị Atelier (Admin)
                </Link>
              </li>
            </ul>
          </div>
        </div>

        {/* =========================================
            HÀNG CUỐI: COPYRIGHT, PHÁP LÝ & CHỌN TIỀN TỆ
            ========================================= */}
        <div className="pt-5 space-y-4">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 text-[11px] text-[#FAF8F3]/70 font-mono">
            {/* Copyright & Legal */}
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5">
              <span>© 2026 ATELIER VÉRITÉ. MỌI QUYỀN ĐƯỢC BẢO LƯU.</span>
              <span className="hidden md:inline" aria-hidden="true">•</span>
              <span className="text-[11px] text-[#FAF8F3]/75 inline-flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-[#D4AF37]" />
                TUÂN THỦ LUẬT 91/2025/QH15 &amp; NĐ 13/2023/NĐ-CP
              </span>
            </div>

            {/* Chọn Tiền Tệ */}
            <div className="flex items-center gap-2 shrink-0">
              <span className="text-[11px] uppercase tracking-wider text-[#FAF8F3]/75">Tiền tệ:</span>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="bg-[var(--surface)] border border-white/25 text-[var(--text)] text-[11px] font-mono px-2.5 py-1.5 rounded-none focus:outline-none focus:border-[#D4AF37] cursor-pointer"
                aria-label="Lựa chọn tiền tệ hiển thị"
              >
                <option value="VND (₫)">VND (₫) — Việt Nam Đồng</option>
                <option value="USD ($)">USD ($) — USD Dollar</option>
                <option value="EUR (€)">EUR (€) — Euro</option>
                <option value="JPY (¥)">JPY (¥) — Japanese Yen</option>
              </select>
            </div>
          </div>

          {/* Dòng Mono Châm Ngôn */}
          <div className="text-center pt-1">
            <p className="font-mono text-[11px] tracking-[0.16em] uppercase text-[#FAF8F3]/65 select-none">
              [ THIẾT KẾ VÌ ĐỜI SỐNG THỰC · MAY ĐO CÓ CHỦ ĐÍCH · 0% POLYESTER ]
            </p>
          </div>
        </div>

      </div>
    </footer>
  );
};

export default Footer;
