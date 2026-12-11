-- Forward-only. Do not edit after it has been applied.
-- Drops product licensing and the unused paid-plan columns on identity accounts.
-- Fresh installs use schema.sql, which never creates these objects.
-- Product module selection lives on tenants.modules_json (a setting, not a gate).

DROP TABLE IF EXISTS license_revocations;
DROP TABLE IF EXISTS licenses;

ALTER TABLE tenants ADD COLUMN modules_json TEXT NOT NULL DEFAULT '[]';

ALTER TABLE accounts DROP COLUMN plan_source;
ALTER TABLE accounts DROP COLUMN plan_ver;
ALTER TABLE accounts DROP COLUMN plan_expires_at;
ALTER TABLE accounts DROP COLUMN plan_status;
ALTER TABLE accounts DROP COLUMN plan;
