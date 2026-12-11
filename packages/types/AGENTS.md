# packages/types

`@chth/types`. Shared domain types for catalog, ads, customer payments, and provisioning.

## Commands

```bash
pnpm --filter @chth/types typecheck
pnpm --filter @chth/types build
```

## Rules

- Vertical ids come from `@chth/module-sdk` (`VERTICAL_IDS`) and `MODULE_IDS` now includes `service` (#11).
- `canonicalModuleId('book')` is `service`. Stored JSON that says `book` means the service module.
- Customer payment provider ids stay. They are how a store charges its customer.
- Do not add a price or a plan type.
