# apps/chth-id

Identity handlers (`@chth/id`): sign-in, sessions, JWKS, links. The public URL is `https://chth.app/id` (ADR-007). `apps/chth-app` forwards `/id` here (ADR-013). `id.chth.me` and `id.chth.wtf` still serve the unprefixed routes.

## Commands

```bash
pnpm --filter @chth/id typecheck
pnpm --filter @chth/id build
pnpm --filter @chth/id test
```

## Map

`src/index.ts` is the route table. ADR-007 lists each path and its `/id` target. `src/flow.ts` is the browser flow. `src/tokens.ts` issues tokens and serves JWKS.

## Rules

- New public routes are `/id/...` on chth.app. The legacy hosts still serve the root paths.
- Do not add a hostname that starts with `id.`.
- Do not edit `wrangler.jsonc` routes or `ID_ORIGIN`. Cheth switches the origin at cut-over. The steps are in `docs/guides/identity.md`.
- License issuance is removed. Do not add it back.
- The README names `https://chth.app/id` as the public URL. Legacy hosts stay in the cut-over guide. ADR-007 and ADR-013 win.
