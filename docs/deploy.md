# Deploy

Two different deploys exist. They are not interchangeable.

| What | Who starts it | Where |
|---|---|---|
| A business (cafe, gym, store, service) on tenant-node | The owner, in the chth.app dashboard. Cheth can start the same update from the Telegram bot | `POST /api/onboarding/deploy` on `apps/chth-app`, which provisions that customer's Worker |
| The core platform workers | Cheth, by hand | `.github/workflows/deploy.yml` |
| Standalone cafe and gym, until ADR-003 parity | Cheth, with `wrangler` on that app | Not a GitHub workflow |

ADR-008: there is no per-app deploy button, no Café Cloud control plane, and no marketing-page deploy. ADR-012 is the workflow decision. ADR-007 is the identity URL. This file does not change Wrangler routes, DNS, or secrets.

The personal site is out of scope. It lives in `chethober/chethober`.

## Core platform workers

`.github/workflows/deploy.yml` may deploy only these. The dispatch target `all` is this list:

| Target | Package | Config | Release prefix | Remote D1 |
|---|---|---|---|---|
| `chth-id` | `@chth/id` | `apps/chth-id/wrangler.jsonc` | `id-` | `chth-id-db` from `apps/chth-id/schema.sql`, only when `apply_schema` is true |
| `chth-app` | `@chth/app` | `apps/chth-app/wrangler.jsonc` | `app-` | none. The D1 block in Wrangler is a comment. The worker uses KV |
| `chth-ad` | `@chth/ad` | `apps/chth-ad/wrangler.jsonc` | `ad-` | none. Same as the dashboard |

A production job runs only when all of these are true:

1. The event is `workflow_dispatch`.
2. The action input is `deploy` or `rollback` (the default is `dry-run`).
3. The repository variable `CHTH_DEPLOY` is the string `true`.
4. The job's GitHub environment is `production`.

A push to `main` does not deploy. A pull request runs `wrangler deploy --dry-run --outdir` for a core worker it touches, or for all three when `packages/` changed. Dry-run does not upload and does not run D1. If `CLOUDFLARE_API_TOKEN` is missing, the dry-run logs that and stops.

Order when the target is `all`: `chth-id`, `chth-app`, `chth-ad`. After a successful `deploy` of one worker, `.github/scripts/release.mjs` publishes that worker's tag. `rollback` does not publish a tag. Rollback uses `wrangler rollback --message`, which skips the interactive prompt and points traffic at the previous version. It does not undo a D1 change.

`apply_schema` is a boolean input, default false. Remote D1 runs only when the action is `deploy`, `CHTH_DEPLOY` is `true`, the `production` environment has been approved, and `apply_schema` is true. For `chth-id` that command is `wrangler d1 execute chth-id-db --remote --file=schema.sql` from `apps/chth-id`, before the worker deploy. `chth-app` and `chth-ad` log that they have no remote schema and continue. Pull requests, dry-runs, and rollback never pass `apply_schema`.

## What this workflow does not deploy

| App | Why |
|---|---|
| `tenant-node` | CI still typechecks, builds, tests, and builds the local release bundle. A customer gets that update from their chth.app dashboard. Cheth can trigger the same rollout from the Telegram bot. GitHub Actions does not `wrangler deploy` a customer or demo tenant |
| `chth-hub` | CI runs `check`, `test`, and, when the hub, kit, or UI changes, the Playwright state matrix. The hub Worker is not in `deploy.yml`. `chth-hub-db` is not applied from this workflow |
| `apps/cafe`, `apps/gym` | Live until ADR-003 parity. Cheth deploys them with `wrangler` by hand. No workflow migrates `chth-cafe-db` or `jesm-db` |
| store, service | They ship inside tenant-node. They have no Wrangler app |

## Dashboard and tenant rollout

A signed-in owner deploys one business from the dashboard. The handler checks a Cloudflare connection on that owner's account, then `deployTenantWorker` in `apps/chth-id/src/provisioning/deployer.ts`:

1. Loads the tenant-node release manifest (`manifest.json` from the id Worker's `RELEASE` assets).
2. Creates or reuses D1 `{scriptName}-db`, KV `{scriptName}-kv`, and, when the account allows it, R2 `{scriptName}-media` (`MEDIA_R2`).
3. Uploads the tenant-node bundle and assets to a Worker on that account.
4. Enables the account's `workers.dev` subdomain, or attaches the single custom domain the owner typed.
5. Returns `url`, `deskUrl` (`{origin}/desk`), and `adminUrl` (`{origin}/admin`).

When `apps/tenant-node` changes, the next customer update uses the release bundle CI already built. That update is not a job in `deploy.yml`.

## Hosts

Target, from ADR-007, ADR-008, and [conventions](./conventions.md). Not applied by this change:

| Surface | Target |
|---|---|
| Dashboard | `https://chth.app` |
| Identity and JWKS | `https://chth.app/id`, `https://chth.app/id/.well-known/jwks.json`. No hostname starting with `id.` |
| Tenant on the platform domain | `{slug}.chth.app` with paths `/`, `/daily`, `/desk`, `/admin` |
| Tenant on a custom domain | `domain.tld`, `daily.domain.tld`, `admin.domain.tld` |
| Ads | `ad.chth.app` and `chth.ad` |
| Ops bot | no public marketing hostname |

Routes configured in Wrangler today, left as they are:

| Worker | Route in `wrangler.jsonc` |
|---|---|
| `chth-app` | `chth.xyz` |
| `chth-ad` | `ad.chth.xyz` |
| `chth-id` | `id.chth.me` |
| `chth-hub` | none (workers.dev only). Not deployed by this workflow |
| `tenant-node` | none. The dashboard publishes the owner's Worker |
| `chth-gym` | `chth.space`. Manual `wrangler` until parity |
| `chth-cafe-manager` | none in this file. Manual `wrangler` until parity |

The provisioner still returns path URLs (`/desk`, `/admin`) for a custom domain, and it still publishes `workers.dev` rather than `{slug}.chth.app`. Those two gaps are open decisions at the bottom of this file. Do not close them by editing Wrangler in an agent pull request.

## Migrations

GitHub Actions applies remote D1 only for `chth-id-db`, and only on the manual deploy described above.

Tenant databases update themselves. On the next `/api` request, `ensureTenantSchema`:

1. Applies the base schema and idempotent `ALTER`s.
2. Runs `applyModuleMigrations`: each module's pending files in id order (`0001`, then `0002`), recorded in `chth_module_migrations`.
3. Runs `applyBrandingMigrations` for `0002_core_branding` under module id `branding` (ADR-009).

Do not edit a migration file after it has been applied. Add the next number. See [add a migration](./guides/add-a-migration.md).

Standalone `apps/cafe/migrations` and `apps/gym/migrations` are those live databases. Leave their numbering alone.

## Rollback and previews

| Situation | What to do |
|---|---|
| A core Worker deploy is bad and the schema is compatible | `workflow_dispatch` with action `rollback`, the same `CHTH_DEPLOY` and `production` gates. `apply_schema` is ignored |
| A D1 statement already ran | Ship a forward migration. Rollback does not reverse SQL |
| A tenant bundle is bad | The customer redeploys from the dashboard, or Cheth starts that from the Telegram bot, using a known-good tenant-node release |
| A pull request | `wrangler deploy --dry-run` for the core workers only. No preview URL is created |

`wrangler versions upload` is not in the workflow.

## CI

`.github/workflows/ci.yml`:

| Job | When |
|---|---|
| `changes` | Every pull request and every push to `main`. Runs the script tests, then lists packages |
| one job per package | Typecheck, build, test, and `release` when that script exists. Pull requests use `pnpm --filter "...[<base>]"`. `main` runs every package that has a script. `@chth/tenant-node` and `chth-cafe-manager` build a local `release/` directory. That does not publish and it does not deploy |
| `chth-hub visual` | Playwright `tests/visual/matrix.spec.js` when the pull request changes `apps/chth-hub`, `packages/kit`, or `packages/ui`, and on the full suite (`main`, lockfile, or workflow edits). Other pull requests skip it |
| `gitleaks` | Every run |
| `dependency-review` | Pull requests only, when the dependency graph API answers. It does not enforce an SPDX allow-list. A 403 or 404 (graph not enabled) is a warning, not a failed check |
| `ci` | Fails if any of those failed. A skipped visual job is fine. This is the check to require |

`@chth/tsconfig` has no scripts, so it is not a job. `chth-hub` has `check` instead of `typecheck`; CI runs `check`.

## GitHub config

Names only. This repository does not set them.

| Name | Kind | Who |
|---|---|---|
| `CLOUDFLARE_API_TOKEN` | secret | Cheth. Core dry-run, deploy, rollback, and optional `chth-id-db` apply |
| `CLOUDFLARE_ACCOUNT_ID` | secret | Cheth. Same jobs |
| `CHTH_DEPLOY` | variable | Cheth. Must be `true` or deploy and rollback do not start. Leave it unset until a real deploy is wanted |
| `production` | environment | Cheth. Required reviewers on the deploy and rollback jobs |

`github.token` publishes the release after a manual deploy. It is the workflow token, not a secret to create.

## Owner steps

Cheth (`agent:cheth`). None of these are done by the pull request.

- [ ] Leave `CHTH_DEPLOY` unset until a core deploy is intended.
- [ ] Create the GitHub environment `production` and add required reviewers.
- [ ] Confirm `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` exist. Do not print the values.
- [ ] Require the status check `ci` from the workflow `CI` on `main`.
- [ ] Enable the dependency graph so dependency review can fail a pull request that adds a vulnerable package. Until then the job warns and continues.
- [ ] Do not cut DNS. Current routes stay until you choose the cut-over to `chth.app`, `chth.app/id`, `{slug}.chth.app`, and `ad.chth.app` / `chth.ad`.
- [ ] Deploy standalone cafe and gym with `wrangler` yourself until the ADR-003 checklists pass.
- [ ] Turn on `apply_schema` only for a `chth-id` deploy that changes `apps/chth-id/schema.sql`.
- [ ] `chth.wtf` stays in `chethober/chethober`. Nothing in this repo deploys it.

## Archived workflows

| Workflow | What it did | Decision | Why |
|---|---|---|---|
| `chth.hub` `hub.yml` | Test hub, then deploy on push to `main` | Replace | Tests are the `chth-hub` CI job, including Playwright when the hub changes. The hub Worker is not in `deploy.yml` |
| `chth.hub` `id.yml` | Deploy id when `CHTH_ID_DEPLOY` is set, and apply remote D1 | Replace | `chth-id` is a core target. One variable, `CHTH_DEPLOY`, gates every core worker. Remote schema is the `apply_schema` input, default off |
| `chth.hub` `ideas.yml` | Hourly Google Tasks to issues | Drop | Not ported |
| `chth.hub` `issues.yml` | Auto-label and thank-you comment | Drop | The monorepo has its own issue templates |
| `chth.hub` `kit.yml` | Diff kit copies in other repos and `wtf` | Drop | Copies are not synced. `@chth/ui` is the design system (ADR-014) |
| `chth.hub` `wtf.yml` | Build and deploy the personal site | Drop | The site moves to `chethober/chethober` |
| `chth.me` `deploy-id.yml` | Deploy id on push and apply remote D1 | Replace | Same as `id.yml` |
| `chth.me` `deploy-site.yml` | Build and deploy the `chth.me` site | Drop | Not this repo |
| `chth.me` `ci.yml` | Typecheck and test | Replace | Root per-package CI |
| `apps/cafe/.github` CI, release, issues | npm CI and a release on every push | Drop the workflows | Root CI runs the package scripts. No cafe deploy workflow |
| `apps/gym/.github` CI, deploy, issues | npm CI and a push deploy of `chth.space` | Drop the workflows | No root workflow deploys gym or migrates `jesm-db` |
| Root `ci.yml` (previous) | One `pnpm -r` verify job | Replace | Per-package jobs, visual tests, gitleaks, and dependency review |
| Root `deploy.yml` (previous) | Deploy four workers on push when `CHTH_DEPLOY` is set | Replace | Manual deploy of `chth-id`, `chth-app`, and `chth-ad` only. Dry-run on pull requests. No deploy on merge |

## Open decisions

- Custom-domain Daily and admin: conventions say `daily.` and `admin.` hostnames. The provisioner returns `{origin}/desk` and `{origin}/admin`.
- Tenant hostname: the target is `{slug}.chth.app`. The provisioner publishes the owner's `workers.dev` subdomain.
- Whether pull requests should upload an unpromoted Workers version. They only dry-run today.
