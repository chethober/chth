# 016. Offline cache retention, conflict resolution, and security

Date: 2026-12-24

Status: Accepted

## Context

`ADR-005` established that Admin and Daily PWAs operate offline using `@chth/offline` and a single per-origin IndexedDB database (`chth_tenant_offline`). Issue #9 requires completing the shared offline layer with clear rules for retention, conflicts, logout/user-switch wiping, service worker caching, and payload encryption trade-offs.

Previously, `apps/tenant-node/src/web/offline.ts` opened `chth_tenant_offline` v1 with an unscoped `snapshot` key and a simple `outbox` without `Idempotency-Key`, `baseVersion`, backoff, conflict detection, or logout wipe. The `/sw.js` endpoint was a no-op stub.

## Decision

1. **Scope and retention.**
   - Offline caching and outbox queueing apply **only** to authenticated Admin and Daily (`desk`) surfaces. Public storefront pages and auth endpoints (`/api/auth/*`, `/api/chth/*`) are never cached by `@chth/offline`.
   - Every cache record is scoped by `{ origin, tenantId, userId, resource }` with key format `${origin}::${tenantId}::${userId}::${resource}`.
   - Default retention TTL is `OFFLINE_RETENTION_DAYS = 7` (configurable per resource).
   - Cache size is bounded with LRU eviction (`DEFAULT_CACHE_MAX_BYTES = 20 MiB`, configurable).
   - Clients call `navigator.storage.persist()` best-effort and surface `lastSyncedAt` in the UI.
   - Schema v2 upgrades `chth_tenant_offline` non-destructively from v1, adding `cache`, `meta`, and `outbox_v2` stores while preserving and migrating any queued v1 `outbox` items.

2. **Ordered idempotent outbox.**
   - Mutations are queued in FIFO order per user with:
     - `idempotencyKey` (auto-generated UUID, sent via `Idempotency-Key` header)
     - optional `baseVersion` / `etag` (sent via `X-CHTH-Base-Version` / `If-Match`)
     - optional `dependsOn` item id so dependent mutations never flush before their parent succeeds
     - `maxAgeMs` (default 7 days)
     - exponential backoff with jitter (`computeBackoffMs`)
   - Flush triggers: Background Sync (`chth-outbox-sync`) when supported, plus `online` and `visibilitychange` fallbacks.

3. **Conflict policy (accepted by Cheth, 2026-12-13).**
   - **Additive creates** (`resourceKind: 'additive'`, e.g., new order, new check-in, new log entry): deduplicated by `Idempotency-Key` on the server; never conflict.
   - **Simple settings** (`resourceKind: 'setting'`): field-level last-writer-wins by server `updated_at`.
   - **Money, stock, and order status** (`resourceKind: 'money' | 'stock' | 'order_status'`): **never auto-overwrite**. When the server returns `409 Conflict` with `{ serverVersion, serverState, message }`, the server version wins, the queued item moves to `status: 'conflict'`, and the UI shows both versions in an explicit resolution prompt (`accept_server` or `retry_with_server_version`).
   - **Deletes**: lose to later edits unless explicitly confirmed by the user.

4. **Security and wipe rules.**
   - Never store auth tokens, session cookies, passwords, or secrets in IndexedDB.
   - Shared-tablet Staff PIN sessions default to non-persistent / session-only behavior (`rememberDevice: false`).
   - On **logout**, **session expiry (`401`)**, or **user switch** (`enforceUserScope`), the client wipes:
     - all `@chth/offline` IndexedDB stores (`cache`, `outbox_v2`, `meta`, and legacy `snapshot`/`outbox`)
     - Cache Storage entries prefixed with `chth-`
     - SW-held caches via `{ type: 'CHTH_WIPE_OFFLINE' }` message.

5. **Encryption trade-off decision.**
   - Payload encryption in IndexedDB is **off by default**, with an optional `OfflineCryptoAdapter` hook (`encrypt(plain)` / `decrypt(cipher)`).
   - Rationale: deriving an ephemeral key solely from in-memory session state breaks offline cold-reload (defeating offline POS), while storing the key in `localStorage` or IndexedDB adds no real security beyond browser same-origin isolation. The primary protections are: never storing credentials/tokens in IDB, per-user scoping, short retention (7 days), and immediate wipe on logout/user-switch/expiry.

6. **Service worker strategy.**
   - Versioned precache for app shell assets and navigation fallback.
   - Network-first with cache fallback **only** for authenticated Admin/Daily GET `/api/*` requests.
   - Explicit network-only (never cached) for `/api/auth/*`, `/api/chth/*`, mutating HTTP methods, and public storefront APIs.
   - Explicit update flow via `SKIP_WAITING` message.

## Consequences

- `@chth/offline` becomes the single offline engine for tenant-node and (later, as parity lands) standalone `apps/cafe` and `apps/gym` admin surfaces.
- Financial, inventory, and order-status integrity is preserved even under concurrent offline edits.
- Shared tablets never leak one staff member's cached state into another's session.
