# apps/chth-ad

The ad network (`@chth/ad`). This is CHTH revenue (ADR-004). Tenants request a creative through tenant-node `GET /api/b2b-ad`, which calls `AD_SERVE_URL`.

## Commands

```bash
pnpm --filter @chth/ad typecheck
pnpm --filter @chth/ad build
pnpm --filter @chth/ad test
```

## Rules

- Keep serve, impression, and click handling on this worker.
- Do not turn an ad placement into a feature gate.
- Do not edit `wrangler.jsonc` routes in an agent PR.
- Design notes live in `DESIGN.md`. Follow them for UI in this app.
