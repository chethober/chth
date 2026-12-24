import {
  CORE_DAILY_BLOCKS,
  CORE_PUBLIC_BLOCKS,
  canonicalModuleId,
  validateBlockSettings,
  type LocalizedText,
  type ModuleBlockDefinition,
  type VerticalId,
} from '@chth/module-sdk';

export const ALL_MODULES = ['cafe', 'gym', 'service', 'store'] as const;
export type VerticalModuleId = VerticalId;

export type VerticalSectionDef = {
  id: string;
  label: LocalizedText;
};

export const VERTICAL_PAGE_SECTIONS: Readonly<Record<VerticalModuleId, readonly VerticalSectionDef[]>> = {
  cafe: [
    { id: 'hero', label: { fa: 'معرفی و سرصفحه', en: 'Hero & status' } },
    { id: 'promos', label: { fa: 'تخفیف‌ها و پیشنهادها', en: 'Promotions' } },
    { id: 'menu', label: { fa: 'منوی کافه', en: 'Cafe menu' } },
    { id: 'hours', label: { fa: 'ساعات کاری', en: 'Opening hours' } },
    { id: 'about', label: { fa: 'درباره ما', en: 'About' } },
    { id: 'contact', label: { fa: 'تماس و نشانی', en: 'Contact' } },
    { id: 'reviews', label: { fa: 'نظرات مشتریان', en: 'Guest reviews' } },
  ],
  gym: [
    { id: 'hero', label: { fa: 'معرفی باشگاه', en: 'Hero' } },
    { id: 'plans', label: { fa: 'طرح‌های عضویت', en: 'Membership plans' } },
    { id: 'programs', label: { fa: 'برنامه‌های عمومی', en: 'Public programs' } },
    { id: 'timetable', label: { fa: 'برنامه هفتگی کلاس‌ها', en: 'Class timetable' } },
    { id: 'bmi', label: { fa: 'محاسبه‌گر BMI', en: 'BMI calculator' } },
    { id: 'notices', label: { fa: 'اطلاعیه‌های تجهیزات', en: 'Equipment notices' } },
  ],
  store: [
    { id: 'hero', label: { fa: 'معرفی فروشگاه', en: 'Hero' } },
    { id: 'catalog', label: { fa: 'فهرست کالاها', en: 'Product catalog' } },
    { id: 'tracking', label: { fa: 'پیگیری سفارش', en: 'Order tracking' } },
  ],
  service: [
    { id: 'hero', label: { fa: 'معرفی نوبت‌دهی', en: 'Hero' } },
    { id: 'booking', label: { fa: 'رزرو نوبت', en: 'Appointment booking' } },
    { id: 'classes', label: { fa: 'کلاس‌های گروهی', en: 'Group classes' } },
  ],
};

/** Lightweight vertical block metadata (matches modules/<id>/src/index.ts without importing Worker routes). */
const VERTICAL_PUBLIC_BLOCKS: readonly ModuleBlockDefinition[] = [
  {
    id: 'cafe.menu',
    owner: 'cafe',
    surface: 'public',
    title: { fa: 'منوی کافه', en: 'Cafe menu' },
    description: { fa: 'دسته‌بندی‌ها و آیتم‌های منوی کافه.', en: 'Cafe menu categories and photo-first items.' },
    defaultOrder: 40,
    defaultEnabled: true,
    settingsSchema: [
      { type: 'string', name: 'heading', label: { fa: 'عنوان بخش', en: 'Section heading' } },
      { type: 'number', name: 'maxItems', label: { fa: 'حداکثر آیتم در صفحه اصلی', en: 'Max items on home' }, min: 1, max: 60, default: 12 },
      { type: 'boolean', name: 'showCategories', label: { fa: 'نمایش نوار دسته‌بندی', en: 'Show category rail' }, default: true },
    ],
  },
  {
    id: 'gym.overview',
    owner: 'gym',
    surface: 'public',
    title: { fa: 'نمای باشگاه', en: 'Gym overview' },
    description: { fa: 'طرح‌های عضویت، برنامه‌ها، برنامه هفتگی کلاس‌ها و BMI.', en: 'Membership plans, public programs, class timetable, and BMI calculator.' },
    defaultOrder: 50,
    defaultEnabled: true,
    settingsSchema: [
      { type: 'string', name: 'heading', label: { fa: 'عنوان بخش', en: 'Section heading' } },
      { type: 'boolean', name: 'showBmi', label: { fa: 'نمایش محاسبه‌گر BMI', en: 'Show BMI calculator' }, default: true },
    ],
  },
  {
    id: 'store.catalog',
    owner: 'store',
    surface: 'public',
    title: { fa: 'محصولات فروشگاه', en: 'Store catalog' },
    description: { fa: 'کالاهای فیزیکی فروشگاه با دکمه افزودن به سبد.', en: 'Physical storefront products with quick add to cart.' },
    defaultOrder: 60,
    defaultEnabled: true,
    settingsSchema: [
      { type: 'string', name: 'heading', label: { fa: 'عنوان بخش', en: 'Section heading' } },
      { type: 'number', name: 'maxItems', label: { fa: 'حداکثر کالا در صفحه اصلی', en: 'Max products on home' }, min: 1, max: 60, default: 12 },
    ],
  },
  {
    id: 'service.booking',
    owner: 'service',
    surface: 'public',
    title: { fa: 'رزرو نوبت', en: 'Online booking' },
    description: { fa: 'انتخاب خدمت، متخصص و زمان ۲۴ ساعته در تقویم جلالی.', en: 'Book services, specialists, and 24-hour Jalali slots.' },
    defaultOrder: 70,
    defaultEnabled: true,
    settingsSchema: [
      { type: 'string', name: 'heading', label: { fa: 'عنوان بخش', en: 'Section heading' } },
      {
        type: 'select',
        name: 'defaultMode',
        label: { fa: 'نمای پیش‌فرض', en: 'Default mode' },
        options: [
          { value: 'appointments', label: { fa: 'نوبت‌ها', en: 'Appointments' } },
          { value: 'classes', label: { fa: 'کلاس‌ها', en: 'Classes' } },
        ],
        default: 'appointments',
      },
    ],
  },
];

const VERTICAL_DAILY_BLOCKS: readonly ModuleBlockDefinition[] = [
  {
    id: 'kds',
    owner: 'cafe',
    surface: 'desk',
    title: { fa: 'صف آشپزخانه (KDS)', en: 'Kitchen KDS' },
    description: { fa: 'مدیریت تیکت‌های بار و آشپزخانه و وضعیت ۸۶.', en: 'Bar/kitchen ticket queue and 86 controls.' },
    defaultOrder: 30,
    defaultEnabled: true,
    permissions: ['cafe'],
    settingsSchema: [],
  },
  {
    id: 'gym',
    owner: 'gym',
    surface: 'desk',
    title: { fa: 'پذیرش باشگاه', en: 'Gym Check-in' },
    description: { fa: 'ثبت ورود و خروج اعضا، ظرفیت سالن و کلاس‌ها.', en: 'Member check-in/out, live capacity, and classes.' },
    defaultOrder: 40,
    defaultEnabled: true,
    permissions: ['gym'],
    settingsSchema: [],
  },
  {
    id: 'book',
    owner: 'service',
    surface: 'desk',
    title: { fa: 'نوبت‌ها', en: 'Bookings' },
    description: { fa: 'خط زمان روزانه و هفتگی نوبت‌ها.', en: 'Daily and weekly appointment timeline.' },
    defaultOrder: 50,
    defaultEnabled: true,
    permissions: ['service', 'book'],
    settingsSchema: [],
  },
  {
    id: 'store',
    owner: 'store',
    surface: 'desk',
    title: { fa: 'آماده‌سازی و ارسال', en: 'Fulfillment' },
    description: { fa: 'بسته‌بندی، ثبت کد رهگیری و ارسال مرسوله‌ها.', en: 'Pick, pack, and ship storefront orders.' },
    defaultOrder: 60,
    defaultEnabled: true,
    permissions: ['store'],
    settingsSchema: [],
  },
];

const byDefaultOrder = (a: ModuleBlockDefinition, b: ModuleBlockDefinition) =>
  a.defaultOrder - b.defaultOrder || a.id.localeCompare(b.id);

export const PUBLIC_BLOCK_REGISTRY: readonly ModuleBlockDefinition[] = [
  ...CORE_PUBLIC_BLOCKS,
  ...VERTICAL_PUBLIC_BLOCKS,
].sort(byDefaultOrder);

export const DAILY_TAB_REGISTRY: readonly ModuleBlockDefinition[] = [
  ...CORE_DAILY_BLOCKS,
  ...VERTICAL_DAILY_BLOCKS,
].sort(byDefaultOrder);

export const PUBLIC_BLOCK_MAP = new Map(PUBLIC_BLOCK_REGISTRY.map((b) => [b.id, b]));
export const DAILY_TAB_MAP = new Map(DAILY_TAB_REGISTRY.map((b) => [b.id, b]));

export type DailyTabId = 'pos' | 'orders' | 'kds' | 'gym' | 'book' | 'store' | 'inbox' | 'tasks' | 'shifts';

export interface MultiModulePreset {
  id: 'cafe_store' | 'gym_classes' | 'all_modules';
  label: LocalizedText;
  modules: readonly VerticalModuleId[];
}

export const MULTI_MODULE_PRESETS: readonly MultiModulePreset[] = [
  {
    id: 'cafe_store',
    label: { fa: 'کافه + فروشگاه', en: 'Café + Store' },
    modules: ['cafe', 'store'],
  },
  {
    id: 'gym_classes',
    label: { fa: 'باشگاه + رزرو کلاس', en: 'Gym + Classes' },
    modules: ['gym', 'service'],
  },
  {
    id: 'all_modules',
    label: { fa: 'همه ماژول‌ها', en: 'All modules' },
    modules: ['cafe', 'gym', 'service', 'store'],
  },
];

export interface TenantBlockInstance {
  id: string;
  enabled: boolean;
  settings?: Record<string, unknown>;
}

export interface TenantSectionInstance {
  id: string;
  enabled: boolean;
}

export interface TenantModuleLayout {
  publicBlocks: TenantBlockInstance[];
  dailyTabs: TenantBlockInstance[];
  verticals: Record<VerticalModuleId, TenantSectionInstance[]>;
}

export function createDefaultTenantModuleLayout(): TenantModuleLayout {
  return {
    publicBlocks: PUBLIC_BLOCK_REGISTRY.map((b) => ({ id: b.id, enabled: b.defaultEnabled })),
    dailyTabs: DAILY_TAB_REGISTRY.map((t) => ({ id: t.id, enabled: t.defaultEnabled })),
    verticals: {
      cafe: VERTICAL_PAGE_SECTIONS.cafe.map((s) => ({ id: s.id, enabled: true })),
      gym: VERTICAL_PAGE_SECTIONS.gym.map((s) => ({ id: s.id, enabled: true })),
      store: VERTICAL_PAGE_SECTIONS.store.map((s) => ({ id: s.id, enabled: true })),
      service: VERTICAL_PAGE_SECTIONS.service.map((s) => ({ id: s.id, enabled: true })),
    },
  };
}

export const DEFAULT_TENANT_MODULE_LAYOUT: TenantModuleLayout = createDefaultTenantModuleLayout();

function normalizeBlockList(
  raw: unknown,
  registry: readonly ModuleBlockDefinition[],
  aliases: Record<string, string> = {},
): TenantBlockInstance[] {
  const validMap = new Map(registry.map((b) => [b.id, b]));
  const seen = new Set<string>();
  const out: TenantBlockInstance[] = [];

  if (Array.isArray(raw)) {
    for (const entry of raw) {
      let id = '';
      let enabled = true;
      let settings: Record<string, unknown> | undefined;

      if (typeof entry === 'string') {
        id = aliases[entry] ?? entry;
      } else if (entry && typeof entry === 'object' && !Array.isArray(entry)) {
        const rec = entry as { id?: unknown; enabled?: unknown; settings?: unknown };
        const rawId = typeof rec.id === 'string' ? rec.id : '';
        id = aliases[rawId] ?? rawId;
        enabled = rec.enabled !== false;
        if (rec.settings && typeof rec.settings === 'object' && !Array.isArray(rec.settings)) {
          settings = { ...(rec.settings as Record<string, unknown>) };
        }
      }

      const def = validMap.get(id);
      if (!def || seen.has(id)) continue;
      seen.add(id);
      const item: TenantBlockInstance = { id, enabled };
      if (settings && Object.keys(settings).length > 0) {
        const check = validateBlockSettings(def.settingsSchema, settings);
        if (check.ok && Object.keys(check.value).length > 0) {
          item.settings = check.value;
        }
      }
      out.push(item);
    }
  }

  for (const def of registry) {
    if (!seen.has(def.id)) {
      out.push({ id: def.id, enabled: def.defaultEnabled });
    }
  }
  return out;
}

function normalizeVerticalSections(raw: unknown, defs: readonly VerticalSectionDef[]): TenantSectionInstance[] {
  const valid = new Set(defs.map((d) => d.id));
  const seen = new Set<string>();
  const out: TenantSectionInstance[] = [];

  if (Array.isArray(raw)) {
    for (const entry of raw) {
      let id = '';
      let enabled = true;
      if (typeof entry === 'string') {
        id = entry;
      } else if (entry && typeof entry === 'object' && !Array.isArray(entry)) {
        const rec = entry as { id?: unknown; enabled?: unknown };
        id = typeof rec.id === 'string' ? rec.id : '';
        enabled = rec.enabled !== false;
      }
      if (!valid.has(id) || seen.has(id)) continue;
      seen.add(id);
      out.push({ id, enabled });
    }
  }

  for (const d of defs) {
    if (!seen.has(d.id)) {
      out.push({ id: d.id, enabled: true });
    }
  }
  return out;
}

function safeParseJsonObject(raw?: string | null): Record<string, unknown> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

export function parseEnabledModules(enabledModulesJson?: string | null): VerticalModuleId[] {
  try {
    const parsed = enabledModulesJson ? JSON.parse(enabledModulesJson) : null;
    if (!Array.isArray(parsed)) return [...ALL_MODULES];
    const normalized = parsed
      .map((item) => canonicalModuleId(String(item)))
      .filter((id): id is VerticalModuleId => id !== null && ALL_MODULES.includes(id));
    return normalized.length > 0 ? [...new Set(normalized)] : [...ALL_MODULES];
  } catch {
    return [...ALL_MODULES];
  }
}

function parseLayoutObject(raw: unknown): TenantModuleLayout {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return createDefaultTenantModuleLayout();
  }
  const obj = raw as Record<string, unknown>;
  const rawVerticals =
    obj.verticals && typeof obj.verticals === 'object' && !Array.isArray(obj.verticals)
      ? (obj.verticals as Record<string, unknown>)
      : {};
  return {
    publicBlocks: normalizeBlockList(obj.publicBlocks, PUBLIC_BLOCK_REGISTRY, { menu: 'cafe.menu' }),
    dailyTabs: normalizeBlockList(obj.dailyTabs, DAILY_TAB_REGISTRY),
    verticals: {
      cafe: normalizeVerticalSections(rawVerticals.cafe, VERTICAL_PAGE_SECTIONS.cafe),
      gym: normalizeVerticalSections(rawVerticals.gym, VERTICAL_PAGE_SECTIONS.gym),
      store: normalizeVerticalSections(rawVerticals.store, VERTICAL_PAGE_SECTIONS.store),
      service: normalizeVerticalSections(rawVerticals.service, VERTICAL_PAGE_SECTIONS.service),
    },
  };
}

export function parseTenantModuleLayout(moduleConfigsJson?: string | null): TenantModuleLayout {
  const parsed = safeParseJsonObject(moduleConfigsJson);
  if (parsed.layout && typeof parsed.layout === 'object' && !Array.isArray(parsed.layout)) {
    return parseLayoutObject(parsed.layout);
  }
  // Migrate legacy PR #35 cafe-scoped config seamlessly.
  const legacyCafe = parsed.cafe;
  if (legacyCafe && typeof legacyCafe === 'object' && !Array.isArray(legacyCafe)) {
    const cafeObj = legacyCafe as { publicSections?: unknown; dailyTabs?: unknown };
    const publicBlocks = normalizeBlockList(cafeObj.publicSections, PUBLIC_BLOCK_REGISTRY, { menu: 'cafe.menu' });
    const dailyTabs = normalizeBlockList(cafeObj.dailyTabs, DAILY_TAB_REGISTRY);
    return {
      publicBlocks,
      dailyTabs,
      verticals: {
        cafe: normalizeVerticalSections(cafeObj.publicSections, VERTICAL_PAGE_SECTIONS.cafe),
        gym: VERTICAL_PAGE_SECTIONS.gym.map((s) => ({ id: s.id, enabled: true })),
        store: VERTICAL_PAGE_SECTIONS.store.map((s) => ({ id: s.id, enabled: true })),
        service: VERTICAL_PAGE_SECTIONS.service.map((s) => ({ id: s.id, enabled: true })),
      },
    };
  }
  return createDefaultTenantModuleLayout();
}

export function parseDraftModuleLayout(
  moduleConfigsJson?: string | null,
): { layout: TenantModuleLayout; enabledModules: VerticalModuleId[] | null } | null {
  const parsed = safeParseJsonObject(moduleConfigsJson);
  if (!parsed.draftLayout || typeof parsed.draftLayout !== 'object' || Array.isArray(parsed.draftLayout)) {
    return null;
  }
  let enabledModules: VerticalModuleId[] | null = null;
  if (Array.isArray(parsed.draftEnabledModules)) {
    const normalized = parsed.draftEnabledModules
      .map((item) => canonicalModuleId(String(item)))
      .filter((id): id is VerticalModuleId => id !== null && ALL_MODULES.includes(id));
    if (normalized.length > 0) {
      enabledModules = [...new Set(normalized)];
    }
  }
  return {
    layout: parseLayoutObject(parsed.draftLayout),
    enabledModules,
  };
}

const LEGACY_CAFE_PUBLIC_IDS = new Set(['hero', 'promos', 'menu', 'hours', 'about', 'contact', 'reviews']);
const LEGACY_CAFE_DAILY_IDS = new Set(['pos', 'orders', 'kds', 'inbox', 'tasks', 'shifts']);

function syncLegacyCafeSlice(layout: TenantModuleLayout) {
  const publicSections = layout.publicBlocks
    .map((b) => ({ id: b.id === 'cafe.menu' ? 'menu' : b.id, enabled: b.enabled }))
    .filter((b) => LEGACY_CAFE_PUBLIC_IDS.has(b.id));
  const dailyTabs = layout.dailyTabs
    .filter((t) => LEGACY_CAFE_DAILY_IDS.has(t.id))
    .map((t) => ({ id: t.id, enabled: t.enabled }));
  return { publicSections, dailyTabs };
}

export function serializeTenantModuleLayout(
  existingJson: string | null | undefined,
  nextLayout: TenantModuleLayout,
  options: {
    mode?: 'draft' | 'publish';
    draftEnabledModules?: readonly VerticalModuleId[] | null;
    clearDraft?: boolean;
  } = {},
): string {
  const base = safeParseJsonObject(existingJson);
  const mode = options.mode ?? 'publish';
  if (mode === 'draft') {
    base.draftLayout = nextLayout;
    if (options.draftEnabledModules && options.draftEnabledModules.length > 0) {
      base.draftEnabledModules = [...new Set(options.draftEnabledModules)];
    }
  } else {
    base.layout = nextLayout;
    base.cafe = syncLegacyCafeSlice(nextLayout);
    if (options.clearDraft !== false) {
      delete base.draftLayout;
      delete base.draftEnabledModules;
    }
  }
  return JSON.stringify(base);
}

export function clearDraftModuleLayout(existingJson: string | null | undefined): string {
  const base = safeParseJsonObject(existingJson);
  delete base.draftLayout;
  delete base.draftEnabledModules;
  return JSON.stringify(base);
}

export function validateEnabledModulesInput(
  raw: unknown,
): { ok: true; value: VerticalModuleId[] } | { ok: false; error: string } {
  let list: unknown = raw;
  if (typeof raw === 'string') {
    try {
      list = JSON.parse(raw);
    } catch {
      return { ok: false, error: 'enabled_modules_json must be valid JSON.' };
    }
  }
  if (!Array.isArray(list)) {
    return { ok: false, error: 'enabledModules must be an array.' };
  }
  const normalized: VerticalModuleId[] = [];
  for (const item of list) {
    if (typeof item !== 'string') {
      return { ok: false, error: 'Each enabled module id must be a string.' };
    }
    const canon = canonicalModuleId(item);
    if (!canon || !ALL_MODULES.includes(canon)) {
      return { ok: false, error: `Unknown module id "${item}".` };
    }
    if (!normalized.includes(canon)) normalized.push(canon);
  }
  if (normalized.length === 0) {
    return { ok: false, error: 'At least one module must remain enabled.' };
  }
  return { ok: true, value: normalized };
}

export interface ValidatedLayoutUpdate {
  enabledModules: VerticalModuleId[];
  layout: TenantModuleLayout;
  mode: 'draft' | 'publish';
}

export function validateModuleLayoutUpdate(
  payload: unknown,
): { ok: true; value: ValidatedLayoutUpdate } | { ok: false; errors: string[] } {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return { ok: false, errors: ['Request body must be a JSON object.'] };
  }
  const obj = payload as Record<string, unknown>;
  const errors: string[] = [];

  const modeRaw = obj.mode ?? 'publish';
  if (modeRaw !== 'draft' && modeRaw !== 'publish') {
    return { ok: false, errors: ['mode must be "draft" or "publish".'] };
  }

  const modCheck = validateEnabledModulesInput(obj.enabledModules);
  if (!modCheck.ok) {
    errors.push(modCheck.error);
  }

  const rawLayout = obj.layout;
  if (!rawLayout || typeof rawLayout !== 'object' || Array.isArray(rawLayout)) {
    errors.push('layout must be an object.');
    return { ok: false, errors };
  }
  const layoutObj = rawLayout as Record<string, unknown>;

  const validateEntries = (
    rawList: unknown,
    registryMap: Map<string, ModuleBlockDefinition>,
    registryList: readonly ModuleBlockDefinition[],
    label: string,
    aliases: Record<string, string> = {},
  ): TenantBlockInstance[] => {
    const out: TenantBlockInstance[] = [];
    const seen = new Set<string>();
    if (!Array.isArray(rawList)) {
      errors.push(`${label} must be an array.`);
      return registryList.map((b) => ({ id: b.id, enabled: b.defaultEnabled }));
    }
    for (const entry of rawList) {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
        errors.push(`Each item in ${label} must be an object.`);
        continue;
      }
      const rec = entry as { id?: unknown; enabled?: unknown; settings?: unknown };
      const rawId = typeof rec.id === 'string' ? rec.id : '';
      const id = aliases[rawId] ?? rawId;
      const def = registryMap.get(id);
      if (!def) {
        errors.push(`Unknown ${label} id "${rawId}".`);
        continue;
      }
      if (typeof rec.enabled !== 'boolean') {
        errors.push(`${label} "${id}" enabled must be a boolean.`);
        continue;
      }
      if (seen.has(id)) {
        errors.push(`Duplicate ${label} id "${id}".`);
        continue;
      }
      seen.add(id);
      const item: TenantBlockInstance = { id, enabled: rec.enabled };
      if (rec.settings !== undefined) {
        const check = validateBlockSettings(def.settingsSchema, rec.settings);
        if (!check.ok) {
          for (const e of check.errors) errors.push(`${label}.${id}: ${e}`);
        } else if (Object.keys(check.value).length > 0) {
          item.settings = check.value;
        }
      }
      out.push(item);
    }
    for (const def of registryList) {
      if (!seen.has(def.id)) {
        out.push({ id: def.id, enabled: def.defaultEnabled });
      }
    }
    return out;
  };

  const publicBlocks = validateEntries(
    layoutObj.publicBlocks,
    PUBLIC_BLOCK_MAP,
    PUBLIC_BLOCK_REGISTRY,
    'publicBlocks',
    { menu: 'cafe.menu' },
  );
  const dailyTabs = validateEntries(
    layoutObj.dailyTabs,
    DAILY_TAB_MAP,
    DAILY_TAB_REGISTRY,
    'dailyTabs',
  );

  const rawVerticals =
    layoutObj.verticals && typeof layoutObj.verticals === 'object' && !Array.isArray(layoutObj.verticals)
      ? (layoutObj.verticals as Record<string, unknown>)
      : {};
  const verticals = {} as Record<VerticalModuleId, TenantSectionInstance[]>;
  for (const vId of ALL_MODULES) {
    const defs = VERTICAL_PAGE_SECTIONS[vId];
    const validIds = new Set(defs.map((d) => d.id));
    const rawSec = rawVerticals[vId];
    if (rawSec === undefined) {
      verticals[vId] = defs.map((d) => ({ id: d.id, enabled: true }));
      continue;
    }
    if (!Array.isArray(rawSec)) {
      errors.push(`verticals.${vId} must be an array.`);
      verticals[vId] = defs.map((d) => ({ id: d.id, enabled: true }));
      continue;
    }
    const seen = new Set<string>();
    const list: TenantSectionInstance[] = [];
    for (const entry of rawSec) {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
        errors.push(`Each item in verticals.${vId} must be an object.`);
        continue;
      }
      const rec = entry as { id?: unknown; enabled?: unknown };
      const id = typeof rec.id === 'string' ? rec.id : '';
      if (!validIds.has(id)) {
        errors.push(`Unknown section "${id}" in verticals.${vId}.`);
        continue;
      }
      if (typeof rec.enabled !== 'boolean') {
        errors.push(`verticals.${vId}.${id} enabled must be a boolean.`);
        continue;
      }
      if (seen.has(id)) {
        errors.push(`Duplicate section "${id}" in verticals.${vId}.`);
        continue;
      }
      seen.add(id);
      list.push({ id, enabled: rec.enabled });
    }
    for (const d of defs) {
      if (!seen.has(d.id)) list.push({ id: d.id, enabled: true });
    }
    verticals[vId] = list;
  }

  if (errors.length > 0 || !modCheck.ok) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    value: {
      enabledModules: modCheck.value,
      layout: { publicBlocks, dailyTabs, verticals },
      mode: modeRaw,
    },
  };
}
