# Offline

ADR-005 is the decision. This note is where the code lives today and what a module declares.

## Today

`apps/tenant-node/src/web/offline.ts` opens IndexedDB `chth_tenant_offline`:

- `snapshot` — last catalog and orders for the Daily POS
- `outbox` — queued requests (`url`, `method`, `body`, `surface`, `queuedAt`)

`DeskSurface` writes the snapshot when a fetch succeeds and reads it when a fetch fails. The service worker at `/sw.js` is still a claim-and-pass-through script so each origin can install. It does not cache API responses yet.

`apps/cafe` and `apps/gym` have their own offline clients. They stay until those apps are retired (ADR-003).

## What a module declares

```ts
offline: {
  cacheKeys: ['service.appointments'],
  outboxHandlers: ['service.appointments.create'],
}
```

Names start with the module id. #9's shared layer is the consumer. `@chth/offline` exports `OfflineHooks`, `OFFLINE_DB_NAME`, and `OFFLINE_RETENTION_DAYS` (7). It does not open a database yet.

## Rules #9 will implement

- Keep the snapshot for 7 days, then drop it.
- Replay the outbox in order when the browser fires `online`.
- If the device edited a row and the server version is still the version the device saw, apply the mutation. Otherwise return the mutation to the UI as a conflict.
- On logout, delete the snapshot, the outbox, and cached media for that origin.

Until #9, keep using `offlineStore` for the Daily POS. Do not add a second database name.
