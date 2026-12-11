# `@chth/kit-legacy`

Empty on purpose. Issue #6 freezes the pre-v2 kit into this package and makes `packages/kit` the single canonical kit v2.

Until that lands, the copies that exist today are:

| Path | What it is |
|---|---|
| `packages/kit` (`@chth/kit`) | Prebuilt kit consumed by `chth-app`, `tenant-node`, `@chth/ui`, and `@chth/auth-sdk`. |
| `apps/chth-hub/kit` | Kit builder that produces the prebuilt package. |
| `apps/cafe/src/chth-kit`, `apps/gym/src/chth-kit` | Vendored kit v2 used by the standalone apps. |

Do not add features here. Do not import `@chth/kit-legacy`. See ADR-006.
