# packages/module-sdk

`@chth/module-sdk`. Types and the tiny registry every vertical uses. ADR-002.

## Commands

```bash
pnpm --filter @chth/module-sdk typecheck
pnpm --filter @chth/module-sdk test
```

## Exports

`defineModule`, `mountModuleRoutes`, `planModuleMigrations`, `canonicalModuleId`, `canonicalModuleIds`, `hasModulePermission`, `assertModuleRegistry`, `VERTICAL_IDS`, `CORE_IDS`.

`src/contract.ts` holds the checks. `src/registry.ts` mounts routers. Tests are `tests/contract.test.ts`.

## Rules

- A vertical id is `cafe`, `gym`, `store`, or `service`. Adding one is an ADR.
- Do not import `apps/tenant-node` or a module package from here. Modules import this package.
- Do not filter mounts by the tenant's enabled modules. The host mounts every registered vertical.
- Keep `book` and `booking` mapped to `service`, and `cafe-menu` / `storefront` mapped to their modules. `inventory` and `loyalty` are core and return null from `canonicalModuleId`.
