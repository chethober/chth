# Store Module (`@chth/module-store`)

Online store module providing multi-variant catalog, Persian-normalized search, price-on-request RFQs, persistent cart + free-shipping progress bar, coupons (`promotions`), COD/card-to-card/Zarinpal checkout, atomic stock protection, pick-pack fulfillment, CSV import/export, ledger refunds, and tenant Telegram catalog bot flows.

## Architecture & Mounts

- **Package**: `modules/store` (`@chth/module-store`)
- **HTTP mounts**: `/api/modules/store` and compatibility alias `/api/modules/storefront`
- **Public URLs**: `/store` and `/store/track/:code` (plus `/sitemap.xml` and `Store` / `Product` JSON-LD)
- **Migrations**: `modules/store/migrations/0001_store_module.sql`
- **Offline hook seam**: `modules/store/web/repo.ts` (`STORE_OFFLINE_HOOKS`) leaves cache/outbox hooks documented for `#9` without premature offline caching.

## Core vs Module Data Ownership

- **Core tables reused**: `catalog_categories`, `catalog_items`, `orders`, `order_items`, `customers`, `promotions`, `shipping_zones`, `shipments`, `payment_transactions`, `journal_entries`, `journal_lines`.
- **Module tables added (`store_*`)**: `store_product_meta`, `store_variants` (`CHECK (stock_qty >= 0)`), `store_carts`, `store_order_meta`, `store_rfqs`, `store_settings`, `store_bot_sessions`.

## Key Features

1. **Persian Search & Forgiving Prices (`src/persian.ts`)**: Normalizes Arabic/Persian `ي`/`ی`, `ك`/`ک`, ZWNJ, diacritics, and digits; parses `1.25m`, `850k`, `۱٬۲۵۰٬۰۰۰`, `۱.۲۵ میلیون`, and `توافقی` (`priceOnRequest`).
2. **Atomic Checkout & Auto-Restock (`src/routes.ts`)**: Enforces `idempotency_key` deduplication, atomic stock reservation/decrement preventing concurrent oversell (`409 Conflict`), automatic restock on transition into `cancelled`/`returned` (once), low-stock Telegram alerts, and balanced `4000`/`1010` journal entries on partial refunds.
3. **Payments (`src/payments.ts`)**: COD, Card-to-Card (receipt link submission + admin approve/reject), and Zarinpal / Stripe adapters behind worker env bindings.
4. **Pick-Pack Desk & CSV (`web/desk.tsx`, `src/csv.ts`)**: Courier/tracking entry, printable shipping label view, and RFC-4180 CSV export/import for bulk price/stock edits.
5. **Tenant Telegram Catalog Bot (`src/telegram-catalog.ts`)**: RBAC-authorized guided `/add`, forgiving price step, R2/fallback photo capture, `/stock`, `/edit`, and confirmed `/remove`.
