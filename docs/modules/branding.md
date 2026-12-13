# Core Branding Section (`branding`)

Per-tenant About page, address & map, opening hours, feedback/complaint form, partnership/cooperation form, and admin/desk inbox (Issue #8, ADR-009).

## Public Pages

| Path | Purpose |
|---|---|
| `/about` | Bilingual (`fa`/`en`) safe Markdown bio & story, cover/gallery, team members, values |
| `/contact` | Structured province/city/street/postal address, OSM map + Neshan/Balad/Google Maps deep links, Saturday-first 24h hours & holiday overrides, social/contact links |
| `/feedback` | Suggestion / complaint / praise form with optional 1–5 rating, reference code, image attachment, privacy consent, honeypot, and Turnstile |
| `/partnership` | Supplier / sponsor / collaboration / hiring form with links, privacy consent, honeypot, and Turnstile |

All four pages receive `LocalBusiness` JSON-LD, per-language Open Graph tags, and `/sitemap.xml` entries.

## Environment Bindings

Add placeholders in `.dev.vars` (never commit real values):

- `TURNSTILE_SITE_KEY` — Cloudflare Turnstile sitekey (exposed via `GET /api/branding` when active).
- `TURNSTILE_SECRET_KEY` (or `TURNSTILE_SECRET`) — Cloudflare Turnstile secret key verified server-side at `challenges.cloudflare.com/turnstile/v0/siteverify`.
- `TURNSTILE_HOSTNAMES` — Comma-separated allowed frontend hostnames validated against `result.hostname`.

## RBAC Permissions

- `branding.edit` — update profile, team, values, gallery, address, hours, retention days, and quiet hours (`PUT /api/branding`).
- `branding.inbox.read` — list/search inbox, read unread badge count, export CSV.
- `branding.inbox.manage` — update ticket status (`new`, `in_progress`, `resolved`, `archived`), assignee, internal notes, and trigger PII retention cleanup.

## Anti-Abuse & Privacy

- **Honeypot**: `website_hp` field on both submission endpoints.
- **Rate limits**: KV bucketed limits (5/15min per IP hash, 3/15min per normalized contact hash) returning `429` + `Retry-After`.
- **Sanitization**: Safe Markdown strips raw HTML and dangerous URI schemes; CSV export neutralizes spreadsheet formula prefixes (`=`, `+`, `-`, `@`).
- **PII Retention**: `retention_days` (default `365`) computes `expires_at` on each submission; `purgeExpiredBrandingInbox` runs on `scheduled()` and via `POST /api/branding/retention/run`.

## Offline Hooks (#9)

`apps/tenant-node/src/web/branding/repo.ts` exports `BRANDING_OFFLINE_HOOKS`:

- `cacheKeys`: `['branding.profile', 'branding.inbox']`
- `outboxHandlers`: `['branding.inbox.status']`
