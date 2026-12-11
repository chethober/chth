# packages/offline

`@chth/offline`. Shared offline constants for admin and Daily PWAs. ADR-005. The implementation is issue #9.

## Commands

```bash
pnpm --filter @chth/offline typecheck
pnpm --filter @chth/offline build
```

## What is here

`OFFLINE_DB_NAME` (`chth_tenant_offline`), `OFFLINE_RETENTION_DAYS` (7), and the `OfflineHooks` type re-exported from `@chth/module-sdk`.

The database that actually opens today is `apps/tenant-node/src/web/offline.ts`. Do not open a second IndexedDB in this package before #9. Modules declare `offline.cacheKeys` and `offline.outboxHandlers` on their manifest.
