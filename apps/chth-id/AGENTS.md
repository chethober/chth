# apps/chth-id

Identity handlers (`@chth/id`): sign-in, sessions, JWKS, links. The public URL is `https://chth.app/id` (ADR-007). This folder stays the code home until #5 mounts `src/index.ts` under that prefix on the chth-app worker.

## Commands

```bash
pnpm --filter @chth/id typecheck
pnpm --filter @chth/id build
pnpm --filter @chth/id test
```

## Map

`src/index.ts` is the route table. ADR-007 lists each path and its `/id` target. `src/flow.ts` is the browser flow. `src/tokens.ts` issues tokens and serves JWKS.

## Rules

- New public routes are designed as `/id/...` even while this worker still serves them at the root on its current host.
- Do not add a hostname that starts with `id.`.
- Do not edit `wrangler.jsonc` routes or `ID_ORIGIN` here. #5 and Cheth switch the origin at cut-over.
- Do not extend license issuance. #4 removes it. New work does not add callers.
- The README still names old hosts. ADR-007 wins.
