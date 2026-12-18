# Identity

Sign-in is CHTH identity: Google, Telegram, sessions, and the JWKS other workers use to check tokens. The handlers live in `apps/chth-id`. The public URL is `https://chth.app/id` (ADR-007, ADR-013).

`id.chth.me` and `id.chth.wtf` keep serving the same routes at the root until Cheth redirects them. Do not add a hostname that starts with `id.`.

## Routes

| On `chth.app` | On `id.chth.me` / `id.chth.wtf` today |
|---|---|
| `GET /id` | `GET /` |
| `GET /id/authorize` | `GET /authorize` |
| `POST /id/authorize/continue` | `POST /authorize/continue` |
| `GET /id/auth/continue`, `/id/auth/wait`, `/id/auth/poll` | `GET /auth/...` |
| `POST /id/auth/start`, `/id/auth/logout` | `POST /auth/...` |
| `GET /id/oauth/google/callback` | `GET /oauth/google/callback` |
| `POST /id/oauth/token` | `POST /oauth/token` |
| `GET /id/link`, `POST /id/link/start`, `POST /id/link/merge` | under `/link` |
| `GET /id/.well-known/jwks.json` | `GET /.well-known/jwks.json` |
| `GET /id/health` | `GET /health` |
| `POST /id/internal/id/*`, `/id/internal/bot/*`, `/id/internal/provision/*`, `/id/internal/links` | the same paths without `/id` |

`/api/auth/chth/*` on the dashboard and on a tenant stays unprefixed. `/l/:code` and `/q/:code` stay the smart-link redirects on chth-app. They resolve through `GET /id/api/links/resolve/:code` on the new origin, or `/api/links/resolve/:code` on the legacy hosts.

The sign-in pages are the kit's `fa` / `en` (and the kit's other catalogs). `fa` is `dir="rtl"`. Logical CSS stays in the kit.

## Who may redirect

The callback path is always `/api/auth/chth/callback`.

| Client id | Allowed redirect origin |
|---|---|
| `app` | `https://chth.app`, and `https://chth.xyz` while that host is the dashboard in Wrangler |
| `ad`, `gym`, `shop` | the origins in `firstPartyClients` (`https://chth.ad`, `https://chth.space`, `https://chth.shop`) |
| `cafe_origin:https://host` or `tenant_origin:https://host` | that exact origin. `https://beans.chth.app` and `https://daily.cafe.example` both qualify |
| `tenant_cloud:<tenant id>` | the tenant's `url` or `https://<custom_domain>` |

`http`, localhost, a bare IP, a hash or userinfo in the URI, and a redirect origin that does not match the client id are refused.

## Tokens

Public clients (`cafe` / `tenant`) redeem a PKCE code at `POST /oauth/token`. The body is JSON or a form: `grant_type=authorization_code`, `client_id`, `code`, `code_verifier`, `redirect_uri`. The code lasts 120 seconds and works once.

The `id_token` is an EdDSA JWT.

| Claim | When |
|---|---|
| `iss` | `https://chth.app/id` when the exchange was under `/id` on a non-legacy host. On `id.chth.me` / `id.chth.wtf`, `iss` is the worker's `ID_ORIGIN` |
| `aud` | the tenant origin |
| `sub` | `usr_<ulid>` |
| `exp` | 300 seconds after `iat` |
| `nonce` | the value from `/authorize`, when one was sent |
| `name`, `picture`, `locale`, `telegram_linked` | always |
| `email`, `email_verified` | the client asked for `email` and the account has a verified Google address |
| `phone` | the client asked for `phone`, the person left the share switch on, and a number is stored |

`GET /.well-known/jwks.json` (and `/id/.well-known/jwks.json`) returns the active SSO public key, `ID_PREVIOUS_PUBLIC_KEYS`, and rows in `signing_keys` whose status is `active` or `retired`. `Access-Control-Allow-Origin` is `*`. There is no licence key.

First-party clients (`app`, `ad`, `gym`, `shop`) redeem at `POST /internal/id/token` with the source HMAC. The response is the account, not an `id_token`.

## Scopes and roles

Identity scopes on the authorize request are `profile` (always), `email`, and `phone`. First-party clients do not receive `phone`. Notification switches (`gym`, `shop_buyer`, `cafetx_<ref>`, …) are separate and start off.

Tenant RBAC is on the tenant, not in the identity token:

| Role | Admin | Daily / desk | Public |
|---|---|---|---|
| `owner` | yes | yes | yes |
| `admin` | yes | yes | yes |
| `manager` | only if the surface list says so | yes | yes |
| `staff` | only if the surface list says so | yes | yes |
| `customer` | no | only if the surface list says so | yes |

`TENANT_OWNER_ID` is `owner` with permission `*`. Other people get `tenant_users.role` and `permissions_json`. Module checks use `hasModulePermission`.

## Cookies

| Cookie | Where | Scope |
|---|---|---|
| `__Host-chth_sso` | identity host | host-only, `Path=/`, `Secure`, 30 days |
| `chth_unified_session` | a tenant custom domain | `Domain=.example` so `example`, `daily.example`, and `admin.example` share it |
| `chth_unified_session` | `chth.app`, `*.chth.app`, `*.workers.dev`, localhost | host-only |

## CORS

Cafe opt-in and notify responses allow the cafe origin (`Vary: Origin`). JWKS allows any origin. Token exchange is server-to-server and does not send `Access-Control-Allow-Origin`.

## Owner steps

Agents do not do these. They change DNS, a Google client, a bot setting, or a Worker var.

1. Keep `id.chth.me` and `id.chth.wtf` answering until the steps below are done. Bookmarks to `/authorize` on those hosts still sign people in.
2. In the Google Cloud OAuth web client, add JavaScript origin `https://chth.app` and redirect URI `https://chth.app/id/oauth/google/callback`. Leave the current `https://id.chth.me/oauth/google/callback` and `https://id.chth.wtf/oauth/google/callback` in the client until traffic has moved. Google sign-in on `chth.app` does not work before this.
3. In BotFather, `/setdomain` for `@chththcbot` needs `https://chth.app` before a Telegram Mini App `initData` check on that host. The QR approval flow does not use that domain.
4. Point `chth.app` at the `chth-app` worker if it is not already. The Wrangler route in git is still `chth.xyz`. Do not add an `id.` hostname. Confirm `https://chth.app/id/health` and `https://chth.app/id/.well-known/jwks.json`.
5. Set the chth-id var `ID_ORIGIN` to `https://chth.app/id`. Until that change, legacy hosts keep issuing `iss` from the current value (`https://id.chth.me` in `apps/chth-id/wrangler.jsonc`).
6. Set `CHTH_ID_ORIGIN` (and bots `CHTH_ID_URL`) to `https://chth.app/id` on chth-app, tenant workers, cafe, and gym. The value must keep the `/id` path. Newly provisioned tenants copy `ID_ORIGIN` into their `CHTH_ID_ORIGIN`, so do step 5 first.
7. When clients use the new origin, redirect `id.chth.me` and `id.chth.wtf` to `https://chth.app/id`, preserving the path (`/authorize` becomes `/id/authorize`, `/oauth/token` becomes `/id/oauth/token`). Leave the worker in place until the redirect is live.

No secret is rotated by the code change. Do not commit `.dev.vars`.
