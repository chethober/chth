import { Hono } from 'hono';
import { requireModule } from '@chth/auth-sdk';
import type { TenantEnv } from '../env.ts';
import { requireAuth } from '../core/auth.ts';

export function createInventoryRouter(): Hono<TenantEnv> {
  const router = new Hono<TenantEnv>();
  router.use('*', requireModule('inventory'));

  router.get('/stock', requireAuth(['admin', 'desk']), async (c) => {
    const { results } = await c.env.DB.prepare('SELECT * FROM stock_items ORDER BY category, name').all();
    return c.json({ data: results ?? [] });
  });

  router.post('/stock', requireAuth(['admin']), async (c) => {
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
      .bind(
        id,
        name,
        String(body.category || 'General'),
        qty,
        String(body.unit || 'units'),
        cost,
        Number((qty * cost).toFixed(2)),
        Number(body.min_threshold || 5),
        body.supplier_id ?? null,
        now,
        now,
      )
      .run();
    return c.json({ success: true, id }, 201);
  });

  router.get('/recipes', requireAuth(['admin', 'desk']), async (c) => {
    const { results } = await c.env.DB.prepare('SELECT * FROM recipes').all();
    return c.json({ data: results ?? [] });
  });

  router.post('/recipes', requireAuth(['admin']), async (c) => {
    const body = (await c.req.json()) as {
      catalog_item_id?: string;
      lines?: { stock_item_id: string; quantity_required: number }[];
    };
    if (!body.catalog_item_id || !Array.isArray(body.lines)) {
      return c.json({ success: false, message: 'catalog_item_id and lines required.' }, 400);
    }
    const stmts: D1PreparedStatement[] = [
      c.env.DB.prepare('DELETE FROM recipes WHERE catalog_item_id = ?').bind(body.catalog_item_id),
    ];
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
  });

  router.get('/movements', requireAuth(['admin', 'desk']), async (c) => {
    const { results } = await c.env.DB.prepare('SELECT * FROM inventory_movements ORDER BY created_at DESC LIMIT 200').all();
    return c.json({ data: results ?? [] });
  });

  router.post('/movements', requireAuth(['admin', 'desk']), async (c) => {
    const body = (await c.req.json()) as {
      stock_item_id?: string;
      kind?: 'purchase' | 'consumption' | 'waste' | 'adjustment' | 'return';
      quantity?: number;
      notes?: string;
      reason?: string;
    };
    if (!body.stock_item_id || !body.quantity || !body.kind) {
      return c.json({ success: false, message: 'stock_item_id, kind, and non-zero quantity required.' }, 400);
    }
    const id = `mov_${crypto.randomUUID()}`;
    try {
      await c.env.DB.prepare(
        'INSERT INTO inventory_movements (id, stock_item_id, kind, quantity, notes, reason, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      )
        .bind(
          id,
          body.stock_item_id,
          body.kind,
          Number(body.quantity),
          String(body.notes || ''),
          String(body.reason || ''),
          new Date().toISOString(),
        )
        .run();
      return c.json({ success: true, id }, 201);
    } catch (err) {
      if (String(err).includes('Insufficient stock')) {
        return c.json({ success: false, message: 'Insufficient stock for this adjustment.' }, 409);
      }
      throw err;
    }
  });

  router.get('/suppliers', requireAuth(['admin']), async (c) => {
    const { results } = await c.env.DB.prepare('SELECT * FROM suppliers ORDER BY name').all();
    return c.json({ data: results ?? [] });
  });

  router.post('/suppliers', requireAuth(['admin']), async (c) => {
    const body = (await c.req.json()) as Record<string, unknown>;
    const name = String(body.name || '').trim();
    if (!name) return c.json({ success: false, message: 'Supplier name required.' }, 400);
    const id = `sup_${crypto.randomUUID()}`;
    const now = new Date().toISOString();
    await c.env.DB.prepare(
      'INSERT INTO suppliers (id, name, phone, telegram, lead_time_days, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    )
      .bind(id, name, String(body.phone || ''), String(body.telegram || ''), Number(body.lead_time_days || 1), String(body.notes || ''), now, now)
      .run();
    return c.json({ success: true, id }, 201);
  });

  return router;
}
