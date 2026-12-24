export type { OfflineHooks } from '@chth/module-sdk';

export type {
  CacheRecord,
  ConflictPayload,
  FlushReport,
  OfflineBackend,
  OfflineCryptoAdapter,
  OfflineScope,
  OfflineSurface,
  OutboxEnqueueInput,
  OutboxExecutionResult,
  OutboxExecutor,
  OutboxItem,
  OutboxItemStatus,
  OutboxResourceKind,
  SyncStatusSnapshot,
} from './types.ts';

export {
  OFFLINE_DB_NAME,
  OFFLINE_DB_VERSION,
  createIndexedDbBackend,
  createMemoryOfflineBackend,
} from './storage.ts';

export {
  DEFAULT_CACHE_MAX_BYTES,
  DEFAULT_RETENTION_MS,
  OFFLINE_RETENTION_DAYS,
  OfflineCache,
  buildCacheKey,
  isCacheableResource,
  requestPersistentStorage,
} from './cache.ts';

export {
  OfflineOutbox,
  SYNC_TAG,
  computeBackoffMs,
  startAutoSync,
} from './outbox.ts';

export {
  CORE_OFFLINE_HOOKS,
  collectOfflineHooks,
} from './hooks.ts';

export {
  SW_SKIP_WAITING_MESSAGE,
  SW_WIPE_MESSAGE,
  enforceUserScope,
  wipeOfflineData,
} from './wipe.ts';

export {
  buildTenantServiceWorker,
  classifySwRequest,
} from './sw.ts';
export type { SwStrategy } from './sw.ts';
