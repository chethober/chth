# Add or extend a vertical module

The four verticals already exist: `modules/cafe`, `modules/gym`, `modules/store`, `modules/service`. Extend those packages. A new vertical needs an ADR first (ADR-001).

Read ADR-002 and the module's `AGENTS.md` before editing.

## Folder

```text
modules/<id>/
  package.json          # name @chth/module-<id>
  tsconfig.json
  AGENTS.md
  src/index.ts          # export const <id>Module = defineModule(...)
  src/i18n/fa.json
  src/i18n/en.json
  migrations/NNNN_snake_name.sql
  web/public.tsx        # add when you build the panel
  web/desk.tsx
  web/admin.tsx
  tests/module.test.ts
```

`apps/tenant-node/src/worker/modules/verticals.ts` already lists the four modules. `registry.ts` pairs each module with the router that still lives under `apps/tenant-node/src/worker/modules/`. The host mounts `/api/modules/<id>` and every alias from the manifest.

## Manifest

`defineModule` in `@chth/module-sdk` checks the shape. A module that fails the check throws when the worker loads.

```ts
import { defineModule, type ModuleRouter } from '@chth/module-sdk';
import fa from './i18n/fa.json' with { type: 'json' };
import en from './i18n/en.json' with { type: 'json' };

export const serviceModule = defineModule({
  id: 'service',
  title: { fa: 'نوبت‌دهی', en: 'Service booking' },
  description: {
    fa: 'رزرو آنلاین خدمات، سالن و اتاق.',
    en: 'Online booking for services, salons, and rooms.',
  },
  routeAliases: ['book', 'booking'],
  registerRoutes(router: ModuleRouter) {
    router.get('/rooms', async () => new Response(JSON.stringify({ data: [] }), {
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    }));
  },
  migrations: [{ id: '0001_room_table', sql: 'CREATE TABLE IF NOT EXISTS service_rooms (id TEXT PRIMARY KEY);' }],
  permissions: [{
    id: 'service.rooms.read',
    surfaces: ['desk', 'admin'],
    description: { fa: 'دیدن اتاق‌ها', en: 'View rooms' },
  }],
  panels: {
    admin: {
      id: 'service.admin.rooms',
      title: { fa: 'اتاق‌ها', en: 'Rooms' },
      component: './web/admin.tsx',
    },
  },
  settings: [],
  i18n: { fa, en },
  offline: { cacheKeys: ['service.rooms'], outboxHandlers: [] },
  branding: { extends: [] },
});
```

Edit the existing module object. Do not declare a second `serviceModule`. The `sql` string must be byte-for-byte the file `modules/service/migrations/0001_room_table.sql`. `apps/tenant-node/tests/module-contract.test.ts` fails when they differ. The worker bundler already loads `.sql` as text for the tenant schema; module SQL rides in the manifest so `node --test` does not need a SQL loader.

## Moving handlers out of tenant-node

1. Copy the handlers from `apps/tenant-node/src/worker/modules/<file>.ts` into `registerRoutes` in the module package.
2. Point `createVerticalMounts` at a router the module fills, or call `registerRoutes` on an empty router and delete the old file in the same PR.
3. Keep every existing path and status code. Add a test next to `tests/module-contract.test.ts` or extend `tests/tenant.test.ts`.
4. Leave `/api/modules/<alias>` mounted. Aliases are the manifest's `routeAliases`, not a second implementation.

Handlers that need `requireAuth` today should keep that check when they move. `hasModulePermission` is the check for new permission strings. A grant of `*`, `daily:*`, the module id, or the legacy id `book` satisfies a `service.*` permission.

## Panels

Build the screen in `modules/<id>/web/<surface>.tsx`. Then render it from the matching surface under `apps/tenant-node/src/web/surfaces/`. Remove the old panel in that same PR so there is one screen.

Daily is `desk`. Filter Daily tabs with the signed-in user's `permissions`, the way `DeskSurface.tsx` already does.

Use bespoke UI: cafe table map and kitchen board, gym exercise media and check-in, store variant gallery and pick-pack queue, service slot calendar and staff timeline. Shared chrome comes from `@chth/ui` (`WorkspaceShell`, `Button` variants `'primary' | 'secondary' | 'ghost' | 'danger'`).

## Settings and branding

Module settings are fields on the manifest. Persist them in a module migration, not by adding random columns to `business_settings`, unless the column is genuinely business-wide.

Core branding (about, address and map, feedback, partnership) is #8 and lives on the core, routes under `/api/branding`. A module lists `branding.extends` only when it adds a slot of copy. It does not own the forms.

## Blocks and page composer

Public and Daily blocks are declared in `@chth/module-sdk` (`blocks.ts`, see ADR-015):

- Core owns shared Public blocks (`hero`, `announcement`, `promos`, `hours`, `about`, `gallery`, `contact`, `forms`, `events`, `reviews`) and core Daily tabs (`pos`, `orders`, `inbox`, `tasks`, `shifts`).
- Each vertical registers its own blocks via the optional `blocks` field on `defineModule(...)`:
  - `id`: `<module>.<name>` for public blocks (or the desk tab id for Daily tabs), with `owner`, `surface` (`'public' | 'desk'`), `title`/`description` (`fa` and `en`), `defaultOrder`, `defaultEnabled`, optional `permissions`, and typed `settingsSchema`.
- Per-tenant layout config lives in `business_settings.module_configs_json` (`layout` published, `draftLayout` + `draftEnabledModules` draft, `cafe` synced for backwards compatibility) and `enabled_modules_json`.
- API endpoints in `apps/tenant-node/src/worker/core/settings.ts`: `GET /api/modules/layout`, `PUT /api/modules/layout` (`mode: 'draft' | 'publish'`), `POST /api/modules/layout/publish`, and `POST /api/modules/layout/discard-draft`.
- Public vertical panels (`modules/<id>/web/public.tsx`) should accept optional `sections?: { id: string; enabled: boolean }[]` so the composer can reorder or hide vertical page sections.
- Offline hooks reserved for #9: cache key `core.module_layout` and outbox handler `core.module_layout.save` (field-level last-writer-wins for simple settings).

## What you do not do

- Do not add a price, a plan, or a feature gate (ADR-004).
- Do not deploy the module as its own Worker (ADR-008).
- Do not copy `apps/cafe` or `apps/gym` into `modules/`. Port the behavior.
- Do not invent `id.chth.app` or any `id.*` host (ADR-007).
