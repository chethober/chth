# packages/kit

`@chth/kit` re-exports `@chth/ui` (ADR-014). New code imports `@chth/ui`.

## Commands

```bash
pnpm --filter @chth/kit typecheck
pnpm --filter @chth/kit build
```

Both scripts are no-ops. The files here are re-exports.

## Rules

- Do not add components here.
- Do not vendor another copy into an app.
