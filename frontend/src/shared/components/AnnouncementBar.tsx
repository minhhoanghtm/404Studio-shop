import React from 'react';
import { Link } from 'react-router-dom';
import {
  useLocaleCurrencyStore,
  StoreCurrency,
  StoreLanguage,
} from '../stores/useLocaleCurrencyStore';

export const AnnouncementBar: React.FC = () => {
  const { currency, language, setCurrency, setLanguage } = useLocaleCurrencyStore();

  return (
    <aside
      aria-label="Thông báo cửa hàng"
      className="h-9 bg-[var(--bg-alt)] text-[var(--text-primary)] border-b border-[var(--border)] text-[12px] font-sans transition-colors duration-300"
    >
      <div className="max-w-[1440px] mx-auto h-full px-4 sm:px-6 lg:px-10 grid grid-cols-2 sm:grid-cols-3 items-center gap-2">
        <div className="hidden sm:flex items-center gap-2 justify-self-start">
          <Link
            to="/support"
            className="text-[var(--text-muted)] hover:text-[var(--text-heading)] transition-colors whitespace-nowrap"
          >
            Hỗ trợ &amp; FAQ
          </Link>
        </div>

        <div className="justify-self-start sm:justify-self-center truncate">
          <span className="text-[12px] text-[var(--text-primary)]">
            {language === 'EN' ? 'Complimentary shipping from 500.000đ' : 'Miễn phí giao hàng từ 500.000đ'}
          </span>
        </div>

        <div className="flex items-center gap-3 justify-self-end">
          <Link
            to="/contact"
            className="hidden md:inline-block text-[var(--text-muted)] hover:text-[var(--text-heading)] transition-colors whitespace-nowrap"
          >
            Liên hệ
          </Link>
          <span className="hidden md:inline text-[var(--border)]" aria-hidden="true">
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
              className="!bg-transparent !border-[var(--border)] !text-[var(--text-primary)] text-[12px] font-sans px-1.5 py-0.5 cursor-pointer focus:outline-none"
              aria-label="Đơn vị tiền tệ"
            >
              <option value="VND">VND (₫)</option>
            </select>

            <label htmlFor="av-language-select" className="sr-only">
              Ngôn ngữ hiển thị
            </label>
            <select
              id="av-language-select"
              data-compact-control="true"
              value={language}
              onChange={(e) => setLanguage(e.target.value as StoreLanguage)}
              className="!bg-transparent !border-[var(--border)] !text-[var(--text-primary)] text-[12px] font-sans px-1.5 py-0.5 cursor-pointer focus:outline-none"
              aria-label="Ngôn ngữ hiển thị"
            >
              <option value="VI">VI</option>
            </select>
          </div>
        </div>
      </div>
    </aside>
  );
};
