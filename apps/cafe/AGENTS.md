# apps/cafe

Standalone cafe, version 1.7.0, kit v2 vendored in `src/chth-kit`. It is live. ADR-003: keep it deployable, port features into `modules/cafe`, retire it only after the parity checklist and Cheth's sign-off.

Package name: `chth-cafe-manager`. Lockfile: the repo root `pnpm-lock.yaml`. Do not add `package-lock.json`. Scripts use `pnpm run`.

## Commands

```bash
pnpm --filter chth-cafe-manager typecheck
pnpm --filter chth-cafe-manager build
pnpm --filter chth-cafe-manager test
```

## Rules

- Production bugfixes land here when the live cafe needs them. Port the same behavior into `modules/cafe` when that screen exists there.
- The control plane under `control-plane/` and its marketing landing are retired by decision (ADR-008). Deleting them is a follow-up that also updates `tests/control-plane.test.mjs`. Do not add features to the control plane. Do not document `deploy:control-plane` as a supported path.
- Nested `.github/` is historical. Do not copy it to the repo root.
- `migrations/` here is this app's D1 history. Tenant migrations go in `modules/cafe/migrations`.
- The README's deploy button targets the archived repo. ADR-008 wins.
- fa, en, ar, ru, and es catalogs in `src/i18n` stay. New module copy uses stable ids (docs/guides/i18n-rtl.md).
