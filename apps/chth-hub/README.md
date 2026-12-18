# CHTH hub

Ops bot for chth.app. Package name `chth-hub`. It lives in this monorepo at `apps/chth-hub`.

The bot is the admin Telegram surface: `today`, `week`, `month`, `app`, `ad`, `bots`, `errors`, `reports`, `banners`. It ingests signed events, pulls stats, and posts GitHub release tags it has not posted before. The worker is not in `.github/workflows/deploy.yml`. Cheth deploys it with Wrangler when it needs a deploy (ADR-012).

UI for the platform is `@chth/ui` (ADR-014, [UI guide](../../docs/guides/ui.md)). This app does not copy a kit into `wtf/` or into `chth.cafe`, `chth.gym`, `chth.shop`, or `bots`. `kit/` is the historical builder the hub tests still load. It is not a second design system.

## Layout

| Path | What it is |
|---|---|
| `worker/src/` | Bot, ingest, banners, alerts |
| `kit/` | Historical builder. Tests import it. New UI goes in `packages/ui` |
| `schema.sql` | D1 schema for `chth-hub-db` |
| `tests/` | Hub, kit, and ideas tests |

## Local

From the repo root, after `pnpm install`. The steps and the other workers are in [local development](../../docs/guides/local-dev.md).

```bash
pnpm --filter chth-hub db:init:local
pnpm --filter chth-hub dev
pnpm --filter chth-hub test
pnpm --filter chth-hub check
```

There is no `typecheck` or `build` script. `check` is `tsc --noEmit`. `db:init:local` applies `schema.sql` to the local `chth-hub-db`.

Secrets stay in Wrangler or in a gitignored `.dev.vars`. The names are comments in `wrangler.jsonc`. Do not commit a token, a source secret, or a Telegram id.
