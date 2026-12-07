import React, { useEffect } from 'react';
import { ShieldCheck, SlidersHorizontal, Check, X, ArrowUpRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useConsentStore } from './useConsentStore';
import { ModalPortal } from '../context/ModalContext';
import { Z_INDEX } from '../config/zIndex';

export const ConsentBanner: React.FC = () => {
  const { isBannerOpen, isPreferencesOpen, acceptAll, rejectOptional, openPreferences } = useConsentStore();
  const visible = isBannerOpen && !isPreferencesOpen;

  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (visible) {
      document.body.setAttribute('data-consent-banner-open', 'true');
    } else {
      document.body.removeAttribute('data-consent-banner-open');
    }
    return () => {
      document.body.removeAttribute('data-consent-banner-open');
    };
  }, [visible]);

  if (!visible) return null;

  return (
    <ModalPortal>
      <aside
        aria-label="Thông báo và quản lý quyền riêng tư cookie"
        role="region"
        className="av-consent-banner-enter fixed bottom-0 left-0 right-0 border-t border-[var(--border)] bg-[var(--bg-page)] text-[var(--text-primary)] shadow-[0_-10px_32px_rgba(26,26,23,0.12)]"
        style={{ zIndex: Z_INDEX.sticky + 5 }}
      >
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-10 py-2.5 sm:py-3">
          <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-2.5 lg:gap-6">
            {/* Compact Editorial Privacy Notice */}
            <div className="flex-1 min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <ShieldCheck className="w-3.5 h-3.5 text-[var(--accent)] shrink-0 hidden sm:inline-block" />
                <h3 className="font-serif text-xs sm:text-sm tracking-[0.06em] uppercase text-[var(--text)] font-medium leading-none">
                  Quyền Riêng Tư &amp; Cookie
                </h3>
                <span className="text-[10px] uppercase tracking-[0.12em] px-1.5 py-0.5 bg-[var(--bg-alt)] text-[var(--text-secondary)] font-mono border border-[var(--border)] whitespace-nowrap">
                  Luật 91/2025/QH15
                </span>
                <span className="hidden xl:inline text-[11px] text-[var(--text-secondary)]">
                  · Chặn trước (Prior Consent): chỉ bật cookie phân tích khi quý khách cho phép.
                </span>
              </div>

              <p className="xl:hidden text-[11px] text-[var(--text-secondary)] leading-snug line-clamp-2">
                Áp dụng <strong>Chặn trước (Prior Consent)</strong>: cookie phân tích và quảng cáo mặc định tắt.
              </p>

              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px]">
                <Link
                  to="/cookie-policy"
                  className="inline-flex items-center gap-0.5 text-[var(--accent)] hover:underline underline-offset-4 font-medium"
                >
                  Chính sách Cookie <ArrowUpRight className="w-3 h-3" />
                </Link>
                <span className="text-[var(--border)]" aria-hidden="true">·</span>
                <Link
                  to="/privacy-policy"
                  className="inline-flex items-center gap-0.5 text-[var(--text-secondary)] hover:text-[var(--text)] hover:underline underline-offset-4"
                >
                  Chính sách Bảo mật <ArrowUpRight className="w-3 h-3" />
                </Link>
                <span className="text-[var(--border)] hidden sm:inline" aria-hidden="true">·</span>
                <Link
                  to="/data-privacy"
                  className="hidden sm:inline-flex items-center gap-0.5 text-[var(--text-secondary)] hover:text-[var(--text)] hover:underline underline-offset-4"
                >
                  Trung tâm Quyền riêng tư <ArrowUpRight className="w-3 h-3" />
                </Link>
              </div>
            </div>

            {/* Sharp Atelier Actions */}
            <div className="grid grid-cols-3 sm:flex sm:flex-row items-stretch sm:items-center gap-1.5 sm:gap-2 w-full lg:w-auto shrink-0">
              <button
                type="button"
                onClick={openPreferences}
                className="min-h-[36px] px-2.5 sm:px-3.5 py-1.5 rounded-[2px] border border-[var(--border)] hover:border-[var(--accent)] text-[var(--text)] hover:bg-[var(--bg-alt)] transition-colors text-[10.5px] sm:text-[11px] font-mono tracking-wider uppercase font-medium flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer"
              >
                <SlidersHorizontal className="w-3 h-3 shrink-0 hidden sm:inline" />
                <span>Tùy chỉnh</span>
              </button>

              <button
                type="button"
                onClick={rejectOptional}
                className="min-h-[36px] px-2.5 sm:px-3.5 py-1.5 rounded-[2px] border border-[var(--border)] hover:border-[var(--accent)] text-[var(--text)] hover:bg-[var(--bg-alt)] transition-colors text-[10.5px] sm:text-[11px] font-mono tracking-wider uppercase font-medium flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer"
              >
                <X className="w-3 h-3 shrink-0 hidden sm:inline" />
                <span>Từ chối tùy chọn</span>
              </button>

              <button
                type="button"
                onClick={acceptAll}
                className="min-h-[36px] px-2.5 sm:px-4 py-1.5 rounded-[2px] bg-[var(--inverse-bg)] text-[var(--inverse-text)] hover:bg-[var(--accent)] hover:text-[var(--accent-contrast)] transition-colors text-[10.5px] sm:text-[11px] font-mono tracking-wider uppercase font-semibold flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer"
              >
                <Check className="w-3.5 h-3.5 shrink-0 hidden sm:inline" />
                <span>Chấp nhận tất cả</span>
              </button>
            </div>
          </div>
        </div>
      </aside>
    </ModalPortal>
  );
};
