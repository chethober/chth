# Testing

Node 22. The runner is `node --test`.

## Commands

From the repo root, before a commit:

```bash
pnpm typecheck
pnpm build
pnpm test
```

CI (`.github/workflows/ci.yml`) runs the same scripts with `pnpm --filter`, one job per affected package. A package with a `release` script also builds its local release bundle in that job. `pnpm --filter chth-hub run test:visual` is the Playwright state matrix. CI runs it when `apps/chth-hub`, `packages/kit`, or `packages/ui` changes, and on the full suite. The required check is the job named `ci`. See [deploy](../deploy.md).

One package:

```bash
pnpm --filter @chth/module-service test
pnpm --filter @chth/tenant-node test
pnpm --filter @chth/module-sdk test
```

## Where tests go

| Area | Command inside the package | Files |
|---|---|---|
| `packages/module-sdk`, `modules/*` | `node --experimental-strip-types --test tests/*.test.ts` | `tests/*.test.ts` |
| `apps/tenant-node`, `chth-app`, `chth-ad`, `chth-id` | same, plus `--import ../../tests/sql-loader.mjs` | `tests/*.test.ts` |
| `apps/cafe`, `apps/gym`, `apps/chth-hub` | the `test` script already in `package.json` | existing `tests/*` |

`tests/sql-loader.mjs` turns `import sql from './file.sql'` into a string. Use it for worker tests that import the schema.

`apps/tenant-node/tests/d1-shim.ts` is an in-memory D1. Pass the schema path so `business_settings` exists, then call `createTenantApp()`. `ensureTenantSchema` also creates `chth_module_migrations` on the first `/api` request.

## What to cover

- A new route: status code, auth, and the legacy alias (`/api/modules/book` and `/api/modules/service` return the same handler).
- A new migration: the file and the manifest match. The contract test already checks every `modules/*/migrations/*.sql`.
- A permission helper change: cases for `*`, `daily:*`, the module id, `book` → `service`, and a stranger id. See `packages/module-sdk/tests/contract.test.ts`.
- fa and en: `defineModule` throws when keys differ. A module test asserts the Persian `title` so a placeholder cannot land unnoticed.

Cafe and gym tests are part of `pnpm test`. A change that breaks `apps/cafe` or `apps/gym` is a break of a live app (ADR-003), even when the edit was meant for a module.

## Fixtures

Use fake names (`tnt_test`, `Jane Doe` only where a test already does). Do not paste a real business name, menu, or customer export into a fixture. This repo is public.
