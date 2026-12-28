export const SAVED_ITEMS_KEY = 'chth_menu_saved_items';
export const SAVED_ITEMS_EVENT = 'chth:saved-items';

export function readSavedItemIds(): string[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(SAVED_ITEMS_KEY) || '[]');
    return Array.isArray(saved) ? saved.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

export function writeSavedItemIds(ids: string[]): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(SAVED_ITEMS_KEY, JSON.stringify([...new Set(ids)]));
  } catch { /* private mode */ }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(SAVED_ITEMS_EVENT));
}

export function toggleSavedItemId(id: string, current = readSavedItemIds()): string[] {
  const next = current.includes(id) ? current.filter((item) => item !== id) : [...current, id];
  writeSavedItemIds(next);
  return next;
}

export function subscribeSavedItems(onChange: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = () => onChange();
  window.addEventListener(SAVED_ITEMS_EVENT, handler);
  window.addEventListener('storage', handler);
  return () => {
    window.removeEventListener(SAVED_ITEMS_EVENT, handler);
    window.removeEventListener('storage', handler);
  };
}
