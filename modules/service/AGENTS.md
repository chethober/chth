# modules/service

`@chth/module-service`. Online booking for services, salons, and rooms. Issue #11 replaces `apps/tenant-node/src/worker/modules/booking.ts`.

The folder is `service`, not `booking`. Older ids `book` and `booking` are aliases and stored values. `canonicalModuleId('book')` returns `service`.

## Commands

```bash
pnpm --filter @chth/module-service typecheck
pnpm --filter @chth/module-service test
```

## Contract

- Routes: `/api/modules/service`, `/api/modules/book`, `/api/modules/booking`.
- New tables: `service_` prefix. Existing `bookings` and `staff_schedules` keep their names.
- Screens: slot calendar (`web/public.tsx`), staff timeline (`web/desk.tsx`), weekly schedule (`web/admin.tsx`). Not a generic table.
- Times are 24-hour. Display calendar follows `business_settings.calendar_system` (Gregory or Jalali). Store instants as ISO-8601 UTC.

## Rules

- Onboarding presets (`apps/chth-app/src/worker/verticals.ts`) and `@chth/types` `MODULE_IDS` now use `service`; `canonicalModuleId('book')` and `hasModulePermission(..., 'service.*')` remain aliases for backwards compatibility with older stored payloads.
- A permission grant of `book` satisfies `service.*` via `hasModulePermission`.
- Follow `docs/guides/add-a-module.md`.
