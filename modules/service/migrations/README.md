# Service migrations

Put ordered, idempotent D1 SQL here: `NNNN_snake_name.sql`.

Register the same id and the file contents on `serviceModule.migrations`. Existing `bookings` and `staff_schedules` tables in `apps/tenant-node/src/db/tenant-schema.sql` stay there. New tables use the `service_` prefix. See `docs/guides/add-a-migration.md`.
