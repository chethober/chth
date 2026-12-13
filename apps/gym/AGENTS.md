# apps/gym

Standalone gym, version 1.4.0, live at chth.space. UI comes from `@chth/ui` (ADR-014). ADR-003: keep it deployable, port features into `modules/gym`, retire it only after the parity checklist and Cheth's sign-off.

Package name: `chth-gym`. Lockfile: the repo root `pnpm-lock.yaml`. Do not add `package-lock.json`.

## Commands

```bash
pnpm --filter chth-gym typecheck
pnpm --filter chth-gym build
pnpm --filter chth-gym test
```

Tests include `tests/offline.test.cjs` and `tests/landing.test.cjs`.

## Rules

- Production bugfixes land here when the live gym needs them. Port the same behavior into `modules/gym` when that screen exists there.
- `src/frontend/landingUi.ts` is the marketing landing. ADR-008 removes it in a follow-up that also updates `tests/landing.test.cjs`. The tracker UI stays.
- Sign-in still talks to the current identity host. New docs use `https://chth.app/id` (ADR-007). Do not change the Wrangler vars in an agent PR.
- The nested `.github/` folder was removed (#7). Do not add it back. Cheth deploys this app with `wrangler` until parity. No workflow migrates `jesm-db` (ADR-003, ADR-008, ADR-012). Root CI runs the scripts below.
- `migrations/` here is this app's D1 history (`jesm-db` in the npm scripts). Tenant migrations go in `modules/gym/migrations`.
- Offline behavior is part of parity. Do not drop `tests/offline.test.cjs`.
