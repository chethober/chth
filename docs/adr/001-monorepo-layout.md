# ADR-001: Monorepo layout and naming

Date: 2026-12-11
Status: Accepted

## Context

`chethober/chth` holds the chth.app platform and the imported standalone cafe and gym apps. Agents working in parallel need one layout, one package manager, and names that do not drift.

The personal site `chth.wtf` lives in `chethober/chethober`. It does not move into this repo. `chethober/chth.shop` and `chethober/bots` stay separate. Archived GitHub repos stay archived.

`apps/cafe` and `apps/gym` were imported with their own `package-lock.json` files while sitting inside the `apps/*` pnpm workspace. Two lockfiles in one package make `pnpm install` and `npm install` disagree.

The fourth vertical is online booking for services, salons, and rooms. Older notes call it `book` or `booking`. The product name is **service**.

## Decision

```text
apps/        deployable workers only
  chth-app       dashboard, onboarding, the only deploy path
  chth-ad        ad network
  chth-id        identity implementation, mounted later at /id (ADR-007)
  chth-hub       ops bot and kit builder
  tenant-node    multi-tenant business worker (public, Daily, admin)
  cafe           transitional standalone cafe (ADR-003)
  gym            transitional standalone gym (ADR-003)
modules/     one package per vertical
  cafe gym store service
packages/    shared libraries
  types auth-sdk ui kit kit-legacy tsconfig module-sdk offline
docs/        index, conventions, adr/, guides/
```

- Workspace globs are `packages/*`, `apps/*`, and `modules/*` in `pnpm-workspace.yaml`.
- The only lockfile for cafe and gym is the root `pnpm-lock.yaml`. Their `package-lock.json` files are deleted and gitignored. Cafe scripts call `pnpm run`, not `npm run`.
- `apps/chth-hub/package-lock.json` is still present. Removing it is a follow-up, outside this decision's implementation.
- Vertical package names are `@chth/module-cafe`, `@chth/module-gym`, `@chth/module-store`, `@chth/module-service`.
- The service module id is `service`. Route aliases `book` and `booking` keep the old URLs.
- Core code stays in `apps/tenant-node/src/worker/core`. It is not a folder under `modules/`.
- File names are kebab-case. React components are `PascalCase.tsx`. Tests are `tests/*.test.ts` or the app's existing test files. See [conventions](../conventions.md).

## Consequences

- New vertical work starts in `modules/<id>`, not in a new app.
- A fifth vertical needs a new ADR. Do not add one beside these four.
- Agents read the `AGENTS.md` in the folder they edit.
- `chth.wtf` has no issue and no directory in this repo.
