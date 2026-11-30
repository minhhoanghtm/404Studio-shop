import React from 'react';
import { ChevronDown, X } from 'lucide-react';
import { useModal, ModalPortal } from '../context/ModalContext';

export interface AtelierButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
}

const buttonVariantMap: Record<NonNullable<AtelierButtonProps['variant']>, string> = {
  primary:
    'bg-[var(--accent)] text-[var(--accent-contrast)] border border-[var(--accent)] hover:opacity-90',
  secondary:
    'bg-[var(--bg-card)] text-[var(--text-primary)] border border-[var(--border)] hover:border-[var(--accent)] hover:text-[var(--accent)]',
  ghost:
    'bg-transparent text-[var(--text-secondary)] border border-transparent hover:border-[var(--border)] hover:text-[var(--text-primary)]',
};

const buttonSizeMap: Record<NonNullable<AtelierButtonProps['size']>, string> = {
  sm: 'min-h-[36px] px-4 py-1.5 text-[10.5px]',
  md: 'min-h-[44px] px-6 py-2.5 text-[11px]',
  lg: 'min-h-[48px] px-8 py-3 text-xs',
};

/** Standardized Atelier Vérité CTA button enforcing contrast and 44px touch targets on standard sizes. */
export const AtelierButton: React.FC<AtelierButtonProps> = ({
  variant = 'primary',
  size = 'md',
  className = '',
  type = 'button',
  children,
  ...rest
}) => (
  <button
    type={type}
    className={`inline-flex items-center justify-center gap-2 font-mono uppercase tracking-[0.16em] font-semibold transition-all disabled:opacity-50 disabled:cursor-not-allowed ${buttonVariantMap[variant]} ${buttonSizeMap[size]} ${className}`}
    {...rest}
  >
    {children}
  </button>
);

export interface AtelierInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
}

/** Accessible labeled input field bound to semantic surface and validation border tokens. */
export const AtelierInput: React.FC<AtelierInputProps> = ({
  label,
  error,
  id,
  className = '',
  ...rest
}) => {
  const inputId = id || rest.name;
  return (
    <div className="space-y-1.5 w-full">
      {label && (
        <label
          htmlFor={inputId}
          className="block font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--text-muted)]"
        >
          {label}
        </label>
      )}
      <input
        id={inputId}
        aria-invalid={error ? 'true' : undefined}
        className={`w-full min-h-[44px] px-3.5 py-2.5 text-sm bg-[var(--input-bg)] border border-[var(--border)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)] ${className}`}
        {...rest}
      />
      {error && (
        <p className="text-[11px] text-[var(--status-error)] font-sans">{error}</p>
      )}
    </div>
  );
};

interface AtelierModalProps {
  id: string;
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  maxWidthClass?: string;
  children: React.ReactNode;
}

/** Accessible centered modal dialog registered in the unified ModalContext stack. */
export const AtelierModal: React.FC<AtelierModalProps> = ({
  id,
  isOpen,
  onClose,
  title,
  maxWidthClass = 'max-w-3xl',
  children,
}) => {
  const { overlayZIndex, contentZIndex } = useModal({ id, isOpen, onClose });
  if (!isOpen) return null;

  return (
    <ModalPortal>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title || 'Cửa sổ chi tiết'}
        style={{ zIndex: overlayZIndex }}
        className="fixed inset-0 flex items-center justify-center p-4 sm:p-6"
      >
        <div
          aria-hidden="true"
          onClick={onClose}
          className="fixed inset-0 bg-[var(--bg-overlay)] backdrop-blur-sm"
        />
        <div
          style={{ zIndex: contentZIndex }}
          className={`relative w-full ${maxWidthClass} max-h-[90vh] overflow-y-auto bg-[var(--bg-card)] text-[var(--text-primary)] border border-[var(--border)] shadow-2xl`}
        >
          <div className="sticky top-0 z-10 flex items-center justify-between gap-4 px-6 py-4 bg-[var(--bg-card)] border-b border-[var(--border)]">
            {title ? (
              <h2 className="font-display text-xl sm:text-2xl text-[var(--text-primary)]">
                {title}
              </h2>
            ) : (
              <span />
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng cửa sổ"
              className="min-w-[44px] min-h-[44px] border border-[var(--border)] bg-[var(--bg-alt)] text-[var(--text-primary)] hover:border-[var(--accent)] flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="p-6">{children}</div>
        </div>
      </div>
    </ModalPortal>
  );
};

interface AtelierDrawerProps {
  id: string;
  isOpen: boolean;
  onClose: () => void;
  title: string;
  side?: 'left' | 'right';
  children: React.ReactNode;
}

/** Accessible slide-over drawer integrated with ModalContext escape & focus restoration. */
export const AtelierDrawer: React.FC<AtelierDrawerProps> = ({
  id,
  isOpen,
  onClose,
  title,
  side = 'right',
  children,
}) => {
  const { overlayZIndex, contentZIndex } = useModal({ id, isOpen, onClose });
  if (!isOpen) return null;

  return (
    <ModalPortal>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        style={{ zIndex: overlayZIndex }}
        className={`fixed inset-0 flex ${side === 'left' ? 'justify-start' : 'justify-end'}`}
      >
        <div
          aria-hidden="true"
          onClick={onClose}
          className="fixed inset-0 bg-[var(--bg-overlay)] backdrop-blur-sm"
        />
        <div
          style={{ zIndex: contentZIndex }}
          className="relative w-full max-w-md h-full overflow-y-auto bg-[var(--bg-page)] text-[var(--text-primary)] border-x border-[var(--border)] shadow-2xl flex flex-col"
        >
          <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border)] bg-[var(--bg-card)]">
            <h2 className="font-display text-xl text-[var(--text-primary)]">{title}</h2>
            <button
              type="button"
              onClick={onClose}
              aria-label={`Đóng ${title}`}
              className="min-w-[44px] min-h-[44px] border border-[var(--border)] bg-[var(--bg-alt)] text-[var(--text-primary)] flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex-1 p-6 overflow-y-auto">{children}</div>
        </div>
      </div>
    </ModalPortal>
  );
};

export interface AtelierAccordionItem {
  id: string;
  title: string;
  content: React.ReactNode;
}

/** Accessible accordion built with editorial hairline dividers. */
export const AtelierAccordion: React.FC<{
  items: AtelierAccordionItem[];
  defaultOpenId?: string | null;
}> = ({ items, defaultOpenId = null }) => {
  const [openId, setOpenId] = React.useState<string | null>(defaultOpenId);

  return (
    <div className="divide-y divide-[var(--border)] border-y border-[var(--border)]">
      {items.map((item) => {
        const isOpen = openId === item.id;
        return (
          <div key={item.id} className="py-4">
            <button
              type="button"
              aria-expanded={isOpen}
              onClick={() => setOpenId(isOpen ? null : item.id)}
              className="w-full min-h-[44px] flex items-center justify-between text-left font-mono text-xs uppercase tracking-[0.14em] text-[var(--text-primary)] hover:text-[var(--accent)] transition-colors"
            >
              <span>{item.title}</span>
              <ChevronDown
                className={`w-4 h-4 transition-transform duration-200 ${
                  isOpen ? 'rotate-180 text-[var(--accent)]' : 'text-[var(--text-muted)]'
                }`}
              />
            </button>
            {isOpen && <div className="pt-3">{item.content}</div>}
          </div>
        );
      })}
    </div>
  );
};
