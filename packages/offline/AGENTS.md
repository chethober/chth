# packages/offline

`@chth/offline`. Shared offline-first cache, ordered idempotent outbox, conflict policy helpers, service worker strategy, logout wipe, and React hooks for Admin and Daily PWAs. See ADR-005, ADR-016, and `docs/guides/offline.md`.

## Commands

```bash
pnpm --filter @chth/offline typecheck
pnpm --filter @chth/offline build
pnpm --filter @chth/offline test
```

## Exports

- `@chth/offline`: `OfflineCache`, `OfflineOutbox`, `createIndexedDbBackend`, `createMemoryOfflineBackend`, `wipeOfflineData`, `enforceUserScope`, `classifySwRequest`, `buildTenantServiceWorker`, `CORE_OFFLINE_HOOKS`, `collectOfflineHooks`, `computeBackoffMs`, `startAutoSync`, `OFFLINE_DB_NAME`, `OFFLINE_RETENTION_DAYS`, `DEFAULT_CACHE_MAX_BYTES`.
- `@chth/offline/react`: `useOfflineStatus`, `useOutboxState`, `useCachedResource`.

## Hard rules

- Admin and Daily (`desk`) surfaces only; never cache public storefront pages or `/api/auth/*`.
- Never store tokens, passwords, or secrets in IndexedDB.
- Money, stock, and order-status mutations are never auto-overwritten on `409 Conflict`.
- Wipe IndexedDB + Cache Storage + SW caches on logout, `401` session expiry, or user switch.
