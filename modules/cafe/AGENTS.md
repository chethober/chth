# modules/cafe

`@chth/module-cafe`. Multi-tenant cafe: table map, QR menu, kitchen board. Issue #12 ports `apps/cafe` and replaces `apps/tenant-node/src/worker/modules/cafe-menu.ts`.

## Commands

```bash
pnpm --filter @chth/module-cafe typecheck
pnpm --filter @chth/module-cafe test
```

## Contract

- Id `cafe`. Alias `cafe-menu` so `/api/modules/cafe-menu/*` stays.
- Manifest: `src/index.ts`. Copy: `src/i18n/fa.json` and `en.json` (same keys, `title` required).
- New tables: `cafe_` prefix, files in `migrations/`, same SQL on `cafeModule.migrations`.
- Panels: `web/public.tsx`, `web/desk.tsx`, `web/admin.tsx`. Daily is `desk`.
- Permissions already declared: `cafe.tables.read`, `cafe.tables.write`, `cafe.kds.read`, `cafe.kds.write`.

## Rules

- Handlers in tenant-node are the ones that run today. Move them into `registerRoutes` in the port PR. Do not duplicate them meanwhile.
- Read `apps/cafe/AGENTS.md` before copying a feature. Match behavior, including fa copy.
- Follow `docs/guides/add-a-module.md`.
