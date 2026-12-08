import type { Hono } from 'hono';
import type { TenantEnv } from '../env.ts';
import { requireAuth } from './auth.ts';

export function normalizePhone(raw: unknown): string {
  const s = String(raw || '').replace(/[^\d+]/g, '');
  if (!s) return '';
  if (s.startsWith('00')) return `+${s.slice(2)}`;
  if (s.startsWith('09') && s.length === 11) return `+98${s.slice(1)}`;
  return s;
}

export function registerCrmRoutes(app: Hono<TenantEnv>) {
  app.get('/api/customers', requireAuth(['admin', 'desk']), async (c) => {
    const { results } = await c.env.DB.prepare('SELECT * FROM customers ORDER BY updated_at DESC LIMIT 300').all();
    return c.json({ data: results ?? [] });
  });

  app.post('/api/customers', requireAuth(['admin', 'desk']), async (c) => {
    const body = (await c.req.json()) as Record<string, unknown>;
    const name = String(body.name || '').trim();
    const phone = normalizePhone(body.phone);
    if (!name || !phone) return c.json({ success: false, message: 'Customer name and phone required.' }, 400);
    const id = `cust_${crypto.randomUUID()}`;
    const now = new Date().toISOString();
    await c.env.DB.prepare(
      'INSERT INTO customers (id, name, phone, email, notes, tags_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    )
      .bind(
        id,
        name,
        phone,
        String(body.email || ''),
        String(body.notes || ''),
        JSON.stringify(Array.isArray(body.tags) ? body.tags : []),
        now,
        now,
      )
      .run();
    return c.json({ success: true, id }, 201);
  });

  app.get('/api/promotions', async (c) => {
    const authed = c.get('authed');
    const { results } = await c.env.DB.prepare(
      authed ? 'SELECT * FROM promotions ORDER BY created_at DESC' : 'SELECT * FROM promotions WHERE active = 1',
    ).all();
    return c.json({ data: results ?? [] });
  });

  app.post('/api/promotions', requireAuth(['admin']), async (c) => {
    const body = (await c.req.json()) as Record<string, unknown>;
    const name = String(body.name || '').trim();
    const value = Number(body.value || 0);
    if (!name || value <= 0) return c.json({ success: false, message: 'Promotion name and positive value required.' }, 400);
    const id = `prm_${crypto.randomUUID()}`;
    const now = new Date().toISOString();
    await c.env.DB.prepare(
      'INSERT INTO promotions (id, name, kind, value, category_ids, item_ids, days, start_time, end_time, starts_on, ends_on, active, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    )
      .bind(
        id,
        name,
        body.kind === 'fixed' ? 'fixed' : 'percent',
        value,
        JSON.stringify(body.category_ids ?? []),
        JSON.stringify(body.item_ids ?? []),
        JSON.stringify(body.days ?? []),
        String(body.start_time || ''),
        String(body.end_time || ''),
        String(body.starts_on || ''),
        String(body.ends_on || ''),
        body.active === false ? 0 : 1,
        now,
        now,
      )
      .run();
    return c.json({ success: true, id }, 201);
  });
}
