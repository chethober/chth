import { Hono } from 'hono';
import { requireModule } from '@chth/auth-sdk';
import type { TenantEnv } from '../env.ts';
import { requireAuth } from '../core/auth.ts';

export function createCafeMenuRouter(): Hono<TenantEnv> {
  const router = new Hono<TenantEnv>();
  router.use('*', requireModule('cafe-menu'));

  router.get('/tables', async (c) => {
    const { results } = await c.env.DB.prepare('SELECT * FROM dining_tables WHERE active = 1 ORDER BY zone, label').all();
    return c.json({ data: results ?? [] });
  });

  router.post('/tables', requireAuth(['admin']), async (c) => {
    const body = (await c.req.json()) as { label?: string; zone?: string; seats?: number; qr_code_slug?: string };
    const label = String(body.label || '').trim();
    if (!label) return c.json({ success: false, message: 'Table label required.' }, 400);
    const id = `tbl_${crypto.randomUUID()}`;
    const slug = String(body.qr_code_slug || `t-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${crypto.randomUUID().slice(0, 4)}`);
    await c.env.DB.prepare('INSERT INTO dining_tables (id, label, zone, seats, qr_code_slug, active) VALUES (?, ?, ?, ?, ?, 1)')
      .bind(id, label, String(body.zone || 'Main'), Math.max(1, Number(body.seats || 4)), slug)
      .run();
    return c.json({ success: true, id, qr_code_slug: slug }, 201);
  });

  router.get('/kds', requireAuth(['admin', 'desk']), async (c) => {
    const { results } = await c.env.DB.prepare(
      "SELECT * FROM kitchen_tickets WHERE status != 'bumped' ORDER BY created_at ASC LIMIT 100",
    ).all();
    return c.json({ data: results ?? [] });
  });

  router.put('/kds/:id/status', requireAuth(['admin', 'desk']), async (c) => {
    const body = (await c.req.json()) as { status?: string };
    if (!['queued', 'preparing', 'ready', 'bumped'].includes(String(body.status))) {
      return c.json({ success: false, message: 'Invalid KDS ticket status.' }, 400);
    }
    await c.env.DB.prepare('UPDATE kitchen_tickets SET status = ?, updated_at = ? WHERE id = ?')
      .bind(body.status, new Date().toISOString(), c.req.param('id'))
      .run();
    return c.json({ success: true });
  });

  return router;
}
