export type OfflineSurface = 'admin' | 'desk';

export interface OfflineScope {
  origin: string;
  tenantId: string;
  userId: string;
  surface: OfflineSurface;
}

export type OutboxResourceKind = 'setting' | 'money' | 'stock' | 'order_status' | 'additive';

export type OutboxItemStatus = 'pending' | 'syncing' | 'conflict' | 'failed';

export interface ConflictPayload {
  serverVersion?: number | string | null;
  serverState?: unknown;
  serverUpdatedAt?: string | null;
  message?: string;
}

export interface CacheRecord<T = unknown> {
  key: string;
  origin: string;
  tenantId: string;
  userId: string;
  resource: string;
  value: T;
  etag?: string | null;
  version?: number | string | null;
  updatedAt: number;
  lastAccessedAt: number;
  expiresAt: number;
  byteSize: number;
  encrypted?: boolean;
}

export interface OutboxItem {
  id: string;
  userId: string;
  tenantId: string;
  origin: string;
  surface: OfflineSurface;
  handler: string;
  resourceKind: OutboxResourceKind;
  url: string;
  method: 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: string;
  label?: string;
  idempotencyKey: string;
  baseVersion?: number | string | null;
  etag?: string | null;
  dependsOn?: string | null;
  createdAt: number;
  updatedAt: number;
  attempts: number;
  nextRetryAt: number;
  maxAgeMs: number;
  status: OutboxItemStatus;
  lastError?: string | null;
  conflict?: ConflictPayload | null;
}

export interface OutboxEnqueueInput {
  id?: string;
  handler: string;
  resourceKind: OutboxResourceKind;
  url: string;
  method: 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: string;
  label?: string;
  idempotencyKey?: string;
  baseVersion?: number | string | null;
  etag?: string | null;
  dependsOn?: string | null;
  maxAgeMs?: number;
}

export interface OutboxExecutionResult {
  ok: boolean;
  status: number;
  body?: unknown;
  etag?: string | null;
  error?: string;
}

export type OutboxExecutor = (
  item: OutboxItem,
  headers: Record<string, string>,
) => Promise<OutboxExecutionResult>;

export interface OfflineCryptoAdapter {
  encrypt(plaintext: string): Promise<string>;
  decrypt(ciphertext: string): Promise<string>;
}

export interface OfflineBackend {
  getCache(key: string): Promise<CacheRecord | undefined>;
  putCache(record: CacheRecord): Promise<void>;
  deleteCache(key: string): Promise<void>;
  listCache(): Promise<CacheRecord[]>;
  getOutbox(id: string): Promise<OutboxItem | undefined>;
  putOutbox(item: OutboxItem): Promise<void>;
  deleteOutbox(id: string): Promise<void>;
  listOutbox(): Promise<OutboxItem[]>;
  getMeta<T = unknown>(key: string): Promise<T | undefined>;
  putMeta(key: string, value: unknown): Promise<void>;
  clearAll(): Promise<void>;
}

export interface SyncStatusSnapshot {
  online: boolean;
  syncing: boolean;
  pendingCount: number;
  conflictCount: number;
  failedCount: number;
  lastSyncedAt: number | null;
}

export interface FlushReport {
  synced: string[];
  conflicts: string[];
  failed: string[];
  expired: string[];
  skipped: string[];
  sessionExpired: boolean;
}
