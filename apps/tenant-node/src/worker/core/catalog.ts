import type { Hono } from 'hono';
import { CATALOG_ITEM_TYPES, type CatalogItemType } from '@chth/types';
import type { TenantEnv } from '../env.ts';
import { requireAuth } from './auth.ts';
import { bumpSyncVersion } from './db.ts';

export function registerCatalogRoutes(app: Hono<TenantEnv>) {
  app.get('/api/catalog', async (c) => {
    const includePrivate = c.get('authed') && (c.get('surface') === 'admin' || c.get('surface') === 'desk');
    const itemType = c.req.query('type');

    const categories = (
      await c.env.DB.prepare(
        includePrivate
          ? 'SELECT * FROM catalog_categories ORDER BY display_order ASC'
          : 'SELECT * FROM catalog_categories WHERE is_private = 0 ORDER BY display_order ASC',
      ).all()
    ).results ?? [];

    const itemsQuery = itemType && (CATALOG_ITEM_TYPES as readonly string[]).includes(itemType)
      ? c.env.DB.prepare('SELECT * FROM catalog_items WHERE item_type = ? ORDER BY display_order ASC, name ASC').bind(itemType)
      : c.env.DB.prepare('SELECT * FROM catalog_items ORDER BY display_order ASC, name ASC');

    const items = (await itemsQuery.all()).results ?? [];
    const variants = (await c.env.DB.prepare('SELECT * FROM catalog_variants ORDER BY group_name, name').all()).results ?? [];
    return c.json({ categories, items, variants });
  });

  app.post('/api/catalog/categories', requireAuth(['admin']), async (c) => {
    const body = (await c.req.json()) as Record<string, unknown>;
    const name = String(body.name || '').trim();
    if (!name) return c.json({ success: false, message: 'Category name required.' }, 400);
    const id = String(body.id || `cat_${crypto.randomUUID()}`);
    const slug = String(body.slug || name.toLowerCase().replace(/[^a-z0-9]+/g, '-'));
    await c.env.DB.prepare(
      `INSERT INTO catalog_categories (id, name, slug, icon, display_order, is_private, applicable_types_json, translations)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        id,
        name,
        slug,
        String(body.icon || 'Package'),
        Number(body.display_order || 0),
        body.is_private ? 1 : 0,
        JSON.stringify(Array.isArray(body.applicable_types) ? body.applicable_types : CATALOG_ITEM_TYPES),
        JSON.stringify(body.translations ?? {}),
      )
      .run();
    await bumpSyncVersion(c.env.DB);
    return c.json({ success: true, id }, 201);
  });

  app.post('/api/catalog/items', requireAuth(['admin']), async (c) => {
    const body = (await c.req.json()) as Record<string, unknown>;
    const itemType = String(body.item_type || 'physical') as CatalogItemType;
    if (!(CATALOG_ITEM_TYPES as readonly string[]).includes(itemType)) {
      return c.json({ success: false, message: 'Invalid catalog item_type.' }, 400);
    }
    const name = String(body.name || '').trim();
    const categoryId = String(body.category_id || '').trim();
    if (!name || !categoryId) return c.json({ success: false, message: 'name and category_id required.' }, 400);

    const id = String(body.id || `itm_${crypto.randomUUID()}`);
    const now = new Date().toISOString();
    await c.env.DB.prepare(
      `INSERT INTO catalog_items (
         id, category_id, item_type, sku, name, description, base_price, cost_price,
         track_inventory, stock_qty, duration_minutes, buffer_minutes, capacity, deposit_amount,
         weight_grams, requires_shipping, is_active, is_in_stock, image_url, media_key,
         badge, display_order, attributes_json, translations, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        id,
        categoryId,
        itemType,
        body.sku ? String(body.sku).trim() : null,
        name,
        String(body.description || ''),
        Number(body.base_price || 0),
        Number(body.cost_price || 0),
        body.track_inventory ? 1 : 0,
        body.stock_qty !== undefined && body.stock_qty !== null ? Number(body.stock_qty) : null,
        body.duration_minutes !== undefined && body.duration_minutes !== null ? Number(body.duration_minutes) : null,
        Number(body.buffer_minutes || 0),
        Math.max(1, Number(body.capacity || 1)),
        Number(body.deposit_amount || 0),
        body.weight_grams !== undefined && body.weight_grams !== null ? Number(body.weight_grams) : null,
        body.requires_shipping ? 1 : 0,
        body.is_active === false || body.is_active === 0 ? 0 : 1,
        body.is_in_stock === false || body.is_in_stock === 0 ? 0 : 1,
        String(body.image_url || ''),
        String(body.media_key || ''),
        String(body.badge || ''),
        Number(body.display_order || 0),
        typeof body.attributes_json === 'string' ? body.attributes_json : JSON.stringify(body.attributes ?? {}),
        typeof body.translations === 'string' ? body.translations : JSON.stringify(body.translations ?? {}),
        now,
        now,
      )
      .run();

    if (Array.isArray(body.variants)) {
      for (const v of body.variants as Record<string, unknown>[]) {
        await c.env.DB.prepare(
          'INSERT INTO catalog_variants (id, catalog_item_id, group_name, name, sku, price_modifier, duration_delta_minutes) VALUES (?, ?, ?, ?, ?, ?, ?)',
        )
          .bind(
            `var_${crypto.randomUUID()}`,
            id,
            String(v.group_name || 'Option'),
            String(v.name || 'Default'),
            v.sku ? String(v.sku) : null,
            Number(v.price_modifier || 0),
            Number(v.duration_delta_minutes || 0),
          )
          .run();
      }
    }
    await bumpSyncVersion(c.env.DB);
    return c.json({ success: true, id }, 201);
  });

  app.put('/api/catalog/items/:id', requireAuth(['admin', 'desk']), async (c) => {
    const id = c.req.param('id');
    const body = (await c.req.json()) as Record<string, unknown>;
    const isDesk = c.get('surface') === 'desk';
    const allowed = isDesk
      ? ['is_in_stock', 'stock_qty']
      : [
          'category_id', 'item_type', 'sku', 'name', 'description', 'base_price', 'cost_price',
          'track_inventory', 'stock_qty', 'duration_minutes', 'buffer_minutes', 'capacity',
          'deposit_amount', 'weight_grams', 'requires_shipping', 'is_active', 'is_in_stock',
          'image_url', 'media_key', 'badge', 'display_order', 'attributes_json', 'translations',
        ];
    const updates: [string, unknown][] = [];
    for (const key of allowed) {
      if (key in body) updates.push([key, body[key]]);
    }
    if (!updates.length) return c.json({ success: false, message: 'No permitted fields to update.' }, 400);
    await c.env.DB.prepare(
      `UPDATE catalog_items SET ${updates.map(([k]) => `${k} = ?`).join(', ')}, updated_at = ? WHERE id = ?`,
    )
      .bind(...updates.map(([, v]) => v), new Date().toISOString(), id)
      .run();
    await bumpSyncVersion(c.env.DB);
    return c.json({ success: true });
  });

  app.delete('/api/catalog/items/:id', requireAuth(['admin']), async (c) => {
    await c.env.DB.prepare('DELETE FROM catalog_items WHERE id = ?').bind(c.req.param('id')).run();
    await bumpSyncVersion(c.env.DB);
    return c.json({ success: true });
  });
}
