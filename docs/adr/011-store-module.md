# 011: Store module and checkout architecture

- Status: Accepted
- Date: 2026-12-10

## Context

Issue #10 replaces `apps/tenant-node/src/worker/modules/storefront.ts` and `StorefrontModulePanel.tsx` with the composable `@chth/module-store` package (`modules/store`), supporting retail variants, Persian-normalized search, shipping zones/coupons, COD & card-to-card receipt approval alongside Zarinpal/Stripe gateways, pick-pack fulfillment, RFQs, bulk CSV, and tenant Telegram catalog bot operations.

## Decision

1. **Reuse core tables (`catalog_items`, `catalog_categories`, `orders`, `order_items`, `promotions`, `shipping_zones`, `shipments`, `payment_transactions`, `journal_entries`, `journal_lines`)** without duplicating core entities.
2. **Add `store_` tables in `modules/store/migrations/0001_store_module.sql`**:
   - `store_product_meta` (attributes, gallery, `price_on_request`, `allow_backorder`, `low_stock_threshold`, normalized search keywords)
   - `store_variants` (options matrix, SKU, price, non-negative `CHECK (stock_qty >= 0)` enforcing atomic concurrency safety in D1 batches)
   - `store_carts`, `store_order_meta` (`tracking_code`, `fulfillment_status`, `receipt_url`/`receipt_status`, `idempotency_key`), `store_rfqs`, `store_settings`, and `store_bot_sessions`.
3. **Payment provider constraint alignment**: Core `payment_transactions.provider` constrains rows to `('stripe', 'zarinpal', 'crypto', 'manual')`. Storefront payment methods `cod` and `card_to_card` map `store_order_meta.payment_method` directly while persisting `payment_transactions.provider = 'manual'`.
4. **Mount `/api/modules/store` and legacy `/api/modules/storefront`** via `@chth/module-store`'s `registerStoreRoutes`.

## Consequences

- `apps/tenant-node/src/worker/modules/storefront.ts` and `StorefrontModulePanel.tsx` are removed.
- Concurrent stock checkouts safely reject oversells with `409 Conflict`, and order cancellations/returns automatically restock variant/item inventory once.
- Store partial refunds create balanced double-entry accounting reversals (`Debit 4000`, `Credit 1010`).
