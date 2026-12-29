# packages/ui

`@chth/ui` is the only UI package (ADR-014). Tokens, Vazirmatn, React components, and the framework-free HTML builders.

## Commands

```bash
pnpm --filter @chth/ui typecheck
pnpm --filter @chth/ui build
pnpm --filter @chth/ui test
```

## Imports

- React: `import { Button, WorkspaceShell } from '@chth/ui'`
- Marketing landings: `import { MarketingShell, LandingHero } from '@chth/ui/marketing'`
- CSS: `@import '@chth/ui/styles.css'`
- HeroUI v3: `@import 'tailwindcss';` then `@import '@chth/ui/heroui.css';`
- HTML builders: `@chth/ui/ui`, `@chth/ui/html-shell`, `@chth/ui/brand`
- Old variant names: `@chth/ui/legacy`
- Jalali, Persian digits, 24-hour time: `@chth/ui/jalali`

Variants are `solid | soft | outline | ghost`, a tone, and `sm | md | lg`. `primary` still means solid accent.

## Rules

- Vertical screens stay in `modules/<id>/web`. Shared chrome stays here.
- `src/payments.ts` charges a business's customer. It does not charge the business.
- New module strings live in the module's `fa.json` / `en.json`.
- Logical CSS only. See `docs/guides/i18n-rtl.md` and `docs/guides/ui.md`.
- `/dev/ui` is the dev catalog. Do not link it from a production page.
- Component reference (props + usage): see `COMPONENTS.md`.
- Peer dependencies: React 19, `lucide-react`. HeroUI v3 (`@heroui/react`, `@heroui/styles`) ships with this package.
