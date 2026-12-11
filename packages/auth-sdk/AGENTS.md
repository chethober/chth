# packages/auth-sdk

`@chth/auth-sdk`. Token, JWKS, PKCE, password, and Hono helpers shared by the platform apps.

## Commands

```bash
pnpm --filter @chth/auth-sdk typecheck
pnpm --filter @chth/auth-sdk build
```

## Rules

- Session cookies: `chth_unified_session` on tenant custom domains (`Domain=.domain.tld`), host-only on `*.chth.app`. Identity's `__Host-chth_sso` becomes a host-only cookie on `chth.app` (ADR-007).
- New identity endpoints are prefixed `/id` in the design even if a caller still uses the current host until cut-over.
- #4 removes license helpers from this package. Do not add callers or new license APIs.
- Worker types come from `@cloudflare/workers-types`. React entry is the `./react` export.
