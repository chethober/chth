# apps/cafe

Standalone cafe, version 1.7.0. UI comes from `@chth/ui` (ADR-014). It is live. ADR-003: keep it deployable, port features into `modules/cafe`, retire it only after the parity checklist and Cheth's sign-off.

Package name: `chth-cafe-manager`. Lockfile: the repo root `pnpm-lock.yaml`. Do not add `package-lock.json`. Scripts use `pnpm run`.

## Commands

```bash
pnpm --filter chth-cafe-manager typecheck
pnpm --filter chth-cafe-manager build
pnpm --filter chth-cafe-manager test
```

## Rules

- Production bugfixes land here when the live cafe needs them. Port the same behavior into `modules/cafe` when that screen exists there.
- The Café Cloud control plane (`control-plane/`, `deploy:control-plane`, `tests/control-plane.test.mjs`) is deleted (ADR-008, #4). Do not add it back.
- The nested `.github/` folder was removed (#7). Do not add it back. Cheth deploys this app with `wrangler` until parity (ADR-003, ADR-008, ADR-012). Root CI runs the scripts below. `pnpm --filter chth-cafe-manager release` builds a local bundle; it does not publish or deploy.
- `migrations/` here is this app's D1 history. Tenant migrations go in `modules/cafe/migrations`.
- The README's deploy button targets the archived repo. ADR-008 wins.
- fa, en, ar, ru, and es catalogs in `src/i18n` stay. New module copy uses stable ids (docs/guides/i18n-rtl.md).
