# ADR-002: Vertical module contract

Date: 2026-12-11
Status: Accepted

## Context

Tenant-node mounts four product routers by hand and keeps legacy paths (`/api/modules/cafe-menu`, `/api/modules/booking`, `/api/modules/book`, `/api/modules/storefront`). Inventory and loyalty routes are core (catalog and crm), not verticals.

Onboarding and `@chth/types` still say `book`. The canonical vertical is `service`. Feature agents (#10–#13, and branding #8) need one way to register routes, migrations, permissions, panels, settings, copy, offline hooks, and branding hooks.

## Decision

`@chth/module-sdk` defines `ChthModule` and the helpers `defineModule`, `mountModuleRoutes`, `planModuleMigrations`, `canonicalModuleId`, and `hasModulePermission`.

Each vertical exports one module object from `modules/<id>/src/index.ts`. `defineModule` rejects a module whose fa/en keys differ, whose migration ids are not `NNNN_snake_name`, or whose permissions do not start with the module id.

`apps/tenant-node` mounts every registered vertical at `/api/modules/<id>` and at each `routeAliases` entry, on one shared router. Mounting does not depend on the tenant's enabled list, matching current behavior. Enabled ids are a UI and settings concern. Stored values `book` and `booking` canonicalize to `service` through `canonicalModuleId`.

Legacy core aliases stay where they are:

| Prefix | Owner |
|---|---|
| `/api/modules/inventory/*` | core catalog |
| `/api/modules/loyalty/*` | core crm |
| `/api/catalog/*`, `/api/crm/*` | the same cores, preferred paths |

Migrations are ordered, idempotent SQL. The worker records applied ids in `chth_module_migrations`. A file under `modules/<id>/migrations/` and the `migrations` array on the manifest are the same bytes (enforced by `apps/tenant-node/tests/module-contract.test.ts`).

Panels are declared per surface (`public`, `desk`, `admin`). `desk` is the Daily surface. The host renders them; declaring a panel does not mount it until the feature PR wires the surface.

Offline cache keys and outbox handler names are declared for #9. Branding slot names are declared for #8. Neither declaration changes runtime behavior on its own.

`@chth/types` `MODULE_IDS` still lists `book` because that union sits next to the license payload #4 deletes. New module code uses `VERTICAL_IDS` from `@chth/module-sdk`. #11 updates onboarding presets when that union can change. Until then, a stored `book` means this service module.

## Consequences

- Feature PRs move handlers into `registerRoutes` and delete the matching function in `apps/tenant-node/src/worker/modules/` in the same PR.
- New routes are added on the module router, under `/api/modules/<id>/...`. Aliases keep working because they mount the same router.
- A module does not import `apps/tenant-node`. The host imports the module.
- Worked skeletons are the four packages under `modules/`. The guide [add a module](../guides/add-a-module.md) shows the full shape, including `registerRoutes`.
