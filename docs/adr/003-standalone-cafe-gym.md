# ADR-003: Standalone cafe and gym versus tenant modules

Date: 2026-12-11
Status: Accepted

## Context

`apps/cafe` (chth.cafe 1.7.0, kit v2) and `apps/gym` (chth.gym 1.4.0, live at chth.space) are single-tenant production apps with real data. They were imported with history. Each vendors kit v2 in `src/chth-kit`, ships its own migrations, tests, and a nested `.github/`.

Tenant-node already has small multi-tenant routers: `cafe-menu.ts`, `gym.ts`, plus storefront and booking. Those routers are not the standalone products. Replacing the live apps in place would drop features and data.

Cheth accepted this recommendation on 2026-12-11.

## Decision

1. Keep `apps/cafe` and `apps/gym` deployable. This ADR does not change their Wrangler config, domains, or data.
2. Treat both apps as transitional. New multi-tenant work goes to `modules/cafe` and `modules/gym`.
3. Port features from the standalone apps into those modules, replacing the small tenant-node routers when the module reaches the same behavior.
4. Ship one one-off data migration per app, from that app's D1 database into the tenant schema, before any live business is moved.
5. Retire a standalone app only after the parity checklist below is true on a live tenant and Cheth says so.
6. Nested `.github/workflows` inside `apps/cafe` and `apps/gym` are historical. GitHub runs workflows only from the repo-root `.github/workflows`. Do not copy those nested workflows to the root. Do not add a per-app deploy (ADR-008).

### Cafe parity checklist

- [ ] Public menu, ordering, order status, and receipt
- [ ] Daily board: waiting / preparing / ready, full-screen kitchen, till, checklist, customer club, clock-in/out
- [ ] Admin: finances, menu and options, stock, recipes, suppliers, staff, Telegram alerts, events
- [ ] fa and en copy (keep ar, ru, es catalogs while porting)
- [ ] Offline outbox for the till
- [ ] CHTH sign-in through `https://chth.app/id` (ADR-007)
- [ ] One-off D1 migration, rehearsed on a copy of production data
- [ ] Verified live by Cheth

### Gym parity checklist

- [ ] Exercise library, routines, active workout, sets, rest timer, PRs
- [ ] Analytics, weekly plan, daily check-in, public program pages
- [ ] Offline workout log and sync
- [ ] fa and en copy (keep the other catalogs while porting)
- [ ] CHTH sign-in and reminders through the platform identity
- [ ] One-off D1 migration, rehearsed on a copy of production data
- [ ] Verified live by Cheth

Marketing landing pages are removed by ADR-008. They are not part of parity. The product surfaces above are.

## Consequences

- Two implementations of cafe and of gym exist until the checklists are done. The module is the one that grows. The standalone app is maintained so production keeps running.
- Bugfixes that production needs land in the standalone app. The same behavior is ported to the module when the module already has that screen.
- Retiring an app is a later PR: remove the folder, the workspace member, and any root workflow that referenced it, after the live check.
