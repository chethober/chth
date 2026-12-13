# 010: Service and online booking module

- Status: Accepted
- Date: 2026-12-10

## Context

Issue #11 replaces the legacy `apps/tenant-node/src/worker/modules/booking.ts` stub and `BookingModulePanel.tsx` placeholder with the `@chth/module-service` package (`modules/service`), completing the module extraction pattern started in ADR-002.

At the same time, `packages/types` (`MODULE_IDS`) and `apps/chth-app/src/worker/verticals.ts` (`VERTICAL_PRESETS`) still carried the legacy `book` identifier alongside `modules/service` aliases (`book`, `booking`).

## Decision

1. Move all service/booking/class/resource/hold/waitlist/self-service-manage/notification backend routes into `@chth/module-service` and mount it at `/api/modules/service`, `/api/modules/book`, and `/api/modules/booking` so existing clients remain compatible.
2. Add idempotent `service_*` D1 tables (`modules/service/migrations/0001_service_booking.sql`) while keeping core `staff_schedules`, `bookings`, and `events` tables untouched. Enforce atomic concurrency protection on time intervals via `service_slot_locks` unique slot buckets plus ephemeral 10-minute `service_holds`.
3. Provide bespoke React UI surfaces in `modules/service/web/{public.tsx,desk.tsx,admin.tsx}` backed by a thin `modules/service/web/repo.ts` offline hook boundary (no full IndexedDB offline cache until #9):
   - Public: Saturday-first Jalali / Gregorian calendar, 24-hour slot picker, 10-minute hold countdown, multi-service durations, waitlist join, group classes & packs, `.ics` download, and `/book/manage/:token`.
   - Daily (`desk`): Staff timeline by hour, check-in/start/complete/no-show transitions, and walk-in quick booking.
   - Admin: Weekly calendar view with reschedule drawer, weekly schedules, breaks, business holidays & staff time-off, rooms/equipment resources, class series/packs, notifications, embed widget snippet, and utilization/revenue/no-show reports.
4. Update `MODULE_IDS` in `@chth/types` and `VERTICAL_PRESETS` in `@chth/app` from `book` to `service` (while preserving `canonicalModuleId('book') === 'service'` and `hasModulePermission` compatibility for `book`).

## Consequences

- `apps/tenant-node/src/worker/modules/booking.ts` and `BookingModulePanel.tsx` are removed.
- New tenants provisioned from `chth.app` receive `'service'` cleanly, while older tenant configs saying `'book'` continue normalizing via `canonicalModuleId`.
- Reminder & hold-expiry cron tasks run in `@chth/tenant-node`'s `scheduled()` handler via `expireStaleServiceHolds` and `sendDueServiceReminders`.
