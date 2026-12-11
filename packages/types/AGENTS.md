# packages/types

`@chth/types`. Shared domain types for catalog, ads, customer payments, and provisioning.

## Commands

```bash
pnpm --filter @chth/types typecheck
pnpm --filter @chth/types build
```

## Rules

- Vertical ids for new code come from `@chth/module-sdk` (`VERTICAL_IDS`). This package's `MODULE_IDS` still includes `book` because that union is part of the payload #4 removes. Do not add `service` here in a feature PR. #11 updates presets after #4.
- `canonicalModuleId('book')` is `service`. Stored JSON that says `book` means the service module.
- Customer payment provider ids stay. They are how a store charges its customer.
- Do not add a price or a plan type.
