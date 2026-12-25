# CHTH docs

Start here after [AGENTS.md](../AGENTS.md) and [ARCHITECTURE.md](../ARCHITECTURE.md).

## Decisions

[docs/adr](./adr/README.md) — accepted ADRs. The newest accepted ADR wins when prose disagrees.

| ADR | Decision |
|---|---|
| [001](./adr/001-monorepo-layout.md) | Monorepo layout, naming, one pnpm lockfile |
| [002](./adr/002-module-contract.md) | How a vertical plugs into tenant-node |
| [003](./adr/003-standalone-cafe-gym.md) | Keep `apps/cafe` and `apps/gym` live until module parity |
| [004](./adr/004-ads-only.md) | Ads are the only CHTH revenue |
| [005](./adr/005-offline-first-admin.md) | Admin PWAs work offline |
| [006](./adr/006-kit-canonical-legacy.md) | Superseded by ADR-014 |
| [007](./adr/007-identity-on-chth-app.md) | Identity is `https://chth.app/id` |
| [008](./adr/008-dashboard-deploy-only.md) | Deploy only from the chth.app dashboard |
| [009](./adr/009-core-branding.md) | Core branding on every tenant |
| [010](./adr/010-service-booking-module.md) | Service is the booking vertical |
| [011](./adr/011-store-module.md) | Store module and checkout |
| [012](./adr/012-platform-ci-and-gated-deploy.md) | Per-package CI and manual platform deploy |
| [013](./adr/013-identity-cutover.md) | `/id` on chth.app; `id.chth.me` and `id.chth.wtf` stay until cut-over |
| [014](./adr/014-one-ui-package.md) | `@chth/ui` is the only UI package |
| [015](./adr/015-module-block-registry-and-composer.md) | Module block registry and page composer |
| [016](./adr/016-offline-conflict-and-security.md) | Offline cache retention, conflict resolution, and security |
| [017](./adr/017-unified-ui-and-base-domain.md) | Unified UI tokens and one base domain |

## Guides

| Guide | Use it when you |
|---|---|
| [Deploy](./deploy.md) | See how a business or a platform worker is deployed |
| [Add a module](./guides/add-a-module.md) | Add or extend cafe, gym, store, or service |
| [Add a migration](./guides/add-a-migration.md) | Add a D1 table or column |
| [i18n and RTL](./guides/i18n-rtl.md) | Add copy, layout, dates, or digits |
| [UI package](./guides/ui.md) | Use `@chth/ui` |
| [Offline](./guides/offline.md) | Touch the admin cache or the outbox |
| [Testing](./guides/testing.md) | Add or run tests |
| [Identity](./guides/identity.md) | Sign-in, tokens, scopes, cookies, or the `/id` cut-over |
| [Local development](./guides/local-dev.md) | Install, set local env and D1, and run a worker |
| [Conventions](./conventions.md) | Name a file, route, table, env var, or commit |

## Modules

Notes for the verticals and core branding that already have a file under `docs/modules/`. Gym's module note is not here yet.

| Note | What it covers |
|---|---|
| [Booking](./modules/booking.md) | `@chth/module-service`: slots, holds, classes, waitlist |
| [Branding](./modules/branding.md) | Core about, contact, feedback, and partnership (ADR-009) |
| [Cafe](./modules/cafe.md) | `@chth/module-cafe` and the parity matrix against `apps/cafe` |
| [Store](./modules/store.md) | `@chth/module-store`: catalog, cart, checkout, pick-pack |

## Area notes

Every folder directly under `apps/`, `modules/`, and `packages/` has an `AGENTS.md` for commands and local rules.
