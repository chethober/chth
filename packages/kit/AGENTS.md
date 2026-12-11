# packages/kit

`@chth/kit`. Prebuilt kit (`dist/`) used by chth-app, tenant-node, `@chth/ui`, and `@chth/auth-sdk`. The builder is `apps/chth-hub/kit`.

ADR-006: #6 replaces this build with kit v2 and moves the current snapshot to `@chth/kit-legacy`. Until that merges, keep importing this package from platform apps. Do not vendor another copy.

## Commands

```bash
pnpm --filter @chth/kit typecheck
pnpm --filter @chth/kit build
```

Both scripts are no-ops. The files in `dist/` are the build. Rebuild from the hub (`pnpm --filter chth-hub kit:build`) only inside #6.

## Rules

- Public entry points are the `exports` map in `package.json` (`./ui`, `./shell`, `./locales`, `./brand`, …).
- Vazirmatn files live in the kit. New UI uses them for Persian and Arabic.
- Do not edit `dist/` by hand.
