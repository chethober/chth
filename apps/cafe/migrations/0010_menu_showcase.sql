-- Release 1.2.1: the public menu's showcase. showcase_order is an item's position in it; 0 means not featured.
-- The Worker adds this column on its own (ensureMenuColumns in src/server.ts, ensureFeatureTables in
-- src/services/operations.ts); this file is for databases migrated by hand.
ALTER TABLE menu_items ADD COLUMN showcase_order INTEGER NOT NULL DEFAULT 0;
