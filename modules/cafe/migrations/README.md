# Cafe migrations

Put ordered, idempotent D1 SQL here: `NNNN_snake_name.sql`.

Register the same id and the file contents on `cafeModule.migrations`. The tenant worker applies pending ids on the next API request and records them in `chth_module_migrations`.

Tables that already exist in `apps/tenant-node/src/db/tenant-schema.sql` stay there. New cafe tables use the `cafe_` prefix. See `docs/guides/add-a-migration.md`.
