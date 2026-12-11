# ADR-004: Ads-only revenue

Date: 2026-12-11
Status: Accepted

## Context

CHTH does not charge a business to run cafe, gym, store, or service. An earlier license authority, signed license tokens, and plan tiers lived in `apps/chth-id`, `@chth/auth-sdk`, and `@chth/types`. Issue #4 removed them. Do not add them back.

Customer checkout is a different thing. A store or a salon takes payment from its own customer (Stripe, Zarinpal). That money is the business's, not CHTH's.

## Decision

- CHTH revenue is the ad network in `apps/chth-ad` (`/serve`, impression and click tracking). Nothing else bills a tenant.
- Every vertical is available on every tenant. There is no feature gate and no plan catalogue.
- Modules set no price and read no license. `monthlyPriceCents` and plan fields are gone.

## Consequences

- Dashboard copy describes deploying a business, not buying a plan.
- Ads render in admin surfaces through the existing `/api/b2b-ad` proxy to `AD_SERVE_URL`.
- A module may call the payment adapters in `@chth/ui/payments` for the business's customers. It does not call a CHTH billing API.
- Do not reintroduce a license authority, a license token, or a paid tier.
