# apps/chth-hub

Ops bot and kit builder (`chth-hub`). Dashboard buttons and slash commands: `today`, `week`, `month`, `app`, `ad`, `bots`, `errors`, `reports`, `banners`.

## Commands

```bash
pnpm --filter chth-hub test
pnpm --filter chth-hub dev
```

`package.json` has no `typecheck` or `build` script. `pnpm check` runs `tsc --noEmit`. Kit build is `pnpm kit:build`.

## Map

- `worker/src/` — bot, banners, alerts.
- `kit/` — builder that produces the prebuilt kit. #6 makes `packages/kit` the canonical kit v2 and freezes the older kit in `packages/kit-legacy` (ADR-006).
- `tests/` — hub, kit, ideas.

## Rules

- This package still has `package-lock.json`. Cafe and gym do not. Leave the hub lockfile for a follow-up unless the PR is specifically about it.
- Do not deploy from an agent PR, and do not edit Wrangler routes.
- `parseTag` accepts `app-`, `ad-`, `cafe-`, `gym-`, `tenant-`, `id-`, and `hub-` plus `vX.Y.Z`. The manual platform deploy publishes `id-`, `app-`, and `ad-`. CI runs `check` here because there is no `typecheck` script. `pnpm test:visual` is the Playwright state matrix. CI runs it when this app, `packages/kit`, or `packages/ui` changes.
