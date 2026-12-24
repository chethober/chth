import type { LocalizedText, VerticalId } from './contract.ts';

export type BlockSurface = 'public' | 'desk';

export interface BlockSettingOption {
  value: string;
  label: LocalizedText;
}

export type BlockSettingField =
  | {
      type: 'string' | 'text';
      name: string;
      label: LocalizedText;
      hint?: LocalizedText;
      required?: boolean;
      default?: string;
    }
  | {
      type: 'number';
      name: string;
      label: LocalizedText;
      hint?: LocalizedText;
      required?: boolean;
      min?: number;
      max?: number;
      default?: number;
    }
  | {
      type: 'boolean';
      name: string;
      label: LocalizedText;
      hint?: LocalizedText;
      required?: boolean;
      default?: boolean;
    }
  | {
      type: 'select';
      name: string;
      label: LocalizedText;
      hint?: LocalizedText;
      required?: boolean;
      options: readonly BlockSettingOption[];
      default?: string;
    };

export interface BlockVisibilityRule {
  hideWhenEmpty?: boolean;
  auth?: 'all' | 'guest' | 'authed';
}

export interface ModuleBlockDefinition {
  id: string;
  owner: 'core' | VerticalId;
  surface: BlockSurface;
  title: LocalizedText;
  description: LocalizedText;
  defaultOrder: number;
  defaultEnabled: boolean;
  permissions?: readonly string[];
  settingsSchema: readonly BlockSettingField[];
}

const BLOCK_ID = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)*$/;
const FIELD_NAME = /^[a-zA-Z][a-zA-Z0-9_]*$/;

export const CORE_PUBLIC_BLOCKS: readonly ModuleBlockDefinition[] = [
  {
    id: 'hero',
    owner: 'core',
    surface: 'public',
    title: { fa: 'معرفی و سرصفحه', en: 'Hero & header' },
    description: { fa: 'نام کسب‌وکار، لوگو، شعار و دکمه اصلی.', en: 'Business name, logo, tagline, and primary call to action.' },
    defaultOrder: 10,
    defaultEnabled: true,
    settingsSchema: [
      {
        type: 'string',
        name: 'eyebrow',
        label: { fa: 'برچسب بالای عنوان', en: 'Eyebrow label' },
        hint: { fa: 'مثلاً نام شهر یا نوع سرویس', en: 'For example city or storefront label' },
      },
      {
        type: 'string',
        name: 'ctaLabel',
        label: { fa: 'متن دکمه اصلی', en: 'Primary CTA label' },
        hint: { fa: 'در صورت خالی بودن، از متن پیش‌فرض استفاده می‌شود', en: 'Leave empty to use the default action label' },
      },
    ],
  },
  {
    id: 'announcement',
    owner: 'core',
    surface: 'public',
    title: { fa: 'اعلان و پیام کوتاه', en: 'Announcement' },
    description: { fa: 'نوار پیام یا اطلاعیه ویژه بالای صفحه.', en: 'Short notice or banner message on the home page.' },
    defaultOrder: 20,
    defaultEnabled: true,
    settingsSchema: [
      {
        type: 'string',
        name: 'heading',
        label: { fa: 'عنوان', en: 'Heading' },
      },
      {
        type: 'text',
        name: 'text',
        label: { fa: 'متن اعلان', en: 'Announcement text' },
        hint: { fa: 'اگر خالی باشد، پیام تنظیمات کسب‌وکار نمایش داده می‌شود', en: 'Falls back to the business shout-out when empty' },
      },
    ],
  },
  {
    id: 'promos',
    owner: 'core',
    surface: 'public',
    title: { fa: 'تخفیف‌ها و پیشنهادها', en: 'Promotions' },
    description: { fa: 'نوار پیشنهادهای فعال و کدهای تخفیف.', en: 'Active promotions and special offers strip.' },
    defaultOrder: 30,
    defaultEnabled: true,
    settingsSchema: [
      { type: 'string', name: 'heading', label: { fa: 'عنوان بخش', en: 'Section heading' } },
      { type: 'number', name: 'maxItems', label: { fa: 'حداکثر تعداد', en: 'Max items' }, min: 1, max: 24, default: 12 },
    ],
  },
  {
    id: 'hours',
    owner: 'core',
    surface: 'public',
    title: { fa: 'ساعات کاری', en: 'Opening hours' },
    description: { fa: 'جدول هفتگی ساعات باز بودن (شنبه تا جمعه).', en: 'Weekly opening hours table (Saturday to Friday).' },
    defaultOrder: 80,
    defaultEnabled: true,
    settingsSchema: [
      { type: 'string', name: 'heading', label: { fa: 'عنوان بخش', en: 'Section heading' } },
    ],
  },
  {
    id: 'about',
    owner: 'core',
    surface: 'public',
    title: { fa: 'درباره ما', en: 'About' },
    description: { fa: 'خلاصه معرفی و داستان برند با پیوند به صفحه درباره ما.', en: 'Short story with a link to the full About page.' },
    defaultOrder: 90,
    defaultEnabled: true,
    settingsSchema: [
      { type: 'string', name: 'heading', label: { fa: 'عنوان بخش', en: 'Section heading' } },
    ],
  },
  {
    id: 'gallery',
    owner: 'core',
    surface: 'public',
    title: { fa: 'گالری تصاویر', en: 'Gallery' },
    description: { fa: 'نمایش تصاویر آیتم‌های کاتالوگ.', en: 'Photo grid sourced from catalog items with images.' },
    defaultOrder: 95,
    defaultEnabled: false,
    settingsSchema: [
      { type: 'string', name: 'heading', label: { fa: 'عنوان بخش', en: 'Section heading' } },
      { type: 'number', name: 'maxItems', label: { fa: 'حداکثر تصویر', en: 'Max photos' }, min: 1, max: 24, default: 8 },
    ],
  },
  {
    id: 'contact',
    owner: 'core',
    surface: 'public',
    title: { fa: 'تماس و نشانی', en: 'Address & map' },
    description: { fa: 'شماره تماس، نشانی و لینک نقشه.', en: 'Phone, street address, and optional map link.' },
    defaultOrder: 100,
    defaultEnabled: true,
    settingsSchema: [
      { type: 'string', name: 'heading', label: { fa: 'عنوان بخش', en: 'Section heading' } },
      { type: 'boolean', name: 'showMapLink', label: { fa: 'نمایش لینک نقشه', en: 'Show map link' }, default: true },
    ],
  },
  {
    id: 'forms',
    owner: 'core',
    surface: 'public',
    title: { fa: 'بازخورد و همکاری', en: 'Feedback & partnership' },
    description: { fa: 'دسترسی سریع به فرم‌های بازخورد و همکاری.', en: 'Quick links to the feedback and partnership forms.' },
    defaultOrder: 105,
    defaultEnabled: false,
    settingsSchema: [
      { type: 'string', name: 'heading', label: { fa: 'عنوان بخش', en: 'Section heading' } },
    ],
  },
  {
    id: 'events',
    owner: 'core',
    surface: 'public',
    title: { fa: 'رویدادها و کلاس‌ها', en: 'Events & sessions' },
    description: { fa: 'رویدادها و جلسات گروهی پیش رو.', en: 'Upcoming public events and group sessions.' },
    defaultOrder: 108,
    defaultEnabled: false,
    settingsSchema: [
      { type: 'string', name: 'heading', label: { fa: 'عنوان بخش', en: 'Section heading' } },
      { type: 'number', name: 'maxItems', label: { fa: 'حداکثر مورد', en: 'Max items' }, min: 1, max: 12, default: 6 },
    ],
  },
  {
    id: 'reviews',
    owner: 'core',
    surface: 'public',
    title: { fa: 'نظرات مشتریان', en: 'Guest reviews' },
    description: { fa: 'امتیاز و نظر ثبت‌شده مشتریان.', en: 'Customer ratings and written feedback.' },
    defaultOrder: 110,
    defaultEnabled: true,
    settingsSchema: [
      { type: 'string', name: 'heading', label: { fa: 'عنوان بخش', en: 'Section heading' } },
      { type: 'number', name: 'maxItems', label: { fa: 'حداکثر نظر', en: 'Max reviews' }, min: 1, max: 24, default: 6 },
    ],
  },
];

export const CORE_DAILY_BLOCKS: readonly ModuleBlockDefinition[] = [
  {
    id: 'pos',
    owner: 'core',
    surface: 'desk',
    title: { fa: 'فروش سریع (POS)', en: 'Quick POS' },
    description: { fa: 'ثبت سریع سفارش حضوری و چاپ رسید.', en: 'Fast counter checkout and receipt printing.' },
    defaultOrder: 10,
    defaultEnabled: true,
    permissions: ['orders'],
    settingsSchema: [],
  },
  {
    id: 'orders',
    owner: 'core',
    surface: 'desk',
    title: { fa: 'سفارش‌ها', en: 'Orders' },
    description: { fa: 'پیگیری و تغییر وضعیت سفارش‌های باز.', en: 'Track and update open and fulfilled orders.' },
    defaultOrder: 20,
    defaultEnabled: true,
    permissions: ['orders'],
    settingsSchema: [],
  },
  {
    id: 'inbox',
    owner: 'core',
    surface: 'desk',
    title: { fa: 'صندوق پیام‌ها', en: 'Inbox' },
    description: { fa: 'بازخوردها، پیام‌ها و درخواست‌های همکاری.', en: 'Customer feedback, contact, and partnership messages.' },
    defaultOrder: 70,
    defaultEnabled: true,
    permissions: ['branding.inbox.read'],
    settingsSchema: [],
  },
  {
    id: 'tasks',
    owner: 'core',
    surface: 'desk',
    title: { fa: 'چک‌لیست روزانه', en: 'Checklist' },
    description: { fa: 'کارهای باز و بستن شیفت تیم.', en: 'Daily opening, closing, and team tasks.' },
    defaultOrder: 80,
    defaultEnabled: true,
    settingsSchema: [],
  },
  {
    id: 'shifts',
    owner: 'core',
    surface: 'desk',
    title: { fa: 'شیفت و حضور', en: 'Shifts' },
    description: { fa: 'ثبت ورود و خروج کارکنان.', en: 'Staff clock-in and clock-out tracking.' },
    defaultOrder: 90,
    defaultEnabled: true,
    settingsSchema: [],
  },
];

function assertLocalized(label: string, value: LocalizedText): void {
  if (typeof value?.fa !== 'string' || value.fa.trim() === '' || typeof value?.en !== 'string' || value.en.trim() === '') {
    throw new Error(`${label} needs non-empty fa and en strings.`);
  }
}

export function assertModuleBlocks(owner: 'core' | VerticalId, blocks: readonly ModuleBlockDefinition[]): void {
  const seen = new Set<string>();
  for (const block of blocks) {
    if (!BLOCK_ID.test(block.id)) {
      throw new Error(`Block "${block.id}" must use lowercase dot/underscore ids.`);
    }
    if (block.owner !== owner) {
      throw new Error(`Block "${block.id}" owner "${block.owner}" does not match "${owner}".`);
    }
    if (block.surface !== 'public' && block.surface !== 'desk') {
      throw new Error(`Block "${block.id}" has invalid surface "${String(block.surface)}".`);
    }
    const key = `${block.surface}:${block.id}`;
    if (seen.has(key)) {
      throw new Error(`Duplicate block "${block.id}" on surface "${block.surface}".`);
    }
    seen.add(key);
    assertLocalized(`block ${block.id} title`, block.title);
    assertLocalized(`block ${block.id} description`, block.description);
    if (!Number.isFinite(block.defaultOrder)) {
      throw new Error(`Block "${block.id}" defaultOrder must be a finite number.`);
    }
    const fieldNames = new Set<string>();
    for (const field of block.settingsSchema) {
      if (!FIELD_NAME.test(field.name)) {
        throw new Error(`Block "${block.id}" field "${field.name}" must be alphanumeric/underscore.`);
      }
      if (fieldNames.has(field.name)) {
        throw new Error(`Block "${block.id}" has duplicate field "${field.name}".`);
      }
      fieldNames.add(field.name);
      assertLocalized(`block ${block.id}.${field.name} label`, field.label);
      if (field.hint) assertLocalized(`block ${block.id}.${field.name} hint`, field.hint);
      if (field.type === 'select') {
        if (!field.options || field.options.length === 0) {
          throw new Error(`Block "${block.id}.${field.name}" select field needs options.`);
        }
        for (const opt of field.options) {
          assertLocalized(`block ${block.id}.${field.name} option ${opt.value}`, opt.label);
        }
      }
      if (field.type === 'number' && field.min !== undefined && field.max !== undefined && field.min > field.max) {
        throw new Error(`Block "${block.id}.${field.name}" min cannot exceed max.`);
      }
    }
  }
}

export function validateBlockSettings(
  schema: readonly BlockSettingField[],
  rawSettings: unknown,
): { ok: boolean; value: Record<string, unknown>; errors: string[] } {
  if (rawSettings === undefined || rawSettings === null) {
    return { ok: true, value: {}, errors: [] };
  }
  if (typeof rawSettings !== 'object' || Array.isArray(rawSettings)) {
    return { ok: false, value: {}, errors: ['settings must be an object'] };
  }
  const input = rawSettings as Record<string, unknown>;
  const fieldMap = new Map(schema.map((f) => [f.name, f]));
  const value: Record<string, unknown> = {};
  const errors: string[] = [];

  for (const field of schema) {
    const raw = input[field.name];
    if (raw === undefined || raw === null || raw === '') {
      if (field.required) {
        errors.push(`missing required setting "${field.name}"`);
      }
      continue;
    }
    if (field.type === 'string' || field.type === 'text') {
      if (typeof raw !== 'string') {
        errors.push(`setting "${field.name}" must be a string`);
      } else {
        value[field.name] = raw.trim().slice(0, 500);
      }
    } else if (field.type === 'number') {
      const n = typeof raw === 'number' ? raw : Number(raw);
      if (!Number.isFinite(n)) {
        errors.push(`setting "${field.name}" must be a finite number`);
      } else if (field.min !== undefined && n < field.min) {
        errors.push(`setting "${field.name}" must be >= ${field.min}`);
      } else if (field.max !== undefined && n > field.max) {
        errors.push(`setting "${field.name}" must be <= ${field.max}`);
      } else {
        value[field.name] = n;
      }
    } else if (field.type === 'boolean') {
      if (typeof raw !== 'boolean') {
        errors.push(`setting "${field.name}" must be a boolean`);
      } else {
        value[field.name] = raw;
      }
    } else if (field.type === 'select') {
      if (typeof raw !== 'string' || !field.options.some((o) => o.value === raw)) {
        errors.push(`setting "${field.name}" must be one of ${field.options.map((o) => o.value).join(', ')}`);
      } else {
        value[field.name] = raw;
      }
    }
  }

  // Silently ignore unknown keys only if not present, or flag clearly? Keep strict for safety:
  for (const key of Object.keys(input)) {
    if (!fieldMap.has(key) && input[key] !== undefined) {
      errors.push(`unknown setting "${key}"`);
    }
  }

  return { ok: errors.length === 0, value, errors };
}

export function collectBlockRegistry(
  modules: readonly { blocks?: readonly ModuleBlockDefinition[] }[],
): { publicBlocks: ModuleBlockDefinition[]; deskBlocks: ModuleBlockDefinition[] } {
  const publicBlocks: ModuleBlockDefinition[] = [...CORE_PUBLIC_BLOCKS];
  const deskBlocks: ModuleBlockDefinition[] = [...CORE_DAILY_BLOCKS];
  for (const mod of modules) {
    for (const block of mod.blocks ?? []) {
      if (block.surface === 'public') publicBlocks.push(block);
      else deskBlocks.push(block);
    }
  }
  const byOrder = (a: ModuleBlockDefinition, b: ModuleBlockDefinition) =>
    a.defaultOrder - b.defaultOrder || a.id.localeCompare(b.id);
  publicBlocks.sort(byOrder);
  deskBlocks.sort(byOrder);
  return { publicBlocks, deskBlocks };
}
