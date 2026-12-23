# Cafe Module (`@chth/module-cafe`)

Delivered under issues #12 and #30 on `@chth/module-sdk` and ADR-003 (standalone `apps/cafe` remains live and deployable until parity sign-off).

## Scope Delivered (B1–B7 + B8 Offline Seam + Parity Pass)

- **B1 Online Ordering**: `GET /menu` (filtered strictly to public categories with active `menu_item` items, plus `variants`, active `promotions`, `hours`, and public `settings`), OTP auth (`SmsProvider` interface + `ConsoleSmsProvider`), pickup/delivery slots (`GET /slots`), dine-in/pickup/delivery checkout (`POST /orders` using `IRT`, variants, `for_person`, active promo discount, balanced journal lines isolated from order persistence, optional Telegram alert), tracking (`GET /orders/track/:code`), branch/COD/card-to-card payment records.
- **Public Storefront UI**: Restyled on the shared `@chth/ui` storefront layer (see [docs/guides/storefront.md](../guides/storefront.md)).
- **B2 Multi-branch**: `cafe_branches` and `cafe_branch_overrides` (`GET/POST /branches`).
- **B3 Availability & 86**: One-tap 86 (`POST /items/:id/toggle-86`), auto-86 when `stock_qty` reaches `0`, scheduled time-of-day and weekday availability windows (`PUT /items/:id/availability`).
- **B4 Table Service & KDS**: Legacy `/tables`, `/kds`, `/kds/:id/status` parity on `/api/modules/cafe` & `/api/modules/cafe-menu`; table QR waiter/bill calls (`POST /tables/:id/call`), table move/merge (`POST /tables/transfer`), order split (`POST /orders/:id/split`), KDS station filtering (`bar`/`kitchen`/`pastry`), localized statuses (`queued -> preparing -> ready -> bumped`), variant & `for_person` display, and course firing (`POST /kds/:id/fire`).
- **B5 Customer Club**: Visit tiers (`bronze`, `silver`, `gold`, `vip`), stamp cards, Jalali birthday, referral bonus stamps (`GET /club/members`, `POST /club/enroll`, `POST /club/stamp`).
- **B6 Daily Operations**: End-of-day cash count reconciliation (`GET/POST /ops/cash-counts`), waste logs (`GET/POST /ops/waste`), 7-day rolling prep forecast (`GET /ops/prep-forecast`), Purchase Orders (`GET/POST /api/modules/inventory/purchase-orders`, `PUT .../status` auto-recording `purchase` movements on `received`), 80mm thermal `@media print` receipt HTML (`GET /orders/:id/receipt`, XSS-escaped).
- **B7 Reviews**: `POST /reviews` saves to `cafe_reviews`, mirrors to `branding_inbox` when #8 is active (`sqlite_master` check), flags `low_rating_alerted` on `<= 2` stars, and dispatches a Telegram alert when configured.
- **B8 Offline Seam (#9 on hold)**: Data fetches live in `modules/cafe/web/repo.ts` with `CAFE_OFFLINE_HOOKS`.

## 14-Area Parity Matrix (`apps/cafe` vs `modules/cafe`)

| # | Feature Area | Standalone `apps/cafe` | Module `@chth/module-cafe` | Status |
| :--- | :--- | :--- | :--- | :--- |
| 1 | Menu management (options, ordering, QR) | `MenuAdmin`, `MenuOptionsDialog`, `MenuArrangeDialog`, `MenuQR` | `web/admin.tsx` Menu & Options tab (`variants`, `display_order` up/down, 86 toggle, `/menu` QR link) + Core Catalog CRUD | Parity |
| 2 | Opening hours | `OpeningHoursEditor` | `web/admin.tsx` Hours & Appearance tab (`branding_hours`) + `isCafeOpenNow` | Parity |
| 3 | Appearance (shout-out, brand color, paper tone) | `AppearanceEditor` | `web/admin.tsx` Hours & Appearance tab (`business_settings.appearance_json`, `shout_out`, `brand_primary`) | Parity |
| 4 | Promotions & discounts | `Promotions` | Core `/api/promotions` CRUD + `web/admin.tsx` Promotions tab + `computePromotionDiscount` on `POST /orders` | Parity |
| 5 | Stock & purchasing (POs) | `StockManagement`, `Purchasing` | Core Inventory (`stock_items`, `recipes`, `movements`, `suppliers`, `purchase_orders`) + `web/admin.tsx` Purchasing tab | Parity |
| 6 | Tables & QR calls | Table map & QR | `cafe_tables`, `/tables/transfer`, `/tables/:id/call`, `web/admin.tsx` Tables tab | Parity |
| 7 | Kitchen Display System (KDS) | `KitchenDisplay` | `web/desk.tsx` localized stations (`bar`/`kitchen`/`pastry`), `queued → preparing → ready → bumped`, variants & `for_person` | Parity |
| 8 | Customer club & loyalty | `CustomerClub` | `cafe_club_members`, tiers, stamps, Jalali birthdays, referral codes + Core CRM/Loyalty | Parity |
| 9 | Cash count / reconciliation | `Reconciliation` | `cafe_cash_counts` + Core `/api/reconciliation` | Parity |
| 10 | Waste reporting | `WasteReport` | `cafe_waste_logs` + Core `inventory_movements` (`waste`) | Parity |
| 11 | Thermal receipts (80mm) | `Receipt` | `/api/orders/:id/receipt` & `/api/modules/cafe/orders/:id/receipt` (`fa`/`en`, Jalali, 24h, `تومان`, XSS-escaped) | Parity |
| 12 | Reviews & low-rating alerts | Feedback box | `cafe_reviews`, mirrored to `branding_inbox`, `low_rating_alerted` + Telegram alert on `<= 2` stars | Parity |
| 13 | Telegram notifications | Standalone bot webhook | Best-effort `sendTelegramAlert` on new orders (`notify_sales`) and low-rating reviews (interactive bot menu deferred) | Partial |
| 14 | OTP / SMS authentication | Dev OTP | `SmsProvider` interface + `ConsoleSmsProvider` (production SMS secret left for Cheth — see below) | Interface ready |

## SMS Provider Setup (Action for Cheth)

`modules/cafe/src/logic.ts` defines the `SmsProvider` interface and currently wires `ConsoleSmsProvider` (returns `provider: 'console-dev'` and echoes `dev_code` for local development).

To enable live SMS OTP in production:
1. Choose an SMS provider adapter implementing `SmsProvider.sendOtp(phone: string, code: string)`.
2. Configure the provider API key as a Cloudflare Worker secret (for example, `wrangler secret put SMS_API_KEY`) — never commit secrets to this repo.
3. Remove `dev_code` from the `/auth/otp/request` JSON response once a live provider is active.
