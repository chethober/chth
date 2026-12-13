# modules/store

`@chth/module-store`. Online store vertical: product gallery, variants, Persian-normalized search, shipping zones, COD / card-to-card / Zarinpal / Stripe customer checkout, pick-pack fulfillment, RFQs, bulk CSV, and tenant Telegram catalog bot. Replaced legacy `apps/tenant-node/src/worker/modules/storefront.ts` (#10).

## Commands

```bash
pnpm --filter @chth/module-store typecheck
pnpm --filter @chth/module-store test
```

## Contract

- Id `store`. Alias `storefront` (keep `/api/modules/storefront/*` on the same router).
- New tables: `store_` prefix. Core `catalog_items`, `orders`, `promotions`, `shipping_zones`, `shipments`, and ledger tables keep their names.
- Panels: variant gallery & checkout (`web/public.tsx`), pick-pack (`web/desk.tsx`), store admin (`web/admin.tsx`).
- Checkout uses `@chth/module-store/src/payments.ts` (`cod`, `card_to_card`, `zarinpal`, `stripe`, `manual`). That is the business charging its customer (ADR-004).

## Rules

- Map `cod` and `card_to_card` to `provider = 'manual'` when inserting into core `payment_transactions` (`tenant-schema.sql` CHECK constraint).
- Free-shipping progress uses the zone's `free_over_subtotal`. Do not invent a second shipping model.
- Follow `docs/guides/add-a-module.md`.
