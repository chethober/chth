# packages/kit-legacy

`@chth/kit-legacy`. Empty placeholder. ADR-006.

Issue #6 copies the frozen pre-v2 kit into this package and makes `packages/kit` the single kit v2. Until then:

- Platform apps import `@chth/kit`.
- `apps/cafe/src/chth-kit` and `apps/gym/src/chth-kit` are the vendored v2 copies.
- `apps/chth-hub/kit` is the builder.

## Rules

- Do not import `@chth/kit-legacy`.
- Do not add components here.
- There is no `src/` on purpose.
