# AGENTS.md — Guidance for AI Coding Agents

Read this file and [ARCHITECTURE.md](./ARCHITECTURE.md) before making changes in `chethober/chth`.

## Repository Scope & History
`chethober/chth` is the consolidated monorepo for the entire CHTH ecosystem:
- **Included**: `apps/chth-app`, `apps/chth-ad`, `apps/tenant-node`, `apps/chth-id` (migrated from `chth.me/id`), `apps/chth-hub` (migrated from `chth.hub/hub`), `apps/cafe` (full history imported from archived `chethober/chth.cafe`), `apps/gym` (full history imported from archived `chethober/chth.gym`), and `packages/*` (`types`, `auth-sdk`, `ui`, `kit`, `tsconfig`).
- **Archived GitHub repos** (do not unarchive, push, or sync back): `chethober/chth.cafe`, `chethober/chth.gym`, `chethober/chth.hub`, `chethober/chth.me`. Cafe and gym now live here as `apps/cafe` and `apps/gym`; those GitHub repos stay archived.
- **Personal CV site (`chth.wtf`)**: Lives in `chethober/chethober` (migrated from `chth.hub/wtf`).

## Non-Negotiable Architectural Decisions

1. **7 Core Modules + 4 Free Composable Products**:
   - **Core Engine (always active, never paywall-locked)**:
     - `auth` (Unified `chth.id` SSO + RBAC + Staff PIN)
     - `settings` (Business config, brand accents, R2 media)
     - `catalog` (Universal Catalog **+ Inventory, BOM Recipes, Movements & Suppliers**)
     - `orders` (POS/Online orders + offline IndexedDB outbox + auto BOM & loyalty hooks)
     - `accounting` (Double-entry ledger, trial balance, expenses, reconciliation)
     - `hr` (Staff, clock-in/out shifts, commission payroll, tasks)
     - `crm` (Customers, promotions **+ Loyalty, Cashback & Stored-Value Wallet**)
   - **4 Free Product Modules** (`MODULE_IDS = ['cafe', 'gym', 'book', 'store']`):
     - All 4 are **$0/mo forever** and multi-product composable (tenants can toggle any combination on/off).
     - Keep legacy route aliases (`/api/modules/cafe-menu`, `/api/modules/booking`, `/api/modules/storefront`, `/api/modules/inventory`, `/api/modules/loyalty`) working alongside `/api/modules/cafe`, `/api/modules/book`, `/api/modules/store`, `/api/catalog/*`, `/api/crm/*`.

2. **3 Surfaces & 3 Installable PWAs (`tenant-node`)**:
   - **Custom domains**: `domain.tld` (Public), `daily.domain.tld` (Team Daily), `admin.domain.tld` (Owner Admin).
   - **Instant preview (`*.chth.app` / `*.workers.dev` / `localhost`)**: Path fallbacks `/`, `/daily` (or `/desk`), `/admin`.
   - Every origin serves its own dynamic `/manifest.webmanifest` and `/sw.js` so all 3 surfaces install cleanly as separate PWAs.

3. **Unified `chth.id` Login & RBAC**:
   - One signed `chth_unified_session` cookie scoped to `Domain=.domain.tld` on custom domains.
   - Creator (`TENANT_OWNER_ID`) automatically receives `owner` role + full `admin` access.
   - Owner manages team access in Admin (`rbac` tab): promote signed-in `chth.id` users, generate 1-time Daily Invite Links (`/api/auth/invites`), or set 4-digit Staff PINs for shared POS counter tablets.
   - `DeskSurface.tsx` (`Daily`) dynamically filters tabs by the signed-in user's `permissions`.

4. **2-Step Instant Onboarding (`chth-app`)**:
   - Step 1: Business Name, City & Slug (`slug.chth.app`).
   - Step 2: Pick Vertical Preset / toggle `cafe`, `gym`, `book`, `store` → 1-click Launch straight into Admin. Custom domain setup lives in Admin → Settings.

5. **Unified Design System + Bespoke Vertical Components**:
   - Share `@chth/ui` (`WorkspaceShell`, tokens, dark/light themes, `Button` variants: `'primary' | 'secondary' | 'ghost' | 'danger'`).
   - Build domain-specific UI per product rather than generic CRUD tables (e.g., `book` Slot Calendar Grid + Staff Timeline; `store` Variant Gallery + Free-Shipping Progress Bar + Multi-Gateway Checkout + Pick-Pack Queue; `cafe` Table Map + KDS Board; `gym` Exercise GIFs + Check-ins).

6. **Hub Bot & Releases (`apps/chth-hub`, `.github/workflows/deploy.yml`)**:
   - Hub bot dashboard buttons & slash commands: `{today, week, month, app, ad, bots, errors, reports, banners}`.
   - Releases use `.github/scripts/release.mjs` with `app-vX.Y.Z` and `ad-vX.Y.Z` prefixes (starting at `v0.0.1`), matching `feed.ts`'s `parseTag` regex `/^(?:([a-z][a-z0-9]{0,39})-)?(v\d+\.\d+\.\d+)$/`.

## Verification Commands
Always run before committing:
```bash
pnpm typecheck
pnpm build
pnpm test
```
