# Contributing

`chethober/chth` is a public pnpm workspace. Read [AGENTS.md](./AGENTS.md), [ARCHITECTURE.md](./ARCHITECTURE.md), and [docs/](./docs/README.md) first. Run the apps with [local development](./docs/guides/local-dev.md). Accepted ADRs override older sentences in READMEs inside `apps/cafe` and `apps/gym`.

## Pull requests

Use the pull request template. Name the issue in the body (`Closes #N` or `Part of #N`). Keep the diff to that issue. The author does not merge.

Before you commit:

```bash
pnpm typecheck
pnpm build
pnpm test
```

## Product rules

- Four verticals: cafe, gym, store, service. Extend `modules/<id>`. See [add a module](./docs/guides/add-a-module.md).
- New businesses deploy from the chth.app dashboard.
- Persian and English, RTL-safe CSS, 24-hour time. See [i18n](./docs/guides/i18n-rtl.md).
- `apps/cafe` and `apps/gym` are live. A change that breaks their tests is a production break.
- Do not commit secrets, `.dev.vars`, or client data. Put placeholders in `*.example` files.
- Do not edit DNS, Wrangler routes, or GitHub secrets. Ask Cheth.

Nested `CONTRIBUTING.md` files inside `apps/cafe` and `apps/gym` describe those apps' history. This file is the one for the monorepo.

## Lockfile

Cafe and gym use the root `pnpm-lock.yaml`. Do not add `apps/cafe/package-lock.json` or `apps/gym/package-lock.json`.
