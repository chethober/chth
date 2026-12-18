# CHTH identity

Sign-in for chth.app, tenant nodes, cafes, and the gym. The public URL is `https://chth.app/id` (ADR-007, ADR-013). This package is the handlers. `apps/chth-app` forwards `/id` to the `ID` service binding.

`id.chth.me` and `id.chth.wtf` keep serving the unprefixed routes until Cheth redirects them. The route table, token claims, scopes, cookies, and the owner cut-over are in [docs/guides/identity.md](../../docs/guides/identity.md).

## Commands

```bash
pnpm --filter @chth/id typecheck
pnpm --filter @chth/id test
```

## What this worker does

- Google (OIDC code + PKCE) and Telegram (a QR and a 3-character match code, approved in `@chththcbot`).
- A host-only `__Host-chth_sso` session. Only a SHA-256 of the cookie is stored.
- Authorization codes for products (PKCE, 120 seconds, single use).
- First-party products redeem with a signed `POST /internal/id/token`. Public tenants redeem at `POST /oauth/token` for an EdDSA `id_token`.
- JWKS at `/.well-known/jwks.json`, also at `/id/.well-known/jwks.json`.
- Tenant provisioning for the dashboard (`/internal/provision/*`) and smart links (`/internal/links`, `/api/links/resolve/:code`).
- Telegram notification switches. Sign-in does not turn them on.

There is no licensing and no paid plan.

## Secrets

Names only. Values stay in Wrangler, never in git. Copy [`.dev.vars.example`](./.dev.vars.example) to `.dev.vars` for local work.

`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `CHTHTHCBOT_TOKEN`, `ID_SIGNING_KEY`, `ENCRYPTION_KEY`, `SOURCE_SECRET_*` or `SOURCE_SECRETS`, optional `ID_PREVIOUS_PUBLIC_KEYS`, optional `CF_OAUTH_CLIENT_ID` and `CF_OAUTH_CLIENT_SECRET`.

Signed calls use `X-Chth-Source`, `X-Chth-Timestamp`, and `X-Chth-Signature` (HMAC-SHA256 over `<ts>.<METHOD> <path>.<body>`, five minutes, one use). `/internal/bot/*` accepts source `chththcbot`. `/internal/id/*` accepts `app`, `ad`, `gym`, `shop`, and ids in `FIRST_PARTY_CLIENTS`.
