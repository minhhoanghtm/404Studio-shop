import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ShieldCheck, SlidersHorizontal, Check, X, ArrowUpRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useConsentStore } from './useConsentStore';
import { ModalPortal } from '../context/ModalContext';
import { Z_INDEX } from '../config/zIndex';

export const ConsentBanner: React.FC = () => {
  const { isBannerOpen, isPreferencesOpen, acceptAll, rejectOptional, openPreferences } = useConsentStore();

  if (!isBannerOpen || isPreferencesOpen) return null;

  return (
    <ModalPortal>
      <AnimatePresence>
        <motion.aside
          aria-label="Thông báo và quản lý quyền riêng tư cookie"
          role="region"
          initial={{ y: 64, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 64, opacity: 0 }}
          transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }}
          className="fixed bottom-0 left-0 right-0 p-2 sm:p-4 pointer-events-none"
          style={{ zIndex: Z_INDEX.sticky + 5 }}
        >
          <div className="max-w-4xl mx-auto bg-[var(--surface)]/95 backdrop-blur-md border border-[var(--border)] shadow-2xl rounded-xl p-3 sm:px-5 sm:py-3.5 pointer-events-auto text-[var(--text)]">
            <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-2.5 lg:gap-5">
              {/* Left Column: Descriptive Text & Legal Notice */}
              <div className="space-y-1 flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                  <span className="hidden sm:inline-flex p-1 rounded-md bg-[var(--accent)]/10 text-[var(--accent)] border border-[var(--accent)]/20 shrink-0">
                    <ShieldCheck className="w-4 h-4" />
                  </span>
                  <h3 className="font-serif text-xs sm:text-sm tracking-wide uppercase text-[var(--text)] font-medium leading-snug">
                    Bảo Vệ Quyền Riêng Tư &amp; Kiểm Soát Cookie
                  </h3>
                  <span className="text-[10px] sm:text-[11px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-[var(--bg-alt)] text-[var(--text-secondary)] font-mono border border-[var(--border)] whitespace-nowrap shrink-0">
                    Luật 91/2025/QH15
                  </span>
                </div>
                <p className="text-[11px] sm:text-xs text-[var(--text-secondary)] leading-snug sm:leading-relaxed">
                  Atelier Vérité áp dụng <strong>Chặn trước (Prior Consent)</strong>: cookie phân tích và quảng cáo không thiết yếu <strong>bị vô hiệu hóa mặc định</strong> và chỉ bật khi quý khách cho phép.
                </p>
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] sm:text-xs">
                  <Link
                    to="/cookie-policy"
                    className="inline-flex items-center gap-1 text-[var(--accent)] hover:underline underline-offset-4 font-medium"
                  >
                    Chính sách Cookie <ArrowUpRight className="w-3 h-3" />
                  </Link>
                  <span className="text-[var(--border)]" aria-hidden="true">•</span>
                  <Link
                    to="/privacy-policy"
                    className="inline-flex items-center gap-1 text-[var(--text-secondary)] hover:text-[var(--text)] hover:underline underline-offset-4"
                  >
                    Chính sách Bảo mật <ArrowUpRight className="w-3 h-3" />
                  </Link>
                  <span className="text-[var(--border)]" aria-hidden="true">•</span>
                  <Link
                    to="/data-privacy"
                    className="inline-flex items-center gap-1 text-[var(--text-secondary)] hover:text-[var(--text)] hover:underline underline-offset-4"
                  >
                    Trung tâm Quyền riêng tư <ArrowUpRight className="w-3 h-3" />
                  </Link>
                </div>
              </div>

              {/* Right Column: Equal-weight Actions */}
              <div className="grid grid-cols-2 sm:flex sm:flex-row items-stretch sm:items-center gap-1.5 sm:gap-2 w-full lg:w-auto shrink-0">
                <button
                  type="button"
                  onClick={openPreferences}
                  className="min-h-[36px] sm:min-h-[40px] px-3 py-1.5 rounded-lg border border-[var(--border)] hover:border-[var(--accent)] text-[var(--text)] hover:bg-[var(--bg-alt)] transition-colors text-[11px] tracking-wider uppercase font-medium flex items-center justify-center gap-1.5 whitespace-nowrap"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                  <span>Tùy chỉnh</span>
                </button>

                <button
                  type="button"
                  onClick={rejectOptional}
                  className="min-h-[36px] sm:min-h-[40px] px-3 py-1.5 rounded-lg border border-[var(--border)] hover:border-[var(--accent)] text-[var(--text)] hover:bg-[var(--bg-alt)] transition-colors text-[11px] tracking-wider uppercase font-medium flex items-center justify-center gap-1.5 whitespace-nowrap"
                >
                  <X className="w-3.5 h-3.5 shrink-0" />
                  <span>Từ chối tùy chọn</span>
                </button>

                <button
                  type="button"
                  onClick={acceptAll}
                  className="col-span-2 sm:col-span-1 min-h-[38px] sm:min-h-[40px] px-4 py-1.5 rounded-lg bg-[var(--accent)] text-[var(--accent-contrast)] hover:bg-[var(--color-accent-hover)] transition-colors text-[11px] tracking-wider uppercase font-semibold flex items-center justify-center gap-1.5 shadow-md whitespace-nowrap"
                >
                  <Check className="w-4 h-4 shrink-0" />
                  <span>Chấp nhận tất cả</span>
                </button>
              </div>
            </div>
          </div>
        </motion.aside>
      </AnimatePresence>
    </ModalPortal>
  );
};
