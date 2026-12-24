# Gym Module (`@chth/module-gym`)

Multi-tenant gym business module mounted under `/api/modules/gym` in `apps/tenant-node`. The standalone personal workout tracker (`apps/gym` / `chth.space`) remains live until ADR-003 parity sign-off.

## Surfaces & Routes

- **Public** (`/gym`, `/gym/shared/:token`): Hero, membership plans in `تومان` (never `IRR`/`USD`), public training programs (`GymPublicProgramsGrid`), weekly class timetable (`GymWeeklyPlanGrid`) linking directly to `/book`, smart BMI focus suggestion, equipment maintenance notices, and shareable coach routines.
- **Daily** (`/daily` → Gym Check-in tab): Live capacity meter, QR/PIN/phone/ID check-in & check-out with anti-passback (`409 anti_passback`), attendance history & streaks, and weekly class timetable.
- **Admin** (`/admin` → Gym & Coaching tab): Tabs for **Members & Plans**, **Exercises & Programs**, **Coach & Progress**, **Equipment**, and **Settings**.

## API Endpoints (`/api/modules/gym`)

| Area | Endpoints | Notes |
| --- | --- | --- |
| Legacy | `GET/POST/PUT/DELETE /exercises`, `GET/POST /programs`, `GET/POST /sessions`, `POST /checkins` | Preserved for compatibility. GIF URLs use `GYM_CDN_BASE_URL`. |
| B1 Plans & Memberships | `GET/POST /plans`, `PUT /plans/:id`, `GET/POST /memberships`, `POST /memberships/:id/{freeze,unfreeze,extend}`, `POST /memberships/remind-expiring` | Non-monetary or external payment ref only. No CHTH paywalls. Expiring reminders send best-effort Telegram alerts when configured. |
| B2 Check-in & Capacity | `GET/PUT /settings`, `POST /checkin`, `POST /checkout`, `GET /attendance` | Enforces anti-passback window (`409`), membership status (`frozen`/`expired`/`no_sessions_left`), decrements `remaining_sessions`, returns streak & active capacity. |
| B3 Classes | `GET /classes` | Reuses `catalog_items` (`service`/`bookable`), `staff_schedules`, and `bookings` from `modules/service`. Returns `booking_path: '/book'`. |
| B4 Coach Tools & Media | `GET/POST /assignments`, `GET /shared/:token`, `GET/POST /comments`, `GET/POST /photos`, `GET /photos/:id/signed` | Progress photos store in `MEDIA_R2` when bound and serve via 15-minute HMAC-SHA256 signed URLs (`Cache-Control: private, no-store`, `403` on bad/expired signature). |
| B5 Progress | `GET/POST /metrics`, `GET/POST /goals`, `GET /progress/:customerId`, `GET /leaderboard` | Computes badges, streak, and `GymShareMetrics` recap for `GymShareCard`. Leaderboard is opt-in via `leaderboard_enabled`. |
| B6 Nutrition Lite | `GET/POST /nutrition` | Flag-gated by `nutrition_lite_enabled` (`403 nutrition_disabled` when off). |
| B7 Equipment | `GET/POST /equipment`, `PUT /equipment/:id`, `GET/POST /maintenance`, `PUT /maintenance/:id` | Reporting a maintenance issue marks equipment `maintenance`; resolving stamps `resolved_at` and restores `ok`. |

## Database Migration

`MIGRATION_0001_GYM_BUSINESS` creates `gym_membership_plans`, `gym_memberships`, `gym_settings`, `gym_attendance_events`, `gym_shared_routines`, `gym_workout_comments`, `gym_member_metrics`, `gym_progress_photos`, `gym_member_goals`, `gym_nutrition_logs`, `gym_equipment`, and `gym_maintenance_logs`. All existing `gym_*` tables remain in `apps/tenant-node/src/db/tenant-schema.sql`.

## Offline Hooks

- `cacheKeys`: `gym.exercises`, `gym.programs`, `gym.memberships`, `gym.attendance`, `gym.equipment`
- `outboxHandlers`: `gym.checkins.write`, `gym.sessions.write`, `gym.attendance.checkout`
