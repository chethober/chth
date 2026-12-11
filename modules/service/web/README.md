# Service panels

Add `public.tsx`, `desk.tsx`, and `admin.tsx` here for #11. Build a slot calendar and a staff timeline, not a generic CRUD table. Strings come from `src/i18n`. Use logical CSS properties. Times are 24-hour. The Jalali calendar follows the business `calendar_system`.

Today's screen is `apps/tenant-node/src/web/surfaces/admin/modules/BookingModulePanel.tsx` and the Daily `book` tab. Onboarding still stores the id `book`; `canonicalModuleId('book')` is `service`.
