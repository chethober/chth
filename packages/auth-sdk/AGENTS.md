# packages/auth-sdk

`@chth/auth-sdk`. Token, JWKS, PKCE, and password helpers shared by the platform apps.

## Commands

```bash
pnpm --filter @chth/auth-sdk typecheck
pnpm --filter @chth/auth-sdk build
```

## Rules

- Session cookies: `chth_unified_session` on tenant custom domains (`Domain=.domain.tld`), host-only on `*.chth.app`. Identity's `__Host-chth_sso` becomes a host-only cookie on `chth.app` (ADR-007).
- Build identity URLs with `joinIdentityUrl`. A base of `https://chth.app/id` must keep that path. Callers that still use `id.chth.me` or `id.chth.wtf` keep working.
- License helpers are removed. Do not add them back.
- Worker types come from `@cloudflare/workers-types`.
