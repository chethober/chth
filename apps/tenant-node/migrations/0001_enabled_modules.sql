-- Forward-only. Do not edit after it has been applied.
-- Per-tenant product toggles. All four products stay available; this column is a setting.
-- ensureTenantSchema also adds the column for databases that predate this file.

ALTER TABLE business_settings ADD COLUMN enabled_modules_json TEXT NOT NULL DEFAULT '["cafe","gym","book","store"]';
