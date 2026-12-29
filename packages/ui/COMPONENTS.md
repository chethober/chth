# `@chth/ui` Shared Components

Unified HeroUI v3 wrappers mapped onto warm CHTH CSS variables (cream light / espresso dark, amber accents, Vazirmatn, logical CSS, Persian digits, ≥ 44px touch targets). Import everything from `@chth/ui`.

> Legacy `packages/ui/src/kit/react.js` and its `Kit*` re-exports are retired. Framework-free SSR builders (`@chth/ui/auth`, `@chth/ui/brand`, `@chth/ui/ui`, `@chth/ui/html-shell`) stay for `apps/chth-id` and legacy standalone apps.

## Actions

### `Button` / `IconButton`
HeroUI v3 `Button` wrapper with polymorphic anchor support (`href`) via `buttonVariants`.

- **Props**: `variant` (`'solid' | 'soft' | 'outline' | 'ghost' | 'primary' | 'secondary' | 'accent' | 'tonal' | 'danger' | 'danger-ghost'`), `tone` (`'neutral' | 'accent' | 'danger' | 'success' | 'warning' | 'info'`), `size` (`'sm' | 'md' | 'lg'`), `icon`, `iconEnd`, `label`, `block`, `loading`, `disabled`, `href`, `target`, `rel`, `download`.
- **IconButton**: adds required `label` (mapped to `aria-label` + `title`).
- **Touch target**: `min-block-size: 44px` (`min-inline-size: 44px` for icon-only).

```tsx
<Button variant="primary" tone="accent" onClick={save}>Save</Button>
<Button variant="outline" size="sm" href="/onboarding">Launch</Button>
<IconButton label="Close" onClick={onClose}><X /></IconButton>
```

## Surfaces & Status

### `Card`
HeroUI v3 `Card` with warm hairline borders and compact density option.

- **Props**: `title`, `description` / `subtitle`, `actions` / `action`, `footer`, `flush`, `compact`, `variant` (`'default' | 'secondary' | 'tertiary' | 'transparent'`).

### `Badge`
HeroUI v3 `Chip` semantic status pill with AA contrast in dark and light themes.

- **Props**: `tone` (`'neutral' | 'positive' | 'success' | 'danger' | 'warning' | 'info' | 'accent' | 'solid'`), `variant` (`'soft' | 'primary' | 'secondary' | 'tertiary'`), `size` (`'sm' | 'md' | 'lg'`), `dot`, `icon`, `dir`.

### `Notice`
HeroUI v3 `Alert` with live-region role (`alert` for danger/warning, `status` otherwise) and optional dismiss button.

- **Props**: `tone`, `title`, `action`, `role`, `onDismiss`, `dismissLabel`, `className`.

### `EmptyState`
HeroUI v3 `EmptyState` for empty lists and no-result searches.

- **Props**: `icon`, `title`, `description`, `action`, `compact`, `className`.

### `ChthIdGate`
Shared sign-in card prompting users to authenticate at `chth.app/id` (used by `chth-app` dashboard/onboarding and `chth-ad` console). Renders inside a centered stage with a clearly bounded card surface and hairline border matching `TenantLogin` / `chth-id` in both light and dark themes.

- **Props**: `title`, `description`, `signInLabel`, `signInHref` (default `'/api/auth/chth/start'`), `onSignIn`, `backLabel`, `onBack`, `className`.

## Navigation & Shell

### `ChthNavbar`
Two-side floating glass pill navbar shared across public storefronts, marketing landings, auth gates, Daily, Admin, `chth-app` dashboard, and `chth-ad` console.

- **Start side**: icon-only direct `fa/en` language toggle (`Globe`) + icon-only theme toggle (`Sun`/`Moon`) + brand lead wordmark.
- **Center**: brand logo/mark.
- **End side**: optional `extra` status controls (e.g., sync status pill) + account / panel / sign-out icon actions.
- **Props**: `product`, `overlay`, `home`, `leadHref`, `words`, `brand`, `account`, `extra`, `startExtra`, `theme`, `onToggleTheme`, `onNavigate`, `onLogoClick`.

### `ChthTabs`
Shared glass navigation dock (`.sf-dock` / `.ws-dock`). Bottom tab-bar on mobile (`3.75rem` expanded, `3rem` compact on `.chth-tabs--min`, animated smoothly at `220ms ease-out` in sync with `.sf-cart-fab`, `contain: layout style`, respects `prefers-reduced-motion`). Switches to a vertical inline-start rail (`5.5rem`) at `>= 1024px`.

- **Props**: `items` (`{ id, label, icon?, active?, badge?, href?, className?, ariaLabel?, onClick? }[]`), `ariaLabel`, `onSelect`, `className`.

### `WorkspaceShell`
Unified frame for Daily, Admin, `chth-app` dashboard, and `chth-ad` console (no sidebar or slide-in mobile drawer). Combines `ChthNavbar` at top with `ChthTabs` inside `.ws-dock` (bottom tab-bar on mobile, inline-start rail on desktop, shared `--tabbar-h`). When `nav.length > 5`, renders the first 4 primary items plus a **More** tab opening a HeroUI `Drawer` (`bottom` on mobile, inline-start on desktop) containing grouped overflow items, badges, and section anchors.

- **Props**: `kind`, `product?`, `businessName?` / `cafeName?`, `logoUrl?`, `nav`, `active`, `onNavigate`, `theme`, `onToggleTheme`, `onSignOut?`, `pendingSaves?`, `saveError?`, `onDismissError?`, `offline?`, `queuedChanges?`, `rejectedChanges?`, `onDismissRejected?`, `showB2BAdSlot?`, `showLive?`, `showPlatformNotice?`, `topBanner?`, `children`.

### `LanguageSelect`
Icon-only direct `fa/en` toggle (`Globe`, `>= 44x44px`) sharing the `chth_lang` cookie across all CHTH surfaces.

## Forms & Controls

### `Field`
Label + control + description/error wrapper with `FieldInvalid` context and `role="alert"` validation errors.

- **Props**: `label`, `hint`, `error`, `optional`, `required`, `aside`, `className`, `children` (node or `(id, describedBy) => node`).

### `Input` / `Textarea`
HeroUI v3 text inputs. Always set `dir="ltr"` for domain, URL, slug, email, phone, and code fields inside RTL layouts. For inputs with localized placeholders (like the landing domain input), let the empty placeholder follow the document direction in the UI font and switch typed values to LTR monospace.

### `Checkbox`
HeroUI v3 `Checkbox` (reads `FieldInvalid` context) with 44px touch height.

- **Props**: `checked`, `onChange`, `children` / `label`, `description`, `name`, `id`, `disabled`, `invalid`, `indeterminate`, `className`.

### `Switch` / `ToggleRow`
HeroUI v3 `Switch` (single control or full clickable setting row).

### `Segmented` / `WorkspaceTabs` / `Chips`
All three are built on HeroUI v3 `Tabs` with single-row horizontal scroll, RTL arrow key navigation, `>= 44px` targets, optional icons, and localized `count` digits (`formatNumber`).

- **Segmented / Chips props**: `options` (`{ value, label, count?, icon? }[]`), `value`, `onChange`, `label`, `block?` (`Segmented`), `size?` (`Segmented`), `className?`.
- **WorkspaceTabs props**: `tabs` (`{ id, label, count?, icon? }[]`), `value`, `onChange`, `label`, `className?`.

### `Stepper`
Touch-friendly (`44x44px`) quantity stepper on HeroUI v3 `IconButton` + `lucide-react` `Minus`/`Plus`, localized via `formatDigits`.

- **Props**: `value`, `onDecrement`, `onIncrement`, `label`, `min`, `max`, `disabled`, `className`.

### `ChthDatePicker` / `ChthDateRangePicker` / `ChthTimePicker` / `ChthDateTimePicker`
HeroUI v3 / React Aria controls backed by `@internationalized/date` `PersianCalendar` (`fa-IR-u-ca-persian`, Saturday-first week, Persian digits) in `fa` and Gregorian (`en-US`, Sunday-first, Latin digits) in `en`. Time is always 24-hour. Typed/pasted Persian, Arabic-Indic, and Latin digits are normalized. Emits ISO Gregorian strings (`YYYY-MM-DD`, `HH:MM`, `YYYY-MM-DDTHH:MM`). Popovers sit at `z-index: 100000` above the tab-bar.

### `ChthSelect` / `ChthCombobox`
HeroUI v3 `Select` and searchable `ComboBox` (`ChthCombobox` used for customers, catalog items, and staff). Supports empty-string option values safely, digit-normalized filtering, RTL popovers above the tab-bar (`z-index: 100000`), and `>= 44px` triggers. Legacy `Select` export remains for `apps/cafe`.

### `ChthCodeInput`
Shared LTR segmented numeric PIN/OTP input built on HeroUI v3 `InputOTP`. Accepts paste and `autoComplete="one-time-code"`, normalizes Persian/Arabic-Indic digits, supports variable 4–8 digit masked staff PINs (`mask={true}`), with `>= 44px` slots.

### `ChthAffixGroup`
HeroUI v3 `InputGroup` with LTR prefix/suffix addons (e.g. `.chth.app` slug suffix, `https://` custom domain prefix) and localized readable placeholders.

### `ImageUpload`
Upgraded drag-and-drop dropzone (JPEG/PNG/WebP, 10 MB limit, alpha-preserving resize via `prepareImage`) with click/keyboard activation, visible drag-over state, preview/replace/remove controls, URL paste field, and inline `role="alert"` errors.


## Data & Feedback

### `Progress`
HeroUI v3 `ProgressBar`. When `max` is provided, computes `value / max`; when omitted, treats `value` as `0–1`.

- **Props**: `value`, `max`, `tone`, `label`, `className`.

### `Avatar`
HeroUI v3 `Avatar` with initials fallback supporting Persian and Latin names.

- **Props**: `name`, `src`, `tone` (`'positive' | 'accent'`), `size` (`'sm' | 'md' | 'lg'`), `className`.

### `toast` / `ChthToastProvider`
Unified imperative toast queue backed by HeroUI v3 `ToastProvider` (`placement="bottom end"`, `z-index: 100000`, cleared above `--tabbar-h`). Automatically mounted once by `ChthHeroProvider` (inside `LocaleProvider` and `UiLocaleProvider`).

```tsx
toast.success('Saved');
toast.danger('Failed to save');
toast.warning('Check input');
toast.info('Syncing...');
```

## Storefront Catalog & Cart

### `CatalogItemCard`
Unified card for cafe/menu items and store products (replaces `StorefrontItemCard` and `StoreProductCard`). Renders a fixed-aspect image with broken/missing-image fallback (`fallbackKind: 'cafe' | 'store'`), name, optional description, `meta` (e.g. variant count), badge with semantic tone, localized price + optional `compareAtLabel`, favorite toggle, readable disabled sold-out overlay, store `priceOnRequest` + quote button, and `>= 44px` add/quantity stepper.

### `CatalogItemDrawer`
Unified HeroUI v3 bottom `Drawer` (`z-index: 100000`, above tab-bar and cart FAB) replacing `ItemDetailSheet` and `StoreProductDetailSheet`. Supports both cafe modifier groups (`variants` + `forPerson` note) and store SKU variants (`skuVariants` with unavailable variants disabled) plus `attributes`, `priceOnRequest` + quote action, quantity stepper, sticky footer, Escape/backdrop/close button dismissal, and focus return.

### `CartLineItem` / `CartSummary` / `CheckoutSheet`
Shared cart line (`>= 44px` quantity steppers, remove button, tabular-nums line total) and tabular-nums summary block used inside `CheckoutSheet` across home, cafe, and store carts. `CheckoutSheet` supports a sticky `footer` slot and sits at `z-index: 100000`. `StickyCartBar` positions itself relative to `--tabbar-h`.

## Daily Operations & Record Rows

### `ListItem` (extended)
Extended backward-compatibly with optional `badges`, `meta`, `done`, and `className` props. Actions wrap cleanly on mobile (`>= 44px` touch targets). Reused across checklist tasks, active shifts, catalog rows, staff rows, cafe table calls, and store shipping zones.

### `OrderCard`
Shared high-contrast order and KDS ticket card built on HeroUI `Card` (`as="article"`). Supports `status`, `headerLead`, `headerTrail`, `badges`, `lines`, `meta`, `actions`, `late`, and `lateLabel` (high-contrast border + icon/text late pill, never color alone). Used in Daily Recent Orders, Daily Inbox, Cafe KDS, and Store Orders.

### Daily POS & KDS layouts
- `.ws-pos-layout`: side-by-side product catalog + sticky `.ws-pos-ticket` at `>= 900px`; sticky bottom `.ws-pos-mobile-bar` above `--tabbar-h` opening a `CheckoutSheet` ticket drawer on phones.
- `.ws-kds-board`: 3-column status board (`queued`, `preparing`, `ready`) on desktop, 2-column on tablet, 1-column on phones, with live elapsed time and high-contrast `>= 4.5:1` typography.

## Admin Tables, Reordering, KPIs & QR Codes

### `DataTable` (extended with `@tanstack/react-table` v8)
Backward-compatible upgrade adding optional column `numeric`, `sortable`, `sortValue`, plus `filterable`, `filterPlaceholder`, `filterText`, `stickyHeader`, `loading`, `error`, and `noResults`. Numeric columns end-align with `tabular-nums`; internal horizontal scroll prevents page overflow at `390px`. Used in CRM directory, store product variants, `chth-ad` campaigns, Accounting, HR, Shifts, and ExportDialog.

### `SortableList` (React Aria `useDragAndDrop`)
Upgraded from HTML5 `draggable` to React Aria `useDragAndDrop` + `ListBox` / `ListBoxItem` / `DropIndicator` for pointer, touch, and keyboard reordering in both LTR and RTL. Preserves isolated nested groups in `ModuleLayoutEditor`, up/down `IconButton` alternatives (`>= 44px`), and `apps/cafe` compatibility. Also used for cafe menu ordering (`display_order`).

### `Stat` / `StatGrid` / `BarList`
`StatGrid` responds from 2 columns (mobile) to 4 columns (`>= 900px`). `BarList` accepts optional `ariaLabel` for accessible semantic `<ol>` labeling. Used across store reports, service reports, and `chth-ad` advertiser analytics.

### `QrCodeSvg`
Inline SVG QR code component built on the existing `qrcode-generator` dependency (no `qrcode` package). Renders a crisp black-on-white quiet zone frame (always scannable in dark mode), `role="img"`, `aria-label`, optional LTR URL readout (`dir="ltr"`), and Download SVG / Print actions. Handles missing values gracefully. Used for cafe tables (`/menu?table=<slug>`).

## Marketing & Landings

Shared across `apps/chth-app` and `apps/chth-ad` (`packages/ui/src/marketing/` + `packages/ui/src/styles/marketing.css`). Preserves product accents (app amber/warm, ad teal), Persian/RTL line-heights (`>= 1.5` headings, `>= 1.7` body, `letter-spacing: 0`), and AA contrast across light and dark modes.

### `LandingHeroSection`
Centered hero section with gradient wash, two-line display heading (`.ld-hero__line1` / `.ld-hero__line2`), lede, optional `control` slot (keeps #65 domain input placeholder fix intact), `actions` slot, and optional LTR `logoStrip`.

### `LandingTabbedDemo`
Accessible HeroUI v3 `Tabs` showcase (`>= 44px` tabs, RTL arrow keys, visible `:focus-visible`, active dot) switching a two-column `.ld-split` copy + preview layout.

### `LandingPreviewWindow`
Theme-aware live preview frame (`.ld-white-panel` / `.ld-wp-*`) using semantic light/dark tokens instead of hardcoded light colors, with internal wrapping so it fits mobile widths without horizontal page overflow.

### `LandingCodeBlock`
Accessible HeroUI v3 `Tabs` code panel with `dir="ltr"` `<pre><code>` scrolling horizontally inside the panel, theme-aware syntax colors (`--ld-code-*`, `--ld-tok-*`), `>= 44px` copy button, and `aria-live="polite"` copied confirmation.

### `LandingCardGrid` / `LandingCard` / `LandingCheckIcon`
Responsive 3→2→1 column card grid supporting `'div' | 'a' | 'button'` cards with `selected` state and visible `:focus-visible`, plus shared checklist checkmark icon.

### `VerticalIcon` / `ModuleIcon` / `AdVerticalIcon`
Shared SVG vertical/module icons (`packages/ui/src/marketing/icons.tsx`), re-exported from `apps/chth-app/src/web/Graphics.tsx` and `apps/chth-ad/src/web/AdGraphics.tsx`.



