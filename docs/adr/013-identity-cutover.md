# ADR-013: Identity cut-over, with the old hosts still answering

Date: 2026-12-13
Status: Accepted

## Context

ADR-007 sets the public identity origin at `https://chth.app/id` and leaves `apps/chth-id` as the handlers. Those handlers were still mounted only at the root of the `chth-id` worker, whose Wrangler route is `id.chth.me` and whose docs also named `id.chth.wtf`. Clients join URLs with `new URL('/authorize', base)`, which drops a `/id` path.

Cheth asked for the move without a DNS, secret, or production-route change in this pull request. The old hosts have to keep signing people in until he cuts them over.

## Decision

- `apps/chth-app` forwards `/id` and `/id/*` to the existing `ID` service binding. The request URL is not rewritten, so signatures cover `/id/internal/...` when the client used that base.
- `apps/chth-id` strips one `/id` prefix for its route table. On `id.chth.me` and `id.chth.wtf` the HTML, redirects, Google `redirect_uri`, and `id_token` `iss` stay on `ID_ORIGIN` with no `/id` prefix. On any other host, a request under `/id` uses `https://<that-host>/id`.
- `__Host-chth_sso` stays host-only (`Path=/`, `Secure`, no `Domain`). Tenant `chth_unified_session` stays `Domain=.example` for a custom domain, including `daily.` and `admin.`, and host-only on `chth.app`, `*.chth.app`, `*.workers.dev`, and localhost.
- Redirects are allowed when the client id embeds the origin (`cafe_origin:` / `tenant_origin:`) or is the first-party `app` client, and the callback path is `/api/auth/chth/callback`. `https://*.chth.app` and custom domains qualify. `http`, localhost, IP hosts, and a different origin do not.
- Platform code builds identity URLs in `@chth/auth-sdk` so a base of `https://chth.app/id` is preserved. The same join is in the hub kit source and in the cafe and gym copies. `@chth/kit` `dist/` is not rebuilt here (ADR-006, #6).
- Wrangler routes, `ID_ORIGIN`, `CHTH_ID_ORIGIN`, DNS, and secrets are unchanged.

## Consequences

- `https://chth.app/id/health` answers once `chth.app` reaches the chth-app worker. Until then the same mount answers on whatever host that worker already has.
- Google sign-in on `chth.app` fails until the new redirect URI is registered. Telegram and the legacy hosts do not wait on that.
- New tenants provisioned before `ID_ORIGIN` changes still receive the current issuer. The owner steps in [the identity guide](../guides/identity.md) are the cut-over.
- Cafe and gym login tests keep using their current hosts.
