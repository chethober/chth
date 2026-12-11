# ADR-007: Identity is served by chth.app

Date: 2026-12-11
Status: Accepted

## Context

Sign-in is CHTH identity: Google, Telegram, sessions, and the JWKS other workers use to check tokens. The implementation is `apps/chth-id`. It is deployed today as its own Worker. Wrangler and docs mention `id.chth.me` and `id.chth.wtf`. Gym talks to one host, other apps to the other.

Cheth decided on 2026-12-11 that identity is part of the chth.app platform. There is no separate `id.*` host in the target architecture: not `id.chth.app`, not `id.chth.me`, not `id.chth.wtf`.

#5 moves the code. This record fixes the URL and the route map so #5 does not invent a host or a second path layout. This pull request does not change Wrangler, DNS, or secrets. The current hosts keep answering until Cheth cuts them over.

## Decision

- The public origin is `https://chth.app`.
- Identity routes are the current `apps/chth-id` routes prefixed with `/id`.
- JWKS is `https://chth.app/id/.well-known/jwks.json`.
- `apps/chth-id` remains the code home until #5 mounts that worker's fetch handler under the chth-app worker at `/id`.
- Do not add a custom domain or a `workers.dev` name whose hostname starts with `id.`.
- The platform session cookie is host-only on `chth.app` (the current `__Host-chth_sso` cookie cannot be scoped to a parent domain). Tenant nodes on a custom domain keep the signed `chth_unified_session` cookie with `Domain=.domain.tld`.
- `CHTH_ID_ORIGIN` in existing Wrangler files is unchanged here. #5 and Cheth switch it to `https://chth.app/id` at cut-over.

### Route map

| Today (`apps/chth-id`) | Target |
|---|---|
| `GET /` | `GET /id` |
| `GET /authorize` | `GET /id/authorize` |
| `POST /authorize/continue` | `POST /id/authorize/continue` |
| `GET /auth/continue`, `/auth/wait`, `/auth/poll` | `GET /id/auth/...` |
| `POST /auth/start`, `/auth/logout` | `POST /id/auth/...` |
| `GET /oauth/google/callback` | `GET /id/oauth/google/callback` |
| `POST /oauth/token` | `POST /id/oauth/token` |
| `GET /link`, `POST /link/start`, `POST /link/merge` | under `/id/link` |
| `GET /.well-known/jwks.json` | `GET /id/.well-known/jwks.json` |
| `GET /health` | `GET /id/health` |
| `POST /internal/id/*`, `POST /internal/license/*`, `/internal/bot/*`, `/internal/provision/*`, `/internal/links` | same paths under `/id/internal/...` |
| `GET /api/links/resolve/:code` | `GET /id/api/links/resolve/:code` |
| Cafe opt-in routes (`/api/cafe-optin`, `/api/cafe-notify`, …) | under `/id/api/...` |

`/api/*` on the chth-app worker (onboarding, deploy, `/api/auth/chth/*`) stays unprefixed. `/l/:code` and `/q/:code` stay the smart-link redirects. `/id` does not overlap those.

## Consequences

- #5 implements the prefix inside `apps/chth-app` and leaves `apps/chth-id` as the module of handlers until the move is done. It does not register a new hostname.
- Old hosts, if they still resolve, redirect to `https://chth.app/id` only when Cheth changes DNS. Agents do not edit DNS.
- Clients and tests that still point at `id.chth.me` or `id.chth.wtf` keep working until cut-over. New docs and new clients use `https://chth.app/id`.
