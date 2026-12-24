import {
  parseEnabledModules,
  parseTenantModuleLayout,
  serializeTenantModuleLayout,
} from '../shared/moduleLayout.ts';

export { parseEnabledModules };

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

const CAFE_PUBLIC_SET = new Set<string>(DEFAULT_CAFE_PUBLIC_SECTIONS);
const CAFE_DAILY_SET = new Set<string>(DEFAULT_CAFE_DAILY_TABS);

export function parseCafeModuleConfig(moduleConfigsJson?: string | null): CafeModuleConfig {
  const layout = parseTenantModuleLayout(moduleConfigsJson);
  const publicSections = layout.publicBlocks
    .map((b) => ({ id: b.id === 'cafe.menu' ? 'menu' : b.id, enabled: b.enabled }))
    .filter((b): b is { id: CafePublicSectionId; enabled: boolean } => CAFE_PUBLIC_SET.has(b.id));
  const dailyTabs = layout.dailyTabs
    .filter((t): t is { id: CafeDailyTabId; enabled: boolean } => CAFE_DAILY_SET.has(t.id))
    .map((t) => ({ id: t.id, enabled: t.enabled }));
  return {
    publicSections: publicSections.length > 0 ? publicSections : DEFAULT_CAFE_MODULE_CONFIG.publicSections,
    dailyTabs: dailyTabs.length > 0 ? dailyTabs : DEFAULT_CAFE_MODULE_CONFIG.dailyTabs,
  };
}

export function serializeCafeModuleConfig(
  existingJson: string | null | undefined,
  nextCafe: CafeModuleConfig,
): string {
  const current = parseTenantModuleLayout(existingJson);
  const cafePublicOrder = nextCafe.publicSections.map((s) => ({
    id: s.id === 'menu' ? 'cafe.menu' : s.id,
    enabled: s.enabled,
  }));
  const cafePublicMap = new Map(cafePublicOrder.map((s) => [s.id, s]));
  const cafeDailyMap = new Map(nextCafe.dailyTabs.map((t) => [t.id, t]));

  const nextPublicBlocks = [
    ...cafePublicOrder.map((s) => {
      const existing = current.publicBlocks.find((b) => b.id === s.id);
      return existing ? { ...existing, enabled: s.enabled } : { id: s.id, enabled: s.enabled };
    }),
    ...current.publicBlocks.filter((b) => !cafePublicMap.has(b.id)),
  ];

  const nextDailyTabs = [
    ...nextCafe.dailyTabs.map((t) => {
      const existing = current.dailyTabs.find((d) => d.id === t.id);
      return existing ? { ...existing, enabled: t.enabled } : { id: t.id, enabled: t.enabled };
    }),
    ...current.dailyTabs.filter((d) => !cafeDailyMap.has(d.id as CafeDailyTabId)),
  ];

  return serializeTenantModuleLayout(
    existingJson,
    {
      publicBlocks: nextPublicBlocks,
      dailyTabs: nextDailyTabs,
      verticals: {
        ...current.verticals,
        cafe: nextCafe.publicSections.map((s) => ({ id: s.id, enabled: s.enabled })),
      },
    },
    { mode: 'publish', clearDraft: false },
  );
}
