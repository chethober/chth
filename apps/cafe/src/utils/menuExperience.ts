/** Client helpers for public-menu polish: filters memory, notes, table links, shelves. */

export const FILTER_MEMORY_KEY = 'chth_menu_filters_v1';
export const RECENT_ITEMS_KEY = 'chth_menu_recent_items';
export const WAITLIST_KEY = 'chth_menu_waitlist';

export const NOTE_PRESETS = ['Extra hot', 'Less ice', 'To go', 'No sugar', 'Oat milk if you can'] as const;

export type FilterMemory = {
  dietary?: string;
  allergen?: string;
  course?: '' | 'food' | 'drink';
};

export function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function writeJson(key: string, value: unknown) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode */ }
}

export function readFilterMemory(): FilterMemory {
  const saved = readJson<FilterMemory>(FILTER_MEMORY_KEY, {});
  return {
    dietary: typeof saved.dietary === 'string' ? saved.dietary : '',
    allergen: typeof saved.allergen === 'string' ? saved.allergen : '',
    course: saved.course === 'food' || saved.course === 'drink' ? saved.course : ''
  };
}

export function writeFilterMemory(memory: FilterMemory) {
  writeJson(FILTER_MEMORY_KEY, {
    dietary: memory.dietary || '',
    allergen: memory.allergen || '',
    course: memory.course || ''
  });
}

export function pushRecentItem(id: string, limit = 12): string[] {
  const previous = readJson<string[]>(RECENT_ITEMS_KEY, []).filter(value => typeof value === 'string' && value !== id);
  const next = [id, ...previous].slice(0, limit);
  writeJson(RECENT_ITEMS_KEY, next);
  return next;
}

export function readRecentItems(): string[] {
  return readJson<string[]>(RECENT_ITEMS_KEY, []).filter((id): id is string => typeof id === 'string');
}

export function readWaitlist(): string[] {
  return readJson<string[]>(WAITLIST_KEY, []).filter((id): id is string => typeof id === 'string');
}

export function writeWaitlist(ids: string[]) {
  writeJson(WAITLIST_KEY, [...new Set(ids)]);
}

/** `?table=04` → dine-in table number for QR deep-links. */
export function tableFromSearch(search = typeof window === 'undefined' ? '' : window.location.search): string {
  try {
    const value = new URLSearchParams(search).get('table')?.trim() || '';
    return value.slice(0, 40);
  } catch {
    return '';
  }
}

export function formatOptionDelta(delta: number, money: (n: number) => string): string {
  if (!delta) return '';
  return `${delta > 0 ? '+' : '−'}${money(Math.abs(delta))}`;
}

export const DEFAULT_SHOUT_OUT = '';
