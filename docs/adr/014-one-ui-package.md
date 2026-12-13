# ADR-014: One UI package

Date: 2026-12-13
Status: Accepted

Supersedes the package split in [ADR-006](./006-kit-canonical-legacy.md). ADR-006 stays as history: until this record, platform apps imported `@chth/kit` and the standalone apps vendored a copy.

## Context

Five UI layers had drifted: `@chth/kit` (build output), `apps/chth-hub/kit` (older source), vendored `src/chth-kit` in cafe and gym, `@chth/ui` (inline styles, old variant names), and `apps/cafe/src/ui` (the richest admin and panel set). Issue #6, rewritten on 2026-12-13, merges them into one package. The cafe admin and panel is the basis for tenant-node admin and Daily.

`@chth/kit` `authorizeUrl` built URLs with `new URL('/authorize', origin)`, which drops a path base such as `/id`.

## Decision

- `@chth/ui` (`packages/ui`) is the only UI package. Source is TypeScript, TSX, and CSS. The framework-free HTML builders live in `packages/ui/src/kit` for gym's string-rendered pages.
- One variant vocabulary: `solid | soft | outline | ghost`, a tone, and size `sm | md | lg`. `paint()` still accepts `primary`, `secondary`, `accent`, `tonal`, `danger`, and `danger-ghost`. `@chth/ui/legacy` re-exports that shim.
- Tokens stay three-layer. Amber is `#f5b83d`. On a light theme `--chth-accent-text` is `#7a4e00`. Vazirmatn is a real `@font-face` with the self-hosted woff2 files.
- `@chth/kit` is a thin re-export of `@chth/ui`. New code imports `@chth/ui`.
- `packages/kit-legacy` stays an empty name. Nothing new imports it.
- `apps/chth-hub/kit` remains the historical builder the hub tests still load. It is not a second design system.
- Module-management pieces for #21 (sortable list, block card, schema form, drawer, preview frame) live here. The editor itself does not.
- A component catalog is served at `/dev/ui` only when the tenant-node dev server is running. Production builds do not register it as a public page.

## Consequences

- Cafe and gym import `@chth/ui` instead of `src/chth-kit`. Those folders are gone.
- `authorizeUrl` and the other identity URLs keep a base path: `https://chth.app/id` + `/authorize` is `https://chth.app/id/authorize`.
- `chth.shop` and `bots` stay separate repos. They should depend on this package the same way the apps here do, and they should not vendor another copy. Publishing the package is a Cheth decision (CI and secrets).
