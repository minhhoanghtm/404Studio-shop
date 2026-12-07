const LOCAL_JOURNAL_BOOKMARKS_KEY = 'atelier_saved_journal_v1';

export function getLocalJournalBookmarks(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(LOCAL_JOURNAL_BOOKMARKS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

export function setLocalJournalBookmarks(ids: string[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(LOCAL_JOURNAL_BOOKMARKS_KEY, JSON.stringify(Array.from(new Set(ids))));
  } catch {
    // Ignore storage quota errors
  }
}

export function toggleLocalJournalBookmark(articleId: string): boolean {
  const current = getLocalJournalBookmarks();
  const exists = current.includes(articleId);
  const next = exists ? current.filter((id) => id !== articleId) : [articleId, ...current];
  setLocalJournalBookmarks(next);
  return !exists;
}
