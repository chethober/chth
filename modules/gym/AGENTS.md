# modules/gym

`@chth/module-gym`. Exercise library, programs, check-ins. Issue #13 ports `apps/gym` and replaces `apps/tenant-node/src/worker/modules/gym.ts`.

## Commands

```bash
pnpm --filter @chth/module-gym typecheck
pnpm --filter @chth/module-gym test
```

## Contract

- Id `gym`. No legacy alias.
- New tables: `gym_` prefix. Existing `gym_exercises` and `gym_programs` stay in the tenant schema file.
- Panels: `web/public.tsx` (programs), `web/desk.tsx` (check-in), `web/admin.tsx` (exercises).
- GIF URLs use `GYM_CDN_BASE_URL` on the tenant worker. Do not hard-code a CDN host in the module.

## Rules

- The standalone app is the full product. This module is the multi-tenant port. See the parity list in ADR-003.
- Offline keys `gym.exercises` and `gym.programs` are declarations for #9.
- Follow `docs/guides/add-a-module.md`.
