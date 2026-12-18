# ADR-006: Canonical kit and frozen legacy kit

Date: 2026-12-11
Status: Superseded by [ADR-014](./014-one-ui-package.md)

## Context

Kit v2 is the design system cafe and gym adopted (Vazirmatn, tokens, shell, widgets). It is vendored at `apps/cafe/src/chth-kit` and `apps/gym/src/chth-kit`.

`packages/kit` (`@chth/kit`) is a prebuilt package consumed by `chth-app`, `tenant-node`, `@chth/ui`, and `@chth/auth-sdk`. `apps/chth-hub/kit` is the builder that produces it. That line is the older shared kit, even where its version field says 2.0.0.

Issue #6 reconciles them: one canonical package, one frozen legacy package, no vendored copies.

## Decision

- Target: `packages/kit` (`@chth/kit`) is the only canonical kit, and it is kit v2.
- Target: `packages/kit-legacy` (`@chth/kit-legacy`) is a frozen snapshot of the pre-v2 kit. No new features, no new imports.
- This pull request creates `packages/kit-legacy` as an empty placeholder so the name exists. #6 performs the move and deletes the vendored `src/chth-kit` folders.
- Until #6 merges, UI in `chth-app`, `tenant-node`, and `packages/ui` keeps importing `@chth/kit`. Standalone cafe and gym keep importing their vendored copy. Do not add a third copy.

## Consequences

- Agents do not import `@chth/kit-legacy`.
- New shared UI goes through `@chth/ui` and, after #6, `@chth/kit`. Vertical-specific screens stay in the module (a slot calendar, a kitchen board, a variant gallery), built with kit primitives.
- Vazirmatn is the Persian and Arabic face. See the i18n guide.
