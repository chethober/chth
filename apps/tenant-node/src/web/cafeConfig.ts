import { canonicalModuleId } from '@chth/module-sdk';

export type CafePublicSectionId = 'hero' | 'promos' | 'menu' | 'hours' | 'about' | 'contact' | 'reviews';
export type CafeDailyTabId = 'pos' | 'orders' | 'kds' | 'inbox' | 'tasks' | 'shifts';

export interface CafeModuleConfig {
  publicSections: { id: CafePublicSectionId; enabled: boolean }[];
  dailyTabs: { id: CafeDailyTabId; enabled: boolean }[];
}

export const DEFAULT_CAFE_PUBLIC_SECTIONS: readonly CafePublicSectionId[] = [
  'hero',
  'promos',
  'menu',
  'hours',
  'about',
  'contact',
  'reviews',
];

export const DEFAULT_CAFE_DAILY_TABS: readonly CafeDailyTabId[] = [
  'pos',
  'orders',
  'kds',
  'inbox',
  'tasks',
  'shifts',
];

export const DEFAULT_CAFE_MODULE_CONFIG: CafeModuleConfig = {
  publicSections: DEFAULT_CAFE_PUBLIC_SECTIONS.map((id) => ({ id, enabled: true })),
  dailyTabs: DEFAULT_CAFE_DAILY_TABS.map((id) => ({ id, enabled: true })),
};

function normalizeSectionList<T extends string>(
  raw: unknown,
  defaults: readonly T[],
): { id: T; enabled: boolean }[] {
  const validSet = new Set<string>(defaults);
  const seen = new Set<string>();
  const out: { id: T; enabled: boolean }[] = [];
  if (Array.isArray(raw)) {
    for (const entry of raw) {
      if (typeof entry === 'string' && validSet.has(entry) && !seen.has(entry)) {
        seen.add(entry);
        out.push({ id: entry as T, enabled: true });
      } else if (entry && typeof entry === 'object') {
        const rec = entry as { id?: unknown; enabled?: unknown };
        const id = typeof rec.id === 'string' ? rec.id : '';
        if (validSet.has(id) && !seen.has(id)) {
          seen.add(id);
          out.push({ id: id as T, enabled: rec.enabled !== false });
        }
      }
    }
  }
  for (const id of defaults) {
    if (!seen.has(id)) out.push({ id, enabled: true });
  }
  return out;
}

export function parseCafeModuleConfig(moduleConfigsJson?: string | null): CafeModuleConfig {
  try {
    const parsed = moduleConfigsJson ? JSON.parse(moduleConfigsJson) : {};
    const cafe = parsed && typeof parsed === 'object' ? (parsed as Record<string, any>).cafe : null;
    if (!cafe || typeof cafe !== 'object') {
      return {
        publicSections: DEFAULT_CAFE_PUBLIC_SECTIONS.map((id) => ({ id, enabled: true })),
        dailyTabs: DEFAULT_CAFE_DAILY_TABS.map((id) => ({ id, enabled: true })),
      };
    }
    return {
      publicSections: normalizeSectionList(cafe.publicSections, DEFAULT_CAFE_PUBLIC_SECTIONS),
      dailyTabs: normalizeSectionList(cafe.dailyTabs, DEFAULT_CAFE_DAILY_TABS),
    };
  } catch {
    return {
      publicSections: DEFAULT_CAFE_PUBLIC_SECTIONS.map((id) => ({ id, enabled: true })),
      dailyTabs: DEFAULT_CAFE_DAILY_TABS.map((id) => ({ id, enabled: true })),
    };
  }
}

export function serializeCafeModuleConfig(
  existingJson: string | null | undefined,
  nextCafe: CafeModuleConfig,
): string {
  let base: Record<string, unknown> = {};
  try {
    const parsed = existingJson ? JSON.parse(existingJson) : {};
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      base = { ...(parsed as Record<string, unknown>) };
    }
  } catch {
    base = {};
  }
  base.cafe = {
    publicSections: nextCafe.publicSections,
    dailyTabs: nextCafe.dailyTabs,
  };
  return JSON.stringify(base);
}

export function parseEnabledModules(enabledModulesJson?: string | null): string[] {
  const defaults = ['cafe', 'gym', 'service', 'store'];
  try {
    const parsed = enabledModulesJson ? JSON.parse(enabledModulesJson) : null;
    if (!Array.isArray(parsed)) return defaults;
    const normalized = parsed
      .map((item) => canonicalModuleId(String(item)))
      .filter((id): id is 'cafe' | 'gym' | 'service' | 'store' =>
        id !== null && ['cafe', 'gym', 'service', 'store'].includes(id),
      );
    return normalized.length > 0 ? [...new Set(normalized)] : defaults;
  } catch {
    return defaults;
  }
}
