# AGENTS.md

Read this file, [ARCHITECTURE.md](./ARCHITECTURE.md), and [docs/](./docs/README.md) before changing `chethober/chth`. When they disagree, the newest accepted ADR in [docs/adr](./docs/adr/README.md) wins.

## What this repo is

`chethober/chth` is the public monorepo for **chth.app**: identity, the business dashboard, the ad network, the ops bot, and four verticals — **cafe**, **gym**, **store**, and **service** (online booking for services, salons, and rooms).

The personal site stays in `chethober/chethober`. It has no folder and no plan in this repo. `chethober/chth.shop` and `chethober/bots` stay separate. Archived repos (`chth.cafe`, `chth.gym`, `chth.hub`, `chth.me`) stay archived.

## Layout

```text
apps/       deployable workers, including transitional apps/cafe and apps/gym
modules/    verticals: cafe, gym, store, service
packages/   shared libraries, including @chth/module-sdk
docs/       architecture notes, ADRs, guides
```

Detail, naming, and the module contract: [docs/conventions.md](./docs/conventions.md), [docs/guides/add-a-module.md](./docs/guides/add-a-module.md), ADR-001, ADR-002.

## Rules

- This repo is public. Commit placeholders in `*.example` files. Leave secrets, tokens, private keys, `.dev.vars`, and client names or content out of git.
- Leave deployment config, DNS, domains, GitHub settings, and Cloudflare secrets alone. When one of those is required, comment on the issue and tag `agent:cheth`.
- Every business deploys from the chth.app dashboard. There is no per-app deploy button and no control plane outside that dashboard (ADR-008).
- `apps/cafe` and `apps/gym` stay deployable until their modules reach parity and Cheth signs off (ADR-003).
- Identity is a path on chth.app, `https://chth.app/id` (ADR-007, ADR-013). Handlers stay in `apps/chth-id`. `apps/chth-app` mounts them at `/id`. Do not add an `id.*` hostname. `id.chth.me` and `id.chth.wtf` keep working until Cheth redirects them.
- Revenue is advertising in `apps/chth-ad` (ADR-004). A store or service may still charge its own customers.
- UI is `@chth/ui` (`packages/ui`, ADR-014). `@chth/kit` re-exports it. Do not import `@chth/kit-legacy`.
- Persian and RTL are first-class. Follow [docs/guides/i18n-rtl.md](./docs/guides/i18n-rtl.md).
- Each area has its own `AGENTS.md`. Read the one next to the files you touch.
- Keep pull requests focused. Reference the issue (`Closes #N` or `Part of #N`). Leave the merge to Cheth.

## Verify

Before every commit:

```bash
pnpm typecheck
pnpm build
pnpm test
```

CI runs those same scripts per package. A pull request runs the packages pnpm marks as changed, plus their dependents. `main` runs every package. Platform deploys are manual. See [docs/deploy.md](./docs/deploy.md) and ADR-012.
