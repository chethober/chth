-- Public-menu experience: shout-out, guest notes, split cart names, sold-out waitlist.
ALTER TABLE settings ADD COLUMN shout_out TEXT NOT NULL DEFAULT '';
ALTER TABLE orders ADD COLUMN guest_note TEXT NOT NULL DEFAULT '';
ALTER TABLE order_items ADD COLUMN for_person TEXT NOT NULL DEFAULT '';
CREATE TABLE IF NOT EXISTS menu_waitlist (
  id TEXT PRIMARY KEY,
  customer_id TEXT NOT NULL,
  menu_item_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE(customer_id, menu_item_id)
);
