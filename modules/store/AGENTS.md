# modules/store

`@chth/module-store`. Product gallery, shipping zones, customer checkout, pick-pack queue. Issue #10 replaces `apps/tenant-node/src/worker/modules/storefront.ts`.

## Commands

```bash
pnpm --filter @chth/module-store typecheck
pnpm --filter @chth/module-store test
```

## Contract

- Id `store`. Alias `storefront`.
- New tables: `store_` prefix. Existing `shipping_zones` and shipment tables stay named as they are.
- Panels to build: variant gallery (`web/public.tsx`), pick-pack (`web/desk.tsx`), shipping (`web/admin.tsx`).
- Checkout uses `@chth/ui/payments` for the business's customer (Stripe, Zarinpal). That is not a CHTH charge (ADR-004).

## Rules

- Keep `/api/modules/storefront/*` on the same router.
- Free-shipping progress uses the zone's `free_over_subtotal`. Do not invent a second shipping model.
- Follow `docs/guides/add-a-module.md`.
