/**
 * Offline hook types live on the module contract so #9 has one shape to implement.
 * The working desk cache today is `apps/tenant-node/src/web/offline.ts`.
 * Do not add a second IndexedDB database here until #9.
 */
export type { OfflineHooks } from '@chth/module-sdk';

export const OFFLINE_DB_NAME = 'chth_tenant_offline';

/** How long an admin snapshot may stay on the device. #9 enforces this. */
export const OFFLINE_RETENTION_DAYS = 7;
