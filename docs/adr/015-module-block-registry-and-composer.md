# 015. Module block registry and page composer

Date: 2026-12-24

Status: Accepted

## Context

Each tenant-node business serves three surfaces: Public (`/` and vertical routes), Daily (`/daily`, code id `desk`), and Admin (`/admin`). Previously:

- Public home blocks in `apps/tenant-node/src/web/surfaces/public/PublicSurface.tsx` were largely hardcoded by `item_type` (with a cafe-only section list added in PR #35).
- Daily tabs in `apps/tenant-node/src/web/surfaces/desk/DeskSurface.tsx` were ordered from a cafe-only config plus appended vertical tabs.
- `ChthModule.panels` defined at most one component slot per surface, and `ChthModule.settings` was declared without schema-validated storage or UI.
- `business_settings.module_configs_json` and `enabled_modules_json` existed but were unvalidated across all four verticals.

Product decision (#21): owners must be able to enable, order, and configure every Public and Daily block across all four verticals (`cafe`, `gym`, `store`, `service`) from Admin, including multi-module combinations (for example, a cafe with a store or a gym with class booking), with a draft-then-publish workflow.

## Decision

1. **Shared block registry in `@chth/module-sdk`.**
   - Add `packages/module-sdk/src/blocks.ts` defining `ModuleBlockDefinition`, `BlockSettingField`, `BlockVisibilityRule`, `CORE_PUBLIC_BLOCKS`, `CORE_DAILY_BLOCKS`, `assertModuleBlocks`, `validateBlockSettings`, and `collectBlockRegistry`.
   - Extend `ChthModule` with an optional `blocks?: readonly ModuleBlockDefinition[]` field while keeping `panels` unchanged for backwards compatibility.
   - Register core shared blocks for Public (`hero`, `announcement`, `promos`, `hours`, `about`, `gallery`, `contact`, `forms`, `events`, `reviews`) and Daily (`pos`, `orders`, `inbox`, `tasks`, `shifts`), plus each vertical's blocks in its module manifest:
     - `cafe`: `cafe.menu` (public), `kds` (desk)
     - `gym`: `gym.overview` (public), `gym` (desk)
     - `store`: `store.catalog` (public), `store` (desk)
     - `service`: `service.booking` (public), `book` (desk)

2. **Per-tenant config storage.**
   - Store the composer configuration inside the existing `business_settings.module_configs_json` column (no destructive migration or new table needed on existing tenants):
     - `layout`: published `{ publicBlocks, dailyTabs, verticals }` configuration.
     - `draftLayout` and `draftEnabledModules`: optional unpublished draft saved by Admin.
     - `cafe`: kept in sync on publish for backwards compatibility with the PR #35 cafe-scoped helpers (`apps/tenant-node/src/web/cafeConfig.ts`).
   - Store active canonical verticals in `business_settings.enabled_modules_json` (non-empty array of `cafe | gym | service | store`).
   - Legacy `parsed.cafe.{publicSections, dailyTabs}` configs migrate cleanly on read (`menu` -> `cafe.menu`).

3. **Typed API and draft-then-publish workflow.**
   - `GET /api/modules/layout` returns the published `enabledModules`, `layout`, `hasDraft`, `registry` metadata, and (only for authenticated admins) `draft`.
   - `PUT /api/modules/layout` (admin-only) validates `enabledModules`, block/tab/vertical ids, and every block's `settings` against its schema before saving as either `mode: 'draft'` or `mode: 'publish'`.
   - `POST /api/modules/layout/publish` (admin-only) promotes the stored draft to live, clears the draft, and bumps `sync_state.version`.
   - `POST /api/modules/layout/discard-draft` (admin-only) removes the stored draft without affecting live pages.
   - `PUT /api/settings` validates `enabled_modules_json` and `module_configs_json` when provided.
   - Authenticated admins can preview unpublished changes live via `/?preview=draft`.

4. **Page composer and Admin editor.**
   - `PublicSurface.tsx` renders `/` strictly from `layout.publicBlocks` in the owner's chosen order (respecting active modules and block settings) and passes `sections` to vertical routes (`/menu`, `/gym`, `/store`, `/book`).
   - `DeskSurface.tsx` renders all 9 Daily tabs strictly in `layout.dailyTabs` order (filtered by enabled state, active module, and permissions).
   - `ModuleLayoutEditor.tsx` in Admin uses `@chth/ui` (`SortableList`, `Switch`, `Drawer`, `SchemaForm`, `PreviewFrame`, `Tabs`, `Badge`, `Button`, `Notice`) for editing active modules, presets, block order, block settings, live preview, and draft/publish actions.

5. **Offline hooks reserved for #9.**
   - Cache key: `core.module_layout`.
   - Outbox handler: `core.module_layout.save`.
   - Conflict policy: field-level last-writer-wins for simple layout/module settings (per ADR-005).

## Consequences

- Multi-module tenants compose `/` and Daily coherently without hardcoded `item_type` switches or duplicate heroes.
- Zero breaking changes for existing tenants: missing `module_configs_json` falls back to default order matching prior behavior, and legacy `cafe` layouts upgrade automatically.
- No plans, licensing, or feature gating are introduced (ADR-004): all four verticals and all blocks remain free.
- Standalone `apps/cafe` and `apps/gym` are unaffected (ADR-003).
