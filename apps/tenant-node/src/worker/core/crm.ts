import type { Context, Hono } from 'hono';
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

  app.put('/api/customers/:id', requireAuth(['admin', 'desk']), async (c) => {
    const id = c.req.param('id');
    const body = (await c.req.json()) as Record<string, unknown>;
    const updates: [string, unknown][] = [];
    if ('name' in body) {
      const name = String(body.name || '').trim();
      if (!name) return c.json({ success: false, message: 'Customer name required.' }, 400);
      updates.push(['name', name]);
    }
    if ('phone' in body) {
      const phone = normalizePhone(body.phone);
      if (!phone) return c.json({ success: false, message: 'Valid phone required.' }, 400);
      updates.push(['phone', phone]);
    }
    if ('email' in body) updates.push(['email', String(body.email || '')]);
    if ('notes' in body) updates.push(['notes', String(body.notes || '')]);
    if ('tags' in body && Array.isArray(body.tags)) updates.push(['tags_json', JSON.stringify(body.tags)]);
    if (!updates.length) return c.json({ success: false, message: 'No updatable fields provided.' }, 400);
    updates.push(['updated_at', new Date().toISOString()]);
    await c.env.DB.prepare(`UPDATE customers SET ${updates.map(([k]) => `${k} = ?`).join(', ')} WHERE id = ?`)
      .bind(...updates.map(([, v]) => v), id)
      .run();
    return c.json({ success: true });
  });

  app.delete('/api/customers/:id', requireAuth(['admin']), async (c) => {
    await c.env.DB.prepare('DELETE FROM customers WHERE id = ?').bind(c.req.param('id')).run();
    return c.json({ success: true });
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

  app.put('/api/promotions/:id', requireAuth(['admin']), async (c) => {
    const id = c.req.param('id');
    const body = (await c.req.json()) as Record<string, unknown>;
    const updates: [string, unknown][] = [];
    if ('name' in body) updates.push(['name', String(body.name || '').trim()]);
    if ('kind' in body) updates.push(['kind', body.kind === 'fixed' ? 'fixed' : 'percent']);
    if ('value' in body) updates.push(['value', Math.max(0.01, Number(body.value || 0))]);
    if ('category_ids' in body) updates.push(['category_ids', JSON.stringify(body.category_ids ?? [])]);
    if ('item_ids' in body) updates.push(['item_ids', JSON.stringify(body.item_ids ?? [])]);
    if ('days' in body) updates.push(['days', JSON.stringify(body.days ?? [])]);
    if ('start_time' in body) updates.push(['start_time', String(body.start_time || '')]);
    if ('end_time' in body) updates.push(['end_time', String(body.end_time || '')]);
    if ('starts_on' in body) updates.push(['starts_on', String(body.starts_on || '')]);
    if ('ends_on' in body) updates.push(['ends_on', String(body.ends_on || '')]);
    if ('active' in body) updates.push(['active', body.active === false || body.active === 0 ? 0 : 1]);
    if (!updates.length) return c.json({ success: false, message: 'No updatable fields provided.' }, 400);
    updates.push(['updated_at', new Date().toISOString()]);
    await c.env.DB.prepare(`UPDATE promotions SET ${updates.map(([k]) => `${k} = ?`).join(', ')} WHERE id = ?`)
      .bind(...updates.map(([, v]) => v), id)
      .run();
    return c.json({ success: true });
  });

  app.delete('/api/promotions/:id', requireAuth(['admin']), async (c) => {
    await c.env.DB.prepare('DELETE FROM promotions WHERE id = ?').bind(c.req.param('id')).run();
    return c.json({ success: true });
  });

  // Loyalty, Cashback & Wallet (merged into Core CRM)
  const getLoyaltyBalance = async (c: Context<TenantEnv>) => {
    const customerId = c.req.param('customerId');
    const agg = await c.env.DB.prepare(
      'SELECT COALESCE(SUM(stamps), 0) AS stamps, COALESCE(SUM(points), 0) AS points, COALESCE(SUM(wallet_delta_cents), 0) AS wallet_cents FROM customer_ledger WHERE customer_id = ?',
    )
      .bind(customerId)
      .first<{ stamps: number; points: number; wallet_cents: number }>();
    const entries = (
      await c.env.DB.prepare('SELECT * FROM customer_ledger WHERE customer_id = ? ORDER BY created_at DESC LIMIT 50')
        .bind(customerId)
        .all()
    ).results ?? [];
    return c.json({
      customerId,
      stamps: Number(agg?.stamps || 0),
      points: Number(agg?.points || 0),
      wallet_cents: Number(agg?.wallet_cents || 0),
      entries,
    });
  };

  const adjustLoyalty = async (c: Context<TenantEnv>) => {
    const body = (await c.req.json()) as {
      customer_id?: string;
      kind?: 'earn' | 'redeem' | 'adjust' | 'cashback';
      stamps?: number;
      points?: number;
      wallet_delta_cents?: number;
      note?: string;
    };
    if (!body.customer_id) return c.json({ success: false, message: 'customer_id required.' }, 400);
    const stamps = Math.round(Number(body.stamps || 0));
    const points = Math.round(Number(body.points || 0));
    const walletDelta = Math.round(Number(body.wallet_delta_cents || 0));
    if (!stamps && !points && !walletDelta) {
      return c.json({ success: false, message: 'Provide non-zero stamps, points, or wallet_delta_cents.' }, 400);
    }

    const agg = await c.env.DB.prepare(
      'SELECT COALESCE(SUM(stamps), 0) AS stamps, COALESCE(SUM(points), 0) AS points, COALESCE(SUM(wallet_delta_cents), 0) AS wallet_cents FROM customer_ledger WHERE customer_id = ?',
    )
      .bind(body.customer_id)
      .first<{ stamps: number; points: number; wallet_cents: number }>();

    if (
      Number(agg?.stamps || 0) + stamps < 0 ||
      Number(agg?.points || 0) + points < 0 ||
      Number(agg?.wallet_cents || 0) + walletDelta < 0
    ) {
      return c.json({ success: false, message: 'Customer balance cannot go below zero.' }, 409);
    }

    const id = `led_${crypto.randomUUID()}`;
    const now = new Date().toISOString();
    const kind = ['earn', 'redeem', 'adjust', 'cashback'].includes(String(body.kind)) ? body.kind! : 'adjust';
    await c.env.DB.batch([
      c.env.DB.prepare(
        'INSERT INTO customer_ledger (id, customer_id, kind, stamps, points, cashback_cents, wallet_delta_cents, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      ).bind(
        id,
        body.customer_id,
        kind,
        stamps,
        points,
        kind === 'cashback' ? Math.max(0, walletDelta) : 0,
        walletDelta,
        String(body.note || ''),
        now,
      ),
      c.env.DB.prepare('UPDATE customers SET wallet_balance_cents = wallet_balance_cents + ?, updated_at = ? WHERE id = ?')
        .bind(walletDelta, now, body.customer_id),
    ]);
    return c.json({ success: true, id }, 201);
  };

  app.get('/api/crm/loyalty/balance/:customerId', requireAuth(['admin', 'desk']), getLoyaltyBalance);
  app.post('/api/crm/loyalty/adjust', requireAuth(['admin', 'desk']), adjustLoyalty);
  app.get('/api/modules/loyalty/balance/:customerId', requireAuth(['admin', 'desk']), getLoyaltyBalance);
  app.post('/api/modules/loyalty/adjust', requireAuth(['admin', 'desk']), adjustLoyalty);
}
