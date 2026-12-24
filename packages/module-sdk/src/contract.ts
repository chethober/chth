/**
 * Vertical module contract for chth.app.
 *
 * A vertical is one folder under `modules/` and one `@chth/module-*` package.
 * Core areas (auth, settings, catalog, orders, accounting, hr, crm, branding)
 * are not verticals. They stay in `apps/tenant-node/src/worker/core`.
 *
 * The team surface is called Daily. Its code id is `desk`.
 */

import { assertModuleBlocks, type ModuleBlockDefinition } from './blocks.ts';

export const VERTICAL_IDS = ['cafe', 'gym', 'store', 'service'] as const;
export type VerticalId = (typeof VERTICAL_IDS)[number];

export const CORE_IDS = [
  'auth',
  'settings',
  'catalog',
  'orders',
  'accounting',
  'hr',
  'crm',
  'branding',
] as const;
export type CoreId = (typeof CORE_IDS)[number];

export const SURFACES = ['public', 'desk', 'admin'] as const;
export type SurfaceId = (typeof SURFACES)[number];

export const BRANDING_SLOTS = ['about', 'address', 'feedback', 'partnership'] as const;
export type BrandingSlot = (typeof BRANDING_SLOTS)[number];

/**
 * Route prefixes owned by core. Verticals must not claim them.
 * `/api/modules/inventory/*` is catalog. `/api/modules/loyalty/*` is crm.
 */
export const CORE_ROUTE_ALIASES = ['inventory', 'loyalty'] as const;

const VERTICAL_SET = new Set<string>(VERTICAL_IDS);

/** Stored and URL ids that mean a canonical vertical. `book` and `booking` are `service`. */
const ALIAS_TO_VERTICAL: Readonly<Record<string, VerticalId>> = {
  cafe: 'cafe',
  'cafe-menu': 'cafe',
  gym: 'gym',
  store: 'store',
  storefront: 'store',
  service: 'service',
  book: 'service',
  booking: 'service',
};

const MIGRATION_ID = /^[0-9]{4}_[a-z0-9_]+$/;
const ALIAS_ID = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;
const I18N_KEY = /^[a-z][a-z0-9]*([._][a-z0-9]+)*$/;
const SETTING_KEY = /^[a-z][a-z0-9_]*$/;
const PERMISSION_ID = /^[a-z][a-z0-9]*(\.[a-z][a-z0-9-]*)+$/;
const CACHE_KEY = /^[a-z][a-z0-9]*([._][a-z0-9]+)*$/;

export interface LocalizedText {
  fa: string;
  en: string;
}

export interface ModuleMigration {
  /** `NNNN_snake_name`, same stem as `modules/<id>/migrations/NNNN_snake_name.sql`. */
  id: string;
  /** Idempotent D1 SQL. Applied once, in id order. Re-running must be safe. */
  sql: string;
}

export interface ModulePermission {
  /** `<module>.<action>`, for example `service.schedule.write`. */
  id: string;
  surfaces: readonly SurfaceId[];
  description: LocalizedText;
}

export interface ModulePanelSlot {
  /** `<module>.<surface>.<name>`, for example `cafe.desk.kds`. */
  id: string;
  title: LocalizedText;
  /**
   * Path inside the module package. The file is added when the panel is built.
   * The host surface imports it; this package does not render it.
   */
  component: `./web/${string}.tsx`;
}

export interface ModuleSettingField {
  key: string;
  type: 'string' | 'number' | 'boolean' | 'enum';
  label: LocalizedText;
  /** Required when `type` is `enum`. */
  enumValues?: readonly string[];
}

export interface OfflineHooks {
  /** Names the offline layer (#9) may cache. Prefix with the module id: `cafe.tables`. */
  cacheKeys: readonly string[];
  /** Names of outbox handlers the offline layer (#9) will call. Prefix with the module id. */
  outboxHandlers: readonly string[];
}

export interface BrandingHooks {
  /** Core branding slots (#8) this module may add copy to. Core owns the section. */
  extends: readonly BrandingSlot[];
}

/**
 * Structural router. Hono satisfies it. The host creates the router, the module
 * adds handlers, then the host mounts that same object under each prefix.
 */
export interface ModuleRouter {
  get(path: string, ...handlers: readonly unknown[]): unknown;
  post(path: string, ...handlers: readonly unknown[]): unknown;
  put(path: string, ...handlers: readonly unknown[]): unknown;
  patch(path: string, ...handlers: readonly unknown[]): unknown;
  delete(path: string, ...handlers: readonly unknown[]): unknown;
}

export interface ChthModule {
  id: VerticalId;
  title: LocalizedText;
  description: LocalizedText;
  /** Extra `/api/modules/<alias>` mounts. The canonical mount is always `/api/modules/<id>`. */
  routeAliases: readonly string[];
  /**
   * Add handlers to the host router. Omit until the feature routes live in this
   * package. The host still mounts its current router at every prefix.
   */
  registerRoutes?: (router: ModuleRouter) => void;
  migrations: readonly ModuleMigration[];
  permissions: readonly ModulePermission[];
  panels: {
    public?: ModulePanelSlot;
    desk?: ModulePanelSlot;
    admin?: ModulePanelSlot;
  };
  /** Optional block definitions for the Admin page composer (ADR-015). */
  blocks?: readonly ModuleBlockDefinition[];
  settings: readonly ModuleSettingField[];
  /** Same keys in `fa` and `en`. Keys are stable ids; values are the copy. */
  i18n: { fa: Record<string, string>; en: Record<string, string> };
  offline: OfflineHooks;
  branding: BrandingHooks;
}

export function canonicalModuleId(id: string): VerticalId | null {
  return ALIAS_TO_VERTICAL[id] ?? null;
}

/** Map stored ids (`book`, `booking`, `cafe-menu`, …) to canonical verticals, in order, without duplicates. */
export function canonicalModuleIds(ids: readonly string[]): VerticalId[] {
  const out: VerticalId[] = [];
  for (const id of ids) {
    const canonical = canonicalModuleId(id);
    if (canonical && !out.includes(canonical)) out.push(canonical);
  }
  return out;
}

/**
 * Permission check for new handlers.
 * `*` and `daily:*` grant every module permission, matching the current Daily UI.
 * A bare module id (`cafe`, or the legacy `book`) grants every permission of that vertical.
 * An empty list grants nothing.
 */
export function hasModulePermission(granted: readonly string[] | undefined, required: string): boolean {
  if (!granted || granted.length === 0) return false;
  if (granted.includes('*') || granted.includes('daily:*')) return true;
  if (granted.includes(required)) return true;
  const moduleKey = required.split('.')[0];
  if (!moduleKey) return false;
  const canonical = canonicalModuleId(moduleKey) ?? (VERTICAL_SET.has(moduleKey) ? (moduleKey as VerticalId) : null);
  if (!canonical) return false;
  for (const grant of granted) {
    if (grant.includes('.')) continue;
    const grantCanonical = canonicalModuleId(grant);
    if (grantCanonical === canonical) return true;
  }
  return false;
}

export function moduleRoutePrefixes(module: Pick<ChthModule, 'id' | 'routeAliases'>): string[] {
  return [...new Set([module.id, ...module.routeAliases])];
}

export function moduleApiPath(prefix: string): string {
  return `/api/modules/${prefix}`;
}

export function planModuleMigrations(
  migrations: readonly ModuleMigration[],
  appliedIds: readonly string[],
): ModuleMigration[] {
  const applied = new Set(appliedIds);
  const seen = new Set<string>();
  const sorted = [...migrations].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const pending: ModuleMigration[] = [];
  for (const migration of sorted) {
    if (!MIGRATION_ID.test(migration.id)) {
      throw new Error(`Migration id "${migration.id}" must match NNNN_snake_name.`);
    }
    if (seen.has(migration.id)) {
      throw new Error(`Duplicate migration id "${migration.id}".`);
    }
    seen.add(migration.id);
    if (!applied.has(migration.id)) pending.push(migration);
  }
  return pending;
}

function assertText(label: string, value: LocalizedText): void {
  if (typeof value?.fa !== 'string' || value.fa.trim() === '' || typeof value?.en !== 'string' || value.en.trim() === '') {
    throw new Error(`${label} needs non-empty fa and en strings.`);
  }
}

function assertI18n(moduleId: string, i18n: ChthModule['i18n']): void {
  const faKeys = Object.keys(i18n.fa).sort();
  const enKeys = Object.keys(i18n.en).sort();
  if (faKeys.length === 0) throw new Error(`Module "${moduleId}" i18n bundles are empty.`);
  if (faKeys.join('\0') !== enKeys.join('\0')) {
    throw new Error(`Module "${moduleId}" i18n fa and en keys differ.`);
  }
  if (!faKeys.includes('title')) throw new Error(`Module "${moduleId}" i18n is missing the "title" key.`);
  for (const key of faKeys) {
    if (!I18N_KEY.test(key)) {
      throw new Error(`Module "${moduleId}" i18n key "${key}" must be dot/underscore ids (a-z, 0-9).`);
    }
    if (i18n.fa[key].trim() === '' || i18n.en[key].trim() === '') {
      throw new Error(`Module "${moduleId}" i18n key "${key}" needs non-empty fa and en values.`);
    }
  }
}

export function defineModule(module: ChthModule): ChthModule {
  if (!VERTICAL_SET.has(module.id)) {
    throw new Error(`Module id "${module.id}" is not one of ${VERTICAL_IDS.join(', ')}.`);
  }
  assertText(`${module.id} title`, module.title);
  assertText(`${module.id} description`, module.description);
  const aliases = new Set<string>();
  for (const alias of module.routeAliases) {
    if (!ALIAS_ID.test(alias)) throw new Error(`Alias "${alias}" on "${module.id}" is not a lowercase slug.`);
    if (alias === module.id) throw new Error(`Alias "${alias}" duplicates the module id.`);
    if (VERTICAL_SET.has(alias)) throw new Error(`Alias "${alias}" is another vertical id.`);
    if ((CORE_ROUTE_ALIASES as readonly string[]).includes(alias)) {
      throw new Error(`Alias "${alias}" belongs to core.`);
    }
    if (aliases.has(alias)) throw new Error(`Duplicate alias "${alias}" on "${module.id}".`);
    aliases.add(alias);
  }
  planModuleMigrations(module.migrations, []);
  for (const permission of module.permissions) {
    if (!permission.id.startsWith(`${module.id}.`) || !PERMISSION_ID.test(permission.id)) {
      throw new Error(`Permission "${permission.id}" must start with "${module.id}." and use dotted lowercase ids.`);
    }
    if (permission.surfaces.length === 0) throw new Error(`Permission "${permission.id}" needs at least one surface.`);
    for (const surface of permission.surfaces) {
      if (!(SURFACES as readonly string[]).includes(surface)) {
        throw new Error(`Permission "${permission.id}" has unknown surface "${surface}".`);
      }
    }
    assertText(permission.id, permission.description);
  }
  for (const surface of SURFACES) {
    const panel = module.panels[surface];
    if (!panel) continue;
    if (!panel.id.startsWith(`${module.id}.${surface}.`)) {
      throw new Error(`Panel "${panel.id}" must start with "${module.id}.${surface}."`);
    }
    if (!panel.component.startsWith('./web/') || !panel.component.endsWith('.tsx')) {
      throw new Error(`Panel "${panel.id}" component must be a ./web/*.tsx path.`);
    }
    assertText(panel.id, panel.title);
  }
  if (module.blocks) {
    assertModuleBlocks(module.id, module.blocks);
  }
  const settingKeys = new Set<string>();
  for (const field of module.settings) {
    if (!SETTING_KEY.test(field.key)) throw new Error(`Setting "${field.key}" must be snake_case.`);
    if (settingKeys.has(field.key)) throw new Error(`Duplicate setting "${field.key}".`);
    settingKeys.add(field.key);
    assertText(field.key, field.label);
    if (field.type === 'enum' && (!field.enumValues || field.enumValues.length === 0)) {
      throw new Error(`Setting "${field.key}" is an enum and needs enumValues.`);
    }
  }
  assertI18n(module.id, module.i18n);
  for (const key of module.offline.cacheKeys) {
    if (!key.startsWith(`${module.id}.`) || !CACHE_KEY.test(key)) {
      throw new Error(`Cache key "${key}" must start with "${module.id}."`);
    }
  }
  for (const handler of module.offline.outboxHandlers) {
    if (!handler.startsWith(`${module.id}.`) || !CACHE_KEY.test(handler)) {
      throw new Error(`Outbox handler "${handler}" must start with "${module.id}."`);
    }
  }
  for (const slot of module.branding.extends) {
    if (!(BRANDING_SLOTS as readonly string[]).includes(slot)) {
      throw new Error(`Unknown branding slot "${slot}" on "${module.id}".`);
    }
  }
  return module;
}

/** Fail when two verticals claim the same `/api/modules/<prefix>`. */
export function assertModuleRegistry(modules: readonly Pick<ChthModule, 'id' | 'routeAliases'>[]): void {
  const claimed = new Map<string, string>();
  const ids = new Set<string>();
  for (const module of modules) {
    if (ids.has(module.id)) throw new Error(`Module "${module.id}" is registered twice.`);
    ids.add(module.id);
    for (const prefix of moduleRoutePrefixes(module)) {
      const owner = claimed.get(prefix);
      if (owner) throw new Error(`Route prefix "${prefix}" is claimed by both "${owner}" and "${module.id}".`);
      claimed.set(prefix, module.id);
    }
  }
}
