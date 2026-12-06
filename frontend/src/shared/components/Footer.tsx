import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2 } from 'lucide-react';
import { useConsentStore } from '../consent';
import { useWebsiteSettingsStore } from '../stores/useWebsiteSettingsStore';
import { MagneticButton } from '../motion';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const Footer: React.FC = () => {
  const [currency, setCurrency] = useState('VND (₫)');
  const openPreferences = useConsentStore((state) => state.openPreferences);
  const brandName = (useWebsiteSettingsStore((state) => state.siteName) || 'ATELIER VÉRITÉ').toUpperCase();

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
    <footer
      data-testid="section-footer"
      className="editorial-dark-section w-full bg-[#181715] text-[#FAF8F3] pt-20 lg:pt-28 pb-12 transition-colors duration-300"
    >
      <div className="max-w-[1360px] mx-auto px-6 sm:px-8 lg:px-12">
        {/* Top Row: Brand Wordmark + 1-Line Description + Single Newsletter CTA */}
        <div className="pb-14 border-b border-white/12 grid grid-cols-1 lg:grid-cols-12 gap-10 items-end">
          <div className="lg:col-span-5 space-y-3">
            <Link
              to="/"
              className="inline-block font-serif font-light text-2xl sm:text-3xl tracking-[0.14em] text-[#FAF8F3] hover:text-[#C2A878] transition-colors"
              aria-label={`Trang chủ ${brandName}`}
            >
              {brandName}
            </Link>
            <p className="font-sans text-[15px] lg:text-base text-[#B8B1A6] leading-[1.6] font-normal max-w-md">
              May đo kiến trúc cho đời sống thường nhật.
            </p>
          </div>

          <div className="lg:col-span-6 lg:col-start-7">
            {newsletterStatus === 'success' ? (
              <div className="p-4 border border-white/20 bg-white/5 text-[#FAF8F3] text-[14px] font-sans flex items-center gap-3">
                <CheckCircle2 className="w-4 h-4 text-[#C2A878] shrink-0" />
                <span>{newsletterMsg}</span>
              </div>
            ) : (
              <form onSubmit={handleNewsletterSubmit} className="space-y-3">
                <div className="flex flex-col sm:flex-row gap-3">
                  <input
                    type="email"
                    value={newsletterEmail}
                    onChange={(e) => {
                      setNewsletterEmail(e.target.value);
                      if (newsletterStatus === 'error') setNewsletterStatus('idle');
                    }}
                    placeholder="Nhập email nhận bản tin mùa mới"
                    className="flex-1 min-h-[46px] px-4 py-2.5 text-[14px] font-sans focus:outline-none"
                    aria-label="Email nhận thư mời"
                  />
                  <MagneticButton type="submit" variant="solid-light" className="shrink-0">
                    <span>Đăng ký</span>
                    <ArrowRight className="w-4 h-4 stroke-[1.5]" />
                  </MagneticButton>
                </div>

                <div className="flex items-center gap-2.5">
                  <input
                    type="checkbox"
                    id="footer-newsletter-consent"
                    checked={newsletterConsent}
                    onChange={(e) => setNewsletterConsent(e.target.checked)}
                    className="cursor-pointer"
                  />
                  <label
                    htmlFor="footer-newsletter-consent"
                    className="font-sans text-[14px] text-[#B8B1A6] cursor-pointer select-none"
                  >
                    Tôi đồng ý với{' '}
                    <Link to="/privacy-policy" className="underline text-[#FAF8F3] hover:text-[#C2A878]">
                      Chính sách bảo mật
                    </Link>
                    .
                  </label>
                </div>

                {newsletterStatus === 'error' && (
                  <p className="font-sans text-[14px] text-[#F28B82]">{newsletterMsg}</p>
                )}
              </form>
            )}
          </div>
        </div>

        {/* Middle Row: 4 Clean Navigation Columns */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-8 lg:gap-12 py-14 border-b border-white/12">
          <div className="space-y-4">
            <h3 className="font-sans text-[12px] font-medium uppercase tracking-[0.12em] text-[#FAF8F3]">
              Bộ sưu tập
            </h3>
            <ul className="space-y-2.5 font-sans text-[14px] text-[#B8B1A6]">
              <li>
                <Link to="/collections" className="hover:text-[#FAF8F3] transition-colors">
                  Noir Absolu
                </Link>
              </li>
              <li>
                <Link to="/collections" className="hover:text-[#FAF8F3] transition-colors">
                  L&apos;Ombre Claire
                </Link>
              </li>
              <li>
                <Link to="/lookbooks" className="hover:text-[#FAF8F3] transition-colors">
                  Lookbook mùa mới
                </Link>
              </li>
              <li>
                <Link to="/products" className="hover:text-[#FAF8F3] transition-colors">
                  Tất cả sản phẩm
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-4">
            <h3 className="font-sans text-[12px] font-medium uppercase tracking-[0.12em] text-[#FAF8F3]">
              Pháp lý
            </h3>
            <ul className="space-y-2.5 font-sans text-[14px] text-[#B8B1A6]">
              <li>
                <Link to="/privacy-policy" className="hover:text-[#FAF8F3] transition-colors">
                  Chính sách bảo mật
                </Link>
              </li>
              <li>
                <Link to="/terms-of-service" className="hover:text-[#FAF8F3] transition-colors">
                  Điều khoản dịch vụ
                </Link>
              </li>
              <li>
                <Link to="/cookie-policy" className="hover:text-[#FAF8F3] transition-colors">
                  Chính sách Cookie
                </Link>
              </li>
              <li>
                <button
                  type="button"
                  onClick={openPreferences}
                  className="text-[#B8B1A6] hover:text-[#FAF8F3] transition-colors cursor-pointer text-left"
                >
                  Cài đặt Cookie
                </button>
              </li>
            </ul>
          </div>

          <div className="space-y-4">
            <h3 className="font-sans text-[12px] font-medium uppercase tracking-[0.12em] text-[#FAF8F3]">
              Dịch vụ
            </h3>
            <ul className="space-y-2.5 font-sans text-[14px] text-[#B8B1A6]">
              <li>
                <Link to="/support#faq" className="hover:text-[#FAF8F3] transition-colors">
                  Câu hỏi thường gặp
                </Link>
              </li>
              <li>
                <Link to="/returns-refunds" className="hover:text-[#FAF8F3] transition-colors">
                  Chính sách đổi trả
                </Link>
              </li>
              <li>
                <Link to="/order-lookup" className="hover:text-[#FAF8F3] transition-colors">
                  Tra cứu đơn hàng
                </Link>
              </li>
              <li>
                <Link to="/vouchers" className="hover:text-[#FAF8F3] transition-colors">
                  Ưu đãi thành viên
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-4">
            <h3 className="font-sans text-[12px] font-medium uppercase tracking-[0.12em] text-[#FAF8F3]">
              Atelier
            </h3>
            <ul className="space-y-2.5 font-sans text-[14px] text-[#B8B1A6]">
              <li>
                <Link to="/about" className="hover:text-[#FAF8F3] transition-colors">
                  Về Atelier Vérité
                </Link>
              </li>
              <li>
                <Link to="/journal" className="hover:text-[#FAF8F3] transition-colors">
                  Tạp chí chuyên đề
                </Link>
              </li>
              <li>
                <Link to="/contact" className="hover:text-[#FAF8F3] transition-colors">
                  Liên hệ tư vấn
                </Link>
              </li>
              <li>
                <Link to="/account" className="hover:text-[#FAF8F3] transition-colors">
                  Tài khoản khách hàng
                </Link>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Row: Minimal Copyright & Currency (Right padding reserves clean lane for floating Stylist AI pill) */}
        <div className="pt-8 sm:pr-44 flex flex-col sm:flex-row items-center justify-between gap-4 font-sans text-[12px] text-[#8E877D]">
          <span>© 2026 Atelier Vérité</span>

          <div className="flex items-center gap-2.5 shrink-0">
            <span>Tiền tệ</span>
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              className="px-2.5 py-1 text-[12px] font-sans cursor-pointer focus:outline-none"
              aria-label="Lựa chọn tiền tệ hiển thị"
            >
              <option value="VND (₫)">VND (₫)</option>
              <option value="USD ($)">USD ($)</option>
              <option value="EUR (€)">EUR (€)</option>
              <option value="JPY (¥)">JPY (¥)</option>
            </select>
          </div>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
