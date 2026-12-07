import React from 'react';
import { ShieldAlert, ShieldCheck, AlertTriangle, Info, Lock } from 'lucide-react';

export type SecurityNotificationType = 'info' | 'warning' | 'success' | 'error' | 'lockout';

export interface SecurityNotificationProps {
  type: SecurityNotificationType;
  title: string;
  message: string;
  className?: string;
  actionText?: string;
  onAction?: () => void;
}

export const SecurityNotification: React.FC<SecurityNotificationProps> = ({
  type,
  title,
  message,
  className = '',
  actionText,
  onAction,
}) => {
  const getStyles = () => {
    switch (type) {
      case 'success':
        return {
          container: 'bg-[var(--accent-soft)]/70 border-[var(--accent-fresh)] text-[var(--text-primary)]',
          icon: <ShieldCheck className="w-5 h-5 text-[var(--status-success)] shrink-0 mt-0.5" />,
          title: 'text-[var(--text-heading)]',
          action: 'text-[var(--text-heading)]',
        };
      case 'warning':
        return {
          container: 'bg-[var(--status-warning)]/10 border-[var(--status-warning)]/30 text-[var(--text-primary)]',
          icon: <AlertTriangle className="w-5 h-5 text-[var(--status-warning)] shrink-0 mt-0.5" />,
          title: 'text-[var(--status-warning)]',
          action: 'text-[var(--status-warning)]',
        };
      case 'error':
        return {
          container: 'bg-[var(--status-error)]/10 border-[var(--status-error)]/30 text-[var(--text-primary)]',
          icon: <ShieldAlert className="w-5 h-5 text-[var(--status-error)] shrink-0 mt-0.5" />,
          title: 'text-[var(--status-error)]',
          action: 'text-[var(--status-error)]',
        };
      case 'lockout':
        return {
          container: 'bg-[var(--status-error)]/12 border-[var(--status-error)]/40 text-[var(--text-primary)]',
          icon: <Lock className="w-5 h-5 text-[var(--status-error)] shrink-0 mt-0.5" />,
          title: 'text-[var(--status-error)]',
          action: 'text-[var(--status-error)]',
        };
      case 'info':
      default:
        return {
          container: 'bg-[var(--bg-sage-tint)] border-[var(--accent-fresh)]/60 text-[var(--text-primary)]',
          icon: <Info className="w-5 h-5 text-[var(--accent)] shrink-0 mt-0.5" />,
          title: 'text-[var(--text-heading)]',
          action: 'text-[var(--accent)]',
        };
    }
  };

  const current = getStyles();

  return (
    <div
      role="alert"
      className={`p-4 rounded-xl border flex items-start gap-3.5 text-xs leading-relaxed transition-colors ${current.container} ${className}`}
    >
      {current.icon}
      <div className="flex-1 space-y-1 min-w-0 font-sans">
        <h4 className={`font-sans uppercase tracking-wider font-semibold text-xs ${current.title}`}>
          {title}
        </h4>
        <p className="text-[var(--text-secondary)]">{message}</p>
        {actionText && onAction && (
          <div className="pt-2">
            <button
              type="button"
              onClick={onAction}
              className={`text-xs font-semibold underline underline-offset-4 hover:opacity-80 transition-opacity ${current.action}`}
            >
              {actionText}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
