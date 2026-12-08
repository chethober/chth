import { Hono } from 'hono';
import { requireModule } from '@chth/auth-sdk';
import type { TenantEnv } from '../env.ts';
import { requireAuth } from '../core/auth.ts';

export function createLoyaltyRouter(): Hono<TenantEnv> {
  const router = new Hono<TenantEnv>();
  router.use('*', requireModule('loyalty'));

  router.get('/balance/:customerId', requireAuth(['admin', 'desk']), async (c) => {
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
  });

  router.post('/adjust', requireAuth(['admin', 'desk']), async (c) => {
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
  });

  return router;
}
