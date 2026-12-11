# packages/ui

`@chth/ui`. Shared React chrome for platform apps: `WorkspaceShell`, primitives, `Button` variants `'primary' | 'secondary' | 'ghost' | 'danger'`, locale helpers, customer payment adapters, and the admin ad slot.

## Commands

```bash
pnpm --filter @chth/ui typecheck
pnpm --filter @chth/ui build
```

## Rules

- Vertical screens (kitchen board, slot calendar, variant gallery, check-in) live in `modules/<id>/web`, not here.
- `src/payments.ts` charges a business's customer. It does not charge the business.
- `src/i18n.tsx` is the locale provider. New module strings live in the module's `fa.json` / `en.json`, not in a new table here, unless the string is shared chrome.
- Logical CSS only. See `docs/guides/i18n-rtl.md`.
- Peer dependencies: React 18 or 19, `lucide-react`.
