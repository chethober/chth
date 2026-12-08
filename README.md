# CHTH Business OS & B2B Ad Ecosystem (`chth`)

Modular multi-vertical Business OS & B2B Ad Network monorepo managed with `pnpm workspaces`.

## Structure

- `apps/chth-app` (`chth.app`): Business OS landing page, 3-step BYOC onboarding wizard, fleet control plane, subscriptions & custom domain manager.
- `apps/chth-ad` (`chth.ad`): B2B Ad Network landing page, advertiser dashboard, ultra-fast edge `/serve` endpoint, and HMAC-signed impression/click fraud-protected tracker.
- `apps/tenant-node`: Single-domain BYOC tenant Worker (`/`, `/desk`, `/admin`) with Core Engine + 6 license-gated modules (`cafe-menu`, `gym`, `booking`, `storefront`, `inventory`, `loyalty`).
- `packages/types` (`@chth/types`): Shared TypeScript contracts for `LICENSE_JWT`, `chth.ad`, Universal Catalog, PaymentAdapter, and BYOC provisioning.
- `packages/kit` (`@chth/kit`): Shared design tokens, CSS, i18n, and protocol helpers synced from `chth.me/kit`.
- `packages/auth-sdk` (`@chth/auth-sdk`): Ed25519/JWKS verification, `LICENSE_JWT` soft-expire evaluator, Hono `requireModule()` middleware, React `<ModuleGate />`, PBKDF2 passwords, and SSO helpers.
- `packages/ui` (`@chth/ui`): Shared primitives, `WorkspaceShell`, `<B2BAdSlot />`, and pluggable `PaymentAdapter` stubs.
- `packages/tsconfig` (`@chth/tsconfig`): Shared TypeScript presets (`base`, `worker`, `react`).

## Commands

```bash
pnpm install
pnpm typecheck
pnpm build
pnpm test
```
