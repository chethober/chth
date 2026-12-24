import type { ChthModule, OfflineHooks } from '@chth/module-sdk';

export const CORE_OFFLINE_HOOKS: OfflineHooks = {
  cacheKeys: [
    'core.settings',
    'core.module_layout',
    'core.catalog',
    'core.orders',
    'core.customers',
    'core.staff',
    'core.checklists',
    'core.shifts',
  ],
  outboxHandlers: [
    'core.settings.update',
    'core.module_layout.save',
    'core.catalog.update',
    'core.orders.create',
    'core.orders.status',
    'core.checklists.toggle',
    'core.shifts.punch',
  ],
};

export function collectOfflineHooks(
  modules: readonly Pick<ChthModule, 'offline'>[],
): OfflineHooks {
  const cacheKeys = new Set<string>(CORE_OFFLINE_HOOKS.cacheKeys);
  const outboxHandlers = new Set<string>(CORE_OFFLINE_HOOKS.outboxHandlers);
  for (const mod of modules) {
    for (const k of mod.offline.cacheKeys) cacheKeys.add(k);
    for (const h of mod.offline.outboxHandlers) outboxHandlers.add(h);
  }
  return {
    cacheKeys: [...cacheKeys],
    outboxHandlers: [...outboxHandlers],
  };
}
