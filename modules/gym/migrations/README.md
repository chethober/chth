# Gym migrations

Put ordered, idempotent D1 SQL here: `NNNN_snake_name.sql`.

Register the same id and the file contents on `gymModule.migrations`. Existing `gym_*` tables in `apps/tenant-node/src/db/tenant-schema.sql` stay there. New tables use the `gym_` prefix. See `docs/guides/add-a-migration.md`.
