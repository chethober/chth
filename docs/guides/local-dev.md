# Local development

Node 22 (`engines` in the root `package.json`). The package manager pin is `pnpm@12.21.0`. One lockfile: `pnpm-lock.yaml`.

From a checkout of `chethober/chth`:

```bash
pnpm install
```

Placeholders only. `.dev.vars` is gitignored. Leave real tokens, keys, and client data out of git.

## Env

`chth-app` and `chth-ad` share the root template. `chth-id` has its own.

```bash
cp .dev.vars.example apps/chth-app/.dev.vars
cp .dev.vars.example apps/chth-ad/.dev.vars
cp apps/chth-id/.dev.vars.example apps/chth-id/.dev.vars
```

`apps/chth-app` and `apps/chth-ad` have no D1 binding. Their Wrangler config uses KV, and the D1 block is a comment. There is no schema command for those two.

## D1

| Worker | Local database | How the schema gets there |
|---|---|---|
| `@chth/id` | `chth-id-db` | Apply `apps/chth-id/schema.sql` before `dev` |
| `@chth/tenant-node` | `chth-tenant-db` | The worker applies `apps/tenant-node/src/db/tenant-schema.sql`, then `modules/*/migrations`, then `apps/tenant-node/migrations/0002_core_branding.sql`, on the first `/api` request |
| `chth-cafe-manager` | `chth-cafe-db` | `pnpm --filter chth-cafe-manager db:seed` |
| `chth-gym` | `jesm-db` | `pnpm --filter chth-gym d1:migrate:local` |
| `chth-hub` | `chth-hub-db` | `pnpm --filter chth-hub db:init:local` |

Identity, once per local database:

```bash
pnpm --filter @chth/id exec wrangler d1 execute chth-id-db --local --file=schema.sql
```

That flag is `--local`. The remote apply is a manual production step in [deploy](../deploy.md), and it stays with Cheth.

Tenant-node has no migrate script. Start its worker (below) and request `/api`. `ensureTenantSchema` in `apps/tenant-node/src/worker/core/db.ts` creates the tables.

## Dev servers

Root scripts in `package.json`:

| Script | What it starts | URL |
|---|---|---|
| `pnpm dev:tenant` | Vite for `@chth/tenant-node` (`dev`) | http://localhost:3001 |
| `pnpm dev:app` | Vite for `@chth/app` (`dev`) | http://localhost:3002 |
| `pnpm dev:ad` | Vite for `@chth/ad` (`dev`) | http://localhost:3003 |

Each Vite server proxies API calls to a Wrangler process. The proxy targets are in the app's `vite.config.ts`. The worker scripts do not set a port, and Wrangler defaults to 8787, so tenant-node matches its proxy and the other two do not.

Tenant-node (UI and worker):

```bash
pnpm dev:tenant
pnpm --filter @chth/tenant-node dev:worker
```

`dev:worker` is `wrangler dev --local`. Vite proxies `/api` to `http://127.0.0.1:8787`. Public, Daily, and admin are paths on port 3001: `/`, `/daily`, `/admin`. The component catalog is `/dev/ui` on that Vite server.

Dashboard. Vite proxies `/api` to `http://127.0.0.1:8788`. `dev:worker` omits `--port`, so start Wrangler on the proxy port:

```bash
pnpm dev:app
pnpm --filter @chth/app exec wrangler dev --local --port 8788
```

Ads. Vite proxies `/api`, `/serve`, and `/track` to `http://127.0.0.1:8789`:

```bash
pnpm dev:ad
pnpm --filter @chth/ad exec wrangler dev --local --port 8789
```

Identity. `dev` is `wrangler dev`. It serves the unprefixed routes (`/authorize`, `/.well-known/jwks.json`). On chth.app those same handlers are under `/id` (ADR-013, [identity](./identity.md)).

```bash
pnpm --filter @chth/id dev
```

That listens on 8787. When tenant-node's worker already has 8787, pick another port:

```bash
pnpm --filter @chth/id exec wrangler dev --port 8790
```

## Other workers

Standalone cafe and gym stay live until module parity (ADR-003). Commands are the package scripts.

```bash
pnpm --filter chth-cafe-manager db:seed
pnpm --filter chth-cafe-manager dev
pnpm --filter chth-gym d1:migrate:local
pnpm --filter chth-gym dev
```

Cafe `dev` is `scripts/dev.mjs`. It writes local `ADMIN_PASSWORD`, `PANEL_PASSWORD`, and `SESSION_SECRET` into `apps/cafe/.dev.vars` and prints the two passwords. When `apps/cafe/dist/index.html` is missing, the script runs `npm run build` in `apps/cafe` first. Vite is http://localhost:3000 and proxies `/api` to the worker on 8787. Gym `dev` is `wrangler dev` at http://localhost:8787.

Ops bot:

```bash
pnpm --filter chth-hub db:init:local
pnpm --filter chth-hub dev
```

`chth-hub` has no `typecheck` or `build` script. `pnpm --filter chth-hub check` runs `tsc --noEmit`.

## Check the tree

From the root, before a commit. Each command runs that script in every workspace package that defines it.

```bash
pnpm typecheck
pnpm build
pnpm test
```

One package:

```bash
pnpm --filter @chth/tenant-node test
pnpm --filter @chth/id test
pnpm --filter chth-cafe-manager test
pnpm --filter chth-gym test
pnpm --filter chth-hub test
```

Where the tests live: [testing](./testing.md). CI and production deploy: [deploy](../deploy.md) (ADR-012).
