# apps/chth-app

Dashboard and onboarding for chth.app (`@chth/app`). This is the only place a business is deployed (ADR-008).

## Commands

```bash
pnpm --filter @chth/app typecheck
pnpm --filter @chth/app build
pnpm --filter @chth/app test
pnpm --filter @chth/app dev
```

## Map

- `src/worker/index.ts` — HTTP. Onboarding deploy is `POST /api/onboarding/deploy`. Smart links are `/l/:code` and `/q/:code`. Login start is `/api/auth/chth/start`. `/id` and `/id/*` forward to the identity worker.
- `src/worker/verticals.ts` — presets now use `service` (`#11`); older stored tenant configs containing `book` still normalize via `canonicalModuleId`.
- `src/web/` — landing, onboarding, dashboard. Copy is `src/web/i18n.ts`.

## Rules

- Identity UI and token routes belong under `/id` (ADR-007). Do not add them at the root, and do not add an `id.*` host.
- Do not add a plan picker or a price. Deploy is the action.
- Do not edit `wrangler.jsonc` routes or vars in an agent PR.
- Customer payment adapters are for a tenant's customers. The dashboard does not charge the owner.
