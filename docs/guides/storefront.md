# Public Storefront Layer (`@chth/ui/public`)

Extracted from `apps/cafe` (`PublicMenu.tsx` and `public-menu.css`) under issue #30 so every tenant public page shares one warm, playful, photo-first, mobile-first design system with strict RTL/Persian-first support and WCAG AA contrast in both light and dark themes.

## Imports

```tsx
import {
  StorefrontShell,
  StorefrontHero,
  PromotionsStrip,
  CategoryRail,
  StorefrontItemCard,
  ItemDetailSheet,
  StickyCartBar,
  CheckoutSheet,
  OrderTrackingView,
} from '@chth/ui/public';
```

Styles are bundled inside `@chth/ui/styles.css` and also exported standalone at `@chth/ui/public.css`.

## Components

| Component | Purpose |
| :--- | :--- |
| `StorefrontShell` | Responsive wrapper with brand header, nav links, theme & language controls. |
| `StorefrontHero` | Rounded hero card with logo/monogram, open/closed status pill, shout-out banner, and CTAs. |
| `PromotionsStrip` | Horizontal scrollable strip of active promotion cards. |
| `CategoryRail` | Sticky blurred category filter chips. |
| `StorefrontItemCard` | Photo-first 4:3 card with badge, sold-out overlay, formatted price (`تومان`), and Add button. |
| `ItemDetailSheet` | Bottom-sheet dialog on mobile (centered on desktop) for options/variants, `for_person` note, and quantity. |
| `StickyCartBar` | Floating bottom cart bar showing count and total. |
| `CheckoutSheet` | Responsive checkout dialog wrapping any vertical's checkout form. |
| `OrderTrackingView` | Tracking code, progress step pills, item list, and optional review slot. |

## Design Rules

- **Logical CSS only**: uses `inline-start`/`inline-end`, `padding-inline`, `margin-block` (never physical `left`/`right`).
- **Typography**: `Vazirmatn` first with Persian digits and Jalali dates in `fa`.
- **Money**: always formatted through `formatMoney` (`تومان` in `fa`, `Toman` in `en`, never `USD` or `IRR` for cafe tenants).
- **Reduced motion**: respects `@media (prefers-reduced-motion: reduce)`.
- **Scope note**: Currently applied to cafe public surfaces (`/`, `/menu`, `/menu/track/:code`, and branding pages `/about`, `/contact`, `/feedback`, `/partnership`). `/store` and `/book` restyles are held for a later PR.
