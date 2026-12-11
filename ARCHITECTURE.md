# CHTH Architecture & Design Decisions

## 1. Monorepo Layout

```text
chethober/chth
├── apps/
│   ├── chth-app/      # Control Plane, 2-Step Onboarding & Smart-Link Redirector (/l/:code, /q/:code)
│   ├── chth-ad/       # B2B Edge Ad Network (/serve + HMAC-signed click/impression tracking)
│   ├── chth-id/       # Central OAuth PKCE SSO, Ed25519 JWKS, BYOC Provisioning & Smart Links
│   ├── chth-hub/      # Private Telegram Ops Bot, Signed Event Ingest, Release Watcher & Kit Builder
│   ├── tenant-node/   # Single-Worker Multi-Surface BYOC Tenant Node (Public, Daily, Admin PWAs)
│   ├── cafe/          # Standalone cafe Worker (imported from chth.cafe; own D1, not tenant-node)
│   └── gym/           # Standalone gym Worker (imported from chth.gym; live at chth.space)
└── packages/
    ├── types/         # @chth/types (MODULE_IDS, TenantUserAccess, Catalog, Payment, Ad, Provisioning)
    ├── auth-sdk/      # @chth/auth-sdk (Ed25519 JWT, JWKS, PKCE SSO helpers, PBKDF2 passwords)
    ├── ui/            # @chth/ui (WorkspaceShell, primitives, B2BAdSlot, PaymentAdapter, i18n)
    ├── kit/           # @chth/kit (Shared design tokens, CSS, flags, synced from chth-hub/kit)
    └── tsconfig/      # @chth/tsconfig (base, worker, react)
```

---

## 2. Tenant Node: 7 Core + 4 Free Products

### Core Engine (Always Active)
| Module | Worker File | Key Endpoints |
|---|---|---|
| **Auth & RBAC** | `core/auth.ts` | `/api/auth/session`, `/api/auth/chth/*`, `/api/auth/users`, `/api/auth/invites`, `/api/auth/staff-pin` |
| **Settings & Media** | `core/settings.ts` | `/api/settings`, `/api/media/upload`, `/api/media/*` |
| **Catalog + Inventory** | `core/catalog.ts` | `/api/catalog/*`, `/api/catalog/stock`, `recipes`, `movements`, `suppliers` |
| **Orders & POS** | `core/orders.ts` | `/api/orders/*` (auto-deducts BOM stock, emits KDS tickets, accrues CRM cashback) |
| **Accounting** | `core/accounting.ts` | `/api/accounting/*`, `/api/expenses`, `/api/reconciliation` |
| **HR & Payroll** | `core/hr.ts` | `/api/staff/*`, `/api/payroll/runs`, `/api/tasks/*` |
| **CRM + Loyalty** | `core/crm.ts` | `/api/customers`, `/api/promotions`, `/api/crm/loyalty/*` |

### 4 Free Composable Products
| Product ID | Route Prefix | Public (`domain.tld`) | Daily (`daily.domain.tld`) | Admin (`admin.domain.tld`) |
|---|---|---|---|---|
| `cafe` | `/api/modules/cafe/*` | QR Menu, Table ordering | Kitchen Display Queue (KDS) | Tables, Stations, Menu |
| `gym` | `/api/modules/gym/*` | Programs, Exercises | Member Check-in | Exercise Library, Programs |
| `book` | `/api/modules/book/*` | Service Cards, Slot Calendar Grid, Event Seats | Staff Timeline Board | Weekly Schedule Matrix, Buffers |
| `store` | `/api/modules/store/*` | Product Gallery, Free-Shipping Bar, Multi-Gateway Checkout | Pick-Pack Fulfillment Queue | Shipping Zones, Variants |

---

## 3. Subdomain Routing, PWAs & Unified `chth.id` Auth

1. **Surface Detection** (`detectSurface` in `core/auth.ts`, `currentSurface` in `offline.ts`):
   - `admin.*` or `/admin` → `admin`
   - `daily.*`, `desk.*`, `/daily`, `/desk`, `/panel` → `desk` (Daily UI)
   - Everything else → `public`
2. **3 Installable PWAs**:
   - `/manifest.webmanifest` dynamically sets `name`, `start_url`, `scope`, and `theme_color` per surface/origin.
   - `/sw.js` registers per origin so `domain.tld`, `daily.domain.tld`, and `admin.domain.tld` install as 3 independent PWAs without scope conflicts.
3. **Cross-Subdomain Session**:
   - `chth_unified_session` cookie is set with `Domain=.domain.tld` on custom domains (host-only on `*.chth.app` / `*.workers.dev` / `localhost`).
   - `TENANT_OWNER_ID` env var automatically grants `owner` role on login.
   - RBAC state is stored in `tenant_users` and `tenant_invites` D1 tables.

---

## 4. Hub Bot & Release Pipeline

- **Dashboard Buttons & Slash Commands**: `today`, `week`, `month`, `app`, `ad`, `bots`, `errors`, `reports`, `banners`.
- **GitHub Releases**: `.github/workflows/deploy.yml` runs `.github/scripts/release.mjs publish` with `RELEASE_PREFIX=app-` (`app-v0.0.1+`) and `RELEASE_PREFIX=ad-` (`ad-v0.0.1+`).
- **Release Watcher**: `apps/chth-hub/worker/src/releases.ts` + `wrangler.jsonc` (`RELEASE_REPOS`) watches `chethober/chth` and posts new releases to `@chthober`.
