import React, { useEffect, useId, useRef, useState, useCallback } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  ChevronDown,
  Eye,
  EyeOff,
  Loader2,
  X,
} from 'lucide-react';
import { useModal, useFocusTrap, ModalPortal } from '../context/ModalContext';
import { Z_INDEX } from '../config/zIndex';

/* ============================================================================
   1. BUTTON SYSTEM (LIGHT SAGE LUXURY)
   ============================================================================ */

export interface AtelierButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'ghost' | 'destructive';
  size?: 'sm' | 'md' | 'lg' | 'icon';
  loading?: boolean;
  loadingText?: string;
  success?: boolean;
  successText?: string;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

const buttonVariantMap: Record<NonNullable<AtelierButtonProps['variant']>, string> = {
  primary:
    'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] border border-[var(--btn-primary-bg)] hover:bg-[var(--btn-primary-hover)] hover:border-[var(--btn-primary-hover)] shadow-xs',
  secondary:
    'bg-[var(--btn-secondary-bg)] text-[var(--btn-secondary-text)] border border-[var(--color-sage-fresh)]/50 hover:bg-[var(--btn-secondary-hover)] hover:border-[var(--color-sage-fresh)]',
  outline:
    'bg-transparent text-[var(--btn-outline-text)] border border-[var(--btn-outline-border)] hover:bg-[var(--btn-outline-hover-bg)] hover:border-[var(--accent)]',
  ghost:
    'bg-transparent text-[var(--btn-ghost-text)] border border-transparent hover:bg-[var(--btn-ghost-hover-bg)] hover:text-[var(--text-heading)]',
  destructive:
    'bg-[var(--btn-destructive-bg)] text-[var(--btn-destructive-text)] border border-[var(--btn-destructive-bg)] hover:bg-[var(--btn-destructive-hover)] hover:border-[var(--btn-destructive-hover)] shadow-xs',
};

const buttonSizeMap: Record<NonNullable<AtelierButtonProps['size']>, string> = {
  sm: 'min-h-[36px] px-3.5 py-1.5 text-xs rounded-xl',
  md: 'min-h-[42px] max-sm:min-h-[44px] px-5 py-2.5 text-xs rounded-xl',
  lg: 'min-h-[48px] px-7 py-3 text-xs rounded-xl',
  icon: 'min-w-[40px] min-h-[40px] w-10 h-10 max-sm:min-w-[44px] max-sm:min-h-[44px] max-sm:w-11 max-sm:h-11 p-0 rounded-xl',
};

/**
 * Standardized Atelier Vérité CTA button enforcing Light Sage Luxury tokens,
 * WCAG AA contrast, zero layout-shifting hover states, loading/success feedback, and touch-friendly hit targets.
 */
export const AtelierButton = React.forwardRef<HTMLButtonElement, AtelierButtonProps>(
  (
    {
      variant = 'primary',
      size = 'md',
      loading = false,
      loadingText,
      success = false,
      successText,
      leftIcon,
      rightIcon,
      className = '',
      type = 'button',
      disabled,
      children,
      ...rest
    },
    ref
  ) => {
    const isDisabled = Boolean(disabled || loading);

    return (
      <button
        ref={ref}
        type={type}
        disabled={isDisabled}
        aria-busy={loading || undefined}
        data-av-btn=""
        className={`inline-flex items-center justify-center gap-2 font-sans font-semibold tracking-[0.04em] select-none transition-[background-color,border-color,color,box-shadow,transform,opacity] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] ${
          isDisabled
            ? 'opacity-50 cursor-not-allowed pointer-events-none'
            : 'cursor-pointer active:scale-[0.98]'
        } ${buttonVariantMap[variant]} ${buttonSizeMap[size]} ${className}`}
        {...rest}
      >
        {loading ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
            {loadingText ? <span>{loadingText}</span> : children}
          </>
        ) : success ? (
          <>
            <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{successText || children}</span>
          </>
        ) : (
          <>
            {leftIcon && <span className="inline-flex shrink-0" aria-hidden="true">{leftIcon}</span>}
            {children}
            {rightIcon && <span className="inline-flex shrink-0" aria-hidden="true">{rightIcon}</span>}
          </>
        )}
      </button>
    );
  }
);
AtelierButton.displayName = 'AtelierButton';

export interface AtelierIconButtonProps
  extends Omit<AtelierButtonProps, 'size' | 'leftIcon' | 'rightIcon' | 'loadingText' | 'successText'> {
  'aria-label': string;
  variant?: 'ghost' | 'outline' | 'secondary' | 'destructive';
}

/** Accessible Icon Button guaranteeing >=40x40px desktop and >=44x44px mobile touch targets. */
export const AtelierIconButton = React.forwardRef<HTMLButtonElement, AtelierIconButtonProps>(
  ({ variant = 'ghost', title, className = '', children, ...rest }, ref) => (
    <AtelierButton
      ref={ref}
      variant={variant}
      size="icon"
      title={title ?? rest['aria-label']}
      className={className}
      {...rest}
    >
      {children}
    </AtelierButton>
  )
);
AtelierIconButton.displayName = 'AtelierIconButton';

/* ============================================================================
   2. MODAL & DIALOG SYSTEM (LIGHT SAGE LUXURY)
   ============================================================================ */

export type AtelierModalSize = 'sm' | 'md' | 'lg' | 'xl' | 'full';
export type AtelierModalMobileVariant = 'dialog' | 'sheet' | 'fullscreen';

const modalSizeMap: Record<AtelierModalSize, string> = {
  sm: 'max-w-[400px]',
  md: 'max-w-[560px]',
  lg: 'max-w-[720px]',
  xl: 'max-w-[900px]',
  full: 'max-w-[96vw]',
};

export interface AtelierModalProps {
  id: string;
  isOpen: boolean;
  onClose: () => void;
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  headerIcon?: React.ReactNode;
  headerExtra?: React.ReactNode;
  editorialTitle?: boolean;
  size?: AtelierModalSize;
  maxWidthClass?: string;
  mobileVariant?: AtelierModalMobileVariant;
  preventClose?: boolean;
  closeOnBackdrop?: boolean;
  hasUnsavedChanges?: boolean;
  unsavedMessage?: string;
  footer?: React.ReactNode;
  bodyClassName?: string;
  panelClassName?: string;
  role?: 'dialog' | 'alertdialog';
  priority?: number;
  ariaDescribedBy?: string;
  children: React.ReactNode;
}

const MODAL_CLOSE_MS = 160;

function shouldSkipExitAnimation(): boolean {
  if (typeof window === 'undefined') return true;
  if (import.meta.env.MODE === 'test') return true;
  if (typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }
  return false;
}

/**
 * Accessible centered/bottom-sheet modal dialog registered in ModalContext with
 * focus trap, focus restoration, Escape guard, unsaved-changes confirmation, sticky Header/Footer,
 * independent scrolling body, and 220ms/160ms Light Sage Luxury motion.
 */
export const AtelierModal: React.FC<AtelierModalProps> = ({
  id,
  isOpen,
  onClose,
  title,
  subtitle,
  headerIcon,
  headerExtra,
  editorialTitle = false,
  size = 'lg',
  maxWidthClass,
  mobileVariant = 'dialog',
  preventClose = false,
  closeOnBackdrop = true,
  hasUnsavedChanges = false,
  unsavedMessage = 'Bạn có thay đổi chưa được lưu. Bạn có chắc muốn đóng cửa sổ này không?',
  footer,
  bodyClassName = '',
  panelClassName = '',
  role = 'dialog',
  priority = 0,
  ariaDescribedBy,
  children,
}) => {
  const reactId = useId();
  const titleId = `av-modal-title-${reactId}`;
  const subtitleId = `av-modal-subtitle-${reactId}`;
  const panelRef = useRef<HTMLDivElement>(null);

  const [shouldRender, setShouldRender] = useState(isOpen);
  const [isClosing, setIsClosing] = useState(false);
  const [showUnsavedGuard, setShowUnsavedGuard] = useState(false);

  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    if (isOpen) {
      setShouldRender(true);
      setIsClosing(false);
      setShowUnsavedGuard(false);
      return;
    }

    setShowUnsavedGuard(false);
    if (!shouldRender) return;

    if (shouldSkipExitAnimation()) {
      setIsClosing(false);
      setShouldRender(false);
      return;
    }

    setIsClosing(true);
    const timer = window.setTimeout(() => {
      setIsClosing(false);
      setShouldRender(false);
    }, MODAL_CLOSE_MS);

    return () => window.clearTimeout(timer);
  }, [isOpen, shouldRender]);

  const attemptClose = useCallback(() => {
    if (preventClose) return;
    if (hasUnsavedChanges) {
      setShowUnsavedGuard(true);
      return;
    }
    onCloseRef.current();
  }, [preventClose, hasUnsavedChanges]);

  const { overlayZIndex, contentZIndex, isTop } = useModal({
    id,
    isOpen: shouldRender && !isClosing,
    onClose: attemptClose,
    priority,
    preventClose,
  });

  useFocusTrap(panelRef, shouldRender && !isClosing && isTop);

  if (!shouldRender) return null;

  const widthClass = maxWidthClass || modalSizeMap[size] || modalSizeMap.lg;
  const mobileWrapperClass =
    mobileVariant === 'sheet'
      ? 'items-end sm:items-center p-0 sm:p-6'
      : mobileVariant === 'fullscreen'
      ? 'items-stretch sm:items-center p-0 sm:p-6'
      : 'items-center p-3 sm:p-6';

  const mobilePanelClass =
    mobileVariant === 'sheet'
      ? 'av-modal-panel--sheet'
      : mobileVariant === 'fullscreen'
      ? 'av-modal-panel--fullscreen'
      : '';

  return (
    <ModalPortal>
      <div
        style={{ zIndex: overlayZIndex }}
        className={`fixed inset-0 flex justify-center ${mobileWrapperClass} ${
          isClosing ? 'pointer-events-none' : 'pointer-events-auto'
        }`}
      >
        <div
          aria-hidden="true"
          onClick={() => {
            if (!preventClose && closeOnBackdrop) {
              attemptClose();
            }
          }}
          className={`fixed inset-0 av-modal-backdrop ${
            isClosing ? 'av-modal-backdrop--closing' : ''
          }`}
        />

        <div
          ref={panelRef}
          role={role}
          aria-modal="true"
          aria-labelledby={title ? titleId : undefined}
          aria-label={!title ? 'Cửa sổ chi tiết' : undefined}
          aria-describedby={ariaDescribedBy || (subtitle ? subtitleId : undefined)}
          tabIndex={-1}
          style={{ zIndex: contentZIndex }}
          className={`av-modal-panel modal-dialog-viewport relative w-full ${widthClass} ${mobilePanelClass} ${
            isClosing ? 'av-modal-panel--closing' : ''
          } text-[var(--text-primary)] focus:outline-none ${panelClassName}`}
        >
          {/* Sticky Header */}
          <div className="shrink-0 flex items-start justify-between gap-4 px-4 py-4 sm:px-6 sm:py-4.5 bg-[var(--modal-header-bg)] border-b border-[var(--modal-border)]">
            <div className="flex items-start gap-3.5 min-w-0">
              {headerIcon && <div className="shrink-0 mt-0.5">{headerIcon}</div>}
              <div className="min-w-0">
                {title && (
                  <h2
                    id={titleId}
                    className={`${
                      editorialTitle
                        ? 'font-display text-xl sm:text-2xl font-normal tracking-[-0.01em]'
                        : 'font-sans text-base sm:text-lg font-semibold tracking-[-0.01em]'
                    } text-[var(--text-heading)] leading-snug`}
                  >
                    {title}
                  </h2>
                )}
                {subtitle && (
                  <p
                    id={subtitleId}
                    className="mt-0.5 font-sans text-xs text-[var(--text-muted)] leading-relaxed"
                  >
                    {subtitle}
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {headerExtra}
              <AtelierIconButton
                variant="ghost"
                onClick={attemptClose}
                disabled={preventClose}
                aria-label="Đóng cửa sổ"
                className="-mr-1.5 -mt-1 text-[var(--text-muted)] hover:text-[var(--text-heading)]"
              >
                <X className="w-4.5 h-4.5" />
              </AtelierIconButton>
            </div>
          </div>

          {/* Unsaved Changes Inline Confirmation Banner */}
          {showUnsavedGuard && (
            <div
              role="alert"
              className="shrink-0 px-4 py-3 sm:px-6 bg-[var(--bg-alt)] border-b border-[var(--status-warning)]/35 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="flex items-start gap-2.5 text-xs text-[var(--text-primary)]">
                <AlertTriangle className="w-4 h-4 text-[var(--status-warning)] shrink-0 mt-0.5" />
                <span className="leading-relaxed">{unsavedMessage}</span>
              </div>
              <div className="flex items-center gap-2 shrink-0 justify-end">
                <AtelierButton
                  variant="outline"
                  size="sm"
                  onClick={() => setShowUnsavedGuard(false)}
                >
                  Tiếp tục sửa
                </AtelierButton>
                <AtelierButton
                  variant="destructive"
                  size="sm"
                  onClick={() => {
                    setShowUnsavedGuard(false);
                    onCloseRef.current();
                  }}
                >
                  Bỏ thay đổi &amp; Đóng
                </AtelierButton>
              </div>
            </div>
          )}

          {/* Independent Scrolling Body */}
          <div className={`modal-dialog-body p-4 sm:p-6 ${bodyClassName}`}>{children}</div>

          {/* Sticky Footer */}
          {footer && (
            <div className="shrink-0 px-4 py-3.5 sm:px-6 sm:py-4 bg-[var(--modal-footer-bg)] border-t border-[var(--modal-border)] av-safe-bottom">
              {footer}
            </div>
          )}
        </div>
      </div>
    </ModalPortal>
  );
};

/* ============================================================================
   3. CONFIRMATION DIALOG (REPLACES NATIVE window.confirm)
   ============================================================================ */

export interface ConfirmDialogProps {
  id?: string;
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void | Promise<void>;
  title: string;
  description: React.ReactNode;
  confirmText?: string;
  cancelText?: string;
  variant?: 'danger' | 'warning' | 'default';
  isLoading?: boolean;
}

/** Accessible Light Sage Luxury confirmation dialog for delete, revert, and critical actions. */
export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  id = 'atelier-confirm-dialog',
  isOpen,
  onClose,
  onConfirm,
  title,
  description,
  confirmText = 'Xác nhận',
  cancelText = 'Hủy bỏ',
  variant = 'danger',
  isLoading = false,
}) => {
  const descId = useId();
  const isDanger = variant === 'danger';
  const isWarning = variant === 'warning';

  const iconBox = isDanger
    ? 'bg-[var(--status-error)]/10 border-[var(--status-error)]/25 text-[var(--status-error)]'
    : isWarning
    ? 'bg-[var(--status-warning)]/10 border-[var(--status-warning)]/25 text-[var(--status-warning)]'
    : 'bg-[var(--accent-soft)] border-[var(--accent-fresh)]/60 text-[var(--text-heading)]';

  return (
    <AtelierModal
      id={id}
      isOpen={isOpen}
      onClose={onClose}
      role="alertdialog"
      size="sm"
      title={title}
      preventClose={isLoading}
      closeOnBackdrop={!isLoading}
      ariaDescribedBy={descId}
      headerIcon={
        <div className={`w-10 h-10 rounded-xl border flex items-center justify-center ${iconBox}`}>
          <AlertTriangle className="w-5 h-5" aria-hidden="true" />
        </div>
      }
      footer={
        <div className="flex items-center justify-end gap-2.5">
          <AtelierButton
            variant="outline"
            size="md"
            disabled={isLoading}
            onClick={onClose}
          >
            {cancelText}
          </AtelierButton>
          <AtelierButton
            variant={isDanger ? 'destructive' : 'primary'}
            size="md"
            loading={isLoading}
            loadingText="Đang xử lý..."
            onClick={() => void onConfirm()}
          >
            {confirmText}
          </AtelierButton>
        </div>
      }
    >
      <div id={descId} className="text-sm text-[var(--text-secondary)] leading-relaxed font-sans">
        {description}
      </div>
    </AtelierModal>
  );
};

/* ============================================================================
   4. DRAWER SYSTEM
   ============================================================================ */

export interface AtelierDrawerProps {
  id: string;
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  side?: 'left' | 'right';
  size?: 'sm' | 'md' | 'lg';
  preventClose?: boolean;
  footer?: React.ReactNode;
  children: React.ReactNode;
}

const drawerSizeMap: Record<NonNullable<AtelierDrawerProps['size']>, string> = {
  sm: 'max-w-sm',
  md: 'max-w-md',
  lg: 'max-w-xl',
};

/** Accessible slide-over drawer integrated with ModalContext, focus trap, and Ghost close button. */
export const AtelierDrawer: React.FC<AtelierDrawerProps> = ({
  id,
  isOpen,
  onClose,
  title,
  subtitle,
  side = 'right',
  size = 'md',
  preventClose = false,
  footer,
  children,
}) => {
  const titleId = useId();
  const drawerRef = useRef<HTMLDivElement>(null);
  const { overlayZIndex, contentZIndex, isTop } = useModal({
    id,
    isOpen,
    onClose,
    preventClose,
  });

  useFocusTrap(drawerRef, isOpen && isTop);

  if (!isOpen) return null;

  return (
    <ModalPortal>
      <div
        style={{ zIndex: overlayZIndex }}
        className={`fixed inset-0 flex ${side === 'left' ? 'justify-start' : 'justify-end'}`}
      >
        <div
          aria-hidden="true"
          onClick={() => {
            if (!preventClose) onClose();
          }}
          className="fixed inset-0 av-modal-backdrop"
        />
        <div
          ref={drawerRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          tabIndex={-1}
          style={{ zIndex: contentZIndex }}
          className={`av-drawer-panel relative w-full ${drawerSizeMap[size]} h-[100dvh] text-[var(--text-primary)] ${
            side === 'left' ? 'border-r' : 'border-l'
          } flex flex-col focus:outline-none`}
        >
          <div className="shrink-0 flex items-start justify-between gap-3 px-5 py-4 border-b border-[var(--modal-border)] bg-[var(--modal-header-bg)]">
            <div className="min-w-0">
              <h2 id={titleId} className="font-sans text-base sm:text-lg font-semibold text-[var(--text-heading)]">
                {title}
              </h2>
              {subtitle && (
                <p className="text-xs text-[var(--text-muted)] mt-0.5">{subtitle}</p>
              )}
            </div>
            <AtelierIconButton
              variant="ghost"
              onClick={() => {
                if (!preventClose) onClose();
              }}
              disabled={preventClose}
              aria-label={`Đóng ${title}`}
              className="-mr-1.5 -mt-1 text-[var(--text-muted)] hover:text-[var(--text-heading)]"
            >
              <X className="w-4.5 h-4.5" />
            </AtelierIconButton>
          </div>
          <div className="flex-1 min-h-0 p-5 sm:p-6 overflow-y-auto overscroll-contain">{children}</div>
          {footer && (
            <div className="shrink-0 px-5 py-3.5 sm:px-6 border-t border-[var(--modal-border)] bg-[var(--modal-footer-bg)] av-safe-bottom">
              {footer}
            </div>
          )}
        </div>
      </div>
    </ModalPortal>
  );
};

/* ============================================================================
   5. TABS & POPOVER SYSTEM
   ============================================================================ */

export interface AtelierTabItem {
  id: string;
  label: React.ReactNode;
  icon?: React.ReactNode;
  badge?: React.ReactNode;
  disabled?: boolean;
}

export interface AtelierTabsProps {
  tabs: AtelierTabItem[];
  activeTab: string;
  onChange: (id: string) => void;
  variant?: 'underline' | 'pill' | 'admin';
  ariaLabel?: string;
  className?: string;
}

/** Accessible keyboard-navigable Tab bar supporting 165ms crossfade panels. */
export const AtelierTabs: React.FC<AtelierTabsProps> = ({
  tabs,
  activeTab,
  onChange,
  variant = 'pill',
  ariaLabel = 'Điều hướng thẻ',
  className = '',
}) => {
  const handleKeyDown = (e: React.KeyboardEvent, idx: number) => {
    const enabled = tabs.filter((t) => !t.disabled);
    if (enabled.length === 0) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft' || e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      let nextIdx = idx;
      if (e.key === 'ArrowRight') nextIdx = (idx + 1) % tabs.length;
      if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + tabs.length) % tabs.length;
      if (e.key === 'Home') nextIdx = 0;
      if (e.key === 'End') nextIdx = tabs.length - 1;
      const target = tabs[nextIdx];
      if (target && !target.disabled) {
        onChange(target.id);
      }
    }
  };

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`flex items-center gap-2 overflow-x-auto no-scrollbar ${
        variant === 'underline' ? 'border-b border-[var(--border)] gap-4' : ''
      } ${className}`}
    >
      {tabs.map((tab, idx) => {
        const isActive = tab.id === activeTab;
        const tabClass =
          variant === 'admin'
            ? isActive
              ? 'admin-tab-active rounded-xl px-4 py-2.5'
              : 'admin-tab-inactive rounded-xl px-4 py-2.5'
            : variant === 'underline'
            ? `px-1 pb-3 border-b-2 transition-colors duration-150 ${
                isActive
                  ? 'border-[var(--accent)] text-[var(--text-heading)] font-semibold'
                  : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`
            : `px-4 py-2 rounded-xl border transition-colors duration-150 ${
                isActive
                  ? 'bg-[var(--btn-primary-bg)] text-[var(--btn-primary-text)] border-[var(--btn-primary-bg)] font-semibold'
                  : 'bg-[var(--bg-card)] text-[var(--text-secondary)] border-[var(--border)] hover:border-[var(--accent-fresh)] hover:text-[var(--text-heading)]'
              }`;

        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            disabled={tab.disabled}
            data-av-btn=""
            onClick={() => onChange(tab.id)}
            onKeyDown={(e) => handleKeyDown(e, idx)}
            className={`inline-flex items-center gap-2 text-xs font-sans whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${tabClass}`}
          >
            {tab.icon && <span className="inline-flex shrink-0" aria-hidden="true">{tab.icon}</span>}
            <span>{tab.label}</span>
            {tab.badge && <span className="inline-flex shrink-0">{tab.badge}</span>}
          </button>
        );
      })}
    </div>
  );
};

export interface AtelierPopoverProps {
  trigger: (args: {
    isOpen: boolean;
    toggle: () => void;
    triggerProps: {
      onClick: () => void;
      'aria-expanded': boolean;
      'aria-haspopup': 'dialog';
    };
  }) => React.ReactNode;
  children: React.ReactNode | ((close: () => void) => React.ReactNode);
  align?: 'left' | 'right';
  widthClass?: string;
  className?: string;
}

/** Accessible Light Sage Luxury Popover with outside-click and Escape dismiss. */
export const AtelierPopover: React.FC<AtelierPopoverProps> = ({
  trigger,
  children,
  align = 'right',
  widthClass = 'w-72',
  className = '',
}) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const toggle = useCallback(() => setOpen((v) => !v), []);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className={`relative inline-block ${className}`}>
      {trigger({
        isOpen: open,
        toggle,
        triggerProps: {
          onClick: toggle,
          'aria-expanded': open,
          'aria-haspopup': 'dialog',
        },
      })}
      {open && (
        <div
          role="dialog"
          style={{ zIndex: Z_INDEX.dropdown }}
          className={`av-popover-panel absolute top-full mt-2 ${
            align === 'left' ? 'left-0' : 'right-0'
          } ${widthClass} p-4 text-[var(--text-primary)]`}
        >
          {typeof children === 'function' ? children(() => setOpen(false)) : children}
        </div>
      )}
    </div>
  );
};

/* ============================================================================
   6. STANDARDIZED FORM COMPONENTS (LIGHT SAGE LUXURY)
   ============================================================================ */

interface FormFieldBaseProps {
  label?: React.ReactNode;
  error?: string;
  hint?: string;
  requiredMark?: boolean;
  htmlFor?: string;
  errorId?: string;
  hintId?: string;
}

const FieldError: React.FC<{ id?: string; error?: string }> = ({ id, error }) => {
  if (!error) return null;
  return (
    <p
      id={id}
      role="alert"
      className="flex items-start gap-1.5 text-[11px] font-sans text-[var(--status-error)] leading-snug mt-1"
    >
      <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
      <span>{error}</span>
    </p>
  );
};

export interface AtelierInputProps
  extends React.InputHTMLAttributes<HTMLInputElement>,
    Omit<FormFieldBaseProps, 'htmlFor' | 'errorId' | 'hintId'> {
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  wrapperClassName?: string;
}

/** Accessible labeled input field bound to Light Sage Luxury surface, focus ring, and error tokens. */
export const AtelierInput = React.forwardRef<HTMLInputElement, AtelierInputProps>(
  (
    {
      label,
      error,
      hint,
      requiredMark,
      leftIcon,
      rightIcon,
      id,
      className = '',
      wrapperClassName = '',
      ...rest
    },
    ref
  ) => {
    const autoId = useId();
    const inputId = id || rest.name || `av-input-${autoId}`;
    const errorId = `${inputId}-error`;
    const hintId = `${inputId}-hint`;
    const describedBy = [error ? errorId : null, hint ? hintId : null].filter(Boolean).join(' ') || undefined;

    return (
      <div className={`space-y-1.5 w-full ${wrapperClassName}`}>
        {label && (
          <label
            htmlFor={inputId}
            className="block font-sans text-xs font-semibold uppercase tracking-[0.06em] text-[var(--text-secondary)]"
          >
            {label}
            {(requiredMark || rest.required) && (
              <span className="text-[var(--status-error)] ml-1" aria-hidden="true">*</span>
            )}
          </label>
        )}
        <div className="relative flex items-center">
          {leftIcon && (
            <span className="absolute left-3.5 text-[var(--text-muted)] pointer-events-none inline-flex" aria-hidden="true">
              {leftIcon}
            </span>
          )}
          <input
            ref={ref}
            id={inputId}
            aria-invalid={error ? 'true' : undefined}
            aria-describedby={describedBy}
            className={`w-full min-h-[42px] py-2.5 text-sm font-sans bg-[var(--input-bg)] border border-[var(--border)] rounded-xl text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)] transition-[border-color,box-shadow] duration-150 ${
              leftIcon ? 'pl-10' : 'px-3.5'
            } ${rightIcon ? 'pr-11' : 'pr-3.5'} ${
              error ? 'border-[var(--status-error)]' : ''
            } ${className}`}
            {...rest}
          />
          {rightIcon && (
            <span className="absolute right-2.5 inline-flex items-center">{rightIcon}</span>
          )}
        </div>
        {hint && !error && (
          <p id={hintId} className="text-[11px] font-sans text-[var(--text-muted)] leading-snug">
            {hint}
          </p>
        )}
        <FieldError id={errorId} error={error} />
      </div>
    );
  }
);
AtelierInput.displayName = 'AtelierInput';

export type AtelierPasswordInputProps = Omit<AtelierInputProps, 'type' | 'rightIcon'>;

/** Password input with accessible 40x40px show/hide visibility toggle. */
export const AtelierPasswordInput = React.forwardRef<HTMLInputElement, AtelierPasswordInputProps>(
  (props, ref) => {
    const [visible, setVisible] = useState(false);
    return (
      <AtelierInput
        ref={ref}
        type={visible ? 'text' : 'password'}
        rightIcon={
          <button
            type="button"
            onClick={() => setVisible((v) => !v)}
            data-av-btn=""
            aria-label={visible ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
            className="min-w-[36px] min-h-[36px] rounded-lg flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-heading)] hover:bg-[var(--btn-ghost-hover-bg)] transition-colors cursor-pointer"
          >
            {visible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        }
        {...props}
      />
    );
  }
);
AtelierPasswordInput.displayName = 'AtelierPasswordInput';

export interface AtelierSelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface AtelierSelectProps
  extends React.SelectHTMLAttributes<HTMLSelectElement>,
    Omit<FormFieldBaseProps, 'htmlFor' | 'errorId' | 'hintId'> {
  options?: AtelierSelectOption[];
  wrapperClassName?: string;
}

/** Accessible labeled select field styled with Light Sage Luxury tokens. */
export const AtelierSelect = React.forwardRef<HTMLSelectElement, AtelierSelectProps>(
  (
    {
      label,
      error,
      hint,
      requiredMark,
      options,
      id,
      className = '',
      wrapperClassName = '',
      children,
      ...rest
    },
    ref
  ) => {
    const autoId = useId();
    const selectId = id || rest.name || `av-select-${autoId}`;
    const errorId = `${selectId}-error`;
    const hintId = `${selectId}-hint`;
    const describedBy = [error ? errorId : null, hint ? hintId : null].filter(Boolean).join(' ') || undefined;

    return (
      <div className={`space-y-1.5 w-full ${wrapperClassName}`}>
        {label && (
          <label
            htmlFor={selectId}
            className="block font-sans text-xs font-semibold uppercase tracking-[0.06em] text-[var(--text-secondary)]"
          >
            {label}
            {(requiredMark || rest.required) && (
              <span className="text-[var(--status-error)] ml-1" aria-hidden="true">*</span>
            )}
          </label>
        )}
        <div className="relative">
          <select
            ref={ref}
            id={selectId}
            aria-invalid={error ? 'true' : undefined}
            aria-describedby={describedBy}
            className={`w-full min-h-[42px] px-3.5 pr-9 py-2.5 text-sm font-sans bg-[var(--input-bg)] border border-[var(--border)] rounded-xl text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)] appearance-none transition-[border-color,box-shadow] duration-150 ${
              error ? 'border-[var(--status-error)]' : ''
            } ${className}`}
            {...rest}
          >
            {options
              ? options.map((opt) => (
                  <option key={opt.value} value={opt.value} disabled={opt.disabled}>
                    {opt.label}
                  </option>
                ))
              : children}
          </select>
          <ChevronDown
            className="w-4 h-4 text-[var(--text-muted)] pointer-events-none absolute right-3 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
        </div>
        {hint && !error && (
          <p id={hintId} className="text-[11px] font-sans text-[var(--text-muted)] leading-snug">
            {hint}
          </p>
        )}
        <FieldError id={errorId} error={error} />
      </div>
    );
  }
);
AtelierSelect.displayName = 'AtelierSelect';

export interface AtelierTextareaProps
  extends React.TextareaHTMLAttributes<HTMLTextAreaElement>,
    Omit<FormFieldBaseProps, 'htmlFor' | 'errorId' | 'hintId'> {
  showCount?: boolean;
  wrapperClassName?: string;
}

/** Accessible labeled textarea bound to Light Sage Luxury tokens with optional character counter. */
export const AtelierTextarea = React.forwardRef<HTMLTextAreaElement, AtelierTextareaProps>(
  (
    {
      label,
      error,
      hint,
      requiredMark,
      showCount = false,
      id,
      className = '',
      wrapperClassName = '',
      value,
      maxLength,
      ...rest
    },
    ref
  ) => {
    const autoId = useId();
    const areaId = id || rest.name || `av-textarea-${autoId}`;
    const errorId = `${areaId}-error`;
    const hintId = `${areaId}-hint`;
    const describedBy = [error ? errorId : null, hint ? hintId : null].filter(Boolean).join(' ') || undefined;
    const len = typeof value === 'string' ? value.length : 0;

    return (
      <div className={`space-y-1.5 w-full ${wrapperClassName}`}>
        {(label || (showCount && maxLength)) && (
          <div className="flex items-center justify-between gap-2">
            {label ? (
              <label
                htmlFor={areaId}
                className="block font-sans text-xs font-semibold uppercase tracking-[0.06em] text-[var(--text-secondary)]"
              >
                {label}
                {(requiredMark || rest.required) && (
                  <span className="text-[var(--status-error)] ml-1" aria-hidden="true">*</span>
                )}
              </label>
            ) : (
              <span />
            )}
            {showCount && maxLength && (
              <span className="text-[11px] font-mono av-num-tabular text-[var(--text-muted)]">
                {len}/{maxLength}
              </span>
            )}
          </div>
        )}
        <textarea
          ref={ref}
          id={areaId}
          value={value}
          maxLength={maxLength}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={describedBy}
          className={`w-full px-3.5 py-2.5 text-sm font-sans bg-[var(--input-bg)] border border-[var(--border)] rounded-xl text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)] transition-[border-color,box-shadow] duration-150 leading-relaxed ${
            error ? 'border-[var(--status-error)]' : ''
          } ${className}`}
          {...rest}
        />
        {hint && !error && (
          <p id={hintId} className="text-[11px] font-sans text-[var(--text-muted)] leading-snug">
            {hint}
          </p>
        )}
        <FieldError id={errorId} error={error} />
      </div>
    );
  }
);
AtelierTextarea.displayName = 'AtelierTextarea';

export interface AtelierCheckboxProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label: React.ReactNode;
  description?: string;
  error?: string;
}

/** Accessible Light Sage Luxury checkbox control with clear label and non-color error display. */
export const AtelierCheckbox = React.forwardRef<HTMLInputElement, AtelierCheckboxProps>(
  ({ label, description, error, id, className = '', ...rest }, ref) => {
    const autoId = useId();
    const boxId = id || `av-checkbox-${autoId}`;
    const errorId = `${boxId}-error`;
    return (
      <div className="space-y-1">
        <label
          htmlFor={boxId}
          className={`flex items-start gap-3 cursor-pointer select-none ${
            rest.disabled ? 'opacity-50 cursor-not-allowed' : ''
          } ${className}`}
        >
          <input
            ref={ref}
            id={boxId}
            type="checkbox"
            aria-invalid={error ? 'true' : undefined}
            aria-describedby={error ? errorId : undefined}
            className="mt-0.5 w-4 h-4 rounded border-[var(--border)] accent-[var(--accent)] cursor-pointer shrink-0"
            {...rest}
          />
          <span className="text-xs font-sans text-[var(--text-primary)] leading-relaxed">
            <span className="font-medium block">{label}</span>
            {description && (
              <span className="text-[11px] text-[var(--text-muted)] block mt-0.5">{description}</span>
            )}
          </span>
        </label>
        <FieldError id={errorId} error={error} />
      </div>
    );
  }
);
AtelierCheckbox.displayName = 'AtelierCheckbox';

export interface AtelierSwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: React.ReactNode;
  description?: string;
  disabled?: boolean;
  ariaLabel?: string;
  id?: string;
  className?: string;
}

/** Accessible Light Sage Luxury toggle switch. */
export const AtelierSwitch: React.FC<AtelierSwitchProps> = ({
  checked,
  onChange,
  label,
  description,
  disabled = false,
  ariaLabel,
  id,
  className = '',
}) => {
  const autoId = useId();
  const switchId = id || `av-switch-${autoId}`;

  const toggleBtn = (
    <button
      id={switchId}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel || (typeof label === 'string' ? label : 'Chuyển trạng thái')}
      disabled={disabled}
      data-av-btn=""
      onClick={() => {
        if (!disabled) onChange(!checked);
      }}
      className={`relative inline-flex items-center w-11 h-6 rounded-full border transition-colors duration-150 shrink-0 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
        checked
          ? 'bg-[var(--btn-primary-bg)] border-[var(--btn-primary-bg)]'
          : 'bg-[var(--bg-alt)] border-[var(--color-sage-fresh)]'
      }`}
    >
      <span
        className={`inline-block w-4.5 h-4.5 rounded-full bg-white shadow-sm transition-transform duration-150 ${
          checked ? 'translate-x-[22px]' : 'translate-x-[2px]'
        }`}
      />
    </button>
  );

  if (!label && !description) return toggleBtn;

  return (
    <div className={`flex items-center justify-between gap-4 ${className}`}>
      <label htmlFor={switchId} className="cursor-pointer select-none flex-1">
        {label && <span className="block text-xs font-semibold text-[var(--text-primary)]">{label}</span>}
        {description && <span className="block text-[11px] text-[var(--text-muted)] mt-0.5">{description}</span>}
      </label>
      {toggleBtn}
    </div>
  );
};

export interface AtelierRadioOption {
  value: string;
  label: React.ReactNode;
  description?: string;
  disabled?: boolean;
}

export interface AtelierRadioGroupProps {
  name: string;
  label?: React.ReactNode;
  value: string;
  onChange: (value: string) => void;
  options: AtelierRadioOption[];
  error?: string;
  layout?: 'vertical' | 'grid';
}

/** Accessible Light Sage Luxury radio group with card-like options. */
export const AtelierRadioGroup: React.FC<AtelierRadioGroupProps> = ({
  name,
  label,
  value,
  onChange,
  options,
  error,
  layout = 'vertical',
}) => {
  const errorId = useId();
  return (
    <fieldset className="space-y-2" aria-describedby={error ? errorId : undefined}>
      {label && (
        <legend className="font-sans text-xs font-semibold uppercase tracking-[0.06em] text-[var(--text-secondary)]">
          {label}
        </legend>
      )}
      <div className={layout === 'grid' ? 'grid grid-cols-1 sm:grid-cols-2 gap-2.5' : 'space-y-2'}>
        {options.map((opt) => {
          const isSelected = opt.value === value;
          return (
            <label
              key={opt.value}
              className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition-colors duration-150 ${
                opt.disabled ? 'opacity-50 cursor-not-allowed' : ''
              } ${
                isSelected
                  ? 'border-[var(--accent)] bg-[var(--bg-sage-tint)] text-[var(--text-heading)]'
                  : 'border-[var(--border)] bg-[var(--bg-card)] text-[var(--text-primary)] hover:border-[var(--accent-fresh)]'
              }`}
            >
              <input
                type="radio"
                name={name}
                value={opt.value}
                checked={isSelected}
                disabled={opt.disabled}
                onChange={() => onChange(opt.value)}
                className="mt-0.5 w-4 h-4 accent-[var(--accent)] shrink-0 cursor-pointer"
              />
              <span className="text-xs font-sans leading-relaxed">
                <span className="font-semibold block">{opt.label}</span>
                {opt.description && (
                  <span className="text-[11px] text-[var(--text-muted)] block mt-0.5">{opt.description}</span>
                )}
              </span>
            </label>
          );
        })}
      </div>
      <FieldError id={errorId} error={error} />
    </fieldset>
  );
};

/* ============================================================================
   7. EDITORIAL ACCORDION
   ============================================================================ */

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
              className="w-full min-h-[44px] flex items-center justify-between text-left font-sans font-semibold text-xs uppercase tracking-[0.08em] text-[var(--text-primary)] hover:text-[var(--accent)] transition-colors"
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
