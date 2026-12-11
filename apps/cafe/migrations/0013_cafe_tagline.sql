-- Editable café about/tagline shown under the name on the public menu.
-- The Worker also adds this column via ensureSettingsColumns in src/server.ts.
ALTER TABLE settings ADD COLUMN tagline TEXT NOT NULL DEFAULT '';
