# ADR-012: Platform CI and gated deploy

Date: 2026-12-13
Status: Accepted

## Context

Issue #7 asked for per-package CI and a written deploy design. ADR-008 already says a business is deployed only from the chth.app dashboard. ADR-007 says identity is `https://chth.app/id`, with no `id.*` hostname. ADR-003 keeps the standalone cafe and gym workers live until parity.

The root `deploy.yml` used to deploy `chth-app`, `chth-ad`, `chth-id`, and `chth-hub` on every push to `main` when the repository variable `CHTH_DEPLOY` was `true`. That is a production deploy on merge. Nested workflows under `apps/cafe/.github` and `apps/gym/.github` do not run inside this monorepo, and ADR-003 forbids copying them to the root.

The personal site is `chethober/chethober`. Workflows that only build or deploy it are not part of this repo.

## Decision

1. GitHub Actions deploys three core workers: `apps/chth-id`, `apps/chth-app`, and `apps/chth-ad`. The dispatch target `all` is those three. It does not deploy cafe, gym, store, service, `chth-hub`, or `tenant-node`.
2. A tenant-node update is not a Wrangler deploy from this repository. CI typechecks, builds, tests, and release-bundles `@chth/tenant-node`. A customer updates that business from the chth.app dashboard. Cheth can start the same update from the Telegram bot. Standalone cafe and gym stay on a manual `wrangler` deploy by Cheth until ADR-003 parity.
3. A production deploy or rollback runs only from `workflow_dispatch`, and only when `CHTH_DEPLOY` is `true`, and only in the GitHub environment `production`. A push to `main` does not deploy.
4. Remote D1 runs only when the dispatch action is `deploy`, `CHTH_DEPLOY` is `true`, the `production` environment is approved, and `apply_schema` is true. The only schema this workflow applies is `chth-id-db` from `apps/chth-id/schema.sql`. `chth-app` and `chth-ad` have no active D1 binding. Pull requests, dry-runs, and rollback never run remote D1.
5. A pull request may run `wrangler deploy --dry-run` for a core worker it touches. Dry-run does not upload. `wrangler versions upload` is not enabled.
6. CI is one workflow. A pull request typechecks, builds, tests, and release-bundles the packages pnpm marks as changed, including dependents. A push to `main` runs every package that has those scripts. Playwright's hub state matrix runs when `apps/chth-hub`, `packages/kit`, or `packages/ui` changes, and on the full suite. The required check name is `ci`.
7. Release tags stay compatible with `parseTag` in `apps/chth-hub/worker/src/feed.ts`. A manual deploy publishes `id-`, `app-`, or `ad-`. It does not publish `cafe-`, `gym-`, `tenant-`, or `hub-`.
8. Wrangler routes, custom domains, and DNS are unchanged by this record. The target host map below is the design. The routes in each `wrangler.jsonc` stay as they are until Cheth cuts over.
9. Actions use a Node 24 runtime (`actions/checkout@v7`, `actions/setup-node@v7`, `pnpm/action-setup@v6`, `gitleaks/gitleaks-action@v3`, `actions/dependency-review-action@v5`). The project runtime stays Node 22.

### Target hosts

| Surface | Target | Today in Wrangler (unchanged) |
|---|---|---|
| Dashboard | `https://chth.app` | `chth-app` route `chth.xyz` |
| Identity | `https://chth.app/id` (ADR-007). No `id.*` host | `chth-id` route `id.chth.me` |
| Tenant public | `{slug}.chth.app` | The dashboard publishes the owner's Worker. This workflow does not |
| Daily | path `/daily` or `/desk` on `*.chth.app`; `daily.` on a custom domain ([conventions](../conventions.md)) | Provisioner returns `{origin}/desk` |
| Admin | path `/admin` on `*.chth.app`; `admin.` on a custom domain | Provisioner returns `{origin}/admin` |
| Ads | `ad.chth.app` and `chth.ad` | `chth-ad` route `ad.chth.xyz`. Several workers call `https://chth.ad/serve` |
| Ops bot | no public marketing host | `chth-hub` has no custom route and is not in `deploy.yml` |

`apps/cafe` and `apps/gym` stay on their current hosts until parity. Gym's Wrangler route is `chth.space`. Cheth deploys those two with `wrangler` by hand.

### Resources

| Worker | How it is deployed | D1 |
|---|---|---|
| `chth-id` | This workflow | `DB` / `chth-id-db`, optional `apply_schema` |
| `chth-app` | This workflow | none active; KV fallback |
| `chth-ad` | This workflow | none active; KV fallback |
| `tenant-node` | Dashboard, or Cheth from the Telegram bot | Per customer, on that customer's account |
| `chth-hub` | Not this workflow | `chth-hub-db`, applied by Cheth outside this workflow |
| cafe, gym | Cheth, `wrangler`, until parity | Their live databases, not this workflow |

## Consequences

- `docs/deploy.md` is the operator guide.
- GitHub config for this workflow is `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, the variable `CHTH_DEPLOY`, and the `production` environment with reviewers.
- `chth.wtf` workflows are not ported. The archived ideas sync is not ported.
