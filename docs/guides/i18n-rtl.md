# i18n and RTL

Persian (`fa`) and English (`en`) ship on every new surface. Cafe and gym also carry `ar`, `ru`, and `es` in their standalone catalogs. When you port a screen, keep those extra catalogs if the file already has them, and still add `fa` and `en` on the module manifest.

## Bundles

`modules/<id>/src/i18n/fa.json` and `en.json` have the same keys. `defineModule` rejects a mismatch, an empty bundle, a missing `title`, or a key that is not a stable id.

```json
{ "title": "نوبت‌دهی", "nav.calendar": "تقویم" }
```

```json
{ "title": "Service booking", "nav.calendar": "Calendar" }
```

The key is `nav.calendar`, not the English sentence. Values are the copy. Format placeholders use `{name}` and the same names in both languages.

The host sets `document.documentElement.lang` and `dir`. `fa` and `ar` are `rtl`. `en` is `ltr`. A panel does not hard-code `dir="rtl"`.

## Typography and digits

- Use Vazirmatn for Persian and Arabic text. The files ship in `@chth/ui` (`packages/ui/src/styles/fonts`, ADR-014). Do not add another Persian face.
- Render numbers that a person reads (prices, counts, dates) with Persian digits in `fa` and Arabic-Indic only when the locale is `ar`. English keeps Western digits. A shared formatter belongs next to the existing `formatNumber` in `@chth/ui` / `@chth/kit/locales`. Do not sprinkle `toLocaleString` with a random locale.
- Times are 24-hour (`18:30`). Do not use AM/PM in `fa` or `en` product UI.
- Calendars follow the business `calendar_system` on `business_settings` (`gregory` or Jalali). Store instants as ISO-8601 UTC. Convert for display only.

## CSS

Use logical properties and values. Physical `left` and `right` break RTL.

| Use | Avoid |
|---|---|
| `margin-inline-start`, `padding-inline`, `inset-inline-start` | `margin-left`, `padding-left`, `left` |
| `text-align: start` | `text-align: left` |
| `border-inline-end` | `border-right` |

Flex and grid use `start` / `end` alignment. Icons that point "forward" flip with the `dir` on the document, or use a logical transform. Do not mirror the whole page with `scaleX(-1)`.

## Standalone catalogs

`apps/cafe/src/i18n` and `apps/gym/src/i18n` key strings by the English source sentence. Leave that shape in the standalone apps. The module bundles use stable ids so a Persian string is not tied to an English sentence that might be edited.
