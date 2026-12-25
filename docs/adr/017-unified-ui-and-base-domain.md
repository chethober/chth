# ADR-017: Unified UI tokens and one base domain

Date: 2026-12-25
Status: Accepted

## Context

`@chth/ui` already held the component library (ADR-014), but four surfaces still drifted: `--chth-*` tokens, workspace `--ws-*`, storefront `--sf-*`, and LaunchDarkly violet overrides on `chth-app` and `chth-ad`. Platform hosts were also split across `chth.xyz`, `ad.chth.xyz`, `id.chth.me`, `id.chth.wtf`, and `chth.ad`.

ADR-007 and ADR-013 keep identity on a path of the app host. There is no `id.*` hostname in the target architecture.

## Decision

- One token hierarchy lives in `packages/ui/src/styles/tokens.css`. Apps set `data-chth-product` and `data-theme`. They do not override core colors, fonts, or radii.
- Motion lives in `packages/ui/src/styles/motion.css` and uses `--chth-dur-*` and `--chth-ease-*`.
- Marketing landings import `@chth/ui/marketing`.
- The staging base domain is `chth.xyz`. `platformOrigins()` in `@chth/types` derives:
  - app: `https://{base}`
  - ad: `https://ad.{base}`
  - identity: `https://{base}/id`
- Switching to `chth.app` later is a base-domain change, not a new host layout.
- Wrangler routes, DNS, and secrets stay with Cheth. Legacy identity hosts keep answering until cut-over (ADR-013).

## Consequences

- `chth-app` and `chth-ad` share `@chth/ui` light and dark themes, Vazirmatn, and Persian/English.
- New clients use `https://chth.xyz/id` while `chth.xyz` is the dashboard host in Wrangler.
- Owner steps for Google redirect URIs and Worker vars stay in the identity and deploy guides.
