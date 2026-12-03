export const PREFERRED_VOUCHER_STORAGE_KEY = 'atelier_preferred_voucher_v1';
export const PREFERRED_VOUCHER_EVENT = 'atelier-preferred-voucher-change';
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

interface PreferredVoucherRecord {
  code: string;
  source: 'copied' | 'saved';
  updatedAt: number;
}

export function rememberPreferredVoucherCode(
  code: string,
  source: 'copied' | 'saved' = 'copied'
): void {
  if (typeof window === 'undefined') return;
  const clean = String(code || '').trim().toUpperCase();
  if (!clean) return;
  try {
    const payload: PreferredVoucherRecord = {
      code: clean,
      source,
      updatedAt: Date.now(),
    };
    localStorage.setItem(PREFERRED_VOUCHER_STORAGE_KEY, JSON.stringify(payload));
    window.dispatchEvent(
      new CustomEvent(PREFERRED_VOUCHER_EVENT, { detail: payload })
    );
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function getPreferredVoucherCode(): string {
  if (typeof window === 'undefined') return '';
  try {
    const raw = localStorage.getItem(PREFERRED_VOUCHER_STORAGE_KEY);
    if (!raw) return '';
    const parsed = JSON.parse(raw) as Partial<PreferredVoucherRecord>;
    if (!parsed?.code || typeof parsed.code !== 'string') return '';
    if (parsed.updatedAt && Date.now() - parsed.updatedAt > MAX_AGE_MS) {
      localStorage.removeItem(PREFERRED_VOUCHER_STORAGE_KEY);
      return '';
    }
    return parsed.code.trim().toUpperCase();
  } catch {
    return '';
  }
}

export function clearPreferredVoucherCode(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(PREFERRED_VOUCHER_STORAGE_KEY);
    window.dispatchEvent(
      new CustomEvent(PREFERRED_VOUCHER_EVENT, { detail: null })
    );
  } catch {
    // Ignore storage errors
  }
}
