# Cafe Module (`@chth/module-cafe`)

Delivered under issue #12 on `@chth/module-sdk` and ADR-003 (standalone `apps/cafe` remains live and deployable until parity sign-off).

## Scope Delivered (B1–B7 + B8 Offline Seam)

- **Step 0 (`apps/cafe`)**: Removed marketing landing assets (`public/landing/`), landing screenshot references, and `chth.app` deploy/control-plane alternatives from `apps/cafe/README.md`.
- **Part A (`apps/cafe`)**: Mapped paper-tone surfaces, accent ink (`--chth-accent-text` fallback + AA-safe `30%` public brand mix), and `dataviz.css` chart colors onto `--chth-*` kit tokens; adjusted `mint`, `blueprint`, `terracotta`, and `ink` `lightMuted` hexes so all 10 paper tones pass WCAG AA (`>= 4.5:1`); converted remaining physical `left`/`right`/`text-align` properties to logical CSS; replaced leftover hand-built empty states and badges with kit components; added `apps/cafe/tests/contrast.test.mjs`.
- **B1 Online Ordering**: `GET /menu`, OTP auth (`SmsProvider` interface + `ConsoleSmsProvider`), pickup/delivery slots (`GET /slots`), dine-in/pickup/delivery checkout (`POST /orders`), tracking (`GET /orders/track/:code`), branch/COD/card-to-card payment records.
- **B2 Multi-branch**: `cafe_branches` and `cafe_branch_overrides` (`GET/POST /branches`).
- **B3 Availability & 86**: One-tap 86 (`POST /items/:id/toggle-86`), auto-86 when `stock_qty` reaches `0`, scheduled time-of-day and weekday availability windows (`PUT /items/:id/availability`).
- **B4 Table Service & KDS**: Preserved legacy `/tables`, `/kds`, `/kds/:id/status` parity on `/api/modules/cafe` & `/api/modules/cafe-menu`; added table QR waiter/bill calls (`POST /tables/:id/call`), table move/merge (`POST /tables/transfer`), order split (`POST /orders/:id/split`), KDS station filtering (`bar`/`kitchen`/`pastry`) and course firing (`POST /kds/:id/fire`).
- **B5 Customer Club**: Visit tiers (`bronze`, `silver`, `gold`, `vip`), stamp cards, Jalali birthday, referral bonus stamps (`GET /club/members`, `POST /club/enroll`, `POST /club/stamp`).
- **B6 Daily Operations**: End-of-day cash count reconciliation (`GET/POST /ops/cash-counts`), waste logs (`GET/POST /ops/waste`), 7-day rolling prep forecast (`GET /ops/prep-forecast`), 80mm thermal `@media print` receipt HTML (`GET /orders/:id/receipt`).
- **B7 Reviews**: `POST /reviews` saves to `cafe_reviews`, mirrors to `branding_inbox` when #8 is active (`sqlite_master` check), and flags `low_rating_alerted` on `<= 2` stars.
- **B8 Offline Seam (#9 on hold)**: Data fetches live in `modules/cafe/web/repo.ts` with `CAFE_OFFLINE_HOOKS` (`cafe.tables`, `cafe.kds`, `cafe.menu`, `cafe.branches` cache keys; `cafe.kds.status`, `cafe.items.toggle86`, `cafe.tables.call` outbox handlers).

## ADR-003 Parity Matrix (`apps/cafe` vs `modules/cafe`)

| Feature Area | Standalone `apps/cafe` | Module `@chth/module-cafe` | Status |
| :--- | :--- | :--- | :--- |
| Public menu, categories, search | Yes | Yes (`GET /menu` + `web/public.tsx`) | Parity |
| Pickup slots, dine-in, delivery zones | Yes | Yes (`GET /slots`, `POST /orders`) | Parity |
| Table map, QR slugs, KDS station queue | Yes | Yes (`/tables`, `/kds`, `/tables/transfer`) | Parity |
| One-tap 86 & auto sold-out | Yes | Yes (`POST /items/:id/toggle-86`) | Parity |
| Multi-branch overrides & schedules | Single tenant | Yes (`cafe_branches`, `cafe_branch_overrides`) | Module extends |
| Club tiers, stamps, Jalali birthdays | Yes | Yes (`cafe_club_members`) | Parity |
| Cash count, waste log, prep forecast, receipts | Yes | Yes (`/ops/*`, `/orders/:id/receipt`) | Parity |
| Events & staff time clock | Standalone routes | Core HR (`core/hr.ts`) + Service module (#11) | Delegated to Core/#11 |
| Telegram bot interactive menu | Standalone webhook | Core Telegram notifications | Partial (parity gap before retiring `apps/cafe`) |

## Remaining Gaps Noted for #6 (Kit Reconciliation)

- `packages/kit/dist/controls.d.ts` typing updates remain owned by #6.
- `packages/kit` `<Button>` exposes `'primary' | 'secondary' | 'ghost' | 'danger'`; no `'outline'` variant exists yet in `packages/ui`.
- Self-hosted `@fontsource/vazirmatn` Latin subset font-face adjustments belong to #6.
