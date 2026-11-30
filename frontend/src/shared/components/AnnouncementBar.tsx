import React from 'react';
import { Link } from 'react-router-dom';
import {
  useLocaleCurrencyStore,
  StoreCurrency,
  StoreLanguage,
} from '../stores/useLocaleCurrencyStore';

/**
 * Top slim utility announcement bar (Section 1.1):
 * Left: "Cần hỗ trợ? FAQ" · Center: "Freeship từ 500.000đ" · Right: "Liên hệ" + Currency/Language selector
 */
export const AnnouncementBar: React.FC = () => {
  const { currency, language, setCurrency, setLanguage } = useLocaleCurrencyStore();

  return (
    <aside
      aria-label="Thông báo cửa hàng"
      className="h-9 bg-[#1A1A17] text-[#FAF8F3] border-b border-white/10 text-[11px] font-sans tracking-[0.04em]"
    >
      <div className="max-w-[1440px] mx-auto h-full px-4 sm:px-6 lg:px-10 grid grid-cols-2 sm:grid-cols-3 items-center gap-2">
        {/* Left: Help / FAQ */}
        <div className="hidden sm:flex items-center gap-2 justify-self-start">
          <Link
            to="/support"
            className="text-[#FAF8F3]/85 hover:text-[#D4AF37] transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#D4AF37]"
          >
            Cần hỗ trợ? <span className="underline underline-offset-4">FAQ</span>
          </Link>
        </div>

        {/* Center: Freeship Offer */}
        <div className="justify-self-start sm:justify-self-center truncate">
          <span className="font-medium tracking-[0.08em] uppercase text-[10.5px] sm:text-[11px] text-[#FAF8F3]">
            {language === 'EN' ? 'Complimentary shipping from 500.000đ' : 'Freeship từ 500.000đ'}
          </span>
        </div>

        {/* Right: Contact + Currency / Language */}
        <div className="flex items-center gap-3 justify-self-end">
          <Link
            to="/contact"
            className="hidden md:inline-block text-[#FAF8F3]/85 hover:text-[#D4AF37] transition-colors whitespace-nowrap"
          >
            Liên hệ
          </Link>
          <span className="hidden md:inline text-white/25" aria-hidden="true">
            |
          </span>
          <div className="flex items-center gap-1.5">
            <label htmlFor="av-currency-select" className="sr-only">
              Chọn tiền tệ
            </label>
            <select
              id="av-currency-select"
              data-compact-control="true"
              value={currency}
              onChange={(e) => setCurrency(e.target.value as StoreCurrency)}
              className="!bg-transparent !border-white/20 !text-[#FAF8F3] text-[10.5px] font-mono uppercase rounded-[2px] px-1.5 py-0.5 cursor-pointer focus:outline-none focus:border-[#D4AF37]"
              aria-label="Chọn tiền tệ"
            >
              <option value="VND" className="bg-[#1A1A17] text-[#FAF8F3]">
                VND (₫)
              </option>
              <option value="USD" className="bg-[#1A1A17] text-[#FAF8F3]">
                USD ($)
              </option>
            </select>

            <label htmlFor="av-language-select" className="sr-only">
              Chọn ngôn ngữ
            </label>
            <select
              id="av-language-select"
              data-compact-control="true"
              value={language}
              onChange={(e) => setLanguage(e.target.value as StoreLanguage)}
              className="!bg-transparent !border-white/20 !text-[#FAF8F3] text-[10.5px] font-mono uppercase rounded-[2px] px-1.5 py-0.5 cursor-pointer focus:outline-none focus:border-[#D4AF37]"
              aria-label="Chọn ngôn ngữ"
            >
              <option value="VI" className="bg-[#1A1A17] text-[#FAF8F3]">
                VI
              </option>
              <option value="EN" className="bg-[#1A1A17] text-[#FAF8F3]">
                EN
              </option>
            </select>
          </div>
        </div>
      </div>
    </aside>
  );
};
