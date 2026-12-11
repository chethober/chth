<div align="center">

# ⚡ CHTH Business OS & Ecosystem

**One modular, edge-native Business OS for Cafés, Gyms, Appointments & Online Stores — plus Central Identity, B2B Edge Ads, and Fleet Operations.**

[![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers%20%2B%20D1%20%2B%20KV%20%2B%20R2-F38020?style=flat-square&logo=cloudflare&logoColor=white)](https://workers.cloudflare.com/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![pnpm](https://img.shields.io/badge/pnpm-workspaces-F69220?style=flat-square&logo=pnpm&logoColor=white)](https://pnpm.io/)
[![PWAs](https://img.shields.io/badge/PWA-3%20Installable%20Surfaces-10B981?style=flat-square)](https://chth.app)

[**chth.app**](https://chth.app) · [**chth.ad**](https://chth.ad) · [**id.chth.me**](https://id.chth.me) · [**@chethober**](https://t.me/chethober)

</div>

---

## ✨ What's Inside

`chethober/chth` unifies the entire CHTH platform into a single `pnpm` monorepo:

| App / Package | Role | Key Capabilities |
|---|---|---|
| **`apps/chth-app`** | **Control Plane & Onboarding** | 2-step instant launch (`slug.chth.app` → straight to Admin), fleet manager, custom domain attachment, and edge smart-link redirector (`/l/:code`, `/q/:code`). |
| **`apps/tenant-node`** | **BYOC Tenant Worker** | Single Worker serving 3 installable PWAs (`domain.tld`, `daily.domain.tld`, `admin.domain.tld`) with 7 Core Engine modules + 4 free composable product modules. |
| **`apps/chth-id`** | **Central Identity & Provisioning** | Ed25519/JWKS OAuth PKCE SSO, Telegram login, BYOC Cloudflare provisioning engine, license authority, and smart-link resolver. |
| **`apps/chth-ad`** | **B2B Ad Network** | Ultra-fast edge `/serve` endpoint, vertical/city targeting, and HMAC-signed single-use impression/click billing. |
| **`apps/chth-hub`** | **Ops Bot & Shared Kit** | Private Telegram admin bot (`today`, `week`, `month`, `app`, `ad`, `bots`, `errors`, `reports`, `banners`), signed event ingest, and release watcher. |
| **`apps/cafe`** | **Standalone Cafe Worker** | The chth.cafe app (Workers, D1, React, Hono), history imported from the archived repo. Not deployed from this monorepo's workflow. |
| **`apps/gym`** | **Standalone Gym Worker** | The chth.space workout PWA, history imported from the archived repo. Not deployed from this monorepo's workflow. |
| **`packages/*`** | **Shared Foundations** | `@chth/types`, `@chth/auth-sdk`, `@chth/ui` (`WorkspaceShell`, payments, B2B ad slot), `@chth/kit` (tokens/i18n), `@chth/tsconfig`. |

---

## 🧱 Tenant Architecture: 7 Core + 4 Free Products

Every `tenant-node` runs on a single Cloudflare Worker + D1 + KV (+ optional R2) and splits cleanly into **always-on Core** and **4 free composable products**:

```text
apps/tenant-node
├── 3 Installable PWAs (per-origin /manifest.webmanifest + /sw.js)
│   ├── domain.tld        → Public Storefront, Menu, Booking & Member Portal
│   ├── daily.domain.tld  → Team Operations (POS, KDS, Check-ins, Fulfillment)
│   └── admin.domain.tld  → Owner Back-Office (Ledger, Payroll, RBAC, Settings)
│
├── CORE ENGINE (7 modules — always active, never locked)
│   ├── 1. Auth & RBAC         Unified chth.id SSO across all 3 subdomains, owner auto-admin, invite links & Staff PIN
│   ├── 2. Settings & Media    Business config, brand accents & R2 media uploads
│   ├── 3. Catalog + Inventory Universal items/variants + raw stock, BOM recipe deductions, movements & suppliers
│   ├── 4. Orders & POS        Offline-resilient IndexedDB outbox, multi-type orders & auto-hooks
│   ├── 5. Accounting          Double-entry chart of accounts, journal, trial balance, expenses & reconciliation
│   ├── 6. HR & Payroll        Staff directory, clock-in/out shifts, commission payroll runs & tasks
│   └── 7. CRM + Loyalty       Customer profiles, promo codes, stamp cards, points, cashback & stored-value wallet
│
└── 4 FREE COMPOSABLE PRODUCTS (toggle any combination per tenant)
    ├── ☕ cafe   (/api/modules/cafe/*)   QR table menu, dining tables & live KDS kitchen tickets
    ├── 🏋️ gym    (/api/modules/gym/*)    Exercise GIF library, workout programs, PR logs & check-ins
    ├── 📅 book   (/api/modules/book/*)   Staff weekly schedules, conflict-free slot calendar & event seats
    └── 🛍️ store  (/api/modules/store/*)  Product gallery, shipping zones, free-shipping bar & multi-gateway checkout
```

---

## 🔐 Unified `chth.id` Login & RBAC

1. **One Session Across All 3 Subdomains**: Signing in via `chth.id` sets a signed `chth_unified_session` cookie scoped to `.domain.tld`, authenticating across `domain.tld`, `daily.domain.tld`, and `admin.domain.tld`.
2. **Creator Auto-Admin**: The `chth.id` user who deploys the node (`TENANT_OWNER_ID`) is automatically granted `owner` access to `admin.domain.tld`.
3. **Owner-Managed Permissions**: From **Admin → Team & Permissions**, the owner can promote any signed-in `chth.id` user, generate 1-time **Daily Invite Links**, or configure 4-digit **Staff PINs** for shared POS counter tablets.

---

## 🚀 Quick Start

```bash
pnpm install
pnpm typecheck
pnpm build
pnpm test
```

---

## 📦 Releases & Operations

- `chth-app` (`app-v0.0.1+`) and `chth-ad` (`ad-v0.0.1+`) publish independent prefixed GitHub Releases via `.github/workflows/deploy.yml`, automatically announced by `apps/chth-hub`.
- `apps/chth-hub` provides real-time Telegram ops via `/today`, `/week`, `/month`, `/app`, `/ad`, `/bots`, `/errors`, `/reports`, and `/banners`.

---

<div align="center">

Built by [**@chethober**](https://github.com/chethober) · Powered by Cloudflare Workers

</div>
