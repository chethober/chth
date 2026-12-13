# modules/cafe

Café vertical implementing `@chth/module-sdk` (`id: 'cafe'`, alias `'cafe-menu'`).

- Backend logic, routes, and D1 migration live in `src/` and `migrations/0001_cafe_features.sql`. Keep the SQL string in `src/index.ts` byte-identical to `migrations/0001_cafe_features.sql`.
- Frontend surface components (`web/public.tsx`, `web/desk.tsx`, `web/admin.tsx`) use `web/repo.ts` (`CAFE_OFFLINE_HOOKS`) and `@chth/ui` (`useLocale`, logical CSS properties only).
- Standalone `apps/cafe` remains live and deployable per ADR-003 until parity sign-off. Do not copy any client-specific strings, data, or secrets into this public package.
