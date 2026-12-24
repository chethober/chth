import type { Context, Hono } from 'hono';
import { CATALOG_ITEM_TYPES, type CatalogItemType } from '@chth/types';
import type { TenantEnv } from '../env.ts';
import { requireAuth } from './auth.ts';
import { bumpSyncVersion } from './db.ts';
import { buildConflictResponse, readBaseVersion } from './offline.ts';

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

  app.put('/api/catalog/categories/:id', requireAuth(['admin']), async (c) => {
    const id = c.req.param('id');
    const body = (await c.req.json()) as Record<string, unknown>;
    const updates: [string, unknown][] = [];
    if ('name' in body) updates.push(['name', String(body.name || '').trim()]);
    if ('slug' in body) updates.push(['slug', String(body.slug || '').trim()]);
    if ('icon' in body) updates.push(['icon', String(body.icon || 'Package')]);
    if ('display_order' in body) updates.push(['display_order', Number(body.display_order || 0)]);
    if ('is_private' in body) updates.push(['is_private', body.is_private ? 1 : 0]);
    if ('applicable_types' in body && Array.isArray(body.applicable_types)) {
      updates.push(['applicable_types_json', JSON.stringify(body.applicable_types)]);
    } else if ('applicable_types_json' in body) {
      updates.push(['applicable_types_json', typeof body.applicable_types_json === 'string' ? body.applicable_types_json : JSON.stringify(body.applicable_types_json ?? [])]);
    }
    if ('translations' in body) {
      updates.push(['translations', typeof body.translations === 'string' ? body.translations : JSON.stringify(body.translations ?? {})]);
    }
    if (!updates.length) return c.json({ success: false, message: 'No fields to update.' }, 400);
    await c.env.DB.prepare(`UPDATE catalog_categories SET ${updates.map(([k]) => `${k} = ?`).join(', ')} WHERE id = ?`)
      .bind(...updates.map(([, v]) => v), id)
      .run();
    await bumpSyncVersion(c.env.DB);
    return c.json({ success: true });
  });

  app.delete('/api/catalog/categories/:id', requireAuth(['admin']), async (c) => {
    await c.env.DB.prepare('DELETE FROM catalog_categories WHERE id = ?').bind(c.req.param('id')).run();
    await bumpSyncVersion(c.env.DB);
    return c.json({ success: true });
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
      if (key in body) {
        let val = body[key];
        if ((key === 'attributes_json' || key === 'translations') && typeof val === 'object' && val !== null) {
          val = JSON.stringify(val);
        }
        if ((key === 'is_active' || key === 'is_in_stock' || key === 'track_inventory' || key === 'requires_shipping') && typeof val === 'boolean') {
          val = val ? 1 : 0;
        }
        updates.push([key, val]);
      }
    }
    const replaceVariants = !isDesk && Array.isArray(body.variants);
    if (!updates.length && !replaceVariants) {
      return c.json({ success: false, message: 'No permitted fields to update.' }, 400);
    }
    const existing = await c.env.DB.prepare('SELECT * FROM catalog_items WHERE id = ?')
      .bind(id)
      .first<Record<string, unknown>>();
    if (!existing) {
      return c.json({ success: false, message: 'Catalog item not found.' }, 404);
    }
    const protectedFields = new Set(['base_price', 'cost_price', 'deposit_amount', 'stock_qty', 'is_in_stock']);
    const touchesProtected = updates.some(([k]) => protectedFields.has(k));
    const currentVersion = Number(existing.version ?? 1);
    const baseVersion = readBaseVersion(c, body);
    if (touchesProtected && baseVersion !== null && baseVersion !== currentVersion) {
      return buildConflictResponse(c, {
        resource: updates.some(([k]) => k === 'base_price' || k === 'cost_price' || k === 'deposit_amount')
          ? 'money'
          : 'stock',
        fieldPolicy: 'never_auto_overwrite',
        message: 'Item price or stock changed on another device. Please review both versions.',
        serverVersion: currentVersion,
        serverState: existing,
        updatedAt: typeof existing.updated_at === 'string' ? existing.updated_at : null,
      });
    }
    const nextVersion = currentVersion + 1;
    if (updates.length) {
      await c.env.DB.prepare(
        `UPDATE catalog_items SET ${updates.map(([k]) => `${k} = ?`).join(', ')}, version = ?, updated_at = ? WHERE id = ?`,
      )
        .bind(...updates.map(([, v]) => v), nextVersion, new Date().toISOString(), id)
        .run();
    } else if (replaceVariants) {
      await c.env.DB.prepare('UPDATE catalog_items SET version = ?, updated_at = ? WHERE id = ?')
        .bind(nextVersion, new Date().toISOString(), id)
        .run();
    }
    if (replaceVariants) {
      const stmts: D1PreparedStatement[] = [
        c.env.DB.prepare('DELETE FROM catalog_variants WHERE catalog_item_id = ?').bind(id),
      ];
      for (const v of body.variants as Record<string, unknown>[]) {
        const vName = String(v.name || '').trim();
        if (!vName) continue;
        stmts.push(
          c.env.DB.prepare(
            'INSERT INTO catalog_variants (id, catalog_item_id, group_name, name, sku, price_modifier, duration_delta_minutes) VALUES (?, ?, ?, ?, ?, ?, ?)',
          ).bind(
            typeof v.id === 'string' && v.id ? v.id : `var_${crypto.randomUUID()}`,
            id,
            String(v.group_name || 'Option'),
            vName,
            v.sku ? String(v.sku) : null,
            Number(v.price_modifier || 0),
            Number(v.duration_delta_minutes || 0),
          ),
        );
      }
      await c.env.DB.batch(stmts);
    }
    await bumpSyncVersion(c.env.DB);
    return c.json({ success: true, version: nextVersion });
  });

  app.delete('/api/catalog/items/:id', requireAuth(['admin']), async (c) => {
    await c.env.DB.prepare('DELETE FROM catalog_items WHERE id = ?').bind(c.req.param('id')).run();
    await bumpSyncVersion(c.env.DB);
    return c.json({ success: true });
  });

  // Inventory, BOM Recipes, Movements & Suppliers (merged into Core Universal Catalog)
  const getStock = async (c: Context<TenantEnv>) => {
    const { results } = await c.env.DB.prepare('SELECT * FROM stock_items ORDER BY category, name').all();
    return c.json({ data: results ?? [] });
  };
  const createStock = async (c: Context<TenantEnv>) => {
    const body = (await c.req.json()) as Record<string, unknown>;
    const name = String(body.name || '').trim();
    if (!name) return c.json({ success: false, message: 'Stock item name required.' }, 400);
    const id = `stk_${crypto.randomUUID()}`;
    const qty = Number(body.quantity || 0);
    const cost = Number(body.unit_cost || 0);
    const now = new Date().toISOString();
    await c.env.DB.prepare(
      'INSERT INTO stock_items (id, name, category, quantity, unit, unit_cost, total_price, min_threshold, supplier_id, updated_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    )
      .bind(id, name, String(body.category || 'General'), qty, String(body.unit || 'units'), cost, Number((qty * cost).toFixed(2)), Number(body.min_threshold || 5), body.supplier_id ?? null, now, now)
      .run();
    return c.json({ success: true, id }, 201);
  };
  const updateStock = async (c: Context<TenantEnv>) => {
    const id = c.req.param('id');
    const body = (await c.req.json()) as Record<string, unknown>;
    const existing = await c.env.DB.prepare('SELECT * FROM stock_items WHERE id = ?').bind(id).first<Record<string, any>>();
    if (!existing) return c.json({ success: false, message: 'Stock item not found.' }, 404);
    const qty = 'quantity' in body ? Math.max(0, Number(body.quantity || 0)) : Number(existing.quantity || 0);
    const cost = 'unit_cost' in body ? Math.max(0, Number(body.unit_cost || 0)) : Number(existing.unit_cost || 0);
    await c.env.DB.prepare(
      'UPDATE stock_items SET name = ?, category = ?, quantity = ?, unit = ?, unit_cost = ?, total_price = ?, min_threshold = ?, supplier_id = ?, updated_at = ? WHERE id = ?',
    )
      .bind(
        'name' in body ? String(body.name || existing.name).trim() : existing.name,
        'category' in body ? String(body.category || existing.category) : existing.category,
        qty,
        'unit' in body ? String(body.unit || existing.unit) : existing.unit,
        cost,
        Number((qty * cost).toFixed(2)),
        'min_threshold' in body ? Number(body.min_threshold || 0) : existing.min_threshold,
        'supplier_id' in body ? (body.supplier_id ?? null) : existing.supplier_id,
        new Date().toISOString(),
        id,
      )
      .run();
    return c.json({ success: true });
  };
  const deleteStock = async (c: Context<TenantEnv>) => {
    await c.env.DB.prepare('DELETE FROM stock_items WHERE id = ?').bind(c.req.param('id')).run();
    return c.json({ success: true });
  };
  const getRecipes = async (c: Context<TenantEnv>) => {
    const { results } = await c.env.DB.prepare('SELECT * FROM recipes').all();
    return c.json({ data: results ?? [] });
  };
  const saveRecipes = async (c: Context<TenantEnv>) => {
    const body = (await c.req.json()) as { catalog_item_id?: string; lines?: { stock_item_id: string; quantity_required: number }[] };
    if (!body.catalog_item_id || !Array.isArray(body.lines)) {
      return c.json({ success: false, message: 'catalog_item_id and lines required.' }, 400);
    }
    const stmts: D1PreparedStatement[] = [c.env.DB.prepare('DELETE FROM recipes WHERE catalog_item_id = ?').bind(body.catalog_item_id)];
    for (const line of body.lines) {
      if (Number(line.quantity_required) > 0) {
        stmts.push(
          c.env.DB.prepare('INSERT INTO recipes (id, catalog_item_id, stock_item_id, quantity_required) VALUES (?, ?, ?, ?)')
            .bind(`rcp_${crypto.randomUUID()}`, body.catalog_item_id, line.stock_item_id, Number(line.quantity_required)),
        );
      }
    }
    await c.env.DB.batch(stmts);
    return c.json({ success: true });
  };
  const getMovements = async (c: Context<TenantEnv>) => {
    const { results } = await c.env.DB.prepare('SELECT * FROM inventory_movements ORDER BY created_at DESC LIMIT 200').all();
    return c.json({ data: results ?? [] });
  };
  const createMovement = async (c: Context<TenantEnv>) => {
    const body = (await c.req.json()) as { stock_item_id?: string; kind?: 'purchase' | 'consumption' | 'waste' | 'adjustment' | 'return'; quantity?: number; notes?: string; reason?: string };
    if (!body.stock_item_id || !body.quantity || !body.kind) {
      return c.json({ success: false, message: 'stock_item_id, kind, and non-zero quantity required.' }, 400);
    }
    const id = `mov_${crypto.randomUUID()}`;
    try {
      await c.env.DB.prepare('INSERT INTO inventory_movements (id, stock_item_id, kind, quantity, notes, reason, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .bind(id, body.stock_item_id, body.kind, Number(body.quantity), String(body.notes || ''), String(body.reason || ''), new Date().toISOString())
        .run();
      return c.json({ success: true, id }, 201);
    } catch (err) {
      if (String(err).includes('Insufficient stock')) {
        return c.json({ success: false, message: 'Insufficient stock for this adjustment.' }, 409);
      }
      throw err;
    }
  };
  const getSuppliers = async (c: Context<TenantEnv>) => {
    const { results } = await c.env.DB.prepare('SELECT * FROM suppliers ORDER BY name').all();
    return c.json({ data: results ?? [] });
  };
  const createSupplier = async (c: Context<TenantEnv>) => {
    const body = (await c.req.json()) as Record<string, unknown>;
    const name = String(body.name || '').trim();
    if (!name) return c.json({ success: false, message: 'Supplier name required.' }, 400);
    const id = `sup_${crypto.randomUUID()}`;
    const now = new Date().toISOString();
    await c.env.DB.prepare('INSERT INTO suppliers (id, name, phone, telegram, lead_time_days, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(id, name, String(body.phone || ''), String(body.telegram || ''), Number(body.lead_time_days || 1), String(body.notes || ''), now, now)
      .run();
    return c.json({ success: true, id }, 201);
  };

  const getPurchaseOrders = async (c: Context<TenantEnv>) => {
    const orders = (await c.env.DB.prepare('SELECT * FROM purchase_orders ORDER BY created_at DESC LIMIT 100').all()).results ?? [];
    const lines = (await c.env.DB.prepare('SELECT * FROM purchase_order_lines ORDER BY id DESC LIMIT 500').all()).results ?? [];
    return c.json({ data: orders, lines });
  };
  const createPurchaseOrder = async (c: Context<TenantEnv>) => {
    const body = (await c.req.json()) as {
      supplier_id?: string | null;
      notes?: string;
      expected_on?: string;
      lines?: { stock_item_id: string; quantity: number; unit_cost?: number }[];
    };
    if (!Array.isArray(body.lines) || body.lines.length === 0) {
      return c.json({ success: false, message: 'At least one purchase order line is required.' }, 400);
    }
    const id = `po_${crypto.randomUUID()}`;
    const now = new Date().toISOString();
    const stmts: D1PreparedStatement[] = [
      c.env.DB.prepare(
        "INSERT INTO purchase_orders (id, supplier_id, status, notes, expected_on, created_at, updated_at) VALUES (?, ?, 'draft', ?, ?, ?, ?)",
      ).bind(id, body.supplier_id ?? null, String(body.notes || ''), String(body.expected_on || ''), now, now),
    ];
    for (const line of body.lines) {
      const qty = Number(line.quantity || 0);
      if (!line.stock_item_id || qty <= 0) continue;
      stmts.push(
        c.env.DB.prepare(
          'INSERT INTO purchase_order_lines (id, purchase_order_id, stock_item_id, quantity, unit_cost, received_quantity) VALUES (?, ?, ?, ?, ?, 0)',
        ).bind(`pol_${crypto.randomUUID()}`, id, line.stock_item_id, qty, Math.max(0, Number(line.unit_cost || 0))),
      );
    }
    if (stmts.length < 2) {
      return c.json({ success: false, message: 'Valid purchase order lines required.' }, 400);
    }
    await c.env.DB.batch(stmts);
    return c.json({ success: true, id }, 201);
  };
  const updatePurchaseOrderStatus = async (c: Context<TenantEnv>) => {
    const id = c.req.param('id');
    const body = (await c.req.json()) as { status?: string };
    const next = String(body.status || '');
    if (!['draft', 'sent', 'received', 'cancelled'].includes(next)) {
      return c.json({ success: false, message: 'Invalid purchase order status.' }, 400);
    }
    const existing = await c.env.DB.prepare('SELECT * FROM purchase_orders WHERE id = ?').bind(id).first<{ id: string; status: string }>();
    if (!existing) return c.json({ success: false, message: 'Purchase order not found.' }, 404);
    const now = new Date().toISOString();
    const stmts: D1PreparedStatement[] = [
      c.env.DB.prepare(
        `UPDATE purchase_orders SET status = ?, updated_at = ?, sent_at = CASE WHEN ? = 'sent' THEN ? ELSE sent_at END, received_at = CASE WHEN ? = 'received' THEN ? ELSE received_at END WHERE id = ?`,
      ).bind(next, now, next, now, next, now, id),
    ];
    if (next === 'received' && existing.status !== 'received') {
      const lines = (
        await c.env.DB.prepare('SELECT * FROM purchase_order_lines WHERE purchase_order_id = ?')
          .bind(id)
          .all<{ id: string; stock_item_id: string; quantity: number; received_quantity: number }>()
      ).results ?? [];
      for (const line of lines) {
        const delta = Math.max(0, Number(line.quantity || 0) - Number(line.received_quantity || 0));
        if (delta > 0) {
          stmts.push(
            c.env.DB.prepare('UPDATE purchase_order_lines SET received_quantity = quantity WHERE id = ?').bind(line.id),
            c.env.DB.prepare(
              "INSERT INTO inventory_movements (id, stock_item_id, kind, quantity, notes, reason, created_at) VALUES (?, ?, 'purchase', ?, ?, 'purchase_order', ?)",
            ).bind(`mov_${crypto.randomUUID()}`, line.stock_item_id, delta, `PO ${id}`, now),
          );
        }
      }
    }
    await c.env.DB.batch(stmts);
    return c.json({ success: true, status: next });
  };

  app.get('/api/catalog/stock', requireAuth(['admin', 'desk']), getStock);
  app.post('/api/catalog/stock', requireAuth(['admin']), createStock);
  app.put('/api/catalog/stock/:id', requireAuth(['admin']), updateStock);
  app.delete('/api/catalog/stock/:id', requireAuth(['admin']), deleteStock);
  app.get('/api/catalog/recipes', requireAuth(['admin', 'desk']), getRecipes);
  app.post('/api/catalog/recipes', requireAuth(['admin']), saveRecipes);
  app.get('/api/catalog/movements', requireAuth(['admin', 'desk']), getMovements);
  app.post('/api/catalog/movements', requireAuth(['admin', 'desk']), createMovement);
  app.get('/api/catalog/suppliers', requireAuth(['admin']), getSuppliers);
  app.post('/api/catalog/suppliers', requireAuth(['admin']), createSupplier);
  app.get('/api/catalog/purchase-orders', requireAuth(['admin', 'desk']), getPurchaseOrders);
  app.post('/api/catalog/purchase-orders', requireAuth(['admin']), createPurchaseOrder);
  app.put('/api/catalog/purchase-orders/:id/status', requireAuth(['admin']), updatePurchaseOrderStatus);

  app.get('/api/modules/inventory/stock', requireAuth(['admin', 'desk']), getStock);
  app.post('/api/modules/inventory/stock', requireAuth(['admin']), createStock);
  app.put('/api/modules/inventory/stock/:id', requireAuth(['admin']), updateStock);
  app.delete('/api/modules/inventory/stock/:id', requireAuth(['admin']), deleteStock);
  app.get('/api/modules/inventory/recipes', requireAuth(['admin', 'desk']), getRecipes);
  app.post('/api/modules/inventory/recipes', requireAuth(['admin']), saveRecipes);
  app.get('/api/modules/inventory/movements', requireAuth(['admin', 'desk']), getMovements);
  app.post('/api/modules/inventory/movements', requireAuth(['admin', 'desk']), createMovement);
  app.get('/api/modules/inventory/suppliers', requireAuth(['admin']), getSuppliers);
  app.post('/api/modules/inventory/suppliers', requireAuth(['admin']), createSupplier);
  app.get('/api/modules/inventory/purchase-orders', requireAuth(['admin', 'desk']), getPurchaseOrders);
  app.post('/api/modules/inventory/purchase-orders', requireAuth(['admin']), createPurchaseOrder);
  app.put('/api/modules/inventory/purchase-orders/:id/status', requireAuth(['admin']), updatePurchaseOrderStatus);
}
