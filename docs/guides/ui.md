# UI package

`@chth/ui` (`packages/ui`) is the design system (ADR-014). Import it. Do not vendor another copy. ADR-006 is the earlier kit split. ADR-014 replaces it.

```ts
import { Button, WorkspaceShell } from '@chth/ui';
import '@chth/ui/styles.css';
```

Gym's server-rendered pages use the HTML builders (`@chth/ui/ui`, `@chth/ui/html-shell`, `@chth/ui/brand`). `BRAND_CSS` is the same stylesheet as `styles` / `brand.css`, as a string. Gym rewrites `url("fonts/` to `/chth-fonts/`.

## Variants

`solid`, `soft`, `outline`, `ghost`, plus a tone (`neutral`, `accent`, `danger`, `success`, `warning`, `info`) and a size (`sm`, `md`, `lg`).

Older names still work through `paint()`: `primary`, `secondary`, `accent`, `tonal`, `danger`, `danger-ghost`. `@chth/ui/legacy` re-exports that mapping.

## Persian

Vazirmatn is self-hosted (`packages/ui/src/styles/fonts`, OFL). Persian digits, a Saturday week start, and 24-hour time are in `@chth/ui/jalali`. Layout uses logical CSS.

## Visual language (warm editorial craft)

`@chth/ui` keeps the neighborhood warmth — cream paper (`#faf5ec` / `#fffdf8` cards / `#efe5d5` bands) in light mode and roasted espresso (`#16110e` / `#241c17` cards / `#1c1612` bands) in dark mode — and raises the craft to a premium product: tonal surface layers, `1px` warm hairlines, soft physically grounded shadows on floating chrome only, self-hosted **Vazirmatn** display headings (`--chth-leading-display: 1.08`, `--chth-tracking-display: 0` in RTL so connected Persian glyphs never clip), and restrained brand amber (`#f5b83d` / `#7a4e00` ink on light). Public pages breathe on unboxed editorial bands and reuse the shared `ChthNavbar`, `ChthFooter`, and `chth-tabs` chrome. Admin and Daily stay dense and calm, with the same tokens. Their shell, forms, tables, dialogs, and cafe/gym panels render through HeroUI v3 (`Button`, `Card`, `Input`, `Switch`, `Modal`, `Drawer`, `Tabs`) on the same cream/espresso tokens.

## Tokens, motion, and surfaces

Apps load `@chth/ui/styles.css`. Core colors, fonts, borders, shadows, and radii come from `tokens.css`. `--ws-*`, `--sf-*`, and `--bs-*` are derived from those semantic tokens without redefining them back (avoiding custom-property cycles). A page sets `data-chth-product` (`app`, `ad`, or a tenant accent) and `data-theme="light|dark"`. It does not restyle the core palette.

Motion is `motion.css`: `scale(0.97)` press on controls, drawer/sheet slide-in with `--chth-ease-drawer`, dialog enter from `scale(0.96)` with a faster exit, RTL-safe sliding indicators on `Segmented` and `CategoryRail`, and skeleton shimmer. Hover lifts stay inside `@media (hover: hover) and (pointer: fine)`. Transitions name exact properties. `prefers-reduced-motion` and `data-motion="reduced"` collapse those animations.

Four web surfaces share the kit:

| Surface | Import |
|---|---|
| Platform dashboard and ads | `@chth/ui`, `@chth/ui/marketing`, `WorkspaceShell` |
| Tenant admin and Daily | `@chth/ui` workspace components |
| Tenant public storefront | `@chth/ui/public` |
| Gym, booking, store | `@chth/ui/gym`, `@chth/ui/booking`, `@chth/ui/store` |

```ts
import { MarketingShell, LandingHero, FeatureGrid } from '@chth/ui/marketing';
```

## Dev catalog

`/dev/ui` on the tenant-node Vite server renders the component catalog (`/dev/ui?tab=workspace`, `?tab=public`, `?tab=marketing`, `?tab=gym`, `?tab=booking`, `?tab=store`). Theme and language switch in the catalog (`theme=light`, `lang=en`). The production bundle does not mount that route.

See also: [storefront.md](./storefront.md) (`@chth/ui/public`), [gym-ui.md](./gym-ui.md) (`@chth/ui/gym`), and [booking-store-ui.md](./booking-store-ui.md) (`@chth/ui/booking`, `@chth/ui/store`). ADR-017 records the unified token, motion, and base-domain contract.

## Other repos

`chethober/chth.shop` and `chethober/bots` stay separate. When they take a dependency, they import `@chth/ui` the same way (React components, or the HTML builders for string pages) and they do not copy `src/chth-kit`. Publishing to a registry touches CI and secrets and waits for Cheth.

## Provenance

| Piece | Source kept | Why |
|---|---|---|
| Tokens, app/ad accents | `packages/kit` | Newest v2 tokens, including product accents cafe and gym had dropped |
| Vazirmatn `@font-face` | `packages/kit` and gym | Cafe's vendored CSS omitted the face |
| Dialog motion and scrollbar | gym `brand.css` | Clearer close motion and a thin scrollbar |
| Segmented thumb | kit runtime, rewritten | Logical inset from `getBoundingClientRect`, so RTL is not a physical `translateX` |
| HTML builders | `packages/kit` | Same string API gym already calls |
| Clock icon | gym `html.js` | Time picker icon; date picker keeps the calendar icon |
| React admin controls | `apps/cafe/src/ui` | Field, dialogs, shell, charts, the variant classes the kit already painted |
| Workspace shell | cafe, plus tenant props | Groups, badges, offline and sync banners; `businessName`, ad slot, optional live hint |
| Inline-style primitives | replaced | They were not on the v2 contract |
| Identity URL join | hub kit on PR #23 | `new URL('/authorize', base)` dropped `/id` |
| Jalali math | `modules/service/src/jalali.ts` | Already tested Saturday-first conversion; copied into the package |
| Sortable list, block card, schema form, drawer, preview | new, for #21 | Cafe's drag list plus the admin block chrome |
