# Service / Online Booking Module (`@chth/module-service`)

Online booking, resource scheduling, group classes, class packs, waitlist automation, and self-service rescheduling for salons, clinics, studios, consultants, and rentable rooms.

## Architecture & Mounts

- **Package**: `modules/service` (`@chth/module-service`)
- **HTTP mounts**: `/api/modules/service`, plus compatibility aliases `/api/modules/book` and `/api/modules/booking`
- **Public URLs**: `/book` and `/book/manage/:token`
- **Migrations**: `modules/service/migrations/0001_service_booking.sql` (adds `service_*` tables while preserving core `staff_schedules`, `bookings`, and `events` tables)
- **Offline hook seam**: `modules/service/web/repo.ts` (`SERVICE_OFFLINE_HOOKS`) documents future IndexedDB/queue integration points for #9 without implementing offline storage prematurely.

## Key Capabilities

1. **Availability Engine (`src/availability.ts`)**
   - Combines `staff_schedules` weekly hours, `service_staff_breaks`, business holidays & staff time-off (`service_availability_exceptions`), per-service duration/buffers/min-notice/max-horizon (`service_configs`), staff skill eligibility (`service_staff_skills`), assignable rooms/chairs/equipment (`service_resources`), existing active `bookings`, and non-expired `service_holds`.
   - Multi-service selections aggregate durations cleanly across back-to-back slots.
2. **Atomic Concurrency & Soft Holds (`src/routes.ts`)**
   - `POST /holds` creates a 10-minute soft lock for `(staff_id, resource_id, start_at)`.
   - `POST /appointments` claims all 15-minute buckets in `service_slot_locks` inside an atomic SQLite transaction/batch; concurrent conflicting requests receive `409 Conflict`.
3. **Self-Service Management & Policies**
   - Every booking receives an opaque manage token used on `/book/manage/:token`.
   - Enforces configurable `reschedule_cutoff_hours` and `cancel_cutoff_hours`.
   - Cancellation releases slot locks and offers the slot automatically to the earliest waitlist entry.
4. **Jalali & Gregorian Calendar + ICS (`src/jalali.ts`, `src/ics.ts`)**
   - Saturday-first month grids for both `jalali` (Persian digits, leap years) and `gregorian`, paired with 24-hour `Asia/Tehran` display times while storing UTC ISO-8601 timestamps in D1.
   - `/appointments/:id/ics` emits RFC-5545 calendar invites alongside Google Calendar and Outlook links.
5. **Group Classes & Session Packs**
   - `service_class_series`, `service_class_sessions`, `service_class_enrollments`, and `service_packs` support recurring group sessions, credit balance tracking, and single-click enrollment.
6. **Notifications & Embeddable Widget**
   - Telegram alerts (`src/notifications.ts`) + stubbed `SmsBookingHook` and `WhatsAppBookingHook` adapters.
   - `GET /embed.js` renders a standalone zero-dependency embeddable `<iframe src=".../book?embed=1">` snippet.
   - Scheduled cron (`expireStaleServiceHolds`, `sendDueServiceReminders`) runs in `@chth/tenant-node`.
