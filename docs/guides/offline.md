# Offline-first Admin & Daily PWAs (`@chth/offline`)

See [ADR-005](../adr/005-offline-first-admin.md) and [ADR-016](../adr/016-offline-conflict-and-security.md) for the accepted architecture decisions.

## Overview

`@chth/offline` provides one shared offline layer across tenant-node Admin (`/admin`) and Daily (`/daily`, code id `desk`):

1. **Scoped SWR Cache (`OfflineCache`)** — IndexedDB store `cache` inside `chth_tenant_offline` v2, keyed by `${origin}::${tenantId}::${userId}::${resource}`.
   - Default TTL: `7` days (`OFFLINE_RETENTION_DAYS`).
   - Default LRU byte budget: `20 MiB` (`DEFAULT_CACHE_MAX_BYTES`).
   - Calls `navigator.storage.persist()` best-effort and tracks `lastSyncedAt` per user/tenant.
   - Refuses `surface === 'public'` and `/api/auth/*` or `/api/chth/*`.
2. **Ordered Idempotent Outbox (`OfflineOutbox`)** — IndexedDB store `outbox_v2`, migrating any queued v1 `outbox` items automatically on first access.
   - Attaches `Idempotency-Key`, `X-CHTH-Surface`, optional `X-CHTH-Base-Version`, and optional `If-Match`.
   - Supports `dependsOn` parent ordering, `maxAgeMs`, and exponential backoff with bounded jitter (`computeBackoffMs`).
   - Triggers flush via Background Sync (`chth-outbox-sync`), `online`, and `visibilitychange`.
3. **Conflict Resolution Policy**
   - `additive` (new order, check-in, log): idempotent create, never conflicts.
   - `setting`: field-level last-writer-wins by server `updated_at`.
   - `money`, `stock`, `order_status`: **never auto-overwritten**. A `409` response moves the item to `status: 'conflict'` with `{ serverVersion, serverState, message }` so the UI can show both versions and let staff choose `accept_server` or `retry_with_server_version`.
4. **Logout & User-Switch Wipe**
   - `wipeOfflineData(backend)` clears all IDB stores (including legacy `snapshot`/`outbox`), deletes `chth-*` Cache Storage entries, and notifies the active SW (`CHTH_WIPE_OFFLINE`).
   - `enforceUserScope(backend, userId)` runs automatically whenever identity changes or becomes null (shared tablets).
5. **Service Worker (`buildTenantServiceWorker`)**
   - Versioned precache for shell assets (`cache-first-shell`).
   - Network-first with cache fallback for authenticated Admin/Daily GET `/api/*`.
   - Explicit network-only for `/api/auth/*`, `/api/chth/*`, mutations, and public storefront traffic.
6. **Module Hooks (`collectOfflineHooks`)**
   - Merges `CORE_OFFLINE_HOOKS` (`core.settings`, `core.module_layout`, `core.catalog`, `core.orders`, etc.) with each vertical's declared `offline.cacheKeys` and `offline.outboxHandlers`.

## Testing

```bash
pnpm --filter @chth/offline test
```
