# Naming and conventions

## Modules and ids

| Canonical id | Package | Route | Legacy prefixes that hit the same router |
|---|---|---|---|
| `cafe` | `@chth/module-cafe` | `/api/modules/cafe` | `/api/modules/cafe-menu` |
| `gym` | `@chth/module-gym` | `/api/modules/gym` | — |
| `store` | `@chth/module-store` | `/api/modules/store` | `/api/modules/storefront` |
| `service` | `@chth/module-service` | `/api/modules/service` | `/api/modules/book`, `/api/modules/booking` |

Import ids from `@chth/module-sdk` (`VERTICAL_IDS`, `canonicalModuleId`). `@chth/types` still exports `MODULE_IDS` with `book` until #4 and #11. Treat a stored `book` as `service`.

Core ids are `auth`, `settings`, `catalog`, `orders`, `accounting`, `hr`, `crm`, `branding`. They are not folders under `modules/`.

`/api/modules/inventory/*` is catalog. `/api/modules/loyalty/*` is crm.

## Surfaces

| Product name | Code id | Custom domain | Path on `*.chth.app`, `*.workers.dev`, localhost |
|---|---|---|---|
| Public | `public` | `domain.tld` | `/` |
| Daily | `desk` | `daily.domain.tld` (also `desk.`) | `/daily`, `/desk`; `/panel` redirects to `/daily` |
| Admin | `admin` | `admin.domain.tld` | `/admin` |

Panel slots and permission surfaces use `public`, `desk`, and `admin`.

## Files

- Folders and non-component files: `kebab-case`.
- React components: `PascalCase.tsx` in the module's `web/` folder.
- A module's public export is `modules/<id>/src/index.ts` and the binding is `<id>Module` (`serviceModule`).
- Tests: `tests/<name>.test.ts` with `node --test`. Cafe and gym keep their current `tests/*.{mjs,cjs}` scripts.
- SQL: `modules/<id>/migrations/NNNN_snake_name.sql`.

## Routes

- Vertical HTTP routes: `/api/modules/<id>/<resource>` on the module router. The resource is kebab-case (`shipping-zones`).
- Core routes stay under `/api/<core>/...` as they are in `apps/tenant-node/src/worker/core`.
- Branding (#8) uses `/api/branding`, `/api/branding/feedback`, and `/api/branding/partnership`.
- Identity (#5) uses the `/id` prefix in ADR-007. Dashboard routes stay on `/api/...` of `apps/chth-app`.

## D1 tables

Existing tables keep their names (`dining_tables`, `gym_exercises`, `bookings`, `shipping_zones`, `orders`, …). Do not rename them in a feature PR.

New tables use a prefix:

| Owner | Prefix | Example |
|---|---|---|
| cafe | `cafe_` | `cafe_stations` |
| gym | `gym_` | `gym_checkins` |
| store | `store_` | `store_variants` |
| service | `service_` | `service_rooms` |
| branding | `branding_` | `branding_profile` |
| platform ledger | `chth_module_migrations` | already created by the worker |

Columns are `snake_case`. Primary keys are text ids with a short prefix (`svc_`, `ex_`). Timestamps are ISO-8601 text in UTC. Money is an integer number of cents in new tables. The existing `orders.total_amount` column is a major-unit real; leave it until a dedicated migration says otherwise.

## Migrations

See [add a migration](./guides/add-a-migration.md). Filename stem equals the manifest id. Never edit a migration that has been applied. Add the next number.

## Env vars

| Prefix | Where |
|---|---|
| `CHTH_` | platform origins and keys (`CHTH_ID_ORIGIN`, `CHTH_JWKS_URL`) |
| `TENANT_` | one tenant node (`TENANT_ID`, `TENANT_OWNER_ID`, `TENANT_VERTICAL`) |
| `AD_` | ad network (`AD_SERVE_URL`) |

A new module-specific variable is `CHTH_<MODULE>_<NAME>` in uppercase, documented in that module's `AGENTS.md`, and listed in `.dev.vars.example` with a placeholder. Do not commit real values.

## i18n keys

`[a-z][a-z0-9]*([._][a-z0-9]+)*`, shared by `fa.json` and `en.json`. `title` is required. Values are the translated strings. The key is not an English sentence.

Permission ids: `<module>.<action>` such as `service.schedule.write`.
Panel ids: `<module>.<surface>.<name>` such as `cafe.desk.kds`.
Offline keys: `<module>.<resource>`.

## Git

- Branch: `cursor/<topic>-e073` for this agent. Other agents follow their own prefix.
- Commit: imperative subject, body explains why.
- PR title: `<type>: <what> (#N)`. Body includes `Closes #N` or `Part of #N`.
- Cheth merges. The author does not.
- Run `pnpm typecheck && pnpm build && pnpm test` before committing.

## Tests

`node --test` (Node 22). Workspace packages that ship TypeScript tests use:

```bash
node --experimental-strip-types --test tests/*.test.ts
```

Tenant-node, chth-app, chth-ad, and chth-id also load `tests/sql-loader.mjs` so `import x from './file.sql'` works. See [testing](./guides/testing.md).
