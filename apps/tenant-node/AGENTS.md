# apps/tenant-node

The multi-tenant business Worker (`@chth/tenant-node`). One origin serves three PWAs. Core lives in `src/worker/core`. Vertical HTTP is mounted from `src/worker/modules/registry.ts` using the manifests in `modules/*`.

## Commands

```bash
pnpm --filter @chth/tenant-node typecheck
pnpm --filter @chth/tenant-node build
pnpm --filter @chth/tenant-node test
pnpm --filter @chth/tenant-node dev
```

`release` bundles the worker with esbuild (`scripts/package-release.mjs`) after `build`. CI runs it. `.sql` is loaded as text.

## Where to edit

| Change | Where |
|---|---|
| New vertical route | `modules/<id>` `registerRoutes`, then delete the old handler in `src/worker/modules/` in that same PR |
| Which prefixes exist | `modules/<id>/src/index.ts` `routeAliases` |
| New table | `modules/<id>/migrations` and the manifest. See `docs/guides/add-a-migration.md` |
| Core path | `src/worker/core/<name>.ts` |
| Branding | `src/worker/core/branding.ts`, `migrations/0002_core_branding.sql`, `src/web/branding/` (#8) |
| Daily / admin / public UI | `src/web/surfaces/` until the screen moves to `modules/<id>/web` |
| Offline client | `src/web/offline.ts` until #9 |

`src/worker/modules/cafe-menu.ts`, `gym.ts`, `booking.ts`, and `storefront.ts` are the live handlers. `booking.ts` is the service vertical.

## Rules

- Keep legacy prefixes mounted. `tests/module-contract.test.ts` hits `/api/modules/service`, `/book`, and `/booking`.
- `enabled_modules_json` may still contain `book`. Read it with `canonicalModuleId`.
- Do not filter mounts by the enabled list. All four verticals stay mounted.
- Do not edit `wrangler.jsonc`.
- Button variants from `@chth/ui`: `solid | soft | outline | ghost`, plus a tone. `primary` still means solid accent.
