# Cafe panels

Add `public.tsx`, `desk.tsx`, and `admin.tsx` in this folder when building the cafe UI (#12). The manifest already names those paths. The Daily surface is the `desk` slot.

Use logical CSS (`padding-inline`, `margin-inline-start`). Set `lang` and `dir` from the active locale. Strings come from `src/i18n/fa.json` and `src/i18n/en.json`.

The panels on screen today are `apps/tenant-node/src/web/surfaces/admin/modules/CafeMenuModulePanel.tsx` and the Daily cafe tab. Move them here in the feature PR; do not add a second copy.
