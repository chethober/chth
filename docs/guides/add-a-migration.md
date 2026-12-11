# Add a D1 migration

Tenant databases are SQLite (Cloudflare D1). The historical schema is one file, `apps/tenant-node/src/db/tenant-schema.sql`, applied by `ensureTenantSchema` when `business_settings` is missing. Later column adds in that function use `ALTER TABLE ... ADD COLUMN` and ignore the "duplicate column" error.

New vertical SQL does not go in that file. It goes in the module.

## Steps

1. Pick the next number for that module: `0001`, then `0002`. Look in `modules/<id>/migrations/` and in the `migrations` array.
2. Add `modules/<id>/migrations/0001_room_table.sql`. The stem matches `NNNN_snake_name`: four digits, underscore, lowercase words.
3. Write idempotent SQL. `CREATE TABLE IF NOT EXISTS`, `CREATE INDEX IF NOT EXISTS`. A failed statement is retried from the start of that migration on the next request, so the second run must succeed after a partial first run.
4. Put the same id and the same SQL text on the module:

```ts
migrations: [{ id: '0001_room_table', sql: '<exact file contents>' }],
```

5. Run `pnpm --filter @chth/tenant-node test`. `tests/module-contract.test.ts` reads the directory and compares each file to the manifest.

On the next `/api/*` request the worker creates `chth_module_migrations` if needed, skips ids already stored, runs pending SQL in id order, and inserts the id. Do not edit a row or a file after it has been applied anywhere. Add `0002_...` instead.

## Tables

New tables use the prefix in [conventions](../conventions.md) (`service_rooms`, not `rooms`). Columns are `snake_case`. Primary keys are text. Times are ISO-8601 UTC text.

`BEGIN` and `END` appear in triggers. `splitSqlStatements` in `apps/tenant-node/src/worker/core/db.ts` keeps a trigger body together. End each ordinary statement with `;`.

## Standalone apps

`apps/cafe/migrations` and `apps/gym/migrations` are the live databases of those products. Leave them on their own numbering. A tenant-module migration is a new file under `modules/`, not a copy of `0007_menu_languages.sql` with the same statements against different table names, unless the port truly creates that table.

The one-off production data move (standalone D1 → tenant D1) is a script in the parity PR, not a module migration. See ADR-003.

## Core schema

A column every tenant needs, regardless of vertical, is a core change in `ensureTenantSchema` (an idempotent `ALTER`) plus a note in the core `AGENTS.md`. Branding tables for #8 use the `branding_` prefix and may live in a core migration helper next to `applyModuleMigrations`. They are not a fifth vertical.
