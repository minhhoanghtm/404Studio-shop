/** Idle threshold shared by the tracker and the admin presence UI. */
export const IDLE_THRESHOLD_SECONDS = 180;

export const getPresenceStatusBadge = (status: string | undefined) => {
  const s = (status || '').toLowerCase();
  if (s === 'active' || s === 'online') {
    return {
      text: 'Hoạt động',
      variant: 'success' as const,
      className: 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30',
      dotClass: 'bg-emerald-400 animate-pulse',
    };
  }
  if (s === 'idle' || s === 'away') {
    return {
      text: 'Treo',
      variant: 'warning' as const,
      className: 'bg-amber-500/10 text-amber-400 border border-amber-500/30',
      dotClass: 'bg-amber-400',
    };
  }
  if (s === 'background') {
    return {
      text: 'Ẩn tab',
      variant: 'purple' as const,
      className: 'bg-purple-500/10 text-purple-400 border border-purple-500/30',
      dotClass: 'bg-purple-400',
    };
  }
  return {
    text: 'Ngoại tuyến',
    variant: 'neutral' as const,
    className: 'bg-white/5 text-platinum-dark border border-white/10',
    dotClass: 'bg-white/40',
  };
};

export function formatDurationSec(seconds: number | undefined): string {
  if (!seconds || seconds <= 0) return 'Dưới 1 giây';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  if (m === 0) return `${s} giây`;
  if (s === 0) return `${m} phút`;
  return `${m} phút ${s} giây`;
}

/** Format elapsed time in Vietnamese for the admin presence view. */
export function formatRelativeTime(dateInput?: string | Date | number | null): string {
  if (!dateInput) return '—';
  const timestamp = typeof dateInput === 'number'
    ? dateInput
    : new Date(dateInput).getTime();

  if (isNaN(timestamp) || timestamp <= 0) return '—';

  const now = Date.now();
  const diffMs = Math.max(0, now - timestamp);
  const diffSec = Math.floor(diffMs / 1000);
  const diffMin = Math.floor(diffSec / 60);
  const diffHours = Math.floor(diffMin / 60);
  const diffDays = Math.floor(diffHours / 24);
  const diffWeeks = Math.floor(diffDays / 7);
  const diffMonths = Math.floor(diffDays / 30);
  const diffYears = Math.floor(diffDays / 365);

  if (diffSec < 45) return 'Vừa xong';
  if (diffMin < 60) return `${diffMin} phút trước`;
  if (diffHours < 24) return `${diffHours} giờ trước`;
  if (diffDays < 7) return `${diffDays} ngày trước`;
  if (diffWeeks < 4) return `${diffWeeks} tuần trước`;
  if (diffMonths < 12) return `${diffMonths} tháng trước`;
  return `${diffYears} năm trước`;
}
