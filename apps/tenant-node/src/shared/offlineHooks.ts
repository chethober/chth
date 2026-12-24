import { collectOfflineHooks } from '@chth/offline';

/**
 * Pure mirror of the vertical module `offline` hooks (kept separate from Worker routes
 * so browser bundles never import Hono route handlers). Verified for parity against
 * `verticalModules` in `apps/tenant-node/tests/offline-sync.test.ts`.
 */
export const TENANT_MODULE_OFFLINE_HOOKS = collectOfflineHooks([
  {
    offline: {
      cacheKeys: ['cafe.tables', 'cafe.kds', 'cafe.menu', 'cafe.branches'],
      outboxHandlers: ['cafe.kds.status', 'cafe.items.toggle86', 'cafe.tables.call'],
    },
  },
  {
    offline: {
      cacheKeys: ['gym.exercises', 'gym.programs', 'gym.memberships', 'gym.attendance', 'gym.equipment'],
      outboxHandlers: ['gym.checkins.write', 'gym.sessions.write', 'gym.attendance.checkout'],
    },
  },
  {
    offline: {
      cacheKeys: ['store.shipping', 'store.shipments', 'store.cart'],
      outboxHandlers: ['store.shipments.update'],
    },
  },
  {
    offline: {
      cacheKeys: ['service.schedule', 'service.appointments'],
      outboxHandlers: ['service.appointments.create'],
    },
  },
]);
