# CHTH kit

The shared frontend kit for chth.cafe, chth.gym, chth.shop and chth.wtf. Edit it here (`hub/kit`), then `npm run sync` from `hub/`. Copies in the other repos are generated. Do not edit those.

## Tokens

`brand/tokens.json` is the only place a colour or a scale is written. `npm run kit:build` turns it into `--chth-*` variables in `dist/tokens.css` and `dist/brand.css`. `brand/components.css` references those variables. `npm run contrast` fails if a text/background pair the components paint drops under WCAG AA.

Three layers:

| Layer | Where | What |
|---|---|---|
| Primitive | `primitive` | Palette, a 4px spacing grid (`primitive.space`, step 1 = 4px), five radii (`sm` `md` `lg` `xl` `full`), a type scale (`xs`…`3xl`) |
| Semantic | `color`, `colorLight`, `semantic` | What a colour is for: accent, danger, success, warning, info, surface, text, muted, border, focus, disabled |
| Component | `component` | Button heights, field size, focus width and offset |

`color` is the dark theme. `colorLight` overrides the roles that change on a light page (chosen with `data-theme="light"`, or the system when nothing is chosen).

### Accent

The brand accent is amber `#f5b83d`. Text on that fill is `#1a1204` (about 10.3:1). On a light page the same amber is still the fill, and text, lines and the focus ring use `#7a4e00` (about 6.9:1 on `#fafafa`). Amber as text on a light page is about 1.7:1, so it is not a text colour there.

| Token | Dark | Light | Use |
|---|---|---|---|
| `--chth-accent` | `#f5b83d` | `#f5b83d` | Fill |
| `--chth-on-accent` | `#1a1204` | `#1a1204` | Text on the fill |
| `--chth-accent-text` | `#f5b83d` | `#7a4e00` | Text and icons on the page |
| `--chth-accent-line`, `--chth-focus` | `#f5b83d` | `#7a4e00` | Lines and the focus ring |

Each product still has its own accent (`--chth-cafe-accent` and the rest). `--chth-product-accent` points at the product when `data-chth-product` is set, and at the brand amber otherwise.

### Status colours

A status colour is not one hex. `*-text` is readable on the page, `*-fill` is the solid background, `on-*` is the text on that fill.

| Pair | Before | After |
|---|---|---|
| White on danger `#f43f5e` | 3.67:1 | White on `--chth-danger-fill` `#e11d48` is 4.70:1 |
| Danger text on ink-soft | 4.83:1 (`#f43f5e`) | Same on dark. On paper, `--chth-danger-text` is `#be123c` (6.02:1; `#f43f5e` was 3.52:1) |
| Muted `#71717a` on ink-soft | 3.67:1 | `--chth-muted` `#a1a1aa` on ink-soft is 6.91:1. On paper it is `#52525b` (7.41:1) |
| Success text on paper | 2.43:1 (`#10b981`) | `#047857` is 5.25:1. White on that fill is 5.48:1 |
| Warning text on paper | 2.06:1 (`#f59e0b`) | `#92400e` is 6.79:1. Dark text on the amber fill is 10.3:1 |
| White on telegram `#2ca5e0` | 2.78:1 | White on `#0369a1` is 5.93:1. Info text on paper is the same `#0369a1` (5.68:1) |
| Amber on paper | 1.70:1 | Text uses `#7a4e00` (6.90:1) |
| Disabled | opacity 0.5 | `--chth-disabled-fg` on `--chth-disabled-bg`: 5.81:1 dark, 8.23:1 light |

### Scales

New work uses the 4px space steps (`--chth-space-4`, `--chth-space-8`, …), the type scale (`--chth-type-xs` through `--chth-type-3xl`) and the five radii. The 2px space steps, the 1px type steps and the numbered radii are still emitted. They are deprecated aliases so a site that already says `var(--chth-space-6)` or `var(--chth-radius-14)` does not break. `scripts/tokens.mjs` still maps a raw length onto the same variable it always did.

### Names that moved

| Old | Now | Alias |
|---|---|---|
| `--chth-accent` `#d4d4d8` (light `#27272a`) | Amber, as above | `--chth-accent-v1`, `--chth-accent-hover-v1`, `--chth-on-accent-v1` |
| `--chth-muted` `#71717a` | Theme-aware, as above | `--chth-muted-v1` |
| `--chth-danger` as a white-text fill | `--chth-danger-fill` + `--chth-on-danger` | `--chth-danger-v1` is the old `#f43f5e`. `--chth-danger` itself is the text colour and is darker on light pages |

A site that painted `background: var(--chth-accent); color: var(--chth-on-accent)` now gets an amber button with dark text. A site that used the accent as text on a light page should use `--chth-accent-text`, or set `--chth-accent: var(--chth-accent-v1)` until it moves.

`node scripts/contrast.mjs` checks the pairs above. It runs as part of `npm test`, with stylelint (no raw hex, rgb, or physical `left`/`right` in `brand/components.css`).

## Component contract

Every builder is `(locale, opts)` and still accepts the old `(opts)` call. `locale` is `en`, `fa`, `ar`, `ru` or `es`.

| | Values | Notes |
|---|---|---|
| `variant` | `solid`, `soft`, `outline`, `ghost` | Old names still work |
| `tone` | `neutral`, `accent`, `danger`, `success`, `warning`, `info` | Colours the variant |
| `size` | `sm`, `md`, `lg` | Avatars also have `xs` and `xl` |
| state | `disabled`, `loading`, `invalid` | `invalid` sets `aria-invalid`. Errors set `aria-describedby` |

Old button names, and the ones chth.cafe used, map like this. `primary`, `secondary`, `ghost` and `danger` keep a single class (`chth-btn--primary`), so existing CSS matches. The others add the shared classes and keep the old one.

| Old | Now |
|---|---|
| `primary` | solid + accent |
| `secondary` | outline + neutral |
| `ghost` | ghost + neutral |
| `danger` | solid + danger |
| `accent` | solid + accent, class `chth-btn--accent` kept |
| `tonal` | soft + accent, class `chth-btn--tonal` kept |
| `danger-ghost` | ghost + danger, class `chth-btn--danger-ghost` kept |

`import { Button, Stepper, Switch, Segmented, Chip, EmptyState, Avatar, Field, Checkbox, RadioGroup, Slider, Progress, Notice } from './chth-kit/react.js'`. Those are the pieces chth.cafe had rebuilt in `src/ui/primitives.tsx`. React is only loaded by that file.

The same builders cover checkbox, radio, slider, accordion, pagination, breadcrumb, linear progress, combobox, drawer, card, table, notice, time picker and date range (`widgets.js`, re-exported from `ui.js`).

## RTL and i18n

Logical properties only (`margin-inline`, `inset-inline-start`, `text-align: start`). A thumb that the script measures uses `inset-inline-start: 0` and a shift that flips in RTL. Persian and Arabic pages get Vazirmatn from `brand/fonts` (Arabic and Latin subsets, OFL), not from a CDN. Numbers use the locale's digits. A Latin fragment inside Persian or Arabic is wrapped in a first-strong isolate so "5 MB" does not jump to the other side of the sentence. File types are translated (`image/*` is تصویر, not IMAGE). The "+N" on an avatar stack is `dir="ltr"` so the plus stays with the number. Times are 24-hour with locale digits, not the browser's AM/PM field.

## Focus, disabled, motion

One ring: `outline: var(--chth-focus-width) solid var(--chth-focus)`. Disabled controls use `--chth-disabled-fg` on `--chth-disabled-bg`, not opacity. `@media (prefers-reduced-motion: reduce)` and `<html data-chth-motion="reduce">` zero the duration tokens. `@media (prefers-contrast: more)` thickens the ring and the border. `@media (forced-colors: active)` keeps a `ButtonText` border and a `Highlight` ring.

## Gallery

`npm run kit:gallery` writes `kit/gallery/` (git-ignored, not part of `dist`, not copied by `npm run sync`). It is the state matrix for local review. It is not a route and it is not deployed. `npm run test:visual` screenshots that matrix.

## Moving a site

1. Keep calling the old names. They still render.
2. New work uses `variant` + `tone` and `(locale, opts)`.
3. Text on a light page uses `--chth-accent-text`, not `--chth-accent`. To keep the old grey for a while, set `--chth-accent: var(--chth-accent-v1)`.
4. Solid danger, success and telegram buttons use `*-fill` and `on-*`. `--chth-danger` on a light page is now the darker text colour.
5. Import the React wrappers instead of a local Stepper, Switch, Segmented, Chip, EmptyState or Avatar.
6. `npm run sync` from this repo is still how cafe, gym, shop and wtf receive the kit. Sync those repos in a follow-up; this change does not edit them.
