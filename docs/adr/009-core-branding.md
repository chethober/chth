# ADR-009: Core branding section

Date: 2026-12-11
Status: Accepted

## Context

Every business on `chth.app` (cafe, gym, store, service) needs a public About page, address with map and opening hours, a feedback/complaint form, and a partnership/cooperation form backed by an admin/desk inbox (Epic #2 Decision 3, Issue #8).

Branding is a core capability rather than a fifth vertical (ADR-001).

## Decision

- Core branding lives in `apps/tenant-node/src/worker/core/branding.ts`, with D1 migration `apps/tenant-node/migrations/0002_core_branding.sql` applied automatically by `applyBrandingMigrations` inside `ensureTenantSchema` and recorded in `chth_module_migrations` under `module_id = 'branding'`.
- Tables are prefixed `branding_`: `branding_profile`, `branding_hours`, `branding_inbox`.
- Routes are `/api/branding`, `/api/branding/feedback`, `/api/branding/partnership`, `/api/branding/attachments`, `/api/branding/inbox`, `/api/branding/inbox/unread`, `/api/branding/inbox/:id`, `/api/branding/inbox/export.csv`, and `/api/branding/retention/run`.
- RBAC permissions are `branding.edit`, `branding.inbox.read`, and `branding.inbox.manage`.
- Bot protection uses Cloudflare Turnstile server-side Siteverify (`TURNSTILE_SECRET_KEY` / `TURNSTILE_SITE_KEY` / `TURNSTILE_HOSTNAMES`), KV per-IP and per-contact rate limiting, honeypot field, and length/URL/Markdown sanitization.
- Notifications dispatch through a `BrandingNotifier` interface (Telegram implemented, respecting configured quiet hours; Email and SMS hook interfaces defined with no providers).
- Map embeds use a swappable `MapProviderAdapter` defaulting to key-free OpenStreetMap embeds plus deep links to Neshan, Balad, and Google Maps.
- Vertical modules may declare `branding.extends` slots without duplicating the core forms or inbox.

## Consequences

- Every tenant node ships `/about`, `/contact`, `/feedback`, `/partnership`, `/sitemap.xml`, `/robots.txt`, and `LocalBusiness` JSON-LD out of the box.
- Hourly `scheduled()` cron cleans up expired `branding_inbox` rows according to the tenant's `retention_days` policy (default 365 days).
