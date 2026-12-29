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
Shared sign-in card prompting users to authenticate at `chth.app/id` (used by `chth-app` dashboard/onboarding and `chth-ad` console).

- **Props**: `title`, `description`, `signInLabel`, `signInHref` (default `'/api/auth/chth/start'`), `onSignIn`, `backLabel`, `onBack`, `className`.

## Forms & Controls

### `Field`
Label + control + description/error wrapper with `FieldInvalid` context and `role="alert"` validation errors.

- **Props**: `label`, `hint`, `error`, `optional`, `required`, `aside`, `className`, `children` (node or `(id, describedBy) => node`).

### `Input` / `Textarea`
HeroUI v3 text inputs. Always set `dir="ltr"` for domain, URL, slug, email, phone, and code fields inside RTL layouts.

### `Checkbox`
HeroUI v3 `Checkbox` (reads `FieldInvalid` context) with 44px touch height.

- **Props**: `checked`, `onChange`, `children` / `label`, `description`, `name`, `id`, `disabled`, `invalid`, `indeterminate`, `className`.

### `Switch` / `ToggleRow`
HeroUI v3 `Switch` (single control or full clickable setting row).

### `Segmented` / `WorkspaceTabs`
HeroUI v3 `Tabs` with RTL arrow navigation, overflow container, 44px tabs, and localized `count` digits (`formatDigits`).

- **Segmented props**: `options` (`{ value, label, count?, icon? }[]`), `value`, `onChange`, `label`, `block`, `size` (`'sm' | 'md'`), `className`.

### `Stepper`
Touch-friendly (`44x44px`) quantity stepper on HeroUI v3 `IconButton` + `lucide-react` `Minus`/`Plus`, localized via `formatDigits`.

- **Props**: `value`, `onDecrement`, `onIncrement`, `label`, `min`, `max`, `disabled`, `className`.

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
