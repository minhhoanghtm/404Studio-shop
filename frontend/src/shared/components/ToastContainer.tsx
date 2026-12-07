import React from 'react';
import { useToastStore } from '../stores/useToastStore';
import { CheckCircle2, AlertCircle, Info, ShoppingBag, X } from 'lucide-react';
import { ModalPortal } from '../context/ModalContext';
import { Z_INDEX } from '../config/zIndex';

export const ToastContainer: React.FC = () => {
  const { toasts, removeToast } = useToastStore();

  if (toasts.length === 0) return null;

  return (
    <ModalPortal>
      <div
        className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 flex flex-col gap-2.5 max-w-sm w-[calc(100vw-2rem)] sm:w-full pointer-events-none av-safe-bottom"
        style={{ zIndex: Z_INDEX.toast }}
        aria-live="polite"
        aria-atomic="false"
      >
        {toasts.map((toast) => {
          const isError = toast.type === 'error';
          const isBag = toast.type === 'bag';
          const isSuccess = toast.type === 'success';

          return (
            <div
              key={toast.id}
              role={isError ? 'alert' : 'status'}
              className={`pointer-events-auto flex items-start gap-3 p-4 rounded-2xl bg-[var(--modal-surface)] border text-[var(--text-primary)] transition-colors duration-150 ${
                isError
                  ? 'border-[var(--status-error)]/40'
                  : isSuccess
                  ? 'border-[var(--accent-fresh)]'
                  : 'border-[var(--modal-border)]'
              }`}
              style={{ boxShadow: 'var(--modal-shadow)' }}
            >
              {/* Miniature product image or semantic status icon */}
              {toast.productImage ? (
                <img
                  src={toast.productImage}
                  alt=""
                  className="w-10 h-12 object-cover rounded-lg bg-[var(--bg-alt)] border border-[var(--border)] flex-shrink-0"
                />
              ) : (
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 ${
                    isError
                      ? 'bg-[var(--status-error)]/10 text-[var(--status-error)]'
                      : isSuccess || isBag
                      ? 'bg-[var(--accent-soft)] text-[var(--text-heading)]'
                      : 'bg-[var(--bg-alt)] text-[var(--text-secondary)]'
                  }`}
                >
                  {isBag && <ShoppingBag className="w-4 h-4" />}
                  {isError && <AlertCircle className="w-4 h-4" />}
                  {isSuccess && <CheckCircle2 className="w-4 h-4" />}
                  {toast.type === 'info' && <Info className="w-4 h-4" />}
                </div>
              )}

              <div className="flex-1 min-w-0 pr-1 font-sans">
                <h5 className="font-sans text-[13px] font-semibold text-[var(--text-heading)] leading-snug">
                  {toast.title}
                </h5>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5 leading-relaxed line-clamp-2">
                  {toast.message}
                </p>
              </div>

              <button
                type="button"
                onClick={() => removeToast(toast.id)}
                className="min-w-[36px] min-h-[36px] -mr-1.5 -mt-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-heading)] hover:bg-[var(--btn-ghost-hover-bg)] flex items-center justify-center transition-colors shrink-0"
                aria-label="Đóng thông báo"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          );
        })}
      </div>
    </ModalPortal>
  );
};
