# packages/tsconfig

`@chth/tsconfig`. Shared TypeScript configs. No build step.

| File | Use |
|---|---|
| `base.json` | Strict ES2022, Bundler resolution, `noEmit`, JSON imports |
| `worker.json` | Workers lib, extends base |
| `react.json` | DOM and `react-jsx`, extends base |

## Rules

- Packages extend `base.json` or `react.json` and set `include`.
- Apps that run on Workers add `@cloudflare/workers-types` in their own `compilerOptions.types`.
- Do not turn `noEmit` off. Packages typecheck in place and export `.ts` source through `package.json` `exports`.
