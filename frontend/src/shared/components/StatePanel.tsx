import React from 'react';
import { AlertCircle, PackageOpen, RotateCcw } from 'lucide-react';

interface LoadingStateProps {
  label?: string;
  className?: string;
}

/** Unified accessible editorial loading state panel. */
export const LoadingState: React.FC<LoadingStateProps> = ({
  label = 'Đang tải dữ liệu Atelier Vérité...',
  className = '',
}) => (
  <div
    role="status"
    aria-live="polite"
    className={`w-full py-16 px-6 flex flex-col items-center justify-center text-center gap-4 border border-[var(--border)] bg-[var(--bg-card)] ${className}`}
  >
    <div className="w-8 h-8 rounded-full border border-[var(--accent)]/35 border-t-[var(--accent)] animate-spin" />
    <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-[var(--text-muted)]">
      {label}
    </span>
  </div>
);

interface EmptyStateProps {
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
  icon?: React.ReactNode;
  className?: string;
}

/** Unified empty-state panel preserving editorial visual restraint. */
export const EmptyState: React.FC<EmptyStateProps> = ({
  title,
  description,
  actionLabel,
  onAction,
  icon,
  className = '',
}) => (
  <div
    className={`w-full py-16 px-6 flex flex-col items-center justify-center text-center gap-4 border border-dashed border-[var(--border)] bg-[var(--bg-card)] ${className}`}
  >
    <div className="w-12 h-12 rounded-full border border-[var(--border)] bg-[var(--bg-alt)] flex items-center justify-center text-[var(--accent)]">
      {icon || <PackageOpen className="w-5 h-5" />}
    </div>
    <div className="space-y-1.5 max-w-md">
      <h3 className="font-display text-2xl text-[var(--text-primary)]">{title}</h3>
      {description && (
        <p className="text-xs text-[var(--text-muted)] font-sans leading-relaxed">
          {description}
        </p>
      )}
    </div>
    {actionLabel && onAction && (
      <button
        type="button"
        onClick={onAction}
        className="min-h-[44px] px-6 py-2.5 bg-[var(--accent)] text-[var(--accent-contrast)] font-mono text-[11px] uppercase tracking-[0.18em] font-semibold hover:opacity-90 transition-opacity"
      >
        {actionLabel}
      </button>
    )}
  </div>
);

interface ErrorStateProps {
  title?: string;
  message: string;
  retryLabel?: string;
  onRetry?: () => void;
  className?: string;
}

/** Unified error-state panel with retry action and ARIA alert role. */
export const ErrorState: React.FC<ErrorStateProps> = ({
  title = 'Không thể tải dữ liệu',
  message,
  retryLabel = 'Thử lại',
  onRetry,
  className = '',
}) => (
  <div
    role="alert"
    className={`w-full p-6 border border-[var(--status-error)]/40 bg-[var(--bg-card)] text-[var(--text-primary)] flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${className}`}
  >
    <div className="flex items-start gap-3">
      <AlertCircle className="w-5 h-5 text-[var(--status-error)] shrink-0 mt-0.5" />
      <div className="space-y-1">
        <p className="text-sm font-medium text-[var(--text-primary)]">{title}</p>
        <p className="text-xs text-[var(--text-secondary)]">{message}</p>
      </div>
    </div>
    {onRetry && (
      <button
        type="button"
        onClick={onRetry}
        className="min-h-[44px] px-5 py-2 border border-[var(--border)] bg-[var(--bg-alt)] hover:border-[var(--accent)] text-xs font-mono uppercase tracking-[0.14em] inline-flex items-center gap-2 shrink-0"
      >
        <RotateCcw className="w-3.5 h-3.5" />
        <span>{retryLabel}</span>
      </button>
    )}
  </div>
);
