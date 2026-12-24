import { DEFAULT_RETENTION_MS } from './cache.ts';
import type {
  ConflictPayload,
  FlushReport,
  OfflineBackend,
  OfflineScope,
  OutboxEnqueueInput,
  OutboxExecutor,
  OutboxItem,
} from './types.ts';

function uuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `obx_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

/** Exponential backoff with bounded jitter so reconnecting tablets do not thundering-herd. */
export function computeBackoffMs(
  attempt: number,
  baseMs: number = 1000,
  maxMs: number = 60_000,
  rng: () => number = Math.random,
): number {
  const safeAttempt = Math.max(0, Math.floor(attempt));
  const exp = Math.min(maxMs, baseMs * 2 ** safeAttempt);
  const jitter = Math.floor(rng() * Math.min(exp * 0.25, 5000));
  return Math.min(maxMs, exp + jitter);
}

const PROTECTED_KINDS = new Set(['money', 'stock', 'order_status']);

export interface OfflineOutboxOptions {
  maxAttempts?: number;
  baseBackoffMs?: number;
  maxBackoffMs?: number;
  now?: () => number;
  rng?: () => number;
  onSessionExpired?: () => void | Promise<void>;
}

export class OfflineOutbox {
  private readonly backend: OfflineBackend;
  private readonly maxAttempts: number;
  private readonly baseBackoffMs: number;
  private readonly maxBackoffMs: number;
  private readonly now: () => number;
  private readonly rng: () => number;
  private readonly onSessionExpired?: () => void | Promise<void>;
  private readonly listeners = new Set<() => void>();
  private flushing = false;

  constructor(backend: OfflineBackend, options: OfflineOutboxOptions = {}) {
    this.backend = backend;
    this.maxAttempts = options.maxAttempts ?? 6;
    this.baseBackoffMs = options.baseBackoffMs ?? 1000;
    this.maxBackoffMs = options.maxBackoffMs ?? 60_000;
    this.now = options.now ?? (() => Date.now());
    this.rng = options.rng ?? Math.random;
    this.onSessionExpired = options.onSessionExpired;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit(): void {
    for (const fn of this.listeners) fn();
  }

  get isFlushing(): boolean {
    return this.flushing;
  }

  async enqueue(scope: OfflineScope, input: OutboxEnqueueInput): Promise<OutboxItem> {
    const ts = this.now();
    const id = input.id || `obx_${uuid()}`;
    const item: OutboxItem = {
      id,
      origin: scope.origin,
      tenantId: scope.tenantId,
      userId: scope.userId,
      surface: scope.surface,
      handler: input.handler,
      resourceKind: input.resourceKind,
      url: input.url,
      method: input.method,
      body: input.body,
      label: input.label,
      idempotencyKey: input.idempotencyKey || `idem_${uuid()}`,
      baseVersion: input.baseVersion ?? null,
      etag: input.etag ?? null,
      dependsOn: input.dependsOn ?? null,
      createdAt: ts,
      updatedAt: ts,
      attempts: 0,
      nextRetryAt: 0,
      maxAgeMs: input.maxAgeMs ?? DEFAULT_RETENTION_MS,
      status: 'pending',
      lastError: null,
      conflict: null,
    };
    await this.backend.putOutbox(item);
    this.emit();
    return item;
  }

  async list(scope?: Pick<OfflineScope, 'origin' | 'tenantId' | 'userId'>): Promise<OutboxItem[]> {
    const all = await this.backend.listOutbox();
    if (!scope) return all;
    return all.filter(
      (i) => i.origin === scope.origin && i.tenantId === scope.tenantId && i.userId === scope.userId,
    );
  }

  async discard(id: string): Promise<void> {
    await this.backend.deleteOutbox(id);
    this.emit();
  }

  async retry(id: string): Promise<OutboxItem | null> {
    const item = await this.backend.getOutbox(id);
    if (!item) return null;
    const next: OutboxItem = {
      ...item,
      status: 'pending',
      attempts: 0,
      nextRetryAt: 0,
      lastError: null,
      updatedAt: this.now(),
    };
    await this.backend.putOutbox(next);
    this.emit();
    return next;
  }

  /**
   * Explicit conflict resolution (ADR-016).
   * - `accept_server`: drops the conflicting local mutation so the server copy wins.
   * - `retry_with_server_version`: rebases the mutation onto the acknowledged server version.
   */
  async resolveConflict(
    id: string,
    resolution: 'accept_server' | 'retry_with_server_version',
    acknowledgedVersion?: number | string | null,
  ): Promise<OutboxItem | null> {
    const item = await this.backend.getOutbox(id);
    if (!item) return null;
    if (resolution === 'accept_server') {
      await this.backend.deleteOutbox(id);
      this.emit();
      return null;
    }
    const nextVersion = acknowledgedVersion ?? item.conflict?.serverVersion ?? item.baseVersion ?? null;
    const next: OutboxItem = {
      ...item,
      baseVersion: nextVersion,
      status: 'pending',
      conflict: null,
      lastError: null,
      nextRetryAt: 0,
      attempts: 0,
      updatedAt: this.now(),
    };
    await this.backend.putOutbox(next);
    this.emit();
    return next;
  }

  async flush(executor: OutboxExecutor, scope?: Pick<OfflineScope, 'origin' | 'tenantId' | 'userId'>): Promise<FlushReport> {
    const report: FlushReport = {
      synced: [],
      conflicts: [],
      failed: [],
      expired: [],
      skipped: [],
      sessionExpired: false,
    };
    if (this.flushing) return report;

    this.flushing = true;
    this.emit();
    try {
      const items = await this.list(scope);
      const remainingIds = new Set(items.map((i) => i.id));
      const ts = this.now();

      for (const item of items) {
        if (item.status === 'conflict' || item.status === 'failed') {
          report.skipped.push(item.id);
          continue;
        }
        if (ts - item.createdAt > item.maxAgeMs) {
          await this.backend.deleteOutbox(item.id);
          remainingIds.delete(item.id);
          report.expired.push(item.id);
          continue;
        }
        if (item.dependsOn && remainingIds.has(item.dependsOn)) {
          report.skipped.push(item.id);
          continue;
        }
        if (item.nextRetryAt > ts) {
          report.skipped.push(item.id);
          continue;
        }

        const headers: Record<string, string> = {
          'Idempotency-Key': item.idempotencyKey,
          'X-CHTH-Surface': item.surface,
        };
        if (item.baseVersion !== null && item.baseVersion !== undefined) {
          headers['X-CHTH-Base-Version'] = String(item.baseVersion);
        }
        if (item.etag) {
          headers['If-Match'] = item.etag;
        }

        await this.backend.putOutbox({ ...item, status: 'syncing', updatedAt: this.now() });
        const result = await executor(item, headers);

        if (result.ok) {
          await this.backend.deleteOutbox(item.id);
          remainingIds.delete(item.id);
          report.synced.push(item.id);
          continue;
        }

        if (result.status === 401) {
          await this.backend.putOutbox({
            ...item,
            status: 'pending',
            lastError: 'Session expired (401)',
            updatedAt: this.now(),
          });
          report.sessionExpired = true;
          await this.onSessionExpired?.();
          break;
        }

        if (result.status === 409) {
          const payload = (result.body && typeof result.body === 'object' ? result.body : {}) as Record<string, unknown>;
          const conflict: ConflictPayload = {
            serverVersion:
              (payload.serverVersion as number | string | null | undefined) ??
              (payload.version as number | string | null | undefined) ??
              null,
            serverState: payload.serverState ?? payload.current ?? payload.data ?? null,
            serverUpdatedAt: typeof payload.updated_at === 'string' ? payload.updated_at : null,
            message:
              (typeof payload.message === 'string' ? payload.message : result.error) ||
              'Conflict: record changed on the server.',
          };

          // Money, stock, and order status are NEVER auto-overwritten (ADR-016).
          // Even for settings, a 409 from the server surfaces clearly until the caller merges fields.
          const protectedConflict = PROTECTED_KINDS.has(item.resourceKind);
          await this.backend.putOutbox({
            ...item,
            status: 'conflict',
            conflict,
            lastError: protectedConflict
              ? conflict.message
              : `Setting conflict: ${conflict.message}`,
            updatedAt: this.now(),
          });
          report.conflicts.push(item.id);
          continue;
        }

        const nextAttempts = item.attempts + 1;
        const hardFail = result.status >= 400 && result.status < 500 && result.status !== 408 && result.status !== 429;
        const exhausted = hardFail || nextAttempts >= this.maxAttempts;
        const nextRetryAt = exhausted
          ? 0
          : this.now() + computeBackoffMs(item.attempts, this.baseBackoffMs, this.maxBackoffMs, this.rng);

        await this.backend.putOutbox({
          ...item,
          attempts: nextAttempts,
          nextRetryAt,
          status: exhausted ? 'failed' : 'pending',
          lastError: result.error || `HTTP ${result.status}`,
          updatedAt: this.now(),
        });
        if (exhausted) report.failed.push(item.id);
        else report.skipped.push(item.id);
      }
    } finally {
      this.flushing = false;
      this.emit();
    }
    return report;
  }
}

export const SYNC_TAG = 'chth-outbox-sync';

export function startAutoSync(
  outbox: OfflineOutbox,
  executor: OutboxExecutor,
  scope?: Pick<OfflineScope, 'origin' | 'tenantId' | 'userId'>,
): () => void {
  if (typeof window === 'undefined') return () => {};

  const trigger = () => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    void outbox.flush(executor, scope);
  };
  const onVisibility = () => {
    if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
      trigger();
    }
  };

  window.addEventListener('online', trigger);
  document.addEventListener('visibilitychange', onVisibility);

  // Best-effort Background Sync registration.
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    void navigator.serviceWorker.ready
      .then((reg) => {
        const syncReg = reg as ServiceWorkerRegistration & { sync?: { register(tag: string): Promise<void> } };
        return syncReg.sync?.register(SYNC_TAG);
      })
      .catch(() => {});
  }

  return () => {
    window.removeEventListener('online', trigger);
    document.removeEventListener('visibilitychange', onVisibility);
  };
}
