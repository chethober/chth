# ADR-005: Offline-first admin PWAs

Date: 2026-12-11
Status: Accepted

## Context

Owners and staff install the admin and Daily surfaces as PWAs and keep working when the network drops. Tenant-node already has an IndexedDB snapshot and outbox in `apps/tenant-node/src/web/offline.ts` (database `chth_tenant_offline`) used by the Daily POS. Cafe and gym each have their own offline clients. Issue #9 builds the shared layer.

## Decision

- Admin and Daily PWAs cache the data they need to operate and queue mutations in an outbox.
- Retention of the on-device snapshot is 7 days (`OFFLINE_RETENTION_DAYS` in `@chth/offline`).
- On reconnect, the client replays the outbox in order. The conflict rule for #9 is: the server copy wins for records the device did not edit; a queued mutation is applied if the server row's version still matches the version the device edited; otherwise the mutation is returned to the UI as a conflict and is not silently dropped.
- Logout clears the snapshot, the outbox, and any cached media for that origin.
- Each vertical declares `offline.cacheKeys` and `offline.outboxHandlers` on its module. The shared layer reads those names. Declaring a key does not cache anything until #9 consumes it.
- `@chth/offline` currently re-exports the hook type and the constants. The implementation stays in #9. Do not open a second IndexedDB database before that.

## Consequences

- #8, #10, #11, #12, and #13 declare keys now and call the #9 API once it exists.
- The current Daily snapshot of catalog and orders keeps working unchanged.
- Service workers stay per origin (`/sw.js` on each surface) so the three PWAs do not share a cache.
