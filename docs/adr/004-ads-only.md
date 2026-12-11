# ADR-004: Ads-only revenue

Date: 2026-12-11
Status: Accepted

## Context

CHTH does not charge a business to run cafe, gym, store, or service. The earlier codebase grew a license authority, signed license tokens, and plan tiers inside `apps/chth-id`, `@chth/auth-sdk`, and `@chth/types`. Issue #4 removes that code in a parallel pull request. This record states the product rule so other agents do not extend it while #4 is in flight.

Customer checkout is a different thing. A store or a salon takes payment from its own customer (Stripe, Zarinpal). That money is the business's, not CHTH's.

## Decision

- CHTH revenue is the ad network in `apps/chth-ad` (`/serve`, impression and click tracking). Nothing else bills a tenant.
- Every vertical is available on every tenant. There is no feature gate and no plan catalogue in new code.
- `monthlyPriceCents` and plan fields that still exist are leftovers for #4. New modules set no price and read no license.
- This pull request does not delete or edit that leftover code, so #4 can remove it in one change.
- Docs and new modules are written as if the leftover is already gone.

## Consequences

- Dashboard copy describes deploying a business, not buying a plan.
- Ads render in admin surfaces through the existing `/api/b2b-ad` proxy to `AD_SERVE_URL`.
- A module may call the payment adapters in `@chth/ui/payments` for the business's customers. It does not call a CHTH billing API.
- #4 is the only issue that deletes the leftover authority, tokens, and tier types.
