# CHTH architecture

chth.app is one platform: a dashboard, identity, four business verticals, and an ad network. This file is the map. Decisions live in [docs/adr](./docs/adr/README.md). The module contract lives in [docs/guides/add-a-module.md](./docs/guides/add-a-module.md).

## 1. Scope

| In this repo | Elsewhere |
|---|---|
| `apps/chth-app`, `apps/chth-ad`, `apps/chth-id`, `apps/chth-hub`, `apps/tenant-node` | `chethober/chethober` — the personal site |
| `apps/cafe`, `apps/gym` until parity (ADR-003) | `chethober/chth.shop`, `chethober/bots` |
| `modules/cafe`, `modules/gym`, `modules/store`, `modules/service` | Archived repos stay archived |
| `packages/*` | |

## 2. Layout

Current and target are the same tree. Cafe, store, and service HTTP handlers live in their module packages. Gym's handlers still sit in `apps/tenant-node/src/worker/modules/gym.ts` until #13. `apps/cafe` and `apps/gym` stay live until parity (ADR-003).

```text
apps/chth-app       Dashboard and onboarding. The only deploy path (ADR-008).
apps/chth-ad        Ad network. This is how CHTH is paid.
apps/chth-id        Identity handlers. Public URL is https://chth.app/id (ADR-007).
apps/chth-hub       Telegram ops bot. kit/ is the historical builder tests still load.
apps/tenant-node    One Worker per business: public, Daily, and admin PWAs.
apps/cafe           Live standalone cafe. Transitional.
apps/gym            Live standalone gym. Transitional.
modules/<id>        Vertical package. Manifest, migrations, panels, fa/en.
packages/module-sdk Contract and registry.
packages/offline    Offline constants. Implementation is #9.
packages/ui         The only UI package: tokens, components, HTML builders.
packages/kit        Thin re-export of @chth/ui.
packages/kit-legacy Empty name. Do not import it.
packages/auth-sdk   Session and token helpers used by the apps.
packages/types      Shared domain types.
packages/tsconfig   base, worker, react.
```

```mermaid
flowchart LR
  owner[Owner browser] --> app[chth.app dashboard]
  app --> id["/id identity"]
  app --> deploy[Deploy tenant-node]
  guest[Guest or staff] --> node[tenant-node]
  node --> public[Public PWA]
  node --> daily[Daily PWA]
  node --> admin[Admin PWA]
  admin --> ads[chth.ad]
  hub[chth-hub bot] --> app
  hub --> ads
```

## 3. Request flow on a tenant

`apps/tenant-node/src/worker/index.ts` builds one Hono app.

```mermaid
flowchart TD
  req[Request] --> surface[detectSurface]
  surface --> pwa{Path}
  pwa -->|"/manifest.webmanifest or /sw.js"| manifest[Per-origin PWA files]
  pwa -->|"/panel"| redir["301 to /daily"]
  pwa -->|"/api/*"| schema[ensureTenantSchema and module migrations]
  schema --> core[Core routers]
  schema --> mods[mountVerticalModules]
  pwa -->|other| spa[ASSETS then index.html]
  mods --> cafe[cafe and cafe-menu]
  mods --> gym[gym]
  mods --> service[service and book and booking]
  mods --> store[store and storefront]
```

`detectSurface` (`core/auth.ts`): hostname `admin.*` or path `/admin` is admin; `daily.*`, `desk.*`, `/daily`, `/desk`, `/panel` is Daily (`desk`); everything else is public.

Core routers register their own `/api/...` paths. Vertical prefixes come from the module manifests (`apps/tenant-node/src/worker/modules/verticals.ts`). Inventory routes are registered by catalog. Loyalty routes are registered by crm.

## 4. Identity

People sign in with CHTH identity. The public origin is `https://chth.app/id`. `apps/chth-app` forwards `/id` to the chth-id worker. `id.chth.me` and `id.chth.wtf` still serve the unprefixed routes. Route map, cookies, and the owner cut-over: ADR-007, ADR-013, [identity guide](./docs/guides/identity.md).

`apps/chth-app` starts dashboard login at `/api/auth/chth/start` and `/api/auth/chth/callback`. Those routes stay.

On a custom domain the tenant sets `chth_unified_session` with `Domain=.domain.tld`, so public, Daily, and admin share it. On `*.chth.app`, `*.workers.dev`, and localhost the cookie is host-only.

`TENANT_OWNER_ID` is the creator. That account gets the `owner` role and full admin access on first sign-in. The owner, in Admin, promotes other signed-in people, issues a one-time Daily invite (`POST /api/auth/invites`), or sets a 4-digit staff PIN for a shared till (`POST /api/auth/staff-pin`).

Roles are `owner`, `admin`, `manager`, `staff`, `customer`. Permission strings live on `tenant_users.permissions_json`. `DeskSurface` hides Daily tabs the session cannot use. New module checks use `hasModulePermission` from `@chth/module-sdk`. Existing handlers keep `requireAuth(['admin'])` or `requireAuth(['admin', 'desk'])`.

## 5. Data

| Store | Binding | Holds |
|---|---|---|
| D1 | `DB` on tenant-node | Business data. Schema file plus `chth_module_migrations`. |
| KV | `KV` | Sessions and cached JWKS. chth-app uses KV when D1 is absent. |
| R2 | `MEDIA_R2` optional | Uploaded media. `/api/media/upload`, `/api/media/*`. |

Tenant schema source of truth for tables that already exist: `apps/tenant-node/src/db/tenant-schema.sql`. New vertical tables: `modules/<id>/migrations`, applied by `applyModuleMigrations`. Rules: [add a migration](./docs/guides/add-a-migration.md).

## 6. Surfaces and PWAs

Each origin serves its own `/manifest.webmanifest` and `/sw.js`, so the public site, Daily, and admin install as three PWAs. Names and theme color come from `business_settings`.

Instant preview uses paths (`/`, `/daily`, `/admin`) on `*.chth.app`, `*.workers.dev`, and localhost. A custom domain uses hostnames (`domain.tld`, `daily.domain.tld`, `admin.domain.tld`).

## 7. Core

Always on, for every business.

| Core | File | Paths |
|---|---|---|
| auth | `core/auth.ts` | `/api/auth/session`, login, PIN, invites, `/api/auth/chth/*`, `/api/auth/users` |
| settings | `core/settings.ts` | `/api/settings`, `/api/media/*` |
| catalog | `core/catalog.ts` | `/api/catalog/*` and `/api/modules/inventory/*` (stock, recipes, movements, suppliers) |
| orders | `core/orders.ts` | `/api/orders/*` |
| accounting | `core/accounting.ts` | `/api/accounting/*`, `/api/expenses`, `/api/reconciliation` |
| hr | `core/hr.ts` | `/api/staff/*`, `/api/payroll/runs`, `/api/tasks/*` |
| crm | `core/crm.ts` | `/api/customers`, `/api/promotions`, `/api/crm/loyalty/*`, `/api/modules/loyalty/*` |
| branding | `core/branding.ts` | `/api/branding`, `/api/branding/feedback`, `/api/branding/partnership` |

Branding is built (ADR-009). It is per business: an about section, an address with a map, a feedback form, and a partnership form. Public pages are `/about`, `/contact`, `/feedback`, and `/partnership`. Modules may declare `branding.extends` when they add copy. They do not replace the core section. The note is [docs/modules/branding.md](./docs/modules/branding.md).

## 8. Verticals

| Id | What the screens are | Where the routes live |
|---|---|---|
| cafe | Table map, QR menu, kitchen board | `modules/cafe` (`cafe`, `cafe-menu`) |
| gym | Exercise media, programs, check-ins | `apps/tenant-node/src/worker/modules/gym.ts` until #13 |
| store | Variant gallery, shipping bar, checkout, pick-pack | `modules/store` (`store`, `storefront`) |
| service | Slot calendar, staff timeline, rooms and services | `modules/service` (`service`, `book`, `booking`) |

Customer checkout on store and service uses `@chth/ui/payments` (Stripe, Zarinpal). That charges the business's customer.

Onboarding presets in `apps/chth-app/src/worker/verticals.ts` use `service`. `canonicalModuleId('book')` is still `service` for older stored ids.

## 9. Standalone cafe and gym

`apps/cafe` and `apps/gym` are the live products. Modules are where multi-tenant parity is built. Retirement waits for the checklists in ADR-003 and for Cheth. The cafe marketing landing is already removed. The gym marketing landing is still `apps/gym/src/frontend/landingUi.ts`. It is not a deploy path (ADR-008).

Both apps use the root `pnpm-lock.yaml`. Do not add `package-lock.json` back.

## 10. Deploy and release

A new business is created in the chth.app dashboard and deployed from there. There is no second control plane (ADR-008).

Root `.github/workflows/ci.yml` typechecks, builds, tests, and release-bundles each affected package, including `@chth/tenant-node`. Root `.github/workflows/deploy.yml` deploys only `chth-id`, `chth-app`, and `chth-ad`, and only from `workflow_dispatch` when `CHTH_DEPLOY` is `true` and the `production` environment allows it. A push to `main` does not deploy. A tenant update goes out from the chth.app dashboard, or from the Telegram bot. The guide is [docs/deploy.md](./docs/deploy.md) (ADR-012).

A manual deploy publishes `id-vX.Y.Z`, `app-vX.Y.Z`, or `ad-vX.Y.Z` through `.github/scripts/release.mjs`. The hub release watcher posts those tags. The tag pattern is `/^(?:([a-z][a-z0-9]{0,39})-)?(v\d+\.\d+\.\d+)$/`.

Hub commands and buttons: `today`, `week`, `month`, `app`, `ad`, `bots`, `errors`, `reports`, `banners`.

Agents do not run deploys and do not edit workflow secrets.

## 11. UI and offline

`@chth/ui` is the design system (ADR-014). `@chth/kit` re-exports it. Standalone cafe and gym import `@chth/ui` directly. `packages/kit-legacy` is an empty name. Do not import it. The guide is [docs/guides/ui.md](./docs/guides/ui.md).

Admin and Daily are offline-capable. The working client is `src/web/offline.ts`. The shared layer is #9 (ADR-005, [offline guide](./docs/guides/offline.md)).

## 12. Language

Persian and English on every new string. Vazirmatn, Persian digits, Jalali when the business asks for it, 24-hour times, logical CSS. [i18n guide](./docs/guides/i18n-rtl.md).
